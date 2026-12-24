"""Pandas + Scikit-learn financial intelligence engine for CreditWise.

Provides:
- Recurring payment detection (merchant grouping + interval regularity + amount stability)
- Anomaly detection via IsolationForest
- Upcoming obligation prediction (EMIs, credit card bills, utilities, subscriptions)
- Credit utilization analysis & estimated credit health score (CreditWise internal model)
- Repayment risk detection
- Overview & spending insights
"""

from datetime import date, timedelta
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sqlalchemy.orm import Session

from app.models import BankAccount, Obligation, Transaction, User

OBLIGATION_CATEGORY_MAP = {
    "EMI & Loans": "emi",
    "Credit Card": "credit_card_bill",
    "Housing": "rent",
    "Utilities": "utility_bill",
    "Subscriptions": "subscription",
}


def _txns_to_df(txns: List[Transaction]) -> pd.DataFrame:
    if not txns:
        return pd.DataFrame()
    records = [
        {
            "id": t.id,
            "account_id": t.account_id,
            "txn_date": pd.to_datetime(t.txn_date),
            "description": t.description,
            "merchant": t.normalized_merchant,
            "amount": float(t.amount),
            "direction": t.direction,
            "category": t.category,
            "subcategory": t.subcategory,
            "bank_name": t.bank_name,
            "is_recurring": bool(t.is_recurring),
            "is_simulated": bool(t.is_simulated),
        }
        for t in txns
    ]
    return pd.DataFrame(records)


