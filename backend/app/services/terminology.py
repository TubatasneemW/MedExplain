"""Medical terminology / test metadata knowledge base."""
import json
import re
from functools import lru_cache
from pathlib import Path

from ..config import BASE_DIR  # noqa: F401

_DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "terminology.json"


@lru_cache(maxsize=1)
def _load() -> list[dict]:
    with open(_DATA_PATH, encoding="utf-8") as fh:
        return json.load(fh)["terms"]


def all_terms() -> list[dict]:
    return _load()


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]", " ", s.lower()).strip()


@lru_cache(maxsize=1)
def _index() -> dict[str, dict]:
    idx: dict[str, dict] = {}
    for entry in _load():
        keys = [entry["term"]] + list(entry.get("aliases", []))
        for key in keys:
            idx[_norm(key)] = entry
    return idx


def lookup(name: str) -> dict | None:
    """Exact / alias lookup for a test or terminology entry."""
    if not name:
        return None
    return _index().get(_norm(name))


def resolve_test_entry(label: str | None) -> dict | None:
    """Resolve a report-row label to a known test entry: exact alias, then the
    label without parentheticals, then progressively shorter word prefixes,
    and only last a similarity match (strict threshold)."""
    if not label:
        return None
    norm = _norm(label)
    direct = _index().get(norm)
    if direct:
        return direct
    stripped = _norm(re.sub(r"\([^)]*\)", " ", label))
    if stripped:
        direct = _index().get(stripped)
        if direct:
            return direct
    words = [w for w in (stripped or norm).split() if len(w) > 1]
    for n in range(min(5, len(words)), 1, -1):
        probe = " ".join(words[:n])
        hit = _index().get(probe)
        if hit:
            return hit
    fuzzy = lookup_fuzzy(label)
    return fuzzy[0] if fuzzy else None


def lookup_fuzzy(name: str) -> tuple[dict, float] | None:
    """Return (entry, confidence) using token overlap scoring."""
    import difflib

    target = _norm(name)
    if not target:
        return None
    direct = _index().get(target)
    if direct:
        return direct, 1.0
    best_key, best_score = None, 0.0
    for key in _index():
        if not key:
            continue
        score = difflib.SequenceMatcher(None, target, key).ratio()
        # token-subset bonus ("hemoglobin (hb)" style rows)
        if target in key or key in target:
            score = max(score, 0.75)
        if score > best_score:
            best_key, best_score = key, score
    if best_key and best_score >= 0.68:
        return _index()[best_key], round(best_score, 3)
    return None


_SHORT_ALLOWED = {"od", "bd", "tds", "qid", "sos", "hs", "prn", "stat", "t3", "t4", "ft4", "k+", "na+", "hco3"}


def find_terms_in_text(text: str) -> list[dict]:
    """Find dictionary terms that literally appear in free text."""
    results: list[dict] = []
    seen: set[str] = set()
    low = f" {re.sub(r'[^a-z0-9 ]', ' ', text.lower())} "
    for entry in _load():
        keys = [entry["term"]] + list(entry.get("aliases", []))
        for key in keys:
            norm_key = _norm(key)
            if len(norm_key) < 3 and norm_key not in _SHORT_ALLOWED:
                continue
            needle = f" {norm_key} "
            if needle in low and entry["term"] not in seen:
                seen.add(entry["term"])
                results.append(entry)
                break
    return results


def parse_reference(ref_text: str | None) -> tuple[float | None, float | None]:
    """Parse '13.0-17.0', '<200', '>40', '30-100' into (low, high)."""
    if not ref_text:
        return None, None
    text = ref_text.replace("–", "-").strip()
    m = re.search(r"(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)", text)
    if m:
        return float(m.group(1)), float(m.group(2))
    m = re.search(r"<\s*(\d+(?:\.\d+)?)", text)
    if m:
        return 0.0, float(m.group(1))
    m = re.search(r">\s*(\d+(?:\.\d+)?)", text)
    if m:
        return float(m.group(1)), None
    return None, None
