"""CSV and PDF bank statement parsers using Pandas and pypdf."""

import io
import re
from typing import Dict, List

import pandas as pd
from pypdf import PdfReader

from app.services.normalizer import (
    categorize_transaction,
    clean_amount,
    clean_merchant_name,
    compute_txn_hash,
    detect_bank_name,
    normalize_dataframe,
    parse_flexible_date,
)

HEADER_KEYWORDS = {"date", "narration", "description", "particulars", "withdrawal", "deposit", "amount", "debit", "credit"}


def _detect_header_row(raw_bytes: bytes) -> int:
    """Banks like HDFC/SBI often include account metadata rows above the CSV header."""
    try:
        text = raw_bytes.decode("utf-8", errors="replace")
    except Exception:
        return 0
    lines = text.splitlines()[:25]
    best_idx = 0
    best_score = 0
    for idx, line in enumerate(lines):
        low = line.lower()
        score = sum(1 for kw in HEADER_KEYWORDS if kw in low)
        if score > best_score:
            best_score = score
            best_idx = idx
    return best_idx if best_score >= 2 else 0


def parse_csv_statement(content: bytes, bank_hint: str = "Other", account_id: str = "") -> Dict:
    header_idx = _detect_header_row(content)
    df = pd.read_csv(io.BytesIO(content), skiprows=header_idx, dtype=str, keep_default_na=False)
    df = df.dropna(how="all")
    sample_text = content[:1500].decode("utf-8", errors="replace")
    detected_bank = detect_bank_name(bank_hint if bank_hint != "Auto" else "", sample_text)
    rows = normalize_dataframe(df, bank_name=detected_bank, account_id=account_id)
    return {
        "bank_name": detected_bank,
        "format": "csv",
        "rows_found": len(rows),
        "transactions": rows,
    }


LINE_PATTERN = re.compile(
    r"^(?P<date>\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[A-Za-z]{3}\s+\d{2,4})\s+"
    r"(?P<desc>.+?)\s+"
    r"(?P<amt>₹?\s?[\d,]+\.\d{2})\s*(?P<flag>CR|DR|Cr|Dr|cr|dr)?(?:\s+[\d,]+\.\d{2})?\s*$"
)


def parse_pdf_statement(content: bytes, bank_hint: str = "Other", account_id: str = "") -> Dict:
    reader = PdfReader(io.BytesIO(content))
    full_text_parts = []
    for page in reader.pages:
        page_text = page.extract_text() or ""
        full_text_parts.append(page_text)
    full_text = "\n".join(full_text_parts)
    detected_bank = detect_bank_name(bank_hint if bank_hint != "Auto" else "", full_text[:2000])

    transactions: List[Dict] = []
    for line in full_text.splitlines():
        cleaned = re.sub(r"\s+", " ", line).strip()
        if len(cleaned) < 12:
            continue
        match = LINE_PATTERN.match(cleaned)
        if not match:
            continue
        txn_date = parse_flexible_date(match.group("date"))
        desc = match.group("desc").strip()
        amt = clean_amount(match.group("amt"))
        if not txn_date or not amt or amt <= 0:
            continue
        flag = (match.group("flag") or "").lower()
        if flag == "cr":
            direction = "credit"
        elif flag == "dr":
            direction = "debit"
        else:
            direction = "credit" if any(k in desc.lower() for k in ["salary", "refund", "cashback", "interest", "deposit", "cr "]) else "debit"

        merchant = clean_merchant_name(desc)
        category, subcategory = categorize_transaction(desc, direction)
        transactions.append({
            "txn_date": txn_date,
            "description": desc[:500],
            "normalized_merchant": merchant,
            "amount": round(float(amt), 2),
            "direction": direction,
            "category": category,
            "subcategory": subcategory,
            "bank_name": detected_bank,
            "raw_hash": compute_txn_hash(account_id or detected_bank, txn_date, amt, direction, desc),
        })

    if not transactions:
        raise ValueError(
            "No transaction lines could be extracted from this PDF. "
            "Ensure it is a text-based (non-scanned) bank statement PDF, or upload a CSV export."
        )

    return {
        "bank_name": detected_bank,
        "format": "pdf",
        "rows_found": len(transactions),
        "transactions": transactions,
    }
