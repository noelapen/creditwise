"""AI Credit Coach service: optional OpenAI-compatible LLM with rich rule-based fallback."""

from typing import Any, Dict, List, Tuple
import httpx

from app.config import get_settings


def generate_personalized_recommendations(health: Dict[str, Any], overview: Dict[str, Any]) -> List[Dict[str, Any]]:
    recs: List[Dict[str, Any]] = []
    util = health.get("total_utilization_pct", 0.0)
    paydown_30 = health.get("paydown_to_30_pct", 0.0)
    dti = health.get("debt_to_income_pct", 0.0)
    cards = health.get("cards", [])
    upcoming = overview.get("upcoming_obligations", [])
    anomalies = overview.get("anomalies", [])
    cash_runway = health.get("cash_runway_months", 0.0)

    if util > health.get("utilization_threshold_pct", 30.0):
        highest = max(cards, key=lambda c: c["utilization_pct"]) if cards else None
        recs.append({
            "id": "rec-util",
            "priority": "high",
            "category": "Utilisation",
            "title": "Bring card utilisation below 30%",
            "impact": "+18 to +32 est. pts",
            "summary": (
                f"Your aggregate credit utilisation is {util:.1f}%. Paying down ₹{paydown_30:,.0f}"
                + (f" — starting with {highest['bank_name']} {highest['account_mask']} ({highest['utilization_pct']:.1f}%)" if highest else "")
                + " before your statement generation date yields the fastest utilisation improvement."
            ),
            "action_label": "Simulate payoff",
            "action_route": "/simulator?preset=card_payoff",
        })

    due_urgent = [o for o in upcoming if o.get("days_until_due", 99) <= 7]
    if due_urgent:
        total_urgent = sum(o["amount"] for o in due_urgent)
        recs.append({
            "id": "rec-due",
            "priority": "high",
            "category": "Payment Radar",
            "title": f"{len(due_urgent)} obligations due within 7 days",
            "impact": "Avoid late fees",
            "summary": (
                f"₹{total_urgent:,.0f} is coming due shortly (led by {due_urgent[0]['title']} "
                f"for ₹{due_urgent[0]['amount']:,.0f}). Confirm sufficient balance in your linked savings account."
            ),
            "action_label": "Open Payment Radar",
            "action_route": "/payment-radar",
        })

    if dti > 30:
        recs.append({
            "id": "rec-dti",
            "priority": "medium" if dti < 45 else "high",
            "category": "Debt Load",
            "title": "Pause new fixed EMIs for now",
            "impact": "Protects cashflow",
            "summary": (
                f"Fixed EMIs and minimum card dues consume {dti:.1f}% of your estimated monthly income. "
                "Keeping this below 30% preserves lender approval strength and monthly breathing room."
            ),
            "action_label": "Test loan affordability",
            "action_route": "/simulator?preset=new_emi",
        })

    if cash_runway < 3.0 and cash_runway > 0:
        recs.append({
            "id": "rec-runway",
            "priority": "medium",
            "category": "Emergency Buffer",
            "title": "Expand liquid cash runway to 3+ months",
            "impact": "Resilience",
            "summary": (
                f"Current savings cover approximately {cash_runway:.1f} months of average spending. "
                "Trimming discretionary categories by 10–15% steadily reduces reliance on revolving credit."
            ),
            "action_label": "Simulate spending cut",
            "action_route": "/simulator?preset=spending_cut",
        })

    if anomalies:
        top_a = anomalies[0]
        recs.append({
            "id": "rec-anomaly",
            "priority": "low",
            "category": "Spending Pattern",
            "title": f"Review unusual ₹{top_a['amount']:,.0f} charge",
            "impact": "Spot leakage",
            "summary": (
                f"Our IsolationForest model flagged {top_a['merchant']} ({top_a['bank_name']}) on {top_a['txn_date']} "
                f"as statistically outside your typical {top_a['category']} spend."
            ),
            "action_label": "Inspect transactions",
            "action_route": "/transactions",
        })

    # Always provide a disciplined habit recommendation
    recs.append({
        "id": "rec-timing",
        "priority": "low",
        "category": "Credit Habit",
        "title": "Pay 4 days before statement close",
        "impact": "Lower reported balance",
        "summary": (
            "Banks typically report your statement-closing balance, not your payment-due balance. "
            "Clearing high-spend cards 3–4 days before billing day keeps reported utilisation lean even if you spend regularly."
        ),
        "action_label": "View Credit Health",
        "action_route": "/credit-health",
    })

    return recs


