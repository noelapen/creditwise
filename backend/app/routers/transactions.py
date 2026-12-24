"""Transactions search, filters, inline recategorization, CSV/PDF upload, and CSV export."""

import csv
import io
import math
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, BankAccount, ConsentRecord, Transaction, User
from app.schemas import PaginatedTransactions, TransactionOut, TransactionUpdateRequest
from app.security import encrypt_value, get_current_user, mask_account_number
from app.services.intelligence import run_pattern_detection
from app.services.parser import parse_csv_statement, parse_pdf_statement

router = APIRouter(prefix="/api/transactions", tags=["transactions"])


@router.get("", response_model=PaginatedTransactions)
def list_transactions(
    search: Optional[str] = Query(default=None),
    bank: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    direction: Optional[str] = Query(default=None),
    recurring_only: bool = Query(default=False),
    anomalies_only: bool = Query(default=False),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    sort: str = Query(default="date_desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=5, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Transaction).filter(Transaction.user_id == current_user.id)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Transaction.description.ilike(pattern),
                Transaction.normalized_merchant.ilike(pattern),
                Transaction.category.ilike(pattern),
                Transaction.bank_name.ilike(pattern),
            )
        )
    if bank and bank != "ALL":
        q = q.filter(Transaction.bank_name == bank)
    if category and category != "ALL":
        q = q.filter(Transaction.category == category)
    if direction in {"debit", "credit"}:
        q = q.filter(Transaction.direction == direction)
    if recurring_only:
        q = q.filter(Transaction.is_recurring.is_(True))
    if anomalies_only:
        q = q.filter(Transaction.anomaly_score >= 0.72)
    if date_from:
        q = q.filter(Transaction.txn_date >= date_from)
    if date_to:
        q = q.filter(Transaction.txn_date <= date_to)

    all_matching = q.all()
    total = len(all_matching)
    total_debits = sum(float(t.amount) for t in all_matching if t.direction == "debit")
    total_credits = sum(float(t.amount) for t in all_matching if t.direction == "credit")

    if sort == "date_asc":
        q = q.order_by(Transaction.txn_date.asc(), Transaction.id.asc())
    elif sort == "amount_desc":
        q = q.order_by(Transaction.amount.desc())
    elif sort == "amount_asc":
        q = q.order_by(Transaction.amount.asc())
    else:
        q = q.order_by(Transaction.txn_date.desc(), Transaction.id.desc())

    offset = (page - 1) * page_size
    rows = q.offset(offset).limit(page_size).all()
    total_pages = max(1, math.ceil(total / page_size))

    # Available filter facets
    all_user_txns = db.query(Transaction.bank_name, Transaction.category).filter(Transaction.user_id == current_user.id).distinct().all()
    banks_facet = sorted({r[0] for r in all_user_txns if r[0]})
    categories_facet = sorted({r[1] for r in all_user_txns if r[1]})

    return PaginatedTransactions(
        items=[TransactionOut.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary={
            "total_debits": round(total_debits, 2),
            "total_credits": round(total_credits, 2),
            "net_flow": round(total_credits - total_debits, 2),
            "banks": banks_facet,
            "categories": categories_facet,
        },
    )


@router.patch("/{txn_id}", response_model=TransactionOut)
def update_transaction(
    txn_id: str,
    payload: TransactionUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    txn = db.query(Transaction).filter(
        Transaction.id == txn_id,
        Transaction.user_id == current_user.id,
    ).first()
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found.")
    if payload.category is not None:
        txn.category = payload.category.strip()
    if payload.subcategory is not None:
        txn.subcategory = payload.subcategory.strip()
    if payload.notes is not None:
        txn.notes = payload.notes.strip()
    if payload.is_recurring is not None:
        txn.is_recurring = payload.is_recurring
    db.commit()
    db.refresh(txn)
    return TransactionOut.model_validate(txn)


@router.post("/upload")
async def upload_statement(
    file: UploadFile = File(...),
    bank_name: str = Form("Auto"),
    account_type: str = Form("savings"),
    account_label: str = Form("Uploaded Statement"),
    explicit_consent: bool = Form(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not explicit_consent:
        raise HTTPException(
            status_code=400,
            detail="Please confirm explicit read-only upload consent before importing a statement.",
        )
    filename = (file.filename or "").lower()
    if not (filename.endswith(".csv") or filename.endswith(".pdf")):
        raise HTTPException(status_code=400, detail="Only .csv and text-based .pdf bank statements are supported.")

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Statement file exceeds 10 MB limit.")

    try:
        if filename.endswith(".csv"):
            parsed = parse_csv_statement(content, bank_hint=bank_name)
        else:
            parsed = parse_pdf_statement(content, bank_hint=bank_name)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Could not parse statement: {exc}")

    detected_bank = parsed["bank_name"]
    rows = parsed["transactions"]
    if not rows:
        raise HTTPException(status_code=422, detail="No valid transactions found in the uploaded statement.")

    consent = ConsentRecord(
        user_id=current_user.id,
        scope="statement_upload",
        institution=detected_bank,
        purpose=f"One-time parsing of uploaded {parsed['format'].upper()} statement ({file.filename}). Original file is discarded immediately after normalization.",
        status="active",
        consent_handle_encrypted=encrypt_value(f"upload::{file.filename}"),
        data_retention_days=180,
        expires_at=datetime.now(timezone.utc) + timedelta(days=180),
    )
    db.add(consent)
    db.flush()

    # Reuse matching uploaded account or create a new one
    account = (
        db.query(BankAccount)
        .filter(
            BankAccount.user_id == current_user.id,
            BankAccount.bank_name == detected_bank,
            BankAccount.account_label == account_label,
            BankAccount.source == "statement_upload",
            BankAccount.status == "active",
        )
        .first()
    )
    if not account:
        net_bal = sum(r["amount"] if r["direction"] == "credit" else -r["amount"] for r in rows)
        account = BankAccount(
            user_id=current_user.id,
            bank_name=detected_bank,
            account_type=account_type if account_type in {"savings", "credit_card", "loan"} else "savings",
            account_label=account_label.strip() or f"{detected_bank} Statement",
            account_mask=mask_account_number(file.filename or "0000"),
            balance=round(max(0.0, net_bal) if account_type == "savings" else abs(net_bal), 2),
            credit_limit=150000.0 if account_type == "credit_card" else None,
            source="statement_upload",
            consent_id=consent.id,
            is_simulated=False,
            status="active",
        )
        db.add(account)
        db.flush()

    existing_hashes = {
        r[0]
        for r in db.query(Transaction.raw_hash).filter(Transaction.user_id == current_user.id, Transaction.raw_hash.isnot(None)).all()
    }
    inserted = 0
    skipped = 0
    for r in rows:
        if r["raw_hash"] in existing_hashes:
            skipped += 1
            continue
        existing_hashes.add(r["raw_hash"])
        db.add(Transaction(
            user_id=current_user.id,
            account_id=account.id,
            txn_date=r["txn_date"],
            description=r["description"],
            normalized_merchant=r["normalized_merchant"],
            amount=r["amount"],
            direction=r["direction"],
            category=r["category"],
            subcategory=r["subcategory"],
            bank_name=detected_bank,
            source="statement_upload",
            is_simulated=False,
            raw_hash=r["raw_hash"],
        ))
        inserted += 1

    db.add(AuditLog(
        user_id=current_user.id,
        action="statement_uploaded",
        resource=detected_bank,
        detail=f"Imported {inserted} normalized transactions ({skipped} duplicates skipped) from {parsed['format'].upper()}. File not retained.",
    ))
    db.commit()

    ml_summary = run_pattern_detection(db, current_user)
    return {
        "bank_name": detected_bank,
        "format": parsed["format"],
        "account_id": account.id,
        "rows_found": len(rows),
        "inserted": inserted,
        "duplicates_skipped": skipped,
        "ml_summary": ml_summary,
    }


@router.get("/export")
def export_transactions_csv(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Transaction)
        .filter(Transaction.user_id == current_user.id)
        .order_by(Transaction.txn_date.desc())
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Date", "Bank", "Merchant", "Description", "Category", "Subcategory", "Direction", "Amount (INR)", "Recurring", "Source", "Simulated"])
    for r in rows:
        writer.writerow([
            r.txn_date.isoformat(),
            r.bank_name,
            r.normalized_merchant,
            r.description,
            r.category,
            r.subcategory,
            r.direction,
            f"{r.amount:.2f}",
            "Yes" if r.is_recurring else "No",
            r.source,
            "Yes" if r.is_simulated else "No",
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=creditwise-transactions.csv"},
    )
