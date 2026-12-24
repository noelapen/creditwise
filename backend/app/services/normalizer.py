"""Pandas-based transaction normalization and categorization across Indian banks."""

import hashlib
import re
from datetime import datetime, date
from typing import Dict, List, Optional, Tuple

import pandas as pd

SUPPORTED_BANKS = ("HDFC", "SBI", "ICICI", "Axis")

CATEGORY_RULES: List[Tuple[str, str, List[str]]] = [
    ("Income", "Salary", ["salary", "payroll", "neft-cr", "sal cr", "acme tech", "infosys", "tcs", "wipro", "stipend", "bonus"]),
    ("Income", "Refund / Interest", ["interest paid", "int.pd", "cashback", "refund", "dividend", "reversal"]),
    ("Housing", "Rent", ["rent", "nobroker", "magicbricks", "landlord", "cred rent", "house rent"]),
    ("EMI & Loans", "Loan EMI", ["emi", "home loan", "car loan", "personal loan", "bajaj finserv", "nach", "ecs/dr", "hdfc ltd loan", "sbi hl", "icici auto"]),
    ("Credit Card", "Card Repayment", ["credit card bill", "cc payment", "cred club", "bbps cc", "card payment", "autopay cc"]),
    ("Utilities", "Electricity & Gas", ["bescom", "tata power", "adani electricity", "mseb", "igl", "mgl", "electricity", "gas bill"]),
    ("Utilities", "Telecom & Internet", ["airtel", "jio", "act fibernet", "vi ", "vodafone", "broadband", "mobile recharge"]),
    ("Subscriptions", "Digital Media", ["netflix", "spotify", "amazon prime", "hotstar", "disney+", "youtube premium", "apple.com", "icloud", "chatgpt", "openai", "notion", "adobe", "google one"]),
    ("Groceries", "Supermarket & Quick Commerce", ["blinkit", "zepto", "instamart", "bigbasket", "dmart", "reliance fresh", "nature's basket", "supermarket", "grofers"]),
    ("Dining", "Restaurants & Delivery", ["swiggy", "zomato", "starbucks", "blue tokai", "third wave", "restaurant", "cafe", "dining", "dominos", "kfc"]),
    ("Transport", "Mobility & Fuel", ["uber", "ola", "rapido", "metro", "fastag", "hpcl", "bpcl", "iocl", "shell", "petrol", "fuel", "irctc", "indigo", "makemytrip"]),
    ("Healthcare", "Medical & Insurance", ["apollo", "1mg", "pharmeasy", "practo", "hospital", "clinic", "pharmacy", "hdfc ergo", "star health", "lic ", "insurance"]),
    ("Shopping", "Retail & Electronics", ["amazon", "flipkart", "myntra", "ajio", "croma", "apple store", "ikea", "zara", "uniqlo", "decathlon"]),
    ("Investments", "Mutual Funds & SIP", ["zerodha", "groww", "kuvera", "sip", "mutual fund", "ppf", "nps", "coin", "bse star", "clearfunds"]),
    ("Travel", "Flights & Hotels", ["indigo", "vistara", "air india", "airbnb", "booking.com", "hotel", "cleartrip", "yatra"]),
    ("Cash & Fees", "ATM & Charges", ["atm", "cash withdrawal", "late fee", "annual fee", "gst on", "forex markup", "interest charge", "finance charge"]),
]

MERCHANT_CLEAN_PATTERNS = [
    (r"^upi[-/\s]+", ""),
    (r"^pos[-/\s]+\d+[-/\s]*", ""),
    (r"^neft[-/\s]+(cr|dr)[-/\s]*", ""),
    (r"^imps[-/\s]+", ""),
    (r"^nach[-/\s]+(dr|cr)?[-/\s]*", ""),
    (r"^ecs[-/\s]+(dr|cr)?[-/\s]*", ""),
    (r"^ach[-/\s]+(d|c)?[-/\s]*", ""),
    (r"\b\d{6,}\b", ""),
    (r"@[\w.-]+", ""),
    (r"\s+", " "),
]