def _rule_based_reply(user_message: str, health: Dict[str, Any], overview: Dict[str, Any]) -> str:
    msg = user_message.lower()
    kpis = overview.get("kpis", {})
    cards = health.get("cards", [])
    upcoming = overview.get("upcoming_obligations", [])
    categories = overview.get("category_breakdown", [])
    util = health.get("total_utilization_pct", 0.0)
    score = health.get("estimated_score", 0)

    if any(k in msg for k in ["util", "card", "limit", "score", "cibil", "improve"]):
        if not cards:
            return "You don't have any connected credit cards yet. Link a bank via Account Aggregator, upload a statement, or enable the sample dataset in **My Banks** so I can analyse your utilisation."
        highest = max(cards, key=lambda c: c["utilization_pct"])
        card_lines = "\n".join(
            f"- **{c['bank_name']} {c['account_label']}** ({c['account_mask']}): ₹{c['balance']:,.0f} / ₹{c['credit_limit']:,.0f} (**{c['utilization_pct']:.1f}%**)"
            for c in sorted(cards, key=lambda x: x["utilization_pct"], reverse=True)
        )
        return (
            f"Your CreditWise internal health estimate is **{score} ({health.get('score_band')})**, with aggregate card utilisation at **{util:.1f}%**.\n\n"
            f"Here is your card-by-card breakdown:\n{card_lines}\n\n"
            f"**Fastest lever:** Paying **₹{health.get('paydown_to_30_pct', 0):,.0f}** across your cards (prioritising **{highest['bank_name']} {highest['account_mask']}**) lowers utilisation to 30%. "
            f"For the strongest habit band, target under 10% (paydown of ₹{health.get('paydown_to_10_pct', 0):,.0f}).\n\n"
            f"_Note: CreditWise score is an internal estimate based on your connected data, not an official credit bureau pull._"
        )

    if any(k in msg for k in ["emi", "bill", "upcoming", "due", "radar", "subscription", "rent"]):
        if not upcoming:
            return "There are no pending obligations on your Payment Radar right now. Try refreshing pattern detection on the Payment Radar page after importing transactions."
        lines = "\n".join(
            f"- **{o['title']}** — ₹{o['amount']:,.0f} due **{o['due_date']}** ({'overdue' if o['days_until_due'] < 0 else 'in ' + str(o['days_until_due']) + ' days'})"
            for o in upcoming[:5]
        )
        return (
            f"You have **₹{kpis.get('upcoming_obligations_30d', 0):,.0f}** in predicted obligations over the next 30 days "
            f"({kpis.get('upcoming_count_30d', 0)} items).\n\n{lines}\n\n"
            f"Your current liquid cash balance is **₹{kpis.get('total_cash', 0):,.0f}**, giving you a comfortable buffer of "
            f"**₹{kpis.get('total_cash', 0) - kpis.get('upcoming_obligations_30d', 0):,.0f}** after covering the next 30 days of commitments."
        )

    if any(k in msg for k in ["spend", "expense", "category", "save", "budget", "cashflow"]):
        top_cats = "\n".join(
            f"- **{c['category']}**: ₹{c['amount']:,.0f} ({c['share_pct']:.1f}%)"
            for c in categories[:5]
        ) or "- No debit categories recorded yet."
        return (
            f"Your latest month shows **₹{kpis.get('monthly_spending', 0):,.0f}** in spending against **₹{kpis.get('monthly_income', 0):,.0f}** in income "
            f"(savings rate: **{kpis.get('savings_rate_pct', 0):.1f}%**).\n\n"
            f"**Top spending categories:**\n{top_cats}\n\n"
            f"Trimming your non-essential categories by **15%** frees up roughly **₹{kpis.get('monthly_spending', 0) * 0.15:,.0f}/month** — "
            f"head to the **What-If Simulator** to model redirecting that directly toward card balances or emergency savings."
        )

    if any(k in msg for k in ["loan", "borrow", "afford", "new emi", "car", "home"]):
        dti = health.get("debt_to_income_pct", 0.0)
        inc = health.get("monthly_income_estimate", 0.0)
        safe_headroom = max(0.0, inc * 0.35 - health.get("monthly_emi_total", 0.0) - health.get("total_card_balance", 0.0) * 0.05)
        return (
            f"Your current Debt-to-Income (DTI) ratio is **{dti:.1f}%** on estimated monthly income of **₹{inc:,.0f}** "
            f"(fixed EMIs: ₹{health.get('monthly_emi_total', 0):,.0f}/mo).\n\n"
            f"To stay within the prudent **35% DTI ceiling**, your safe additional EMI headroom is roughly **₹{safe_headroom:,.0f}/month**.\n\n"
            f"Open the **What-If Simulator → New EMI** tab to stress-test exact loan amounts, interest rates, and tenures against your surplus cashflow."
        )

    # General financial brief
    return (
        f"Here is your live CreditWise snapshot:\n\n"
        f"- **Estimated Credit Health:** {score} ({health.get('score_band')})\n"
        f"- **Aggregate Utilisation:** {util:.1f}% (₹{health.get('total_card_balance', 0):,.0f} of ₹{health.get('total_credit_limit', 0):,.0f})\n"
        f"- **Liquid Cash vs. Liabilities:** ₹{kpis.get('total_cash', 0):,.0f} cash · ₹{kpis.get('total_liabilities', 0):,.0f} debt\n"
        f"- **Next 30-Day Obligations:** ₹{kpis.get('upcoming_obligations_30d', 0):,.0f} ({kpis.get('upcoming_count_30d', 0)} items)\n"
        f"- **Debt-to-Income Ratio:** {health.get('debt_to_income_pct', 0):.1f}%\n\n"
        f"Ask me specifically about **utilisation strategy**, **upcoming EMIs**, **spending cuts**, or **new loan affordability** and I'll break down the numbers for you."
    )


