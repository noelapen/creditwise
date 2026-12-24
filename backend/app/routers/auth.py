"""Authentication & Demo Session routes."""

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, ConsentRecord, User
from app.schemas import AuthResponse, LoginRequest, RegisterRequest, UserProfile
from app.security import create_access_token, get_current_user, hash_password, verify_password
from app.seed import get_or_create_demo_user, seed_simulated_data

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit privacy and read-only consent is required to create an account.",
        )
    email = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        is_demo=False,
    )
    db.add(user)
    db.flush()

    db.add(ConsentRecord(
        user_id=user.id,
        scope="platform_privacy",
        institution="ALL",
        purpose="Account creation, encrypted read-only storage, and analytics processing.",
        status="active",
        expires_at=datetime.now(timezone.utc) + timedelta(days=365),
    ))
    db.add(AuditLog(user_id=user.id, action="account_created", resource="user", detail=f"Registered {email}"))
    db.commit()
    db.refresh(user)

    if payload.load_demo_data:
        seed_simulated_data(db, user)

    token = create_access_token(user.id, user.email, is_demo=user.is_demo)
    return AuthResponse(access_token=token, user=UserProfile.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
        )
    db.add(AuditLog(user_id=user.id, action="sign_in", resource="session", detail="Password login"))
    db.commit()
    token = create_access_token(user.id, user.email, is_demo=user.is_demo)
    return AuthResponse(access_token=token, user=UserProfile.model_validate(user))


@router.post("/demo", response_model=AuthResponse)
def demo_session(db: Session = Depends(get_db)):
    """Create or resume the clearly-labeled simulated demo workspace (HDFC, SBI, ICICI, Axis)."""
    user = get_or_create_demo_user(db)
    token = create_access_token(user.id, user.email, is_demo=True)
    return AuthResponse(access_token=token, user=UserProfile.model_validate(user))


@router.get("/me", response_model=UserProfile)
def get_me(current_user: User = Depends(get_current_user)):
    return UserProfile.model_validate(current_user)
