"""Document endpoints: upload, list, detail, file, delete, stats, compare, export."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path


from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from fastapi import Depends, HTTPException, UploadFile

from ..db import get_db
from ..deps import get_current_user
from ..models import ChatMessage, Document, User
from ..schemas import (
    CompareOut,
    DocBrief,
    DocListOut,
    LocalizedSummaryOut,
    PrescriptionTextInput,
)
from ..services import export_pdf, translate
from ..services.ingest import ingest_prescription_text, ingest_upload

router = APIRouter()


def _brief(doc: Document) -> DocBrief:
    analysis = doc.analysis or {}
    stats = analysis.get("stats", {}) or {}
    created = doc.created_at
    iso = created.isoformat() if isinstance(created, datetime) else str(created)
    return DocBrief(
        id=doc.id,
        kind=doc.kind,
        title=doc.title,
        filename=doc.filename,
        page_count=doc.page_count,
        size_bytes=doc.size_bytes,
        status=doc.status,
        created_at=iso,
        abnormal_count=int(stats.get("abnormal", 0)),
        medicine_count=int(stats.get("medicines", 0)),
        finding_count=int(stats.get("findings", 0)),
    )


def _own_doc(doc_id: str, user: User, db: Session) -> Document:
    doc = db.get(Document, doc_id)
    if not doc or doc.user_id != user.id:
        raise HTTPException(404, "Document not found.")
    return doc


@router.post("/documents/upload", response_model=DocBrief)
async def upload_document(
    file: UploadFile,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = ingest_upload(user.id, file)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _brief(doc)


@router.post("/documents/prescriptions/text", response_model=DocBrief)
def upload_prescription_text(
    payload: PrescriptionTextInput,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = ingest_prescription_text(user.id, payload.text, payload.title)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _brief(doc)


@router.get("/documents/stats/summary")
def stats_summary(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = db.scalars(
        select(Document).where(Document.user_id == user.id).order_by(Document.created_at)
    ).all()
    reports = [d for d in docs if d.kind == "report"]
    prescriptions = [d for d in docs if d.kind == "prescription"]
    abnormal = sum(int(((d.analysis or {}).get("stats") or {}).get("abnormal", 0)) for d in docs)
    medicines = sum(int(((d.analysis or {}).get("stats") or {}).get("medicines", 0)) for d in docs)
    chat_count = db.scalar(
        select(func.count(ChatMessage.id)).where(
            ChatMessage.document_id.in_([d.id for d in docs]) if docs else None
        )
    ) or 0
    now = datetime.now(timezone.utc)
    activity: list[dict] = []
    for weeks_ago in range(7, -1, -1):
        start = now.timestamp() - (weeks_ago + 1) * 7 * 86400
        end = now.timestamp() - weeks_ago * 7 * 86400
        docs_in = [d for d in docs if start <= (d.created_at or now).timestamp() < end]
        abn_in = sum(int(((d.analysis or {}).get("stats") or {}).get("abnormal", 0)) for d in docs_in)
        activity.append(
            {
                "label": f"{(now.fromtimestamp(end)).strftime('%d %b')}",
                "documents": len(docs_in),
                "abnormal": abn_in,
            }
        )
    return {
        "documents": len(docs),
        "reports": len(reports),
        "prescriptions": len(prescriptions),
        "abnormal_values": abnormal,
        "medicines": medicines,
        "chat_messages": int(chat_count or 0),
        "activity": activity,
    }


@router.get("/documents", response_model=DocListOut)
def list_documents(
    kind: str | None = None,
    q: str | None = None,
    page: int = 1,
    page_size: int = 9,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Document).where(Document.user_id == user.id)
    if kind in ("report", "prescription"):
        stmt = stmt.where(Document.kind == kind)
    if q:
        stmt = stmt.where(Document.title.ilike(f"%{q}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    page = max(1, page)
    page_size = max(1, min(50, page_size))
    stmt = stmt.order_by(Document.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    docs = db.scalars(stmt).all()
    return DocListOut(items=[_brief(d) for d in docs], total=total, page=page, page_size=page_size)


@router.get("/documents/compare", response_model=CompareOut)
def compare_documents(
    ids: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    id_list = [i.strip() for i in ids.split(",") if i.strip()][:4]
    if len(id_list) < 2:
        raise HTTPException(400, "Select at least two documents to compare.")
    docs = []
    for doc_id in id_list:
        doc = _own_doc(doc_id, user, db)
        if doc.kind != "report":
            raise HTTPException(400, "Comparison is available for medical reports only.")
        docs.append(doc)
    rows: dict[str, dict] = {}
    order: list[str] = []
    shared_abnormal: dict[str, int] = {}
    for doc in docs:
        tests = ((doc.analysis or {}).get("sections") or {}).get("test_results", []) or []
        for t in tests:
            key = re.sub(r"\s+", " ", str(t.get("name", ""))).strip().lower()
            if not key:
                continue
            if key not in rows:
                rows[key] = {
                    "test": str(t.get("name", "")).title(),
                    "unit": t.get("unit"),
                    "reference": t.get("reference") or t.get("reference"),
                    "values": {},
                }
                order.append(key)
            row = rows[key]
            row["values"][doc.id] = (
                f"{t.get('value')}{(' ' + t['unit']) if t.get('unit') else ''}"
                f" — {t.get('status_label', '')}"
            )
            if t.get("status") in ("high", "low", "abnormal"):
                shared_abnormal[key] = shared_abnormal.get(key, 0) + 1
    return CompareOut(
        documents=[_brief(d) for d in docs],
        rows=[rows[k] for k in order],
        shared_abnormal=[rows[k]["test"] for k in shared_abnormal],
    )


@router.get("/documents/{doc_id}")
def get_document(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = _own_doc(doc_id, user, db)
    brief = _brief(doc)
    analysis = dict(doc.analysis or {})
    return {
        **brief.model_dump(),
        "analysis": analysis,
        "has_file": bool(doc.stored_path),
        "is_image": doc.mime.startswith("image/"),
        "is_typed": doc.mime.startswith("text/"),
    }


@router.get("/documents/{doc_id}/localized", response_model=LocalizedSummaryOut)
def localized_summary(
    doc_id: str,
    lang: str = "en",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Plain-language summary sections translated into Hindi/Kannada."""
    doc = _own_doc(doc_id, user, db)
    lang = translate.normalize_lang(lang)
    sections = (doc.analysis or {}).get("sections", {}) or {}
    if lang == "en":
        return LocalizedSummaryOut(
            lang="en",
            translated=False,
            summary=sections.get("summary", ""),
            important_findings=sections.get("important_findings", []) or [],
            discuss=sections.get("discuss", []) or [],
        )

    def _tr(text: str) -> str:
        out = translate.translate_text(text, lang)
        return out if out else text

    findings = []
    for f in (sections.get("important_findings", []) or [])[:8]:
        findings.append(
            {
                "text": _tr(str(f.get("text", ""))),
                "explanation": _tr(str(f.get("explanation", ""))),
                "page": f.get("page"),
            }
        )
    discuss = [_tr(str(d)) for d in (sections.get("discuss", []) or [])[:8]]
    summary_out = _tr(str(sections.get("summary", "")))
    return LocalizedSummaryOut(
        lang=lang,
        translated=summary_out != str(sections.get("summary", "")),
        summary=summary_out,
        important_findings=findings,
        discuss=discuss,
    )


@router.get("/documents/{doc_id}/file")
def get_document_file(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = _own_doc(doc_id, user, db)
    path = Path(doc.stored_path or "")
    if not doc.stored_path or not path.exists():
        raise HTTPException(404, "Stored file is not available for this document.")
    return FileResponse(path, media_type=doc.mime, filename=doc.filename)


@router.get("/documents/{doc_id}/summary.pdf")
def download_summary(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = _own_doc(doc_id, user, db)
    pdf_bytes = export_pdf.build_summary_pdf(doc.title, doc.analysis or {})
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="medexplain-summary-{doc_id}.pdf"'},
    )


@router.delete("/documents/{doc_id}")
def delete_document(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = _own_doc(doc_id, user, db)
    stored = Path(doc.stored_path or "")
    if doc.stored_path and stored.exists():
        try:
            stored.unlink()
        except OSError:
            pass
    db.delete(doc)
    db.commit()
    return {"deleted": doc_id}
