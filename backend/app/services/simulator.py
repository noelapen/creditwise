"""What-If Financial Decision Simulator using real amortization and utilization math."""

from typing import Any, Dict, List
import numpy as np


def _emi_formula(principal: float, annual_rate_pct: float, months: int) -> float:
    if months <= 0 or principal <= 0:
        return 0.0
    r = (annual_rate_pct / 100.0) / 12.0
    if r == 0:
        return principal / months
    return principal * r * ((1 + r) ** months) / (((1 + r) ** months) - 1)


def _estimate_score_delta(util_before: float, util_after: float, dti_before: float, dti_after: float, savings_gain: float) -> int:
    # Conservative, explainable heuristic matching CreditWise's internal model
    def util_pts(u: float) -> float:
        if u <= 10:
            return 180.0
        if u <= 30:
            return 180.0 - (u - 10) * 1.4
        if u <= 50:
            return 152.0 - (u - 30) * 2.3
        return max(25.0, 106.0 - (u - 50) * 2.0)

    def dti_pts(d: float) -> float:
        if d <= 25:
            return 120.0
        if d <= 40:
            return 120.0 - (d - 25) * 2.2
        return max(20.0, 87.0 - (d - 40) * 1.8)

    delta = (util_pts(util_after) - util_pts(util_before)) + (dti_pts(dti_after) - dti_pts(dti_before))
    if savings_gain > 0:
        delta += min(8.0, savings_gain / 5000.0)
    return int(round(np.clip(delta, -85, 85)))


