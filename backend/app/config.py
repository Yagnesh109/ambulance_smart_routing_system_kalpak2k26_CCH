import os
from pathlib import Path
from dotenv import load_dotenv

# Search for .env in current dir or parent project dir
env_paths = [
    Path(__file__).resolve().parent.parent / ".env",
    Path(__file__).resolve().parent.parent.parent / ".env",
    Path(".env")
]
for p in env_paths:
    if p.exists():
        load_dotenv(dotenv_path=p, override=True)

class Settings:
    PROJECT_NAME: str = "Smart Emergency Ambulance Dispatch & Routing System"
    VERSION: str = "1.0.0"
    API_PREFIX: str = "/api"
    
    # Real Map API Key (Google Maps Platform / Real Directions API)
    GOOGLE_MAPS_API_KEY: str = (
        os.getenv("GOOGLE_MAPS_API_KEY")
        or os.getenv("MAP_API_KEY")
        or os.getenv("VITE_GOOGLE_MAPS_API_KEY")
        or ""
    ).strip()

    @property
    def has_google_maps_key(self) -> bool:
        return bool(
            self.GOOGLE_MAPS_API_KEY 
            and self.GOOGLE_MAPS_API_KEY != "YOUR_API_KEY_HERE"
            and len(self.GOOGLE_MAPS_API_KEY) >= 15
        )

    # JWT Auth settings
    SECRET_KEY: str = os.getenv("SECRET_KEY", "hackathon-emergency-dispatch-jwt-secret-key-2026")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    
    # Simulation settings
    DEFAULT_AVERAGE_SPEED_KMH: float = 45.0  # standard urban ambulance base speed

settings = Settings()