async def generate_coach_response(
    user_message: str,
    health: Dict[str, Any],
    overview: Dict[str, Any],
    history: List[Dict[str, str]],
    user_llm_opt_in: bool,
) -> Tuple[str, str]:
    """Return (reply_text, engine_name) where engine_name is 'llm' or 'rule_based'."""
    settings = get_settings()
    if settings.llm_enabled and user_llm_opt_in:
        context_summary = (
            f"User Financial Snapshot (read-only, currency INR):\n"
            f"- Estimated Score: {health.get('estimated_score')} ({health.get('score_band')}) [internal estimate]\n"
            f"- Credit Utilisation: {health.get('total_utilization_pct')}% "
            f"(₹{health.get('total_card_balance'):,.0f} / ₹{health.get('total_credit_limit'):,.0f})\n"
            f"- Debt-to-Income: {health.get('debt_to_income_pct')}%\n"
            f"- Monthly Income Est: ₹{health.get('monthly_income_estimate'):,.0f}, "
            f"Monthly Spend Est: ₹{health.get('monthly_spend_estimate'):,.0f}\n"
            f"- Cash Balance: ₹{health.get('total_cash_balance'):,.0f}\n"
            f"- Upcoming 30d Obligations: ₹{overview.get('kpis', {}).get('upcoming_obligations_30d', 0):,.0f}\n"
            f"- Cards: {[{c['bank_name']: c['utilization_pct']} for c in health.get('cards', [])]}"
        )
        messages = [
            {
                "role": "system",
                "content": (
                    "You are CreditWise AI Credit Coach, a calm, editorial, trustworthy personal credit assistant. "
                    "Never ask for bank passwords, PINs, or OTPs. Never suggest illegal credit manipulation. "
                    "Be concise, practical, use INR (₹), and explicitly note when referencing simulated or estimated metrics.\n\n"
                    + context_summary
                ),
            }
        ]
        for h in history[-6:]:
            messages.append({"role": h["role"], "content": h["content"]})
        messages.append({"role": "user", "content": user_message})

        try:
            async with httpx.AsyncClient(timeout=18.0) as client:
                resp = await client.post(
                    f"{settings.llm_api_base.rstrip('/')}/chat/completions",
                    headers={"Authorization": f"Bearer {settings.llm_api_key}"},
                    json={
                        "model": settings.llm_model,
                        "messages": messages,
                        "temperature": 0.4,
                        "max_tokens": 450,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    content = data["choices"][0]["message"]["content"].strip()
                    if content:
                        return content, "llm"
        except Exception:
            # Gracefully fall back to deterministic data-driven coach
            pass

    return _rule_based_reply(user_message, health, overview), "rule_based"
