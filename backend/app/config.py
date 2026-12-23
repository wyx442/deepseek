from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SYSTEM_PROMPT = (
    "You are DeepSeek, a helpful and precise assistant. "
    "Answer in the same language as the user's message unless the user asks otherwise."
)

MODEL_LABELS = {
    "flash": "flash",
    "pro": "v4 pro"
}

PLACEHOLDER_MARKERS = ("change-me", "change_me", "your-", "your_", "placeholder", "<", "xxx")


def is_configured_secret(value: str) -> bool:
    text = (value or "").strip()
    if not text:
        return False
    lowered = text.lower()
    return not any(marker in lowered for marker in PLACEHOLDER_MARKERS)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "DeepSeek Chat API"
    app_version: str = "2.0.0"

    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_user: str = "root"
    db_password: str = ""
    db_name: str = "deepseek_chat"
    db_charset: str = "utf8mb4"
    db_echo: bool = False

    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 10080

    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model_flash: str = "deepseek-chat"
    deepseek_model_pro: str = "deepseek-chat"
    deepseek_timeout: int = 120
    deepseek_system_prompt: str = DEFAULT_SYSTEM_PROMPT
    deepseek_thinking_field: str = ""
    deepseek_thinking_value: str = "enabled"
    deepseek_temperature: float = 1.0
    max_history_messages: int = 20

    web_search_provider: str = "tavily"
    web_search_endpoint: str = ""
    web_search_api_key: str = ""
    web_search_top_k: int = 5
    web_search_timeout: int = 15

    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"

    default_model_alias: str = "flash"

    @property
    def database_url(self) -> str:
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}?charset={self.db_charset}"
        )

    @property
    def server_database_url(self) -> str:
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/?charset={self.db_charset}"
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def api_key_configured(self) -> bool:
        return is_configured_secret(self.deepseek_api_key)

    @property
    def web_search_configured(self) -> bool:
        return is_configured_secret(self.web_search_endpoint) and is_configured_secret(
            self.web_search_api_key
        )

    @property
    def thinking_enabled(self) -> bool:
        if self.deepseek_thinking_field.strip():
            return True
        return "reasoner" in self.deepseek_model_pro.strip().lower()

    def resolve_model(self, alias: str | None) -> str:
        key = (alias or self.default_model_alias or "flash").strip().lower()
        normalized = key.replace("-", "").replace("_", "").replace(" ", "")
        if normalized in ("", "flash", "v4flash", "deepseekchat"):
            return self.deepseek_model_flash.strip() or "deepseek-chat"
        if normalized in ("pro", "v4pro", "deepseekreasoner", "reasoner"):
            return self.deepseek_model_pro.strip() or "deepseek-chat"
        raise ValueError("不支持的模型档位")

    def model_options(self) -> list[dict]:
        return [
            {"id": "flash", "label": MODEL_LABELS["flash"], "model": self.resolve_model("flash")},
            {"id": "pro", "label": MODEL_LABELS["pro"], "model": self.resolve_model("pro")}
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
