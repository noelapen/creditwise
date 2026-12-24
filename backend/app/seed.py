"""Realistic simulated banking dataset across HDFC, SBI, ICICI, and Axis.

Every seeded account, transaction, and obligation is explicitly flagged with
`is_simulated=True` and `source='simulated'` so the UI always labels demo data clearly.
"""

import random
from datetime import date, datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy.orm import Session

from app.models import AuditLog, BankAccount, ConsentRecord, Obligation, Transaction, User
from app.security import encrypt_value, hash_password, mask_account_number
from app.services.intelligence import run_pattern_detection
from app.services.normalizer import compute_txn_hash


SAMPLE_ACCOUNTS = [
    {
        "bank_name": "HDFC",
        "account_type": "savings",
        "account_label": "Salary Savings Account",
        "account_mask": mask_account_number("50100428194821"),
        "balance": 214650.0,
        "source": "simulated",
    },
    {
        "bank_name": "HDFC",
        "account_type": "credit_card",
        "account_label": "Regalia Gold Card",
        "account_mask": mask_account_number("4375510098427712"),
        "balance": 86400.0,
        "credit_limit": 200000.0,
        "interest_rate_apr": 40.8,
        "billing_day": 18,
        "due_day": 7,
        "minimum_due": 4320.0,
        "source": "simulated",
    },
    {
        "bank_name": "SBI",
        "account_type": "savings",
        "account_label": "Everyday Reserve Savings",
        "account_mask": mask_account_number("30981244006119"),
        "balance": 148200.0,
        "source": "simulated",
    },
    {
        "bank_name": "SBI",
        "account_type": "loan",
        "account_label": "Home Loan — Whitefield",
        "account_mask": mask_account_number("39011200450908"),
        "balance": 3420000.0,
        "interest_rate_apr": 8.65,
        "emi_amount": 31800.0,
        "due_day": 5,
        "tenure_remaining_months": 168,
        "source": "simulated",
    },
    {
        "bank_name": "ICICI",
        "account_type": "credit_card",
        "account_label": "Amazon Pay Credit Card",
        "account_mask": mask_account_number("5241890033183304"),
        "balance": 28900.0,
        "credit_limit": 150000.0,
        "interest_rate_apr": 42.0,
        "billing_day": 12,
        "due_day": 2,
        "minimum_due": 1445.0,
        "source": "simulated",
    },
    {
        "bank_name": "ICICI",
        "account_type": "loan",
        "account_label": "Auto Loan — Hybrid SUV",
        "account_mask": mask_account_number("LA9912048821"),
        "balance": 468000.0,
        "interest_rate_apr": 9.25,
        "emi_amount": 14200.0,
        "due_day": 10,
        "tenure_remaining_months": 38,
        "source": "simulated",
    },
    {
        "bank_name": "Axis",
        "account_type": "credit_card",
        "account_label": "Atlas Travel Card",
        "account_mask": mask_account_number("4514570088126091"),
        "balance": 19500.0,
        "credit_limit": 100000.0,
        "interest_rate_apr": 41.4,
        "billing_day": 24,
        "due_day": 14,
        "minimum_due": 975.0,
        "source": "simulated",
    },
]


def _clamp_day(year: int, month: int, day: int) -> date:
    if month == 2:
        max_d = 29 if (year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)) else 28
    elif month in {4, 6, 9, 11}:
        max_d = 30
    else:
        max_d = 31
    return date(year, month, min(day, max_d))


