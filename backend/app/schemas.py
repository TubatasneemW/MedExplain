"""Pydantic schemas."""
from typing import Any, Literal, Optional

from pydantic import BaseModel, EmailStr, Field


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class PasswordChangeIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class UserOut(BaseModel):
    id: str
    name: str
    email: EmailStr
    created_at: str


class AuthOut(BaseModel):
    token: str
    user: UserOut


class DocBrief(BaseModel):
    id: str
    kind: Literal["report", "prescription"]
    title: str
    filename: str
    page_count: int
    size_bytes: int
    status: str
    created_at: str
    abnormal_count: int = 0
    medicine_count: int = 0
    finding_count: int = 0


class DocListOut(BaseModel):
    items: list[DocBrief]
    total: int
    page: int
    page_size: int


class ChatAskIn(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    lang: Optional[Literal["en", "hi", "kn"]] = "en"


class ChatSource(BaseModel):
    page: int
    text: str


class ChatMessageOut(BaseModel):
    id: str
    role: str
    content: str
    sources: list[ChatSource]
    created_at: str


class ChatAskOut(BaseModel):
    answer: str
    sources: list[ChatSource]
    engine: str  # "llm" | "grounded"


class DictionaryEntry(BaseModel):
    term: str
    type: str  # terminology | test | medicine
    explanation: str
    extra: Optional[dict[str, Any]] = None


class DictionaryOut(BaseModel):
    items: list[DictionaryEntry]
    total: int


class LocalizedSummaryOut(BaseModel):
    lang: str
    translated: bool
    summary: str
    important_findings: list[dict[str, Any]]
    discuss: list[str]


class StatsOut(BaseModel):
    documents: int
    reports: int
    prescriptions: int
    abnormal_values: int
    medicines: int
    chat_messages: int
    activity: list[dict[str, Any]]


class PrescriptionTextInput(BaseModel):
    text: str = Field(min_length=5)
    title: Optional[str] = None


class CompareRow(BaseModel):
    test: str
    unit: Optional[str] = None
    reference: Optional[str] = None
    values: dict[str, Optional[str]]


class CompareOut(BaseModel):
    documents: list[DocBrief]
    rows: list[CompareRow]
    shared_abnormal: list[str]
