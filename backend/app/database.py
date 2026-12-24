"""SQLAlchemy database engine and session management.

PostgreSQL is the primary configured database. When USE_SQLITE_FALLBACK=true and
PostgreSQL cannot be reached (e.g., local evaluation without a Postgres server),
the backend logs a clear notice and falls back to a local SQLite file so every
workflow remains fully functional.
"""

import logging
from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker, Session

from app.config import get_settings

logger = logging.getLogger("creditwise.db")


class Base(DeclarativeBase):
    pass


def _build_engine():
    settings = get_settings()
    url = settings.database_url

    if url.startswith("postgresql"):
        try:
            pg_engine = create_engine(
                url,
                pool_pre_ping=True,
                pool_size=5,
                max_overflow=10,
                connect_args={"connect_timeout": 3},
            )
            with pg_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected to PostgreSQL database.")
            return pg_engine, "postgresql"
        except Exception as exc:
            if not settings.use_sqlite_fallback:
                raise RuntimeError(f"PostgreSQL connection failed: {exc}") from exc
            logger.warning(
                "PostgreSQL unreachable (%s). Falling back to SQLite dev DB at %s.",
                str(exc).splitlines()[0],
                settings.sqlite_path,
            )

    if url.startswith("sqlite"):
        sqlite_url = url
    else:
        sqlite_path = Path(settings.sqlite_path).resolve()
        sqlite_path.parent.mkdir(parents=True, exist_ok=True)
        sqlite_url = f"sqlite:///{sqlite_path.as_posix()}"

    sqlite_engine = create_engine(
        sqlite_url,
        connect_args={"check_same_thread": False},
        future=True,
    )
    return sqlite_engine, "sqlite"


engine, ACTIVE_DB_DIALECT = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from app import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
