"""SQLAlchemy ORM models for CreditWise."""

import uuid
from datetime import datetime, date, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    Index,
)
from sqlalchemy.orm import relationship

from app.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(160), nullable=False)
    password_hash = Column(String(512), nullable=False)
    currency = Column(String(8), default="INR", nullable=False)
    monthly_income_override = Column(Float, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    # Alert & privacy preferences
    alert_utilization_threshold = Column(Float, default=30.0, nullable=False)
    alert_days_before_due = Column(Integer, default=5, nullable=False)
    enable_browser_alerts = Column(Boolean, default=True, nullable=False)
    enable_ai_coach = Column(Boolean, default=True, nullable=False)
    llm_opt_in = Column(Boolean, default=False, nullable=False)

    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    consents = relationship("ConsentRecord", back_populates="user", cascade="all, delete-orphan")
    accounts = relationship("BankAccount", back_populates="user", cascade="all, delete-orphan")
    transactions = relationship("Transaction", back_populates="user", cascade="all, delete-orphan")
    obligations = relationship("Obligation", back_populates="user", cascade="all, delete-orphan")
    coach_messages = relationship("CoachMessage", back_populates="user", cascade="all, delete-orphan")
    scenarios = relationship("SimulatorScenario", back_populates="user", cascade="all, delete-orphan")
    audit_logs = relationship("AuditLog", back_populates="user", cascade="all, delete-orphan")


class ConsentRecord(Base):
    __tablename__ = "consent_records"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    scope = Column(String(64), nullable=False)  # account_aggregator | statement_upload | simulated_demo | ai_coach | chrome_extension
    institution = Column(String(64), default="ALL", nullable=False)
    purpose = Column(Text, nullable=False)
    status = Column(String(24), default="active", nullable=False)  # active | revoked | expired
    consent_handle_encrypted = Column(Text, nullable=True)
    data_retention_days = Column(Integer, default=180, nullable=False)
    granted_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="consents")


class BankAccount(Base):
    __tablename__ = "bank_accounts"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    bank_name = Column(String(64), nullable=False)  # HDFC | SBI | ICICI | Axis | Other
    account_type = Column(String(32), nullable=False)  # savings | credit_card | loan
    account_label = Column(String(120), nullable=False)
    account_mask = Column(String(24), nullable=False)
    encrypted_ref = Column(Text, nullable=True)  # Fernet-encrypted external handle (never password/OTP/PIN)

    balance = Column(Float, default=0.0, nullable=False)  # savings: cash balance; card/loan: outstanding
    credit_limit = Column(Float, nullable=True)
    interest_rate_apr = Column(Float, nullable=True)
    billing_day = Column(Integer, nullable=True)
    due_day = Column(Integer, nullable=True)
    minimum_due = Column(Float, nullable=True)
    emi_amount = Column(Float, nullable=True)
    tenure_remaining_months = Column(Integer, nullable=True)

    source = Column(String(32), default="simulated", nullable=False)  # account_aggregator | statement_upload | simulated
    consent_id = Column(String(36), ForeignKey("consent_records.id", ondelete="SET NULL"), nullable=True)
    is_simulated = Column(Boolean, default=False, nullable=False)
    status = Column(String(24), default="active", nullable=False)  # active | disconnected
    last_synced_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="accounts")
    transactions = relationship("Transaction", back_populates="account", cascade="all, delete-orphan")


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        Index("ix_transactions_user_date", "user_id", "txn_date"),
        Index("ix_transactions_user_category", "user_id", "category"),
    )

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    account_id = Column(String(36), ForeignKey("bank_accounts.id", ondelete="CASCADE"), index=True, nullable=False)
    txn_date = Column(Date, nullable=False)
    description = Column(String(500), nullable=False)
    normalized_merchant = Column(String(160), nullable=False)
    amount = Column(Float, nullable=False)  # Always positive
    direction = Column(String(12), nullable=False)  # debit | credit
    category = Column(String(64), default="Uncategorised", nullable=False)
    subcategory = Column(String(64), default="General", nullable=False)
    bank_name = Column(String(64), nullable=False)
    source = Column(String(32), default="simulated", nullable=False)
    is_simulated = Column(Boolean, default=False, nullable=False)
    is_recurring = Column(Boolean, default=False, nullable=False)
    recurrence_group = Column(String(120), nullable=True)
    anomaly_score = Column(Float, default=0.0, nullable=False)
    raw_hash = Column(String(64), index=True, nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="transactions")
    account = relationship("BankAccount", back_populates="transactions")


class Obligation(Base):
    __tablename__ = "obligations"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    account_id = Column(String(36), ForeignKey("bank_accounts.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(180), nullable=False)
    merchant = Column(String(160), nullable=False)
    obligation_type = Column(String(32), nullable=False)  # emi | credit_card_bill | utility_bill | subscription | rent
    amount = Column(Float, nullable=False)
    due_date = Column(Date, nullable=False, index=True)
    frequency = Column(String(24), default="monthly", nullable=False)  # monthly | quarterly | annual
    status = Column(String(24), default="upcoming", nullable=False)  # upcoming | due_soon | overdue | paid
    confidence_score = Column(Float, default=0.85, nullable=False)
    source = Column(String(24), default="predicted", nullable=False)  # predicted | detected | manual
    bank_name = Column(String(64), nullable=True)
    is_simulated = Column(Boolean, default=False, nullable=False)
    auto_debit = Column(Boolean, default=False, nullable=False)
    last_paid_date = Column(Date, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    user = relationship("User", back_populates="obligations")


class CoachMessage(Base):
    __tablename__ = "coach_messages"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    role = Column(String(16), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    engine = Column(String(24), default="rule_based", nullable=False)  # llm | rule_based
    metadata_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="coach_messages")


class SimulatorScenario(Base):
    __tablename__ = "simulator_scenarios"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(160), nullable=False)
    scenario_type = Column(String(32), nullable=False)  # new_emi | card_payoff | extra_emi | spending_cut | income_change
    inputs_json = Column(Text, nullable=False)
    results_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="scenarios")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    action = Column(String(64), nullable=False)
    resource = Column(String(64), nullable=False)
    detail = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="audit_logs")
