from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "AI Workspace API"
    app_env: str = "development"
    cors_origins: str = "https://ai-workspace-eyq.pages.dev,http://localhost:5173,http://127.0.0.1:5173"

    # Groq LLM Configuration (never hardcode models in business logic)
    groq_api_key: str = ""
    groq_primary_model: str = "openai/gpt-oss-120b"
    groq_router_model: str = "openai/gpt-oss-20b"
    groq_timeout_seconds: float = 30.0
    groq_max_tokens: int = 1024
    groq_router_max_tokens: int = 300
    user_daily_message_quota: int = 40
    max_user_message_chars: int = 4000

    # Supabase Configuration (server-side only)
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        required_origins = [
            "https://ai-workspace-eyq.pages.dev",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
        configured = [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip() and origin.strip() != "*"
        ]
        combined: List[str] = []
        for origin in [*configured, *required_origins]:
            if origin not in combined:
                combined.append(origin)
        return combined


@lru_cache
def get_settings() -> Settings:
    return Settings()
