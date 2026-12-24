"""AI Credit Coach endpoints."""

import json
from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import CoachMessage, User
from app.schemas import CoachAskRequest, CoachMessageOut
from app.security import get_current_user
from app.services.coach import generate_coach_response, generate_personalized_recommendations
from app.services.intelligence import compute_credit_health, compute_overview

router = APIRouter(prefix="/api/coach", tags=["coach"])


@router.get("/recommendations")
def get_recommendations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    settings = get_settings()
    health = compute_credit_health(db, current_user)
    overview = compute_overview(db, current_user)
    recs = generate_personalized_recommendations(health, overview)
    return {
        "engine_mode": "llm" if (settings.llm_enabled and current_user.llm_opt_in) else "rule_based",
        "llm_configured": settings.llm_enabled,
        "llm_opt_in": current_user.llm_opt_in,
        "recommendations": recs,
        "has_simulated_data": overview["has_simulated_data"],
    }


@router.get("/history", response_model=List[CoachMessageOut])
def get_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    msgs = (
        db.query(CoachMessage)
        .filter(CoachMessage.user_id == current_user.id)
        .order_by(CoachMessage.created_at.asc())
        .all()
    )
    return [
        CoachMessageOut(
            id=m.id,
            role=m.role,
            content=m.content,
            engine=m.engine,
            metadata=json.loads(m.metadata_json) if m.metadata_json else None,
            created_at=m.created_at,
        )
        for m in msgs
    ]


@router.post("/ask", response_model=CoachMessageOut)
async def ask_coach(
    payload: CoachAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    health = compute_credit_health(db, current_user)
    overview = compute_overview(db, current_user)

    prev = (
        db.query(CoachMessage)
        .filter(CoachMessage.user_id == current_user.id)
        .order_by(CoachMessage.created_at.desc())
        .limit(6)
        .all()
    )
    history = [{"role": m.role, "content": m.content} for m in reversed(prev)]

    user_msg = CoachMessage(
        user_id=current_user.id,
        role="user",
        content=payload.message.strip(),
        engine="user",
    )
    db.add(user_msg)
    db.commit()

    reply_text, engine_name = await generate_coach_response(
        user_message=payload.message.strip(),
        health=health,
        overview=overview,
        history=history,
        user_llm_opt_in=current_user.llm_opt_in,
    )

    assistant_msg = CoachMessage(
        user_id=current_user.id,
        role="assistant",
        content=reply_text,
        engine=engine_name,
        metadata_json=json.dumps({
            "utilization_pct": health["total_utilization_pct"],
            "estimated_score": health["estimated_score"],
            "has_simulated_data": overview["has_simulated_data"],
        }),
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return CoachMessageOut(
        id=assistant_msg.id,
        role=assistant_msg.role,
        content=assistant_msg.content,
        engine=assistant_msg.engine,
        metadata=json.loads(assistant_msg.metadata_json) if assistant_msg.metadata_json else None,
        created_at=assistant_msg.created_at,
    )


@router.delete("/history")
def clear_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(CoachMessage).filter(CoachMessage.user_id == current_user.id).delete()
    db.commit()
    return {"status": "cleared"}
