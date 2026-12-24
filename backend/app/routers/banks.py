"""Connected banks, Account Aggregator consent lifecycle, and simulated linking."""

from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, BankAccount, ConsentRecord, Transaction, User
from app.schemas import (
    AAConsentCompleteRequest,
    AAConsentInitiateRequest,
    BankAccountOut,
    SimulatedLinkRequest,
)
from app.security import get_current_user
from app.seed import seed_simulated_data
from app.services.aggregator import create_aa_consent_handle

router = APIRouter(prefix="/api/banks", tags=["banks"])


@router.get("", response_model=List[BankAccountOut])
def list_accounts(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    accounts = (
        db.query(BankAccount)
        .filter(BankAccount.user_id == current_user.id, BankAccount.status == "active")
        .order_by(BankAccount.bank_name.asc(), BankAccount.account_type.asc())
        .all()
    )
    txn_counts = dict(
        db.query(Transaction.account_id, func.count(Transaction.id))
        .filter(Transaction.user_id == current_user.id)
        .group_by(Transaction.account_id)
        .all()
    )
    results = []
    for a in accounts:
        lim = float(a.credit_limit) if a.credit_limit else None
        bal = float(a.balance)
        avail = max(lim - bal, 0.0) if lim is not None else None
        util = round((bal / lim) * 100.0, 1) if lim and lim > 0 else None
        results.append(BankAccountOut(
            id=a.id,
            bank_name=a.bank_name,
            account_type=a.account_type,
            account_label=a.account_label,
            account_mask=a.account_mask,
            balance=round(bal, 2),
            credit_limit=round(lim, 2) if lim is not None else None,
            available_limit=round(avail, 2) if avail is not None else None,
            utilization_pct=util,
            interest_rate_apr=a.interest_rate_apr,
            billing_day=a.billing_day,
            due_day=a.due_day,
            minimum_due=a.minimum_due,
            emi_amount=a.emi_amount,
            tenure_remaining_months=a.tenure_remaining_months,
            source=a.source,
            consent_id=a.consent_id,
            is_simulated=a.is_simulated,
            status=a.status,
            last_synced_at=a.last_synced_at,
            transaction_count=int(txn_counts.get(a.id, 0)),
        ))
    return results


@router.post("/aa/initiate")
def initiate_aa_consent(
    payload: AAConsentInitiateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.explicit_consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user consent is mandatory before initiating an Account Aggregator request.",
        )
    aa_info = create_aa_consent_handle(payload.bank_name, payload.account_types, payload.retention_days)
    consent = ConsentRecord(
        user_id=current_user.id,
        scope="account_aggregator",
        institution=payload.bank_name,
        purpose=payload.purpose,
        status="pending",
        consent_handle_encrypted=aa_info["encrypted_handle"],
        data_retention_days=payload.retention_days,
        expires_at=aa_info["expires_at"],
    )
    db.add(consent)
    db.add(AuditLog(
        user_id=current_user.id,
        action="aa_consent_initiated",
        resource=payload.bank_name,
        detail=f"Mode: {aa_info['mode']} · Retention: {payload.retention_days} days · Zero credentials collected.",
    ))
    db.commit()
    db.refresh(consent)

    return {
        "consent_id": consent.id,
        "institution": payload.bank_name,
        "mode": aa_info["mode"],
        "expires_at": aa_info["expires_at"].isoformat(),
        "note": aa_info["note"],
    }


@router.post("/aa/complete")
def complete_aa_consent(
    payload: AAConsentCompleteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    consent = db.query(ConsentRecord).filter(
        ConsentRecord.id == payload.consent_id,
        ConsentRecord.user_id == current_user.id,
    ).first()
    if not consent:
        raise HTTPException(status_code=404, detail="Consent request not found.")
    if not payload.approved:
        consent.status = "revoked"
        consent.revoked_at = datetime.now(timezone.utc)
        db.commit()
        return {"status": "revoked", "message": "Account Aggregator consent cancelled."}

    consent.status = "active"
    db.commit()
    summary = seed_simulated_data(db, current_user, bank_filter=consent.institution, source="account_aggregator")
    db.add(AuditLog(
        user_id=current_user.id,
        action="aa_consent_approved",
        resource=consent.institution,
        detail=f"Read-only sandbox feed activated ({summary['accounts_created']} accounts).",
    ))
    db.commit()
    return {
        "status": "active",
        "institution": consent.institution,
        "label": "Authorised AA Sandbox (Simulated Sample Feed)",
        **summary,
    }


@router.post("/simulate")
def link_simulated_banks(
    payload: SimulatedLinkRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.explicit_consent:
        raise HTTPException(status_code=400, detail="Please confirm consent to load simulated sample data.")
    summary = seed_simulated_data(db, current_user, bank_filter=payload.bank_name, source="simulated")
    return {
        "status": "linked",
        "label": "Simulated Demo Data",
        **summary,
    }


@router.delete("/{account_id}")
def disconnect_account(
    account_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    account = db.query(BankAccount).filter(
        BankAccount.id == account_id,
        BankAccount.user_id == current_user.id,
    ).first()
    if not account:
        raise HTTPException(status_code=404, detail="Connected account not found.")
    bank_label = f"{account.bank_name} {account.account_mask}"
    db.delete(account)
    db.add(AuditLog(
        user_id=current_user.id,
        action="account_disconnected",
        resource=account.bank_name,
        detail=f"Removed {bank_label} and its associated transactions.",
    ))
    db.commit()
    return {"status": "disconnected", "account": bank_label}
