"""Document-grounded chat endpoints."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user
from ..models import ChatMessage, Document, User
from ..schemas import ChatAskIn, ChatAskOut, ChatMessageOut, ChatSource
from ..services import rag

router = APIRouter()


def _own_doc(doc_id: str, user: User, db: Session) -> Document:
    doc = db.get(Document, doc_id)
    if not doc or doc.user_id != user.id:
        raise HTTPException(404, "Document not found.")
    return doc


def _msg_out(m: ChatMessage) -> ChatMessageOut:
    created = m.created_at
    iso = created.isoformat() if isinstance(created, datetime) else str(created)
    return ChatMessageOut(
        id=m.id,
        role=m.role,
        content=m.content,
        sources=[ChatSource(**s) for s in (m.sources or [])],
        created_at=iso,
    )


@router.get("/chat/{doc_id}/messages", response_model=list[ChatMessageOut])
def list_messages(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _own_doc(doc_id, user, db)
    msgs = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.document_id == doc_id)
        .order_by(ChatMessage.created_at, ChatMessage.id)
    ).all()
    return [_msg_out(m) for m in msgs]


@router.post("/chat/{doc_id}", response_model=ChatAskOut)
def ask(
    doc_id: str,
    payload: ChatAskIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = _own_doc(doc_id, user, db)
    history = [
        {"role": m.role, "content": m.content}
        for m in db.scalars(
            select(ChatMessage)
            .where(ChatMessage.document_id == doc_id)
            .order_by(ChatMessage.created_at, ChatMessage.id)
        ).all()
    ]
    answer_text, sources, engine = rag.answer(
        payload.question, doc.analysis or {}, history, lang=payload.lang or "en"
    )
    db.add(ChatMessage(document_id=doc_id, role="user", content=payload.question))
    db.add(
        ChatMessage(
            document_id=doc_id,
            role="assistant",
            content=answer_text,
            sources=[dict(s) for s in sources],
        )
    )
    db.commit()
    return ChatAskOut(answer=answer_text, sources=[ChatSource(**s) for s in sources], engine=engine)
