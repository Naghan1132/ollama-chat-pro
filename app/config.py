"""Application configuration loaded from environment variables."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "NOVA — Local AI"
    ollama_host: str = "http://127.0.0.1:11434"
    default_system_prompt: str = (
        "Tu es un assistant utile, précis et pédagogue. "
        "Réponds en français sauf demande contraire."
    )
    max_history_messages: int = 100

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
