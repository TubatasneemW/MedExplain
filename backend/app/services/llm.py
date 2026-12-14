"""Optional LLM providers (Gemini / OpenAI).

When no key is configured MedExplain answers with its grounded retrieval
engine instead, so the chatbot still works fully offline.
"""
import httpx

from .. import config

SYSTEM_PROMPT = (
    "You are MedExplain, an assistant that explains a patient's own uploaded medical document "
    "in plain, non-technical language. Answer ONLY from the provided document context; if the "
    "answer is not present, say so plainly. Never diagnose, never recommend changing medication "
    "or doses, and always mention the page numbers that support your answer. Keep answers under "
    "220 words, warm and clear."
)


def llm_available() -> bool:
    return bool(config.GEMINI_API_KEY or config.OPENAI_API_KEY)


def provider_name() -> str:
    if config.GEMINI_API_KEY:
        return "gemini"
    if config.OPENAI_API_KEY:
        return "openai"
    return "none"


def ask_llm(question: str, context: str, history: list[dict], lang: str = "en") -> str | None:
    try:
        if config.GEMINI_API_KEY:
            return _ask_gemini(question, context, history, lang)
        if config.OPENAI_API_KEY:
            return _ask_openai(question, context, history, lang)
    except Exception:
        return None
    return None


def _history_text(history: list[dict]) -> str:
    lines = []
    for m in history[-6:]:
        role = "User" if m.get("role") == "user" else "Assistant"
        lines.append(f"{role}: {m.get('content', '')[:400]}")
    return "\n".join(lines)


def _ask_gemini(question: str, context: str, history: list[dict], lang: str = "en") -> str | None:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{config.GEMINI_MODEL}:generateContent?key={config.GEMINI_API_KEY}"
    )
    prompt = (
        f"{SYSTEM_PROMPT}\n\nConversation so far:\n{_history_text(history)}\n\n"
        f"Document context (with page numbers):\n{context}\n\nPatient question: {question}"
    )
    from . import translate

    instruction = translate.llm_chat_language_instruction(lang)
    if instruction:
        prompt += f"\n\n{instruction}"
    payload = {"contents": [{"parts": [{"text": prompt}]}]}
    resp = httpx.post(url, json=payload, timeout=45)
    resp.raise_for_status()
    data = resp.json()
    try:
        return data["candidates"][0]["content"]["parts"][0]["text"]
    except Exception:
        return None


def _ask_openai(question: str, context: str, history: list[dict], lang: str = "en") -> str | None:
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for m in history[-6:]:
        role = "user" if m.get("role") == "user" else "assistant"
        messages.append({"role": role, "content": str(m.get("content", ""))[:800]})
    messages.append(
        {
            "role": "user",
            "content": (
                f"Document context (with page numbers):\n{context}\n\n"
                f"Patient question: {question}"
            ),
        }
    )
    from . import translate

    instruction = translate.llm_chat_language_instruction(lang)
    if instruction:
        messages[0]["content"] += f"\n\n{instruction}"
    resp = httpx.post(
        "https://api.openai.com/v1/chat/completions",
        headers={"Authorization": f"Bearer {config.OPENAI_API_KEY}"},
        json={"model": config.OPENAI_MODEL, "messages": messages, "temperature": 0.2},
        timeout=45,
    )
    resp.raise_for_status()
    data = resp.json()
    try:
        return data["choices"][0]["message"]["content"]
    except Exception:
        return None
