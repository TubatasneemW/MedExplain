"""Central configuration for the MedExplain backend."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# Storage locations ---------------------------------------------------------
UPLOAD_DIR = Path(os.environ.get("MEDEXPLAIN_UPLOAD_DIR", BASE_DIR / "uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
DB_DIR = Path(os.environ.get("MEDEXPLAIN_DATA_DIR", BASE_DIR / "data_db"))
DB_DIR.mkdir(parents=True, exist_ok=True)

# Database -----------------------------------------------------------------
# Default: local SQLite file. Set DATABASE_URL to a PostgreSQL DSN for
# production, e.g. postgresql+psycopg2://user:pass@localhost/medexplain
DATABASE_URL = os.environ.get(
    "DATABASE_URL", f"sqlite:///{(DB_DIR / 'medexplain.db').as_posix()}"
)

# Auth ---------------------------------------------------------------------
JWT_SECRET = os.environ.get("MEDEXPLAIN_JWT_SECRET", "medexplain-dev-secret-change-me")
JWT_ALGORITHM = "HS256"
TOKEN_TTL_MINUTES = int(os.environ.get("MEDEXPLAIN_TOKEN_TTL_MINUTES", "43200"))

# Optional LLM providers -----------------------------------------------------
# If neither key is present the chatbot uses the built-in grounded retrieval
# engine, which composes answers strictly from the uploaded document.
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "").strip()
OPENAI_MODEL = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")

# OCR -----------------------------------------------------------------------
TESSERACT_CMD = os.environ.get("TESSERACT_CMD", "").strip() or None