def run_pattern_detection(db: Session, user: User) -> Dict[str, Any]:
    """Run recurring pattern detection and IsolationForest anomaly scoring on user's transactions."""
    txns = (
        db.query(Transaction)
        .filter(Transaction.user_id == user.id)
        .order_by(Transaction.txn_date.asc())
        .all()
    )
    if not txns:
        return {"recurring_groups": 0, "anomalies_flagged": 0, "obligations_updated": 0}

    df = _txns_to_df(txns)
    txn_map = {t.id: t for t in txns}

    # 1. Anomaly detection using Scikit-learn IsolationForest on debit amounts
    anomalies_flagged = 0
    debit_df = df[df["direction"] == "debit"].copy()
    if len(debit_df) >= 10:
        debit_df["log_amount"] = np.log1p(debit_df["amount"])
        debit_df["day_of_month"] = debit_df["txn_date"].dt.day
        cat_means = debit_df.groupby("category")["amount"].transform("mean")
        debit_df["ratio_to_cat"] = debit_df["amount"] / (cat_means + 1e-6)

        features = debit_df[["log_amount", "ratio_to_cat", "day_of_month"]].fillna(0.0).to_numpy()
        iso = IsolationForest(n_estimators=100, contamination=0.06, random_state=42)
        iso.fit(features)
        raw_scores = -iso.decision_function(features)
        # Scale to [0, 1]
        min_s, max_s = float(raw_scores.min()), float(raw_scores.max())
        norm_scores = (raw_scores - min_s) / (max_s - min_s + 1e-6)
        preds = iso.predict(features)

        for tid, score, pred in zip(debit_df["id"], norm_scores, preds):
            obj = txn_map.get(tid)
            if obj:
                obj.anomaly_score = round(float(score), 3)
                if pred == -1:
                    anomalies_flagged += 1

    # 2. Recurring payment detection by normalized merchant + interval regularity
    recurring_groups = 0
    detected_obligations: List[Dict[str, Any]] = []
    today = date.today()

    if not debit_df.empty:
        grouped = debit_df.groupby(["merchant", "category"])
        for (merchant, category), g in grouped:
            if len(g) < 2:
                continue
            g = g.sort_values("txn_date")
            dates = g["txn_date"].dt.date.tolist()
            intervals = [(dates[i] - dates[i - 1]).days for i in range(1, len(dates))]
            if not intervals:
                continue
            median_gap = float(np.median(intervals))
            amt_mean = float(g["amount"].mean())
            amt_std = float(g["amount"].std(ddof=0)) if len(g) > 1 else 0.0
            cv = amt_std / (amt_mean + 1e-6)

            is_monthly = 23 <= median_gap <= 38
            is_quarterly = 80 <= median_gap <= 100
            is_annual = 350 <= median_gap <= 380

            if (is_monthly or is_quarterly or is_annual) and (cv <= 0.35 or category in OBLIGATION_CATEGORY_MAP):
                freq = "monthly" if is_monthly else ("quarterly" if is_quarterly else "annual")
                gap_days = 30 if is_monthly else (91 if is_quarterly else 365)
                group_key = f"{merchant.lower().replace(' ', '_')}_{freq}"
                recurring_groups += 1
                for tid in g["id"]:
                    obj = txn_map.get(tid)
                    if obj:
                        obj.is_recurring = True
                        obj.recurrence_group = group_key

                # Predict next due date
                last_date = dates[-1]
                next_due = last_date + timedelta(days=int(round(median_gap)))
                while next_due < today - timedelta(days=7):
                    next_due += timedelta(days=gap_days)

                interval_std = float(np.std(intervals)) if len(intervals) > 1 else 1.5
                regularity = max(0.0, 1.0 - (interval_std / max(median_gap, 1.0)))
                stability = max(0.0, 1.0 - cv)
                confidence = round(float(np.clip(0.55 * regularity + 0.45 * stability, 0.55, 0.99)), 2)

                ob_type = OBLIGATION_CATEGORY_MAP.get(category, "subscription")
                if category == "Credit Card":
                    continue  # Credit card bills are predicted directly from card accounts for accuracy

                detected_obligations.append({
                    "merchant": merchant,
                    "title": f"{merchant} ({category})",
                    "obligation_type": ob_type,
                    "amount": round(amt_mean, 2),
                    "due_date": next_due,
                    "frequency": freq,
                    "confidence_score": confidence,
                    "bank_name": str(g["bank_name"].iloc[-1]),
                    "account_id": str(g["account_id"].iloc[-1]),
                    "is_simulated": bool(g["is_simulated"].any()),
                })

    # Sync predicted obligations (preserve manual obligations and already-paid statuses)
    existing = db.query(Obligation).filter(Obligation.user_id == user.id).all()
    existing_by_merchant = {o.merchant.lower(): o for o in existing if o.source != "manual"}
    updated_count = 0

    for item in detected_obligations:
        key = item["merchant"].lower()
        days_left = (item["due_date"] - today).days
        status = "overdue" if days_left < 0 else ("due_soon" if days_left <= user.alert_days_before_due else "upcoming")
        if key in existing_by_merchant:
            ob = existing_by_merchant[key]
            if ob.status != "paid":
                ob.amount = item["amount"]
                ob.confidence_score = item["confidence_score"]
                if ob.due_date < today - timedelta(days=20):
                    ob.due_date = item["due_date"]
                    ob.status = status
                updated_count += 1
        else:
            ob = Obligation(
                user_id=user.id,
                account_id=item["account_id"],
                title=item["title"],
                merchant=item["merchant"],
                obligation_type=item["obligation_type"],
                amount=item["amount"],
                due_date=item["due_date"],
                frequency=item["frequency"],
                status=status,
                confidence_score=item["confidence_score"],
                source="detected",
                bank_name=item["bank_name"],
                is_simulated=item["is_simulated"],
                auto_debit=item["obligation_type"] in {"emi", "subscription"},
            )
            db.add(ob)
            updated_count += 1

    db.commit()
    return {
        "recurring_groups": recurring_groups,
        "anomalies_flagged": anomalies_flagged,
        "obligations_updated": updated_count,
    }


