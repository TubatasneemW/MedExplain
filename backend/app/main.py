"""FastAPI application entrypoint."""
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .db import Base, engine
from .routers import auth, chat, dictionary, documents

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="MedExplain API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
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
