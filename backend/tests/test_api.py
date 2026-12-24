"""End-to-end API workflow tests for CreditWise backend."""

import io
import os
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Configure isolated temporary SQLite DB for tests
tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{Path(tmp_db.name).as_posix()}"
os.environ["USE_SQLITE_FALLBACK"] = "true"
os.environ["SECRET_KEY"] = "test-secret-key-for-creditwise-suite"

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_endpoint(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["read_only"] is True
    assert "HDFC" in body["supported_banks"]


def test_register_consent_and_auth_flow(client):
    # Missing consent should be rejected
    r_bad = client.post("/api/auth/register", json={
        "full_name": "Test User",
        "email": "noconsent@example.com",
        "password": "StrongPassword123",
        "consent_accepted": False,
    })
    assert r_bad.status_code == 400

    # Valid registration
    r_ok = client.post("/api/auth/register", json={
        "full_name": "Riya Verma",
        "email": "riya@example.com",
        "password": "StrongPassword123",
        "consent_accepted": True,
        "load_demo_data": False,
    })
    assert r_ok.status_code == 201
    token = r_ok.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Verify /me
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "riya@example.com"


def test_demo_workspace_full_intelligence_workflow(client):
    r_demo = client.post("/api/auth/demo")
    assert r_demo.status_code == 200
    token = r_demo.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Overview
    ov = client.get("/api/analytics/overview", headers=headers)
    assert ov.status_code == 200
    ov_data = ov.json()
    assert ov_data["has_data"] is True
    assert ov_data["has_simulated_data"] is True
    assert ov_data["kpis"]["connected_banks_count"] == 4
    assert ov_data["kpis"]["estimated_score"] >= 300

    # Banks
    banks = client.get("/api/banks", headers=headers)
    assert banks.status_code == 200
    assert len(banks.json()) >= 6

    # Transactions search & filter
    txns = client.get("/api/transactions?search=Netflix&recurring_only=true", headers=headers)
    assert txns.status_code == 200
    assert txns.json()["total"] >= 1

    # Credit Health
    health = client.get("/api/analytics/credit-health", headers=headers)
    assert health.status_code == 200
    hd = health.json()
    assert hd["total_utilization_pct"] > 0
    assert len(hd["cards"]) == 3

    # Payment Radar & Refresh ML
    radar = client.get("/api/obligations", headers=headers)
    assert radar.status_code == 200
    assert len(radar.json()) >= 4

    # Alerts (Chrome Extension endpoint)
    alerts = client.get("/api/analytics/alerts", headers=headers)
    assert alerts.status_code == 200
    assert "utilization_pct" in alerts.json()

    # AI Credit Coach (rule-based fallback)
    recs = client.get("/api/coach/recommendations", headers=headers)
    assert recs.status_code == 200
    assert len(recs.json()["recommendations"]) >= 2

    ask = client.post("/api/coach/ask", headers=headers, json={"message": "How do I lower my credit utilization?"})
    assert ask.status_code == 200
    assert ask.json()["engine"] == "rule_based"
    assert "utilisation" in ask.json()["content"].lower()

    # What-If Simulator (run & save)
    sim = client.post("/api/simulator/run", headers=headers, json={
        "scenario_type": "card_payoff",
        "save": True,
        "params": {"lump_sum_payment": 40000, "monthly_extra_payment": 5000, "avg_card_apr": 40},
    })
    assert sim.status_code == 200
    sd = sim.json()
    assert sd["projected"]["utilization_pct"] < sd["baseline"]["utilization_pct"]
    assert sd["saved_id"] is not None

    # CSV Export
    csv_resp = client.get("/api/transactions/export", headers=headers)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]


def test_csv_upload_and_aa_consent_and_deletion(client):
    # Fresh user
    r_reg = client.post("/api/auth/register", json={
        "full_name": "Kabir Nair",
        "email": "kabir@example.com",
        "password": "StrongPassword123",
        "consent_accepted": True,
        "load_demo_data": False,
    })
    token = r_reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # CSV Upload with Pandas normalization
    csv_content = (
        "Date,Narration,Withdrawal Amt.,Deposit Amt.\n"
        "01/12/2026,NEFT CR-SALARY,,120000.00\n"
        "03/12/2026,UPI/SWIGGY DELIVERY,850.00,\n"
        "05/12/2026,POS/NETFLIX.COM,649.00,\n"
    ).encode("utf-8")
    up = client.post(
        "/api/transactions/upload",
        headers=headers,
        files={"file": ("hdfc_dec.csv", io.BytesIO(csv_content), "text/csv")},
        data={
            "bank_name": "HDFC",
            "account_type": "savings",
            "account_label": "HDFC Main",
            "explicit_consent": "true",
        },
    )
    assert up.status_code == 200
    assert up.json()["inserted"] == 3

    # Duplicate upload should skip all 3
    up2 = client.post(
        "/api/transactions/upload",
        headers=headers,
        files={"file": ("hdfc_dec.csv", io.BytesIO(csv_content), "text/csv")},
        data={
            "bank_name": "HDFC",
            "account_type": "savings",
            "account_label": "HDFC Main",
            "explicit_consent": "true",
        },
    )
    assert up2.status_code == 200
    assert up2.json()["duplicates_skipped"] == 3

    # AA Consent lifecycle
    aa_init = client.post("/api/banks/aa/initiate", headers=headers, json={
        "bank_name": "Axis",
        "account_types": ["credit_card"],
        "retention_days": 180,
        "explicit_consent": True,
    })
    assert aa_init.status_code == 200
    consent_id = aa_init.json()["consent_id"]

    aa_done = client.post("/api/banks/aa/complete", headers=headers, json={
        "consent_id": consent_id,
        "approved": True,
    })
    assert aa_done.status_code == 200
    assert aa_done.json()["status"] == "active"

    # Settings export & delete account
    exp = client.get("/api/settings/export", headers=headers)
    assert exp.status_code == 200
    assert exp.json()["transactions_count"] >= 3

    wipe = client.request("DELETE", "/api/settings/data", headers=headers, json={"confirmation_text": "DELETE"})
    assert wipe.status_code == 200

    del_acc = client.request("DELETE", "/api/settings/account", headers=headers, json={"confirmation_text": "DELETE"})
    assert del_acc.status_code == 200

    # Token must now be invalid
    me_after = client.get("/api/auth/me", headers=headers)
    assert me_after.status_code == 401
