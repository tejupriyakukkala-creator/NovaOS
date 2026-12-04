from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "NovaOS Core AI Backend"
    app_env: str = "development"
    log_level: str = "INFO"

    database_url: str = "sqlite:///./novaos_local.db"

    qdrant_mode: str = "auto"  # auto | server | local
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: str = ""
    qdrant_local_path: str = "./qdrant_data"
    qdrant_collection: str = "user_memories"

    jwt_secret: str = "novaos-local-dev-jwt-secret-key-2026-secure"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 1440
    internal_service_secret: str = "novaos-internal-gateway-backend-secret-2026"

    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    groq_base_url: str = "https://api.groq.com/openai/v1"
    llm_timeout_seconds: int = 25
    llm_max_retries: int = 2

    workflow_max_retries: int = 2
    workflow_step_timeout_seconds: int = 30

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()

