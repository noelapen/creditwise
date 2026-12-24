"""Authorised Account Aggregator (AA) consent-handle lifecycle service.

Compatible with India's Sahamati / Account Aggregator framework flow:
1. User grants explicit purpose-bound consent with retention period & expiry.
2. Backend issues an encrypted sandbox consent handle (no bank credentials ever collected).
3. Upon user approval, read-only financial account snapshots are linked.
4. Consent can be inspected or revoked immediately from Settings or My Banks.
"""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Dict, List

from app.config import get_settings
from app.security import encrypt_value


def create_aa_consent_handle(bank_name: str, account_types: List[str], retention_days: int) -> Dict:
    settings = get_settings()
    handle_id = f"cw-aa-{bank_name.lower()}-{secrets.token_hex(8)}"
    expires_at = datetime.now(timezone.utc) + timedelta(days=retention_days)
    is_live = bool(settings.aa_client_id and settings.aa_client_secret and settings.aa_env == "production")
    return {
        "raw_handle": handle_id,
        "encrypted_handle": encrypt_value(handle_id),
        "expires_at": expires_at,
        "redirect_url": f"https://sandbox.account-aggregator.example/consent/{handle_id}",
        "mode": "live_aa" if is_live else "sandbox_aa",
        "account_types": account_types,
        "note": (
            "Live Account Aggregator gateway active."
            if is_live
            else "Sandbox AA consent flow active (no bank password, PIN, or OTP is collected or transmitted). Data linked in sandbox mode is clearly labeled."
        ),
    }