NOISE_TOKENS = {"paytm", "razorpay", "payu", "billdesk", "cc", "txn", "ref", "india", "pvt", "ltd", "bangalore", "mumbai", "delhi"}


def detect_bank_name(raw_hint: Optional[str], text_sample: str = "") -> str:
    combined = f"{raw_hint or ''} {text_sample}".lower()
    if "hdfc" in combined:
        return "HDFC"
    if "sbi" in combined or "state bank" in combined:
        return "SBI"
    if "icici" in combined:
        return "ICICI"
    if "axis" in combined:
        return "Axis"
    return raw_hint.strip() if raw_hint and raw_hint.strip() else "Other"


def clean_merchant_name(description: str) -> str:
    text = (description or "").strip()
    lower = text.lower()
    for pat, repl in MERCHANT_CLEAN_PATTERNS:
        lower = re.sub(pat, repl, lower, flags=re.IGNORECASE)
    parts = [p.strip(" -_/*#") for p in re.split(r"[-/|:]", lower) if p.strip(" -_/*#")]
    filtered = [p for p in parts if not p.isdigit() and p not in NOISE_TOKENS and len(p) > 1]
    candidate = filtered[0] if filtered else (parts[0] if parts else text[:40])
    candidate = re.sub(r"\s+", " ", candidate).strip(" -_/*#")
    return candidate.title()[:80] if candidate else "Unknown Merchant"


def categorize_transaction(description: str, direction: str) -> Tuple[str, str]:
    lower = (description or "").lower()
    if direction == "credit":
        for cat, sub, keywords in CATEGORY_RULES:
            if cat == "Income" and any(kw in lower for kw in keywords):
                return cat, sub
        if any(kw in lower for kw in ["refund", "reversal", "cashback"]):
            return "Income", "Refund / Interest"
        return "Income", "Transfer / Other Credit"

    for cat, sub, keywords in CATEGORY_RULES:
        if cat == "Income":
            continue
        if any(kw in lower for kw in keywords):
            return cat, sub
    return "Miscellaneous", "General Spend"


