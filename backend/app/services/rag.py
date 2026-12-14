"""RAG chat engine: retrieve chunks, then answer grounded in the document.

If an LLM key is configured the retrieved context is handed to the provider.
Otherwise a deterministic grounded composer builds the answer from the
retrieved passages plus the structured analysis (tests, terminology,
medicines) so every claim traces back to the uploaded document.
"""
from __future__ import annotations

import re

from . import llm, terminology, translate
from .retrieval import ChunkIndex


def _norm(q: str) -> str:
    return re.sub(r"[^a-z0-9 ]", " ", q.lower()).strip()


def _contains_any(q: str, words: list[str]) -> bool:
    nq = f" {_norm(q)} "
    return any(f" {w} " in nq for w in words)


def is_summary_request(q: str) -> bool:
    return _contains_any(q, ["summary", "summarize", "summarise", "overview", "whole report", "entire report", "main findings"])


def is_terminology_request(q: str) -> bool:
    return _contains_any(q, ["what is", "what does", "meaning of", "explain the term", "terminology", "define", "stands for"])


def is_medicine_request(q: str) -> bool:
    return _contains_any(q, ["medicine", "medication", "drug", "tablet", "prescription", "dose", "dosage", "side effect"])


def is_comparison_request(q: str) -> bool:
    return _contains_any(q, ["compare", "difference between", "versus", " vs ", "higher or lower"])


def is_test_request(q: str) -> bool:
    return _contains_any(q, ["value", "level", "result", "my ", "range", "normal", "abnormal", "why is"])


def answer(question: str, analysis: dict, history: list[dict], lang: str = "en") -> tuple[str, list[dict], str]:
    lang = translate.normalize_lang(lang, question)
    chunks: list[dict] = analysis.get("chunks", []) or []
    index = ChunkIndex(chunks)
    retrieved = index.search(question, k=8 if is_summary_request(question) else 6)
    context = "\n".join(
        f"[Page {c.get('page', 1)}] {c.get('text', '')}" for c in retrieved[:8]
    )

    if llm.llm_available():
        text = llm.ask_llm(question, context, history, lang=lang)
        if text:
            return text.strip(), _sources_from(retrieved), "llm"

    sources = _sources_from(retrieved)
    if not sources:
        sources = _fallback_sources(question, analysis)
    grounded = _grounded_answer(question, analysis, retrieved)
    if lang != "en":
        translated = translate.translate_text(grounded, lang)
        if translated:
            return translated, sources, "grounded"
    return grounded, sources, "grounded"


def _fallback_sources(question: str, analysis: dict) -> list[dict]:
    """Attach citation pages even when lexical retrieval missed the question's
    spelling (e.g., 'hemoglobin' vs a report printed as 'Haemoglobin')."""
    nq = _norm(question)
    probes = {w for w in nq.split() if len(w) > 3}
    alias_probes = set()
    sections = analysis.get("sections", {}) or {}
    for t in sections.get("test_results", []) or []:
        for w in _norm(str(t.get("name", "")) + " " + str(t.get("raw_label", ""))).split():
            alias_probes.add(w)
    probes |= {p for p in alias_probes if p in nq}
    chunks = analysis.get("chunks", []) or []
    out: list[dict] = []
    for c in chunks:
        text_l = str(c.get("text", "")).lower()
        if probes and any(p in text_l for p in probes):
            out.append({"page": int(c.get("page", 1)), "text": str(c.get("text", ""))[:180]})
            if len(out) >= 2:
                break
    if not out and chunks:
        out.append({"page": int(chunks[0].get("page", 1)), "text": str(chunks[0].get("text", ""))[:180]})
    return out


def _sources_from(retrieved: list[dict]) -> list[dict]:
    seen: set[tuple[int, str]] = set()
    out: list[dict] = []
    for c in retrieved[:4]:
        key = (int(c.get("page", 1)), c.get("text", "")[:80])
        if key in seen:
            continue
        seen.add(key)
        out.append({"page": int(c.get("page", 1)), "text": c.get("text", "")[:180]})
    return out


