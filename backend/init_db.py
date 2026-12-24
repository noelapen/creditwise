"""Initialize database schema and optionally seed the demo workspace."""

import sys
from app.database import ACTIVE_DB_DIALECT, SessionLocal, init_db
from app.seed import get_or_create_demo_user


def main():
    print(f"Initializing CreditWise database (dialect: {ACTIVE_DB_DIALECT})...")
    init_db()
    if "--no-seed" not in sys.argv:
        db = SessionLocal()
        try:
            user = get_or_create_demo_user(db)
            print(f"Demo user ready: {user.email}")
        finally:
            db.close()
    print("Database initialization complete.")


if __name__ == "__main__":
    main()
