"""CreditWise FastAPI Application Entrypoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.database import ACTIVE_DB_DIALECT, SessionLocal, init_db
from app.routers import analytics, auth, banks, coach, obligations, settings as settings_router, simulator, transactions
from app.seed import get_or_create_demo_user


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    # Pre-seed the demo workspace so instant demo & Chrome Extension work immediately
    db = SessionLocal()
    try:
        get_or_create_demo_user(db)
    finally:
        db.close()
    yield


app_settings = get_settings()

app = FastAPI(
    title="CreditWise API",
    description="Editorial personal credit intelligence backend powering the CreditWise web app and Chrome Extension.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS: allow configured web origins and Chrome extensions
app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.cors_origin_list,
    allow_origin_regex=r"^chrome-extension://.*$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred. Please try again."},
    )


@app.get("/api/health", tags=["health"])
def health_check():
    return {
        "status": "ok",
        "service": "creditwise-api",
        "version": "1.0.0",
        "database": ACTIVE_DB_DIALECT,
        "llm_configured": app_settings.llm_enabled,
        "supported_banks": ["HDFC", "SBI", "ICICI", "Axis"],
        "read_only": True,
    }


app.include_router(auth.router)
app.include_router(banks.router)
app.include_router(transactions.router)
app.include_router(obligations.router)
app.include_router(analytics.router)
app.include_router(coach.router)
app.include_router(simulator.router)
app.include_router(settings_router.router)