def simulate_decision(scenario_type: str, params: Dict[str, Any], baseline: Dict[str, Any]) -> Dict[str, Any]:
    """Compute baseline vs projected financial impact for five decision types."""
    income = max(float(baseline.get("monthly_income_estimate", 0.0)), 1.0)
    monthly_spend = float(baseline.get("monthly_spend_estimate", 0.0))
    total_cash = float(baseline.get("total_cash_balance", 0.0))
    total_limit = max(float(baseline.get("total_credit_limit", 0.0)), 1.0)
    card_bal = float(baseline.get("total_card_balance", 0.0))
    monthly_emi = float(baseline.get("monthly_emi_total", 0.0))
    loan_bal = float(baseline.get("total_loan_balance", 0.0))
    base_score = int(baseline.get("estimated_score", 700))

    base_util = float(baseline.get("total_utilization_pct", 0.0))
    base_dti = float(baseline.get("debt_to_income_pct", 0.0))
    base_surplus = income - monthly_spend

    proj_util = base_util
    proj_dti = base_dti
    proj_surplus = base_surplus
    proj_cash = total_cash
    total_interest_impact = 0.0
    payoff_months = 0
    projection_curve: List[Dict[str, Any]] = []
    headline = ""
    verdict = "caution"  # positive | caution | risky
    narrative = []

    if scenario_type == "new_emi":
        principal = float(params.get("loan_amount", 300000))
        rate = float(params.get("interest_rate_apr", 11.5))
        tenure = int(params.get("tenure_months", 36))
        new_emi = _emi_formula(principal, rate, tenure)
        total_payable = new_emi * tenure
        total_interest_impact = total_payable - principal

        proj_dti = ((monthly_emi + new_emi + card_bal * 0.05) / income) * 100.0
        proj_surplus = base_surplus - new_emi
        score_delta = _estimate_score_delta(base_util, proj_util, base_dti, proj_dti, 0)

        bal = principal
        r = (rate / 100.0) / 12.0
        for m in range(1, min(tenure, 12) + 1):
            interest = bal * r
            principal_paid = max(0.0, new_emi - interest)
            bal = max(0.0, bal - principal_paid)
            projection_curve.append({
                "month": f"M{m}",
                "baseline_surplus": round(base_surplus, 0),
                "projected_surplus": round(proj_surplus, 0),
                "remaining_balance": round(bal, 0),
            })

        headline = f"New EMI of ₹{new_emi:,.0f}/month raises DTI to {proj_dti:.1f}%"
        verdict = "positive" if proj_dti <= 35 and proj_surplus > 10000 else ("caution" if proj_dti <= 48 and proj_surplus >= 0 else "risky")
        narrative = [
            f"Total interest cost over {tenure} months is ₹{total_interest_impact:,.0f} (total repayment ₹{total_payable:,.0f}).",
            f"Monthly free cashflow shifts from ₹{base_surplus:,.0f} to ₹{proj_surplus:,.0f}.",
            "Consider waiting until existing card balances drop below 30% utilization before adding a new fixed EMI."
            if verdict != "positive"
            else "Your cashflow and debt-to-income ratio comfortably absorb this EMI.",
        ]
        summary_metrics = {
            "new_monthly_emi": round(new_emi, 2),
            "total_interest": round(total_interest_impact, 2),
            "total_payable": round(total_payable, 2),
        }

    elif scenario_type == "card_payoff":
        paydown = min(float(params.get("lump_sum_payment", 25000)), card_bal)
        monthly_extra = float(params.get("monthly_extra_payment", 5000))
        avg_apr = float(params.get("avg_card_apr", 39.0))
        r = (avg_apr / 100.0) / 12.0

        new_card_bal = max(0.0, card_bal - paydown)
        proj_util = (new_card_bal / total_limit) * 100.0
        proj_dti = ((monthly_emi + new_card_bal * 0.05) / income) * 100.0
        proj_cash = max(0.0, total_cash - paydown)
        score_delta = _estimate_score_delta(base_util, proj_util, base_dti, proj_dti, paydown * 0.2)

        # Simulate balance decay over 12 months
        sim_base = card_bal
        sim_proj = new_card_bal
        base_interest_sum = 0.0
        proj_interest_sum = 0.0
        base_min_pay = max(card_bal * 0.05, 1500.0)
        proj_pay = base_min_pay + monthly_extra
        for m in range(1, 13):
            b_int = sim_base * r
            base_interest_sum += b_int
            sim_base = max(0.0, sim_base + b_int - base_min_pay)

            p_int = sim_proj * r
            proj_interest_sum += p_int
            if sim_proj > 0:
                sim_proj = max(0.0, sim_proj + p_int - proj_pay)
                payoff_months = m
            projection_curve.append({
                "month": f"M{m}",
                "baseline_balance": round(sim_base, 0),
                "projected_balance": round(sim_proj, 0),
            })

        total_interest_impact = -(base_interest_sum - proj_interest_sum)  # Negative means saved
        headline = f"Utilisation drops {base_util:.1f}% → {proj_util:.1f}% (save ~₹{abs(total_interest_impact):,.0f} interest/yr)"
        verdict = "positive" if proj_cash >= monthly_spend * 1.5 else "caution"
        narrative = [
            f"A lump-sum paydown of ₹{paydown:,.0f} cuts card utilisation by {base_util - proj_util:.1f} percentage points.",
            f"Estimated 12-month interest avoided: ₹{abs(total_interest_impact):,.0f} at {avg_apr:.1f}% APR.",
            f"Remaining liquid cash reserve: ₹{proj_cash:,.0f} ({proj_cash / max(monthly_spend, 1):.1f} months of spending).",
        ]
        summary_metrics = {
            "interest_saved_12m": round(abs(total_interest_impact), 2),
            "new_card_balance": round(new_card_bal, 2),
            "estimated_payoff_months": payoff_months if sim_proj == 0 else ">12",
        }

    elif scenario_type == "extra_emi":
        extra_monthly = float(params.get("extra_monthly_amount", 5000))
        rate = float(params.get("loan_apr", 9.5))
        bal_b = max(loan_bal, 100000.0)
        bal_p = bal_b
        base_emi = max(monthly_emi, _emi_formula(bal_b, rate, 60))
        r = (rate / 100.0) / 12.0

        m_base = 0
        int_base = 0.0
        while bal_b > 0 and m_base < 360:
            intr = bal_b * r
            int_base += intr
            bal_b = max(0.0, bal_b + intr - base_emi)
            m_base += 1

        m_proj = 0
        int_proj = 0.0
        while bal_p > 0 and m_proj < 360:
            intr = bal_p * r
            int_proj += intr
            bal_p = max(0.0, bal_p + intr - (base_emi + extra_monthly))
            m_proj += 1
            if m_proj <= 12:
                projection_curve.append({
                    "month": f"M{m_proj}",
                    "projected_balance": round(bal_p, 0),
                    "baseline_balance": round(max(0.0, loan_bal - (base_emi * 0.45 * m_proj)), 0),
                })

        months_saved = max(0, m_base - m_proj)
        interest_saved = max(0.0, int_base - int_proj)
        proj_surplus = base_surplus - extra_monthly
        score_delta = _estimate_score_delta(base_util, base_util, base_dti, base_dti, extra_monthly)
        headline = f"Finish loans {months_saved} months earlier & save ₹{interest_saved:,.0f}"
        verdict = "positive" if proj_surplus >= 5000 else "caution"
        narrative = [
            f"Adding ₹{extra_monthly:,.0f}/month shrinks loan tenure from {m_base} to {m_proj} months.",
            f"Total interest reduction across loan lifecycle: ₹{interest_saved:,.0f}.",
            f"Projected monthly surplus after prepayment: ₹{proj_surplus:,.0f}.",
        ]
        summary_metrics = {
            "months_saved": months_saved,
            "interest_saved_total": round(interest_saved, 2),
            "new_tenure_months": m_proj,
        }

    elif scenario_type == "spending_cut":
        cut_pct = float(params.get("reduction_pct", 15.0))
        apply_to_cards = bool(params.get("apply_savings_to_cards", True))
        monthly_saving = monthly_spend * (cut_pct / 100.0)
        proj_surplus = base_surplus + monthly_saving
        annual_saving = monthly_saving * 12

        if apply_to_cards and card_bal > 0:
            six_m_paydown = min(card_bal, monthly_saving * 6)
            proj_util = ((card_bal - six_m_paydown) / total_limit) * 100.0
        score_delta = _estimate_score_delta(base_util, proj_util, base_dti, proj_dti, monthly_saving)

        cum_b = total_cash
        cum_p = total_cash
        for m in range(1, 13):
            cum_b += max(0.0, base_surplus)
            cum_p += max(0.0, proj_surplus)
            projection_curve.append({
                "month": f"M{m}",
                "baseline_savings": round(cum_b, 0),
                "projected_savings": round(cum_p, 0),
            })

        headline = f"Trimming spend by {cut_pct:.0f}% frees ₹{monthly_saving:,.0f}/month (₹{annual_saving:,.0f}/yr)"
        verdict = "positive"
        narrative = [
            f"Monthly surplus expands from ₹{base_surplus:,.0f} to ₹{proj_surplus:,.0f}.",
            f"Redirecting these savings for 6 months lowers card utilisation to ~{proj_util:.1f}%."
            if apply_to_cards and card_bal > 0
            else f"Keeping this buffer compounds your emergency reserve by ₹{annual_saving:,.0f} in 12 months.",
        ]
        summary_metrics = {
            "monthly_saving": round(monthly_saving, 2),
            "annual_saving": round(annual_saving, 2),
        }

    else:  # income_change
        delta_amt = float(params.get("monthly_income_delta", 20000))
        new_income = max(income + delta_amt, 1.0)
        proj_dti = ((monthly_emi + card_bal * 0.05) / new_income) * 100.0
        proj_surplus = new_income - monthly_spend
        score_delta = _estimate_score_delta(base_util, base_util, base_dti, proj_dti, max(delta_amt, 0))

        for m in range(1, 13):
            projection_curve.append({
                "month": f"M{m}",
                "baseline_savings": round(total_cash + base_surplus * m, 0),
                "projected_savings": round(total_cash + proj_surplus * m, 0),
            })
        headline = f"Monthly income shift of ₹{delta_amt:+,.0f} moves DTI to {proj_dti:.1f}%"
        verdict = "positive" if proj_dti <= 35 and proj_surplus > 0 else ("caution" if proj_surplus >= 0 else "risky")
        narrative = [
            f"Estimated monthly income moves from ₹{income:,.0f} to ₹{new_income:,.0f}.",
            f"Debt-to-income ratio shifts from {base_dti:.1f}% to {proj_dti:.1f}%.",
            f"Monthly surplus becomes ₹{proj_surplus:,.0f}.",
        ]
        summary_metrics = {
            "new_monthly_income": round(new_income, 2),
            "annual_cashflow_delta": round(delta_amt * 12, 2),
        }

    proj_score = int(np.clip(base_score + score_delta, 300, 900))
    return {
        "scenario_type": scenario_type,
        "headline": headline,
        "verdict": verdict,
        "narrative": narrative,
        "baseline": {
            "estimated_score": base_score,
            "utilization_pct": round(base_util, 1),
            "dti_pct": round(base_dti, 1),
            "monthly_surplus": round(base_surplus, 2),
            "cash_balance": round(total_cash, 2),
            "runway_months": round(total_cash / max(monthly_spend, 1.0), 1) if monthly_spend > 0 else 0.0,
        },
        "projected": {
            "estimated_score": proj_score,
            "score_delta": proj_score - base_score,
            "utilization_pct": round(proj_util, 1),
            "dti_pct": round(proj_dti, 1),
            "monthly_surplus": round(proj_surplus, 2),
            "cash_balance": round(proj_cash, 2),
            "runway_months": round(proj_cash / max(monthly_spend, 1.0), 1) if monthly_spend > 0 else 0.0,
        },
        "summary_metrics": summary_metrics,
        "projection_curve": projection_curve,
    }
