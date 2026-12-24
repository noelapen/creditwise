"""Application configuration via environment variables."""

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = "development"
    app_name: str = "CreditWise API"
    debug: bool = True

    # Database
    database_url: str = "postgresql+psycopg2://creditwise:creditwise@localhost:5432/creditwise"
    use_sqlite_fallback: bool = True
    sqlite_path: str = "./creditwise_dev.db"

    # Security
    secret_key: str = "creditwise-dev-secret-change-in-production-7f9a88c9f266"
    creditwise_encryption_key: str = ""
    access_token_expire_minutes: int = 60 * 24  # 24 hours

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # Optional LLM API (OpenAI-compatible)
    llm_provider: str = "openai_compatible"
    llm_api_base: str = "https://api.openai.com/v1"
    llm_api_key: str = ""
    llm_model: str = "gpt-4o-mini"

    # Account Aggregator adapter
    aa_env: str = "sandbox"
    aa_client_id: str = ""
    aa_client_secret: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_api_key and self.llm_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
