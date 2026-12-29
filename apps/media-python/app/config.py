from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


_parents = Path(__file__).resolve().parents
_root_env = (_parents[3] if len(_parents) > 3 else _parents[-1]) / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_root_env),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "local"
    log_level: str = "INFO"
    media_python_port: int = 8000

    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "streamsphere"
    postgres_user: str = "streamsphere"
    postgres_password: str = "streamsphere_dev_password"
    database_url: str | None = None

    redis_url: str = "redis://localhost:6379"

    s3_endpoint: str = "http://localhost:9000"
    s3_access_key: str = "streamsphere_minio"
    s3_secret_key: str = "streamsphere_minio_password"
    s3_bucket_media: str = "streamsphere-media"
    s3_bucket_thumbnails: str = "streamsphere-thumbnails"

    max_media_file_size_bytes: int = 5 * 1024 * 1024 * 1024  # 5 GiB
    media_queue_key: str = "streamsphere:media:jobs"

    @property
    def resolved_database_url(self) -> str:
        if self.database_url:
            return self.database_url
        return (
            f"postgresql://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