def _grounded_answer(question: str, analysis: dict, retrieved: list[dict]) -> str:
    sections = analysis.get("sections", {}) or {}
    medicines = analysis.get("medicines", []) or []
    tests = sections.get("test_results", []) or []
    abnormal = sections.get("abnormal_values", []) or []
    terms = sections.get("terminology", []) or []
    nq = _norm(question)

    # 1) summary requests --------------------------------------------------
    if is_summary_request(question):
        base = sections.get("summary", "")
        extra = ""
        if abnormal:
            names = ", ".join(f"{t['name']} ({t['value']}{(' ' + t['unit']) if t.get('unit') else ''})" for t in abnormal[:5])
            extra = f" Values outside the reference range include: {names}."
        if medicines:
            extra += f" Medicines referenced: {', '.join(m['name'] for m in medicines[:5])}."
        return (base + extra + " This summary is drawn only from your uploaded document; pages cited below.").strip()

    # 2) terminology requests ----------------------------------------------
    if is_terminology_request(question):
        q_words = [w for w in nq.split() if len(w) > 2]
        best = None
        for entry in terms:
            score = sum(1 for w in q_words if w in _norm(entry.get("term", "")))
            if score and (best is None or score > best[0]):
                best = (score, entry)
        if best is None:
            for probe in q_words:
                hit = terminology.lookup_fuzzy(probe)
                if hit:
                    best = (1, {"term": hit[0]["term"].title(), "explanation": hit[0]["plain"], "page": None})
                    break
        if best is not None:
            entry = best[1]
            # anchor the gloss to this document's measured row when present
            value_line = ""
            q_words = [w for w in nq.split() if len(w) > 2]
            for t in tests:
                hay = _norm(f"{t.get('name','')} {t.get('raw_label','')}")
                if any(w in hay for w in q_words):
                    unit = f" {t['unit']}" if t.get("unit") else ""
                    ref = f" against the report's reference range of {t['reference']}" if t.get("reference") else ""
                    value_line = (
                        f"Your report records {t.get('name')} at {t['value']}{unit}{ref} "
                        f"({t.get('status_label', 'status not stated')}), on page {t.get('page', 1)}. "
                    )
                    break
            page_note = f" (mentioned on page {entry['page']} of your document)." if entry.get("page") else "."
            return f"{value_line}{entry['term']}: {entry['explanation']}{page_note} Ask your doctor how this applies to your results."
        if retrieved:
            top = retrieved[0]
            return (
                "That exact term is not defined in the terminology extracted from your document. "
                f"The closest passage from your report (page {top.get('page', 1)}) reads: \"{top.get('text', '')[:200]}\". "
                "Ask your doctor to confirm what this wording means for you."
            )

    # 3) medicine requests ---------------------------------------------------
    if is_medicine_request(question):
        if medicines:
            hits = [
                m for m in medicines
                if any(w in _norm(m["name"]) for w in nq.split() if len(w) > 3)
            ] or medicines[:2]
            parts = []
            for m in hits[:2]:
                dose = f" Written dosage in your document: {m['dosage']}" if m.get("dosage") else ""
                freq = f", {m['frequency']}" if m.get("frequency") else ""
                parts.append(
                    f"{m['name']} ({m.get('drugClass', 'medicine')}): {m.get('purpose', '')} "
                    f"It works like this: {m.get('mechanism', '')}{dose}{freq}. "
                    f"Common side effects: {'; '.join(m.get('sideEffects', [])[:3])}."
                )
            return " ".join(parts) + " MedExplain does not suggest changing any prescribed dose; confirm specifics with your pharmacist or doctor."
        return (
            "No medicines were recognized in this document. If your document contains a prescription, open its Medicines tab; "
            "unclear handwriting is intentionally flagged rather than guessed."
        )

    # 4) test / value requests -------------------------------------------------
    if tests:
        hits = [
            t for t in tests
            if any(w in _norm(t.get("name", "")) or w in _norm(t.get("raw_label", "")) for w in nq.split() if len(w) > 2)
        ]
        if hits:
            parts = []
            for t in hits[:2]:
                unit = f" {t['unit']}" if t.get("unit") else ""
                ref = f" against the report's reference range of {t['reference']}" if t.get("reference") else " (the report does not print a range for this test)"
                status_txt = {
                    "high": "which is above the printed range",
                    "low": "which is below the printed range",
                    "normal": "which is within the expected range",
                    "abnormal": "which the report itself flags",
                    "unknown": "whose status the report does not state",
                }.get(t.get("status", "unknown"), "")
                parts.append(
                    f"{t['name']}: your document records {t['value']}{unit}{ref}, {status_txt}. "
                    f"{t.get('explanation', '')} Page {t.get('page', 1)} of your report holds this row."
                )
            return " ".join(parts)
        if abnormal and is_test_request(question):
            first = abnormal[0]
            return (
                f"Your document's flagged results include {first['name']} at {first['value']}"
                f"{' ' + first['unit'] if first.get('unit') else ''} (reference {first.get('reference', 'not stated')}). "
                f"{first.get('explanation', '')} Your doctor can interpret it together with your symptoms; page {first.get('page', 1)} carries the original row."
            )

    # 5) comparison requests -----------------------------------------------------
    if is_comparison_request(question) and tests:
        named = [t for t in tests if any(w in _norm(t["name"]) for w in nq.split() if len(w) > 2)]
        if len(named) >= 2:
            a, b = named[0], named[1]
            return (
                f"{a['name']} was recorded at {a['value']}{' ' + a['unit'] if a.get('unit') else ''} "
                f"(status: {a.get('status_label', 'n/a')}), while {b['name']} was {b['value']}"
                f"{' ' + b['unit'] if b.get('unit') else ''} ({b.get('status_label', 'n/a')}). "
                "They measure different things, so they are not directly interchangeable; ask your doctor how they relate in your case."
            )

    # 6) generic grounded fallback -------------------------------------------------
    if retrieved:
        top = retrieved[:3]
        quoted = " ".join(f"\"{c.get('text', '')[:160]}\" (page {c.get('page', 1)})" for c in top)
        return (
            "Here is what your uploaded document says that is closest to your question: "
            f"{quoted}. If this does not cover it, try naming a specific test, medicine or term, and MedExplain will locate it in your document."
        )
    return (
        "This document did not yield readable text passages for that question. If the document is a scan, "
        "a clearer photo or a text-based PDF will let MedExplain answer precisely."
    )
