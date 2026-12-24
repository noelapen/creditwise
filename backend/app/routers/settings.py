"""Settings, security posture, consent revocation, data export, and deletion."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import ACTIVE_DB_DIALECT, get_db
from app.models import (
    AuditLog,
    BankAccount,
    CoachMessage,
    ConsentRecord,
    Obligation,
    SimulatorScenario,
    Transaction,
    User,
)
from app.schemas import ConsentRecordOut, DeleteAccountRequest, PreferencesUpdateRequest, UserProfile
from app.security import get_current_user

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
def get_settings_overview(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    settings = get_settings()
    consents = (
        db.query(ConsentRecord)
        .filter(ConsentRecord.user_id == current_user.id)
        .order_by(ConsentRecord.granted_at.desc())
        .all()
    )
    audit_logs = (
        db.query(AuditLog)
        .filter(AuditLog.user_id == current_user.id)
        .order_by(AuditLog.created_at.desc())
        .limit(20)
        .all()
    )
    return {
        "user": UserProfile.model_validate(current_user).model_dump(),
        "security": {
            "encryption": "Fernet (AES-128-CBC + HMAC-SHA256) at rest for sensitive handles",
            "password_hashing": "PBKDF2-HMAC-SHA256 (310,000 iterations, salted)",
            "authentication": "Signed JWT (HS256) with expiration",
            "credential_policy": "Zero bank passwords, PINs, or OTPs are ever collected or stored.",
            "database_dialect": ACTIVE_DB_DIALECT,
            "llm_configured": settings.llm_enabled,
            "read_only_mode": True,
        },
        "consents": [ConsentRecordOut.model_validate(c).model_dump() for c in consents],
        "audit_logs": [
            {
                "id": a.id,
                "action": a.action,
                "resource": a.resource,
                "detail": a.detail,
                "created_at": a.created_at.isoformat(),
            }
            for a in audit_logs
        ],
    }


@router.patch("/preferences", response_model=UserProfile)
def update_preferences(
    payload: PreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(current_user, k, v)
    db.add(AuditLog(
        user_id=current_user.id,
        action="preferences_updated",
        resource="user_settings",
        detail=f"Updated fields: {', '.join(data.keys())}",
    ))
    db.commit()
    db.refresh(current_user)
    return UserProfile.model_validate(current_user)


@router.post("/consents/{consent_id}/revoke")
def revoke_consent(
    consent_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    consent = db.query(ConsentRecord).filter(
        ConsentRecord.id == consent_id,
        ConsentRecord.user_id == current_user.id,
    ).first()
    if not consent:
        raise HTTPException(status_code=404, detail="Consent record not found.")
    consent.status = "revoked"
    consent.revoked_at = datetime.now(timezone.utc)
    # Mark linked accounts disconnected if AA/simulated consent is revoked
    linked = db.query(BankAccount).filter(
        BankAccount.user_id == current_user.id,
        BankAccount.consent_id == consent.id,
    ).all()
    for acc in linked:
        acc.status = "disconnected"
    db.add(AuditLog(
        user_id=current_user.id,
        action="consent_revoked",
        resource=consent.institution,
        detail=f"Revoked {consent.scope} consent ({len(linked)} account(s) disconnected).",
    ))
    db.commit()
    return {"status": "revoked", "disconnected_accounts": len(linked)}


@router.get("/export")
def export_all_user_data(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    accounts = db.query(BankAccount).filter(BankAccount.user_id == current_user.id).all()
    txns = db.query(Transaction).filter(Transaction.user_id == current_user.id).all()
    obs = db.query(Obligation).filter(Obligation.user_id == current_user.id).all()
    consents = db.query(ConsentRecord).filter(ConsentRecord.user_id == current_user.id).all()
    scenarios = db.query(SimulatorScenario).filter(SimulatorScenario.user_id == current_user.id).all()

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "platform": "CreditWise",
        "profile": {
            "full_name": current_user.full_name,
            "email": current_user.email,
            "currency": current_user.currency,
            "is_demo": current_user.is_demo,
        },
        "consents": [ConsentRecordOut.model_validate(c).model_dump(mode="json") for c in consents],
        "accounts": [
            {
                "bank_name": a.bank_name,
                "account_type": a.account_type,
                "account_label": a.account_label,
                "account_mask": a.account_mask,
                "balance": a.balance,
                "credit_limit": a.credit_limit,
                "source": a.source,
                "is_simulated": a.is_simulated,
            }
            for a in accounts
        ],
        "transactions_count": len(txns),
        "transactions": [
            {
                "date": t.txn_date.isoformat(),
                "bank_name": t.bank_name,
                "merchant": t.normalized_merchant,
                "amount": t.amount,
                "direction": t.direction,
                "category": t.category,
                "is_recurring": t.is_recurring,
                "is_simulated": t.is_simulated,
            }
            for t in txns
        ],
        "obligations_count": len(obs),
        "saved_scenarios_count": len(scenarios),
    }


@router.delete("/data")
def wipe_financial_data(
    payload: DeleteAccountRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.confirmation_text.strip().upper() != "DELETE":
        raise HTTPException(status_code=400, detail="Type DELETE to confirm permanent data removal.")
    db.query(Transaction).filter(Transaction.user_id == current_user.id).delete()
    db.query(Obligation).filter(Obligation.user_id == current_user.id).delete()
    db.query(CoachMessage).filter(CoachMessage.user_id == current_user.id).delete()
    db.query(SimulatorScenario).filter(SimulatorScenario.user_id == current_user.id).delete()
    db.query(BankAccount).filter(BankAccount.user_id == current_user.id).delete()
    db.query(ConsentRecord).filter(ConsentRecord.user_id == current_user.id).delete()
    db.add(AuditLog(
        user_id=current_user.id,
        action="all_financial_data_deleted",
        resource="user_vault",
        detail="All linked accounts, transactions, obligations, coach history, and consents permanently removed.",
    ))
    db.commit()
    return {"status": "data_deleted"}


@router.delete("/account")
def delete_user_account(
    payload: DeleteAccountRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.confirmation_text.strip().upper() != "DELETE":
        raise HTTPException(status_code=400, detail="Type DELETE to confirm permanent account deletion.")
    db.delete(current_user)
    db.commit()
    return {"status": "account_deleted"}
