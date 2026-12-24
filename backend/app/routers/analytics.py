"""Analytics endpoints: Overview Dashboard, Credit Health, and Extension Alerts."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.security import get_current_user
from app.services.intelligence import compute_credit_health, compute_overview

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/overview")
def get_overview(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return compute_overview(db, current_user)


@router.get("/credit-health")
def get_credit_health(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return compute_credit_health(db, current_user)


@router.get("/alerts")
def get_alerts(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Lightweight endpoint consumed by Chrome Extension background worker for notifications."""
    overview = compute_overview(db, current_user)
    kpis = overview["kpis"]
    return {
        "utilization_pct": kpis["utilization_pct"],
        "utilization_threshold_pct": current_user.alert_utilization_threshold,
        "estimated_score": kpis["estimated_score"],
        "score_band": kpis["score_band"],
        "upcoming_obligations_30d": kpis["upcoming_obligations_30d"],
        "upcoming_count_30d": kpis["upcoming_count_30d"],
        "alerts": overview["alerts"],
        "has_simulated_data": overview["has_simulated_data"],
        "enable_browser_alerts": current_user.enable_browser_alerts,
    }