def seed_simulated_data(db: Session, user: User, bank_filter: Optional[str] = None, source: str = "simulated") -> dict:
    """Seed realistic accounts, 6 months of transactions, and upcoming obligations."""
    rng = random.Random(42 if not bank_filter else hash(bank_filter) % 10000)
    today = date.today()

    # Check or create consent record
    institution = bank_filter or "ALL"
    consent = ConsentRecord(
        user_id=user.id,
        scope="simulated_demo" if source == "simulated" else "account_aggregator",
        institution=institution,
        purpose="Demonstration dataset across HDFC, SBI, ICICI, and Axis for credit habit analysis.",
        status="active",
        consent_handle_encrypted=encrypt_value(f"cw-demo-{user.id[:8]}-{institution.lower()}"),
        data_retention_days=180,
        expires_at=datetime.now(timezone.utc) + timedelta(days=180),
    )
    db.add(consent)
    db.flush()

    specs = [s for s in SAMPLE_ACCOUNTS if not bank_filter or s["bank_name"] == bank_filter]
    existing_labels = {
        (a.bank_name, a.account_label)
        for a in db.query(BankAccount).filter(BankAccount.user_id == user.id, BankAccount.status == "active").all()
    }

    created_accounts: List[BankAccount] = []
    acc_by_key = {}
    for spec in specs:
        key = (spec["bank_name"], spec["account_label"])
        if key in existing_labels:
            existing = db.query(BankAccount).filter(
                BankAccount.user_id == user.id,
                BankAccount.bank_name == spec["bank_name"],
                BankAccount.account_label == spec["account_label"],
            ).first()
            if existing:
                acc_by_key[key] = existing
            continue
        acc = BankAccount(
            user_id=user.id,
            bank_name=spec["bank_name"],
            account_type=spec["account_type"],
            account_label=spec["account_label"],
            account_mask=spec["account_mask"],
            encrypted_ref=encrypt_value(f"ref::{spec['bank_name']}::{spec['account_mask']}"),
            balance=spec["balance"],
            credit_limit=spec.get("credit_limit"),
            interest_rate_apr=spec.get("interest_rate_apr"),
            billing_day=spec.get("billing_day"),
            due_day=spec.get("due_day"),
            minimum_due=spec.get("minimum_due"),
            emi_amount=spec.get("emi_amount"),
            tenure_remaining_months=spec.get("tenure_remaining_months"),
            source=source,
            consent_id=consent.id,
            is_simulated=True,
            status="active",
        )
        db.add(acc)
        db.flush()
        created_accounts.append(acc)
        acc_by_key[key] = acc

    def pick_acc(bank: str, acc_type: str) -> Optional[BankAccount]:
        for (b, _), a in acc_by_key.items():
            if b == bank and a.account_type == acc_type:
                return a
        return next(iter(acc_by_key.values()), None)

    txns_added = 0
    existing_hashes = {
        r[0]
        for r in db.query(Transaction.raw_hash).filter(Transaction.user_id == user.id, Transaction.raw_hash.isnot(None)).all()
    }

    def add_txn(acc: Optional[BankAccount], tdate: date, desc: str, merchant: str, amt: float, direction: str, cat: str, sub: str, recurring: bool = False):
        nonlocal txns_added
        if not acc or tdate > today:
            return
        h = compute_txn_hash(acc.id, tdate, amt, direction, desc)
        if h in existing_hashes:
            return
        existing_hashes.add(h)
        db.add(Transaction(
            user_id=user.id,
            account_id=acc.id,
            txn_date=tdate,
            description=desc,
            normalized_merchant=merchant,
            amount=round(float(amt), 2),
            direction=direction,
            category=cat,
            subcategory=sub,
            bank_name=acc.bank_name,
            source=source,
            is_simulated=True,
            is_recurring=recurring,
            raw_hash=h,
        ))
        txns_added += 1

    # Generate 6 months of structured + everyday realistic transactions
    for m_offset in range(5, -1, -1):
        y = today.year
        m = today.month - m_offset
        while m <= 0:
            m += 12
            y -= 1

        # HDFC Salary & core obligations
        hdfc_sav = pick_acc("HDFC", "savings")
        hdfc_cc = pick_acc("HDFC", "credit_card")
        sbi_sav = pick_acc("SBI", "savings")
        icici_cc = pick_acc("ICICI", "credit_card")
        axis_cc = pick_acc("Axis", "credit_card")

        if hdfc_sav:
            add_txn(hdfc_sav, _clamp_day(y, m, 1), "NEFT CR-VERTEX SYSTEMS INDIA PVT LTD-SALARY", "Vertex Systems", 168000.0 if m_offset < 3 else 160000.0, "credit", "Income", "Salary", True)
            add_txn(hdfc_sav, _clamp_day(y, m, 3), "UPI/NOBROKER RENT/MONTHLY LEASE", "NoBroker Rent", 34000.0, "debit", "Housing", "Rent", True)
            add_txn(hdfc_sav, _clamp_day(y, m, 5), "NACH DR-SBI HOME LOAN EMI", "SBI Home Loan", 31800.0, "debit", "EMI & Loans", "Loan EMI", True)
            add_txn(hdfc_sav, _clamp_day(y, m, 10), "NACH DR-ICICI AUTO LOAN EMI", "ICICI Auto Loan", 14200.0, "debit", "EMI & Loans", "Loan EMI", True)
            add_txn(hdfc_sav, _clamp_day(y, m, 12), "ACH D-ZERODHA BROKING SIP", "Zerodha SIP", 18000.0, "debit", "Investments", "Mutual Funds & SIP", True)
            add_txn(hdfc_sav, _clamp_day(y, m, 15), "BBPS-BESCOM ELECTRICITY BILL", "BESCOM", 2450.0 + rng.randint(-380, 720), "debit", "Utilities", "Electricity & Gas", True)
            add_txn(hdfc_sav, _clamp_day(y, m, 17), "UPI/AIRTEL FIBER BROADBAND", "Airtel Fiber", 1179.0, "debit", "Utilities", "Telecom & Internet", True)
            add_txn(hdfc_sav, _clamp_day(y, m, 7), "AUTOPAY CC-HDFC REGALIA GOLD BILL", "HDFC Card Payment", 24500.0 + rng.randint(-2500, 4200), "debit", "Credit Card", "Card Repayment", True)

        if sbi_sav:
            add_txn(sbi_sav, _clamp_day(y, m, 2), "IMPS CR-CONSULTING RETAINER FEE", "Consulting Retainer", 18500.0 + (4000.0 if m_offset % 2 == 0 else 0.0), "credit", "Income", "Transfer / Other Credit", True)
            add_txn(sbi_sav, _clamp_day(y, m, 19), "UPI/JIO POSTPAID MOBILE", "Jio Postpaid", 706.0, "debit", "Utilities", "Telecom & Internet", True)
            add_txn(sbi_sav, _clamp_day(y, m, 21), "UPI/APOLLO PHARMACY WELLNESS", "Apollo Pharmacy", 1240.0 + rng.randint(-300, 900), "debit", "Healthcare", "Medical & Insurance", False)
            if m_offset == 3:
                add_txn(sbi_sav, _clamp_day(y, m, 28), "INT.PD SAVINGS ACCOUNT", "SBI Interest", 1420.0, "credit", "Income", "Refund / Interest", False)

        if hdfc_cc:
            add_txn(hdfc_cc, _clamp_day(y, m, 6), "POS/NETFLIX.COM ENTERTAINMENT", "Netflix", 649.0, "debit", "Subscriptions", "Digital Media", True)
            add_txn(hdfc_cc, _clamp_day(y, m, 11), "POS/SPOTIFY INDIA PREMIUM", "Spotify", 179.0, "debit", "Subscriptions", "Digital Media", True)
            add_txn(hdfc_cc, _clamp_day(y, m, 14), "POS/APPLE.COM BILLING ICLOUD+", "Apple iCloud+", 219.0, "debit", "Subscriptions", "Digital Media", True)
            add_txn(hdfc_cc, _clamp_day(y, m, 20), "POS/OPENAI CHATGPT PLUS", "OpenAI ChatGPT", 1950.0, "debit", "Subscriptions", "Digital Media", True)
            for _ in range(3):
                d = rng.randint(2, 26)
                add_txn(hdfc_cc, _clamp_day(y, m, d), f"POS/BLUE TOKAI COFFEE ROASTERS", "Blue Tokai", 520.0 + rng.randint(80, 680), "debit", "Dining", "Restaurants & Delivery", False)
            for _ in range(2):
                d = rng.randint(4, 25)
                add_txn(hdfc_cc, _clamp_day(y, m, d), "POS/SHELL PETROL STATION", "Shell Fuel", 2600.0 + rng.randint(200, 950), "debit", "Transport", "Mobility & Fuel", False)
            if m_offset == 1:
                # Intentional high-spend outlier for IsolationForest anomaly detection
                add_txn(hdfc_cc, _clamp_day(y, m, 22), "POS/CROMA ELECTRONICS STORE", "Croma Electronics", 38900.0, "debit", "Shopping", "Retail & Electronics", False)
            if m_offset == 2:
                add_txn(hdfc_cc, _clamp_day(y, m, 26), "POS/FINANCE CHARGE LATE FEE REVERSAL PENDING", "HDFC Late Fee", 1250.0, "debit", "Cash & Fees", "ATM & Charges", False)

        if icici_cc:
            for _ in range(4):
                d = rng.randint(1, 27)
                add_txn(icici_cc, _clamp_day(y, m, d), "POS/BLINKIT QUICK COMMERCE", "Blinkit", 890.0 + rng.randint(120, 1400), "debit", "Groceries", "Supermarket & Quick Commerce", False)
            for _ in range(3):
                d = rng.randint(3, 27)
                add_txn(icici_cc, _clamp_day(y, m, d), "POS/SWIGGY FOOD DELIVERY", "Swiggy", 620.0 + rng.randint(90, 900), "debit", "Dining", "Restaurants & Delivery", False)
            add_txn(icici_cc, _clamp_day(y, m, 16), "POS/AMAZON INDIA MARKETPLACE", "Amazon India", 3400.0 + rng.randint(300, 5200), "debit", "Shopping", "Retail & Electronics", False)
            if m_offset == 0:
                add_txn(icici_cc, _clamp_day(y, m, max(1, today.day - 2)), "POS/AMAZON INDIA CASHBACK CREDIT", "Amazon Cashback", 1450.0, "credit", "Income", "Refund / Interest", False)

        if axis_cc:
            add_txn(axis_cc, _clamp_day(y, m, 9), "POS/UBER INDIA RIDES", "Uber", 460.0 + rng.randint(120, 680), "debit", "Transport", "Mobility & Fuel", False)
            add_txn(axis_cc, _clamp_day(y, m, 23), "POS/ZOMATO DINING OUT", "Zomato", 1850.0 + rng.randint(200, 1900), "debit", "Dining", "Restaurants & Delivery", False)
            if m_offset in {0, 3}:
                add_txn(axis_cc, _clamp_day(y, m, 13 if m_offset > 0 else max(1, today.day - 4)), "POS/INDIGO AIRLINES BOOKING", "IndiGo Airlines", 9400.0 + rng.randint(600, 4800), "debit", "Travel", "Flights & Hotels", False)

    db.commit()

    # Seed crisp credit card bill & EMI obligations anchored to upcoming dates
    def next_due(day_of_month: int) -> date:
        candidate = _clamp_day(today.year, today.month, day_of_month)
        if candidate < today:
            ny = today.year + (1 if today.month == 12 else 0)
            nm = 1 if today.month == 12 else today.month + 1
            candidate = _clamp_day(ny, nm, day_of_month)
        return candidate

    existing_titles = {o.title for o in db.query(Obligation).filter(Obligation.user_id == user.id).all()}
    card_obligations = []
    for acc in created_accounts:
        if acc.account_type == "credit_card" and acc.due_day:
            card_obligations.append({
                "account_id": acc.id,
                "title": f"{acc.bank_name} {acc.account_label} Bill",
                "merchant": f"{acc.bank_name} Credit Card",
                "obligation_type": "credit_card_bill",
                "amount": float(acc.balance),
                "due_date": next_due(acc.due_day),
                "bank_name": acc.bank_name,
                "auto_debit": acc.bank_name == "HDFC",
            })
        elif acc.account_type == "loan" and acc.due_day and acc.emi_amount:
            card_obligations.append({
                "account_id": acc.id,
                "title": f"{acc.bank_name} {acc.account_label} EMI",
                "merchant": f"{acc.bank_name} Loan",
                "obligation_type": "emi",
                "amount": float(acc.emi_amount),
                "due_date": next_due(acc.due_day),
                "bank_name": acc.bank_name,
                "auto_debit": True,
            })

    for co in card_obligations:
        if co["title"] in existing_titles:
            continue
        days_left = (co["due_date"] - today).days
        status = "due_soon" if days_left <= user.alert_days_before_due else "upcoming"
        db.add(Obligation(
            user_id=user.id,
            account_id=co["account_id"],
            title=co["title"],
            merchant=co["merchant"],
            obligation_type=co["obligation_type"],
            amount=co["amount"],
            due_date=co["due_date"],
            frequency="monthly",
            status=status,
            confidence_score=0.98,
            source="predicted",
            bank_name=co["bank_name"],
            is_simulated=True,
            auto_debit=co["auto_debit"],
        ))

    db.add(AuditLog(
        user_id=user.id,
        action="simulated_data_linked",
        resource="bank_accounts",
        detail=f"Linked {len(created_accounts)} simulated accounts ({institution}) and {txns_added} transactions.",
    ))
    db.commit()

    # Run real ML pattern detection across seeded transactions
    ml_summary = run_pattern_detection(db, user)
    return {
        "accounts_created": len(created_accounts),
        "transactions_created": txns_added,
        "ml_summary": ml_summary,
        "consent_id": consent.id,
    }


def get_or_create_demo_user(db: Session) -> User:
    demo_email = "demo@creditwise.app"
    user = db.query(User).filter(User.email == demo_email).first()
    if not user:
        user = User(
            email=demo_email,
            full_name="Aarav Mehta",
            password_hash=hash_password("CreditWiseDemo#2026"),
            currency="INR",
            is_demo=True,
            alert_utilization_threshold=30.0,
            alert_days_before_due=5,
            enable_browser_alerts=True,
            enable_ai_coach=True,
            llm_opt_in=False,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        seed_simulated_data(db, user)
    else:
        count = db.query(BankAccount).filter(BankAccount.user_id == user.id, BankAccount.status == "active").count()
        if count == 0:
            seed_simulated_data(db, user)
    return user