def compute_credit_health(db: Session, user: User) -> Dict[str, Any]:
    """Compute real credit utilization, repayment consistency, risk drivers, and CreditWise estimate."""
    accounts = db.query(BankAccount).filter(BankAccount.user_id == user.id, BankAccount.status == "active").all()
    txns = db.query(Transaction).filter(Transaction.user_id == user.id).all()
    obligations = db.query(Obligation).filter(Obligation.user_id == user.id).all()

    cards = [a for a in accounts if a.account_type == "credit_card"]
    loans = [a for a in accounts if a.account_type == "loan"]
    savings = [a for a in accounts if a.account_type == "savings"]

    total_limit = sum(float(c.credit_limit or 0) for c in cards)
    total_card_balance = sum(float(c.balance or 0) for c in cards)
    total_utilization = (total_card_balance / total_limit * 100.0) if total_limit > 0 else 0.0
    total_loan_balance = sum(float(l.balance or 0) for l in loans)
    total_cash = sum(float(s.balance or 0) for s in savings)
    monthly_emi_total = sum(float(l.emi_amount or 0) for l in loans)

    # Monthly income & spending from Pandas
    df = _txns_to_df(txns)
    if not df.empty:
        df["month"] = df["txn_date"].dt.to_period("M").astype(str)
        # Filter to recent 6 months
        months = sorted(df["month"].unique())[-6:]
        recent = df[df["month"].isin(months)]
        income_by_m = recent[recent["direction"] == "credit"].groupby("month")["amount"].sum()
        spend_by_m = recent[recent["direction"] == "debit"].groupby("month")["amount"].sum()
        avg_income = float(income_by_m.mean()) if not income_by_m.empty else 0.0
        avg_spend = float(spend_by_m.mean()) if not spend_by_m.empty else 0.0
    else:
        avg_income = 0.0
        avg_spend = 0.0

    monthly_income = float(user.monthly_income_override) if user.monthly_income_override else avg_income
    dti_ratio = ((monthly_emi_total + (total_card_balance * 0.05)) / monthly_income * 100.0) if monthly_income > 0 else 0.0

    # Per-card breakdown
    card_details = []
    high_util_cards = 0
    for c in cards:
        lim = float(c.credit_limit or 0)
        bal = float(c.balance or 0)
        util = (bal / lim * 100.0) if lim > 0 else 0.0
        if util >= user.alert_utilization_threshold:
            high_util_cards += 1
        card_details.append({
            "id": c.id,
            "bank_name": c.bank_name,
            "account_label": c.account_label,
            "account_mask": c.account_mask,
            "balance": round(bal, 2),
            "credit_limit": round(lim, 2),
            "available_limit": round(max(lim - bal, 0.0), 2),
            "utilization_pct": round(util, 1),
            "interest_rate_apr": c.interest_rate_apr,
            "due_day": c.due_day,
            "minimum_due": round(float(c.minimum_due or bal * 0.05), 2),
            "is_simulated": c.is_simulated,
            "status_band": "healthy" if util < 30 else ("elevated" if util < 50 else "high"),
        })

    # Repayment pattern analysis
    overdue_count = sum(1 for o in obligations if o.status == "overdue")
    paid_count = sum(1 for o in obligations if o.status == "paid")
    cc_payments = [t for t in txns if t.category == "Credit Card" and t.direction == "debit"]
    late_fees = [t for t in txns if "late fee" in t.description.lower() or "interest charge" in t.description.lower() or "finance charge" in t.description.lower()]
    on_time_ratio = max(0.0, min(100.0, 100.0 - (overdue_count * 12.0) - (len(late_fees) * 8.0)))

    # 6-month utilization & repayment trend (reconstructed from balances & spend ratio)
    monthly_repayment_history = []
    if not df.empty:
        months = sorted(df["month"].unique())[-6:]
        for idx, m in enumerate(months):
            mdf = df[df["month"] == m]
            m_spend = float(mdf[mdf["direction"] == "debit"]["amount"].sum())
            m_income = float(mdf[mdf["direction"] == "credit"]["amount"].sum())
            m_card_paid = float(mdf[(mdf["category"] == "Credit Card") & (mdf["direction"] == "debit")]["amount"].sum())
            m_late = int(mdf["description"].str.lower().str.contains("late fee|interest charge|finance charge", regex=True).sum())
            # Smooth utilization curve anchored to current real utilization
            est_util = total_utilization * (0.86 + 0.04 * idx) if idx < len(months) - 1 else total_utilization
            if total_limit > 0:
                est_util = max(4.0, min(98.0, est_util + (2.5 if m_late else -1.0)))
            monthly_repayment_history.append({
                "month": m,
                "spend": round(m_spend, 2),
                "income": round(m_income, 2),
                "card_repayment": round(m_card_paid, 2),
                "estimated_utilization_pct": round(est_util, 1),
                "on_time": m_late == 0,
            })

    # CreditWise estimated score (300 - 900 scale, transparently marked as internal model)
    # Factor weights mirror classic bureau emphasis: Payment History 35%, Utilization 30%, Mix & Cash Buffer 15%, DTI 20%
    if not accounts:
        estimated_score = 0
        score_band = "No Data"
    else:
        payment_pts = (on_time_ratio / 100.0) * 210.0  # max 210
        if total_utilization <= 10:
            util_pts = 180.0
        elif total_utilization <= 30:
            util_pts = 180.0 - (total_utilization - 10) * 1.4
        elif total_utilization <= 50:
            util_pts = 152.0 - (total_utilization - 30) * 2.3
        else:
            util_pts = max(25.0, 106.0 - (total_utilization - 50) * 2.0)

        if dti_ratio <= 25:
            dti_pts = 120.0
        elif dti_ratio <= 40:
            dti_pts = 120.0 - (dti_ratio - 25) * 2.2
        else:
            dti_pts = max(20.0, 87.0 - (dti_ratio - 40) * 1.8)

        mix_types = len({a.account_type for a in accounts})
        cash_buffer_months = (total_cash / max(avg_spend, 1.0)) if avg_spend > 0 else 3.0
        mix_pts = min(90.0, mix_types * 22.0 + min(cash_buffer_months, 4.0) * 6.0)

        estimated_score = int(round(np.clip(300.0 + payment_pts + util_pts + dti_pts + mix_pts, 300, 900)))
        if estimated_score >= 780:
            score_band = "Excellent"
        elif estimated_score >= 720:
            score_band = "Strong"
        elif estimated_score >= 650:
            score_band = "Fair"
        else:
            score_band = "Needs Care"

    # Risk Drivers & Recommendations
    risk_drivers = []
    if total_utilization > user.alert_utilization_threshold:
        target_bal = total_limit * 0.28
        paydown_needed = max(0.0, total_card_balance - target_bal)
        risk_drivers.append({
            "severity": "high" if total_utilization >= 50 else "medium",
            "title": "Elevated Credit Utilisation",
            "metric": f"{total_utilization:.1f}%",
            "detail": f"Aggregate card utilisation exceeds your {user.alert_utilization_threshold:.0f}% threshold. Paying down ₹{paydown_needed:,.0f} brings you to 28%.",
            "action": "Pay down highest-utilization card before statement generation date.",
        })
    if high_util_cards > 0:
        for cd in card_details:
            if cd["utilization_pct"] >= 45:
                risk_drivers.append({
                    "severity": "high",
                    "title": f"{cd['bank_name']} Card Near Pressure Zone",
                    "metric": f"{cd['utilization_pct']:.1f}%",
                    "detail": f"{cd['account_label']} ({cd['account_mask']}) carries ₹{cd['balance']:,.0f} on a ₹{cd['credit_limit']:,.0f} limit.",
                    "action": "Shift upcoming spends to a debit account or lower-utilization card.",
                })
    if dti_ratio > 35:
        risk_drivers.append({
            "severity": "high" if dti_ratio > 50 else "medium",
            "title": "Heavy Debt-to-Income Load",
            "metric": f"{dti_ratio:.1f}%",
            "detail": f"Monthly EMIs and minimum card dues absorb {dti_ratio:.1f}% of estimated monthly income.",
            "action": "Avoid taking new fixed EMIs until ratio drops below 30%.",
        })
    if late_fees:
        risk_drivers.append({
            "severity": "high",
            "title": "Recent Late Fee / Finance Charge Detected",
            "metric": f"{len(late_fees)} events",
            "detail": "Transaction history shows interest or late fee charges, which weigh heavily on repayment habits.",
            "action": "Enable auto-debit for at least total amount due on every card.",
        })
    if overdue_count > 0:
        risk_drivers.append({
            "severity": "high",
            "title": "Overdue Obligations on Payment Radar",
            "metric": f"{overdue_count} overdue",
            "detail": "One or more tracked bills or EMIs appear past their due date.",
            "action": "Review Payment Radar and settle immediately to avoid penalty fees.",
        })
    if not risk_drivers and accounts:
        risk_drivers.append({
            "severity": "low",
            "title": "Healthy Credit Posture",
            "metric": "On Track",
            "detail": "Utilisation, EMI commitments, and repayment consistency are all within comfortable thresholds.",
            "action": "Maintain sub-30% utilisation and continue paying statements in full.",
        })

    # Target paydown for 30% threshold
    paydown_to_30 = max(0.0, total_card_balance - total_limit * 0.30)
    paydown_to_10 = max(0.0, total_card_balance - total_limit * 0.10)

    return {
        "estimated_score": estimated_score,
        "score_band": score_band,
        "score_disclaimer": "CreditWise internal habit estimate (300–900), derived from connected account utilization, obligations, and repayment history. Not an official bureau pull.",
        "total_utilization_pct": round(total_utilization, 1),
        "utilization_threshold_pct": user.alert_utilization_threshold,
        "total_credit_limit": round(total_limit, 2),
        "total_card_balance": round(total_card_balance, 2),
        "total_available_credit": round(max(total_limit - total_card_balance, 0.0), 2),
        "paydown_to_30_pct": round(paydown_to_30, 2),
        "paydown_to_10_pct": round(paydown_to_10, 2),
        "total_loan_balance": round(total_loan_balance, 2),
        "monthly_emi_total": round(monthly_emi_total, 2),
        "debt_to_income_pct": round(dti_ratio, 1),
        "on_time_ratio_pct": round(on_time_ratio, 1),
        "monthly_income_estimate": round(monthly_income, 2),
        "monthly_spend_estimate": round(avg_spend, 2),
        "total_cash_balance": round(total_cash, 2),
        "cash_runway_months": round(total_cash / max(avg_spend, 1.0), 1) if avg_spend > 0 else 0.0,
        "cards": card_details,
        "monthly_history": monthly_repayment_history,
        "risk_drivers": risk_drivers,
        "has_simulated_data": any(a.is_simulated for a in accounts),
        "recent_card_payments_count": len(cc_payments),
        "late_fee_events": len(late_fees),
    }


