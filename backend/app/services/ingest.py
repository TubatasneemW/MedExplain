"""Document ingestion: store file, classify, analyze, persist."""
from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile

from .. import config
from ..models import Document
from . import analyzer, medkb
from .classify import classify_text
from .ocr import ocr_image
from .pdf_extract import extract_pdf

ALLOWED_EXT = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}

MIME_BY_EXT = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}


def _pretty_title(stem: str) -> str:
    name = re.sub(r"[_\-]+", " ", stem).strip()
    return (name[:90] or "Untitled document")


def _record(user_id, kind, title, filename, stored_path, mime, pages, size, analysis, status="ready"):
    doc = Document(
        user_id=user_id,
        kind=kind,
        title=title,
        filename=filename,
        stored_path=str(stored_path),
        mime=mime,
        page_count=pages,
        size_bytes=size,
        status=status,
        analysis=analysis,
    )
    return doc


def ingest_upload(user_id: str, upload: UploadFile) -> Document:
    original = upload.filename or "document"
    ext = Path(original).suffix.lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(415, "Unsupported file type. Upload a PDF or an image (PNG, JPG, WEBP).")
    data = upload.file.read()
    if not data:
        raise HTTPException(422, "The uploaded file is empty.")
    stored_dir = Path(config.UPLOAD_DIR) / user_id
    stored_dir.mkdir(parents=True, exist_ok=True)
    stored = stored_dir / f"{uuid.uuid4().hex}{ext}"
    stored.write_bytes(data)
    size = len(data)
    title = _pretty_title(Path(original).stem)
    mime = MIME_BY_EXT[ext]

    if ext == ".pdf":
        try:
            extract = extract_pdf(str(stored))
        except Exception:
            stored.unlink(missing_ok=True)
            raise HTTPException(422, "The PDF could not be parsed. It may be corrupted or password-protected.")
        text = extract.full_text
        if len(text.strip()) < 30:
            stored.unlink(missing_ok=True)
            raise HTTPException(
                422,
                "This PDF has no readable text layer (likely a scan). Export a text-based PDF, or upload the scan as an image prescription.",
            )
        med_hits = bool(medkb.find_medicines_in_text(text))
        kind = classify_text(text, original, has_medicines=med_hits)
        if kind == "prescription":
            analysis = analyzer.analyze_prescription_text(text, title, extract)
            pages = extract.page_count
        else:
            analysis = analyzer.analyze_pdf_document(extract, title)
            pages = extract.page_count
        return _record(user_id, kind, title, original, stored, mime, pages, size, analysis)

    # image → prescription path only, via OCR
    text, available = ocr_image(str(stored))
    if not available:
        stored.unlink(missing_ok=True)
        raise HTTPException(
            422,
            "Image OCR is not configured on this server (Tesseract not found). Install Tesseract or use the paste-text option for prescriptions; MedExplain will not guess handwriting.",
        )
    if len(text.strip()) < 10:
        stored.unlink(missing_ok=True)
        raise HTTPException(422, "No readable text was found in the image. Try a sharper, well-lit photo.")
    analysis = analyzer.analyze_prescription_text(text, title, None)
    analysis["ocr_text"] = text
    return _record(user_id, "prescription", title, original, stored, mime, 1, size, analysis)


def ingest_prescription_text(user_id: str, text: str, title: str | None) -> Document:
    analysis = analyzer.analyze_prescription_text(text, title or "Typed prescription", None)
    analysis["ocr_text"] = text
    return _record(
        user_id=user_id,
        kind="prescription",
        title=title or "Typed prescription",
        filename="typed-prescription.txt",
        stored_path="",
        mime="text/plain",
        pages=1,
        size=len(text.encode("utf-8")),
        analysis=analysis,
    )
