from pydantic_settings import BaseSettings
from typing import List, Optional
from pydantic import Field, field_validator, model_validator
import os

class Settings(BaseSettings):
    # Database - reads from DATABASE_URL environment variable
    # Also supports database_url for backward compatibility
    database_url: str = os.getenv("DATABASE_URL", "postgresql://postgres:password@localhost:5432/ecommerce")
    
    # JWT - reads from JWT_SECRET_KEY / SECRET_KEY, JWT_ALGORITHM / ALGORITHM, etc.
    secret_key: str = os.getenv("JWT_SECRET_KEY") or os.getenv("SECRET_KEY") or "your-super-secret-key-change-in-production"
    algorithm: str = os.getenv("JWT_ALGORITHM") or os.getenv("ALGORITHM") or "HS256"
    access_token_expire_minutes: int = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES") or os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES") or "30")
    
    # API Configuration
    ecommerce_api_url: str = "https://api.example.com"
    ecommerce_api_key: str = "your-api-key-here"
    
    # Server - reads from PORT environment variable (Cloud Run sets this)
    host: str = "0.0.0.0"
    port: int = int(os.getenv("PORT", os.getenv("port", "8000")))
    debug: bool = os.getenv("DEBUG", "false").lower() in ("true", "1", "yes", "on")
    environment: str = os.getenv("ENVIRONMENT", "development")
    
    # CORS - reads from CORS_ORIGINS (comma-separated string)
    # Default origins for local development and existing deployments
    allowed_origins: List[str] = Field(
        default_factory=lambda: [
            "http://localhost:3000",
            "http://localhost:3001",
            "http://localhost:5030",
        ]
    )
    
    @model_validator(mode='after')
    def parse_cors_origins(self):
        """Parse CORS_ORIGINS from environment variable and merge with defaults"""
        cors_env = os.getenv("CORS_ORIGINS", "")
        if cors_env:
            # Parse comma-separated string
            origins = [origin.strip() for origin in cors_env.split(",") if origin.strip()]
            # Merge with defaults to avoid breaking existing deployments
            self.allowed_origins = list(set(self.allowed_origins + origins))
        return self
    
    # Redis - reads from REDIS_URL environment variable
    redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379")
    
    class Config:
        env_file = ".env"
        case_sensitive = False
        extra = "ignore"

# Create settings instance
settings = Settings()

# Database configuration
DATABASE_CONFIG = {
    "url": settings.database_url,
    "echo": settings.debug,
}

# JWT configuration
JWT_CONFIG = {
    "secret_key": settings.secret_key,
    "algorithm": settings.algorithm,
    "access_token_expire_minutes": settings.access_token_expire_minutes,
}

# API configuration
API_CONFIG = {
    "ecommerce_api_url": settings.ecommerce_api_url,
    "ecommerce_api_key": settings.ecommerce_api_key,
}

