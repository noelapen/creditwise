"""Payment Radar: EMI, bill, and subscription calendar endpoints."""

from datetime import date
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, Obligation, User
from app.schemas import ObligationCreateRequest, ObligationOut, ObligationStatusRequest
from app.security import get_current_user
from app.services.intelligence import run_pattern_detection

router = APIRouter(prefix="/api/obligations", tags=["obligations"])


def _to_out(o: Obligation, today: date) -> ObligationOut:
    days_left = (o.due_date - today).days
    computed_status = o.status
    if o.status != "paid":
        if days_left < 0:
            computed_status = "overdue"
        elif days_left <= 5:
            computed_status = "due_soon"
        else:
            computed_status = "upcoming"
    return ObligationOut(
        id=o.id,
        account_id=o.account_id,
        title=o.title,
        merchant=o.merchant,
        obligation_type=o.obligation_type,
        amount=round(float(o.amount), 2),
        due_date=o.due_date,
        days_until_due=days_left,
        frequency=o.frequency,
        status=computed_status,
        confidence_score=round(float(o.confidence_score), 2),
        source=o.source,
        bank_name=o.bank_name,
        is_simulated=o.is_simulated,
        auto_debit=o.auto_debit,
        last_paid_date=o.last_paid_date,
    )


@router.get("", response_model=List[ObligationOut])
def list_obligations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    items = (
        db.query(Obligation)
        .filter(Obligation.user_id == current_user.id)
        .order_by(Obligation.due_date.asc())
        .all()
    )
    return [_to_out(o, today) for o in items]


@router.post("", response_model=ObligationOut, status_code=201)
def create_obligation(
    payload: ObligationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    days_left = (payload.due_date - today).days
    status = "overdue" if days_left < 0 else ("due_soon" if days_left <= current_user.alert_days_before_due else "upcoming")
    ob = Obligation(
        user_id=current_user.id,
        title=payload.title.strip(),
        merchant=payload.merchant.strip(),
        obligation_type=payload.obligation_type,
        amount=payload.amount,
        due_date=payload.due_date,
        frequency=payload.frequency,
        status=status,
        confidence_score=1.0,
        source="manual",
        bank_name=payload.bank_name,
        is_simulated=False,
        auto_debit=payload.auto_debit,
    )
    db.add(ob)
    db.commit()
    db.refresh(ob)
    return _to_out(ob, today)


@router.patch("/{obligation_id}/status", response_model=ObligationOut)
def update_obligation_status(
    obligation_id: str,
    payload: ObligationStatusRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ob = db.query(Obligation).filter(
        Obligation.id == obligation_id,
        Obligation.user_id == current_user.id,
    ).first()
    if not ob:
        raise HTTPException(status_code=404, detail="Obligation not found.")
    ob.status = payload.status
    if payload.status == "paid":
        ob.last_paid_date = date.today()
    db.add(AuditLog(
        user_id=current_user.id,
        action="obligation_status_updated",
        resource=ob.title,
        detail=f"Marked as {payload.status}",
    ))
    db.commit()
    db.refresh(ob)
    return _to_out(ob, date.today())


@router.delete("/{obligation_id}")
def delete_obligation(
    obligation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ob = db.query(Obligation).filter(
        Obligation.id == obligation_id,
        Obligation.user_id == current_user.id,
    ).first()
    if not ob:
        raise HTTPException(status_code=404, detail="Obligation not found.")
    db.delete(ob)
    db.commit()
    return {"status": "deleted"}


@router.post("/refresh")
def refresh_predictions(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    summary = run_pattern_detection(db, current_user)
    return {"status": "refreshed", **summary}
