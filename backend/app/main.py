"""FastAPI application entrypoint."""
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .db import Base, engine
from .routers import auth, chat, dictionary, documents

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="MedExplain API", version="1.0.0")

# Comma-separated extra origins via MEDEXPLAIN_CORS_ORIGINS env var
# (e.g. "https://myapp.netlify.app,https://myapp.vercel.app").
import os  # noqa: E402

_extra_origins = [
    o.strip()
    for o in os.environ.get("MEDEXPLAIN_CORS_ORIGINS", "").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        *_extra_origins,
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _init_db() -> None:
    Base.metadata.create_all(bind=engine)
    # Warm the knowledge bases so first request is fast.
    from .services import medkb, terminology  # noqa: F401


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "llm": bool(config.GEMINI_API_KEY or config.OPENAI_API_KEY),
        "ocr": _ocr_available(),
    }


def _ocr_available() -> bool:
    try:
        import pytesseract

        from .services import ocr

        return ocr.check_tesseract()
    except Exception:
        return False


app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(documents.router, prefix="/api", tags=["documents"])
app.include_router(chat.router, prefix="/api", tags=["chat"])
app.include_router(dictionary.router, prefix="/api", tags=["dictionary"])


# --- Single-container mode: serve the built React app -----------------------
# When frontend_dist/ exists next to the repo root (production Docker image),
# FastAPI serves the SPA and falls back to index.html for client routes.
from pathlib import Path  # noqa: E402

from fastapi.responses import FileResponse  # noqa: E402

DIST_DIR = Path(__file__).resolve().parents[2] / "frontend_dist"

if DIST_DIR.is_dir():
    index_html = DIST_DIR / "index.html"

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            from fastapi import HTTPException

            raise HTTPException(status_code=404)
        candidate = DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(index_html)
