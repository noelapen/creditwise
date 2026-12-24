"""Pydantic request and response schemas."""

from datetime import date, datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth ---
class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    consent_accepted: bool = Field(default=False)
    load_demo_data: bool = Field(default=False)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserProfile(BaseModel):
    id: str
    email: str
    full_name: str
    currency: str
    is_demo: bool
    alert_utilization_threshold: float
    alert_days_before_due: int
    enable_browser_alerts: bool
    enable_ai_coach: bool
    llm_opt_in: bool
    monthly_income_override: Optional[float] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile


# --- Banks & Consents ---
class BankAccountOut(BaseModel):
    id: str
    bank_name: str
    account_type: str
    account_label: str
    account_mask: str
    balance: float
    credit_limit: Optional[float] = None
    available_limit: Optional[float] = None
    utilization_pct: Optional[float] = None
    interest_rate_apr: Optional[float] = None
    billing_day: Optional[int] = None
    due_day: Optional[int] = None
    minimum_due: Optional[float] = None
    emi_amount: Optional[float] = None
    tenure_remaining_months: Optional[int] = None
    source: str
    consent_id: Optional[str] = None
    is_simulated: bool
    status: str
    last_synced_at: datetime
    transaction_count: int = 0


class AAConsentInitiateRequest(BaseModel):
    bank_name: str = Field(pattern="^(HDFC|SBI|ICICI|Axis)$")
    account_types: List[str] = Field(default_factory=lambda: ["savings", "credit_card"])
    purpose: str = Field(default="Read-only aggregation for spending analysis, EMI radar, and credit health.")
    retention_days: int = Field(default=180, ge=30, le=365)
    explicit_consent: bool


class AAConsentCompleteRequest(BaseModel):
    consent_id: str
    approved: bool = True


class SimulatedLinkRequest(BaseModel):
    bank_name: Optional[str] = None  # If None, seeds all 4 sample banks
    explicit_consent: bool = True


class ConsentRecordOut(BaseModel):
    id: str
    scope: str
    institution: str
    purpose: str
    status: str
    data_retention_days: int
    granted_at: datetime
    expires_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# --- Transactions ---
class TransactionOut(BaseModel):
    id: str
    account_id: str
    txn_date: date
    description: str
    normalized_merchant: str
    amount: float
    direction: str
    category: str
    subcategory: str
    bank_name: str
    source: str
    is_simulated: bool
    is_recurring: bool
    recurrence_group: Optional[str] = None
    anomaly_score: float
    notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class TransactionUpdateRequest(BaseModel):
    category: Optional[str] = None
    subcategory: Optional[str] = None
    notes: Optional[str] = None
    is_recurring: Optional[bool] = None


class PaginatedTransactions(BaseModel):
    items: List[TransactionOut]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: Dict[str, Any]


# --- Obligations / Payment Radar ---
class ObligationOut(BaseModel):
    id: str
    account_id: Optional[str] = None
    title: str
    merchant: str
    obligation_type: str
    amount: float
    due_date: date
    days_until_due: int
    frequency: str
    status: str
    confidence_score: float
    source: str
    bank_name: Optional[str] = None
    is_simulated: bool
    auto_debit: bool
    last_paid_date: Optional[date] = None


class ObligationCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    merchant: str = Field(min_length=2, max_length=140)
    obligation_type: str = Field(pattern="^(emi|credit_card_bill|utility_bill|subscription|rent)$")
    amount: float = Field(gt=0)
    due_date: date
    frequency: str = Field(default="monthly", pattern="^(monthly|quarterly|annual)$")
    bank_name: Optional[str] = None
    auto_debit: bool = False


class ObligationStatusRequest(BaseModel):
    status: str = Field(pattern="^(upcoming|due_soon|overdue|paid)$")


# --- AI Credit Coach ---
class CoachAskRequest(BaseModel):
    message: str = Field(min_length=2, max_length=1500)


class CoachMessageOut(BaseModel):
    id: str
    role: str
    content: str
    engine: str
    metadata: Optional[Dict[str, Any]] = None
    created_at: datetime


# --- What-If Simulator ---
class SimulatorRunRequest(BaseModel):
    scenario_type: str = Field(pattern="^(new_emi|card_payoff|extra_emi|spending_cut|income_change)$")
    name: Optional[str] = None
    save: bool = False
    params: Dict[str, Any] = Field(default_factory=dict)


class SavedScenarioOut(BaseModel):
    id: str
    name: str
    scenario_type: str
    inputs: Dict[str, Any]
    results: Dict[str, Any]
    created_at: datetime


# --- Settings ---
class PreferencesUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    alert_utilization_threshold: Optional[float] = Field(default=None, ge=5.0, le=95.0)
    alert_days_before_due: Optional[int] = Field(default=None, ge=1, le=30)
    enable_browser_alerts: Optional[bool] = None
    enable_ai_coach: Optional[bool] = None
    llm_opt_in: Optional[bool] = None
    monthly_income_override: Optional[float] = Field(default=None, ge=0)


class DeleteAccountRequest(BaseModel):
    confirmation_text: str
