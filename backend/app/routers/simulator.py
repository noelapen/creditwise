"""What-If Financial Decision Simulator endpoints."""

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import SimulatorScenario, User
from app.schemas import SavedScenarioOut, SimulatorRunRequest
from app.security import get_current_user
from app.services.intelligence import compute_credit_health
from app.services.simulator import simulate_decision

router = APIRouter(prefix="/api/simulator", tags=["simulator"])


@router.post("/run")
def run_simulation(
    payload: SimulatorRunRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    baseline = compute_credit_health(db, current_user)
    results = simulate_decision(payload.scenario_type, payload.params, baseline)
    results["has_simulated_data"] = baseline.get("has_simulated_data", False)

    saved_id = None
    if payload.save:
        scenario_name = (payload.name or results["headline"])[:150]
        rec = SimulatorScenario(
            user_id=current_user.id,
            name=scenario_name,
            scenario_type=payload.scenario_type,
            inputs_json=json.dumps(payload.params),
            results_json=json.dumps(results),
        )
        db.add(rec)
        db.commit()
        db.refresh(rec)
        saved_id = rec.id

    return {"saved_id": saved_id, **results}


@router.get("/scenarios", response_model=List[SavedScenarioOut])
def list_scenarios(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(SimulatorScenario)
        .filter(SimulatorScenario.user_id == current_user.id)
        .order_by(SimulatorScenario.created_at.desc())
        .all()
    )
    return [
        SavedScenarioOut(
            id=r.id,
            name=r.name,
            scenario_type=r.scenario_type,
            inputs=json.loads(r.inputs_json),
            results=json.loads(r.results_json),
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.delete("/scenarios/{scenario_id}")
def delete_scenario(
    scenario_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = db.query(SimulatorScenario).filter(
        SimulatorScenario.id == scenario_id,
        SimulatorScenario.user_id == current_user.id,
    ).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Scenario not found.")
    db.delete(rec)
    db.commit()
    return {"status": "deleted"}
