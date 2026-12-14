"""Translation helpers: Hindi (hi) and Kannada (kn) support.

Order of preference:
1. Configured LLM provider (context-aware, best quality).
2. MyMemory free translation endpoint (no key required, rate-limited).

Every function returns None when translation is unavailable so callers can
fall back to English gracefully.
"""
from __future__ import annotations

import re
from functools import lru_cache

import httpx

from .. import config

SUPPORTED = ("en", "hi", "kn")

_LANG_NAMES = {"en": "English", "hi": "Hindi", "kn": "Kannada"}

# Unicode ranges: Devanagari (Hindi/Marathi/...) and Kannada.
_DEVANAGARI = re.compile(r"[ऀ-ॿ]")
_KANNADA = re.compile(r"[ಀ-೿]")


def detect_lang(text: str) -> str:
    """Best-effort language guess from script. Defaults to English."""
    if _KANNADA.search(text):
        return "kn"
    if _DEVANAGARI.search(text):
        return "hi"
    return "en"


def normalize_lang(lang: str | None, fallback_text: str = "") -> str:
    """Coerce a requested language to a supported code.

    If the requested language is English but the user's own text is clearly
    Hindi/Kannada script, prefer the detected language.
    """
    lang = (lang or "").strip().lower()
    if lang not in SUPPORTED:
        lang = "en"
    if lang == "en" and fallback_text:
        detected = detect_lang(fallback_text)
        if detected != "en":
            return detected
    return lang


def translate_text(text: str, target: str) -> str | None:
    """Translate `text` into `target` (hi|kn). Returns None on failure."""
    target = normalize_lang(target)
    if target == "en" or not text.strip():
        return text if target == "en" else None
    if target in ("hi", "kn"):
        out = _llm_translate(text, target)
        if out:
            return out
        out = _mymemory_translate(text, target)
        if out:
            return out
    return None


def _llm_translate(text: str, target: str) -> str | None:
    """Use the configured chat provider purely as a translator."""
    try:
        if config.GEMINI_API_KEY:
            return _gemini_translate(text, target)
        if config.OPENAI_API_KEY:
            return _openai_translate(text, target)
    except Exception:
        return None
    return None


def _gemini_translate(text: str, target: str) -> str | None:
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{config.GEMINI_MODEL}:generateContent?key={config.GEMINI_API_KEY}"
    )
    prompt = (
        f"Translate the following medical explanation into {_LANG_NAMES[target]}. "
        "Keep medical terms accurate, keep numbers/units/dosages unchanged, "
        "and output ONLY the translation, no commentary.\n\n" + text[:6000]
    )
    resp = httpx.post(
        url, json={"contents": [{"parts": [{"text": prompt}]}]}, timeout=45
    )
    resp.raise_for_status()
    data = resp.json()
    return data["candidates"][0]["content"]["parts"][0]["text"].strip()


def _openai_translate(text: str, target: str) -> str | None:
    resp = httpx.post(
        "https://api.openai.com/v1/chat/completions",
        headers={"Authorization": f"Bearer {config.OPENAI_API_KEY}"},
        json={
            "model": config.OPENAI_MODEL,
            "temperature": 0.1,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        f"You are a medical translator. Translate to {_LANG_NAMES[target]}. "
                        "Keep numbers, units and dosages unchanged. Output only the translation."
                    ),
                },
                {"role": "user", "content": text[:6000]},
            ],
        },
        timeout=45,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"].strip()


@lru_cache(maxsize=512)
def _mymemory_segment(segment: str, pair: str) -> str | None:
    try:
        resp = httpx.get(
            "https://api.mymemory.translated.net/get",
            params={"q": segment, "langpair": pair},
            timeout=20,
        )
        resp.raise_for_status()
        data = resp.json()
        translated = (data.get("responseData") or {}).get("translatedText")
        if translated and "MYMEMORY WARNING" not in translated.upper():
            return translated
    except Exception:
        return None
    return None


def _mymemory_translate(text: str, target: str) -> str | None:
    """Chunked fallback via the free MyMemory endpoint (en -> hi/kn)."""
    pair = f"en|{target}"
    # Split into ~400-char sentence-ish chunks; MyMemory rejects long queries.
    sentences = re.split(r"(?<=[.!?])\s+", text)
    chunks: list[str] = []
    cur = ""
    for s in sentences:
        if len(cur) + len(s) + 1 > 400 and cur:
            chunks.append(cur)
            cur = s
        else:
            cur = f"{cur} {s}".strip()
    if cur:
        chunks.append(cur)

    out_parts: list[str] = []
    for chunk in chunks[:12]:  # cap work per call
        tr = _mymemory_segment(chunk, pair)
        if tr is None:
            return None
        out_parts.append(tr)
    if len(chunks) > 12:
        return None  # too long for the free tier; let caller keep English
    return " ".join(out_parts).strip()


def llm_chat_language_instruction(lang: str) -> str:
    """Prompt suffix telling the chat LLM which language to answer in."""
    if lang == "hi":
        return "Answer the patient in Hindi (Devanagari script)."
    if lang == "kn":
        return "Answer the patient in Kannada script."
    return ""