def compute_txn_hash(account_id: str, txn_date: date, amount: float, direction: str, description: str) -> str:
    norm = f"{account_id}|{txn_date.isoformat()}|{amount:.2f}|{direction}|{re.sub(r'\\s+', ' ', description.strip().lower())}"
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def parse_flexible_date(val) -> Optional[date]:
    if isinstance(val, date) and not isinstance(val, datetime):
        return val
    if isinstance(val, datetime):
        return val.date()
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    s = str(val).strip()
    if not s or s.lower() in {"nan", "nat", "none"}:
        return None
    formats = [
        "%Y-%m-%d",
        "%d/%m/%Y",
        "%d-%m-%Y",
        "%d/%m/%y",
        "%d-%m-%y",
        "%d %b %Y",
        "%d %b %y",
        "%d-%b-%Y",
        "%d-%b-%y",
        "%m/%d/%Y",
        "%Y/%m/%d",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    parsed = pd.to_datetime(s, dayfirst=True, errors="coerce")
    if pd.isna(parsed):
        return None
    return parsed.date()


def clean_amount(val) -> Optional[float]:
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    s = str(val).strip()
    if not s or s.lower() in {"nan", "none", "-", "--"}:
        return None
    s = s.replace("₹", "").replace("INR", "").replace("Rs.", "").replace("Rs", "").replace(",", "").strip()
    if s.startswith("(") and s.endswith(")"):
        s = "-" + s[1:-1]
    s = re.sub(r"\s*(cr|dr)\.?$", "", s, flags=re.IGNORECASE)
    try:
        return float(s)
    except ValueError:
        return None


def _pick_column(cols_map: Dict[str, str], candidates: List[str]) -> Optional[str]:
    for cand in candidates:
        if cand in cols_map:
            return cols_map[cand]
    for cand in candidates:
        for key, orig in cols_map.items():
            if cand in key:
                return orig
    return None


def normalize_dataframe(df: pd.DataFrame, bank_name: str = "Other", account_id: str = "") -> List[Dict]:
    """Normalize heterogeneous bank statement DataFrames (HDFC, SBI, ICICI, Axis, generic) into canonical rows."""
    if df is None or df.empty:
        return []

    df = df.copy()
    df.columns = [str(c).strip() for c in df.columns]
    cols_map = {re.sub(r"[^a-z0-9]+", " ", c.lower()).strip(): c for c in df.columns}

    date_col = _pick_column(cols_map, ["txn date", "transaction date", "value date", "date", "posting date"])
    desc_col = _pick_column(cols_map, ["narration", "description", "particulars", "transaction remarks", "remarks", "details", "merchant"])
    debit_col = _pick_column(cols_map, ["withdrawal amt", "withdrawal amount", "withdrawal", "debit amt", "debit amount", "debit", "dr"])
    credit_col = _pick_column(cols_map, ["deposit amt", "deposit amount", "deposit", "credit amt", "credit amount", "credit", "cr"])
    amount_col = _pick_column(cols_map, ["amount", "txn amount", "transaction amount", "value"])
    type_col = _pick_column(cols_map, ["type", "direction", "dr cr", "cr dr", "d c"])
    cat_col = _pick_column(cols_map, ["category"])

    if not date_col or not desc_col:
        raise ValueError(
            "Statement must contain recognizable Date and Description/Narration columns. "
            f"Found columns: {', '.join(df.columns[:10])}"
        )

    normalized: List[Dict] = []
    for _, row in df.iterrows():
        txn_date = parse_flexible_date(row.get(date_col))
        desc = str(row.get(desc_col) or "").strip()
        if not txn_date or not desc or desc.lower() == "nan":
            continue

        amount = None
        direction = "debit"

        if debit_col or credit_col:
            d_val = clean_amount(row.get(debit_col)) if debit_col else None
            c_val = clean_amount(row.get(credit_col)) if credit_col else None
            if d_val and d_val != 0:
                amount = abs(d_val)
                direction = "debit"
            elif c_val and c_val != 0:
                amount = abs(c_val)
                direction = "credit"
        elif amount_col:
            raw_amt = row.get(amount_col)
            amt_val = clean_amount(raw_amt)
            if amt_val is not None and amt_val != 0:
                raw_str = str(raw_amt).lower()
                type_str = str(row.get(type_col) or "").lower() if type_col else ""
                if amt_val > 0 and ("cr" in raw_str or "credit" in type_str or type_str in {"c", "cr"}):
                    direction = "credit"
                elif "dr" in raw_str or "debit" in type_str or type_str in {"d", "dr"}:
                    direction = "debit"
                elif amt_val < 0:
                    direction = "debit"
                else:
                    direction = "credit" if any(k in desc.lower() for k in ["salary", "cr ", "refund", "interest", "deposit", "cashback"]) else "debit"
                amount = abs(amt_val)

        if amount is None or amount <= 0:
            continue

        merchant = clean_merchant_name(desc)
        existing_cat = str(row.get(cat_col)).strip() if cat_col and pd.notna(row.get(cat_col)) else ""
        if existing_cat and existing_cat.lower() not in {"nan", "none", ""}:
            category, subcategory = existing_cat.title(), "Imported"
        else:
            category, subcategory = categorize_transaction(desc, direction)

        raw_hash = compute_txn_hash(account_id or bank_name, txn_date, amount, direction, desc)
        normalized.append({
            "txn_date": txn_date,
            "description": desc[:500],
            "normalized_merchant": merchant,
            "amount": round(float(amount), 2),
            "direction": direction,
            "category": category,
            "subcategory": subcategory,
            "bank_name": bank_name,
            "raw_hash": raw_hash,
        })

    return normalized