def compute_overview(db: Session, user: User) -> Dict[str, Any]:
    """Build payload for Overview dashboard and Chrome Extension popup."""
    accounts = db.query(BankAccount).filter(BankAccount.user_id == user.id, BankAccount.status == "active").all()
    txns = (
        db.query(Transaction)
        .filter(Transaction.user_id == user.id)
        .order_by(Transaction.txn_date.desc())
        .all()
    )
    today = date.today()
    obligations = (
        db.query(Obligation)
        .filter(Obligation.user_id == user.id, Obligation.status != "paid")
        .order_by(Obligation.due_date.asc())
        .all()
    )
    health = compute_credit_health(db, user)

    df = _txns_to_df(txns)
    monthly_series = []
    category_breakdown = []
    current_month_spend = 0.0
    current_month_income = 0.0
    prev_month_spend = 0.0

    if not df.empty:
        df["month"] = df["txn_date"].dt.to_period("M").astype(str)
        months = sorted(df["month"].unique())[-6:]
        for m in months:
            mdf = df[df["month"] == m]
            inc = float(mdf[mdf["direction"] == "credit"]["amount"].sum())
            spd = float(mdf[mdf["direction"] == "debit"]["amount"].sum())
            monthly_series.append({
                "month": m,
                "label": pd.Period(m).strftime("%b %y"),
                "income": round(inc, 2),
                "spending": round(spd, 2),
                "net": round(inc - spd, 2),
            })

        latest_m = months[-1]
        latest_df = df[df["month"] == latest_m]
        current_month_spend = float(latest_df[latest_df["direction"] == "debit"]["amount"].sum())
        current_month_income = float(latest_df[latest_df["direction"] == "credit"]["amount"].sum())
        if len(months) >= 2:
            prev_df = df[df["month"] == months[-2]]
            prev_month_spend = float(prev_df[prev_df["direction"] == "debit"]["amount"].sum())

        cat_df = latest_df[latest_df["direction"] == "debit"].groupby("category")["amount"].sum().sort_values(ascending=False)
        total_cat = float(cat_df.sum()) or 1.0
        for cat, amt in cat_df.head(7).items():
            category_breakdown.append({
                "category": cat,
                "amount": round(float(amt), 2),
                "share_pct": round(float(amt) / total_cat * 100.0, 1),
            })

    spend_delta_pct = (
        round(((current_month_spend - prev_month_spend) / prev_month_spend) * 100.0, 1)
        if prev_month_spend > 0
        else 0.0
    )

    upcoming_30d = [o for o in obligations if (o.due_date - today).days <= 30]
    upcoming_total_30d = sum(float(o.amount) for o in upcoming_30d)
    due_soon = [
        {
            "id": o.id,
            "title": o.title,
            "merchant": o.merchant,
            "obligation_type": o.obligation_type,
            "amount": float(o.amount),
            "due_date": o.due_date.isoformat(),
            "days_until_due": (o.due_date - today).days,
            "status": o.status,
            "bank_name": o.bank_name,
            "auto_debit": o.auto_debit,
            "is_simulated": o.is_simulated,
        }
        for o in obligations[:6]
    ]

    anomalies = [
        {
            "id": t.id,
            "txn_date": t.txn_date.isoformat(),
            "merchant": t.normalized_merchant,
            "amount": float(t.amount),
            "category": t.category,
            "bank_name": t.bank_name,
            "anomaly_score": float(t.anomaly_score),
        }
        for t in sorted([x for x in txns if x.direction == "debit" and x.anomaly_score >= 0.72], key=lambda x: x.anomaly_score, reverse=True)[:4]
    ]

    # Alerts for Chrome Extension & Overview
    alerts = []
    if health["total_utilization_pct"] >= user.alert_utilization_threshold:
        alerts.append({
            "type": "utilization",
            "severity": "high" if health["total_utilization_pct"] >= 50 else "medium",
            "title": f"Credit utilisation at {health['total_utilization_pct']:.1f}%",
            "message": f"Exceeds your {user.alert_utilization_threshold:.0f}% target. Paying ₹{health['paydown_to_30_pct']:,.0f} brings it under 30%.",
        })
    for o in obligations:
        days_left = (o.due_date - today).days
        if days_left <= user.alert_days_before_due:
            alerts.append({
                "type": "payment",
                "severity": "high" if days_left <= 1 else "medium",
                "title": f"{o.title} due in {max(days_left, 0)}d" if days_left >= 0 else f"{o.title} overdue",
                "message": f"₹{o.amount:,.0f} · {o.bank_name or 'Account'} · {o.due_date.isoformat()}",
            })

    total_assets = sum(float(a.balance) for a in accounts if a.account_type == "savings")
    total_liabilities = sum(float(a.balance) for a in accounts if a.account_type in {"credit_card", "loan"})

    return {
        "kpis": {
            "total_cash": round(total_assets, 2),
            "total_liabilities": round(total_liabilities, 2),
            "net_position": round(total_assets - total_liabilities, 2),
            "monthly_income": round(current_month_income, 2),
            "monthly_spending": round(current_month_spend, 2),
            "spend_delta_pct": spend_delta_pct,
            "savings_rate_pct": round(((current_month_income - current_month_spend) / current_month_income * 100.0), 1) if current_month_income > 0 else 0.0,
            "upcoming_obligations_30d": round(upcoming_total_30d, 2),
            "upcoming_count_30d": len(upcoming_30d),
            "estimated_score": health["estimated_score"],
            "score_band": health["score_band"],
            "utilization_pct": health["total_utilization_pct"],
            "connected_banks_count": len({a.bank_name for a in accounts}),
            "connected_accounts_count": len(accounts),
        },
        "monthly_series": monthly_series,
        "category_breakdown": category_breakdown,
        "accounts_snapshot": [
            {
                "id": a.id,
                "bank_name": a.bank_name,
                "account_type": a.account_type,
                "account_label": a.account_label,
                "account_mask": a.account_mask,
                "balance": round(float(a.balance), 2),
                "credit_limit": round(float(a.credit_limit), 2) if a.credit_limit else None,
                "utilization_pct": round(float(a.balance) / float(a.credit_limit) * 100.0, 1) if a.credit_limit else None,
                "source": a.source,
                "is_simulated": a.is_simulated,
            }
            for a in accounts
        ],
        "upcoming_obligations": due_soon,
        "recent_transactions": [
            {
                "id": t.id,
                "txn_date": t.txn_date.isoformat(),
                "merchant": t.normalized_merchant,
                "category": t.category,
                "bank_name": t.bank_name,
                "amount": float(t.amount),
                "direction": t.direction,
                "is_recurring": t.is_recurring,
                "is_simulated": t.is_simulated,
            }
            for t in txns[:7]
        ],
        "anomalies": anomalies,
        "alerts": alerts[:8],
        "has_simulated_data": any(a.is_simulated for a in accounts),
        "has_data": len(accounts) > 0 or len(txns) > 0,
    }
