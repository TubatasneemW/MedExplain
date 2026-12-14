"""Medical dictionary search across terminology and medicines."""
from fastapi import APIRouter

from ..schemas import DictionaryOut
from ..services import medkb, terminology, translate

router = APIRouter()


@router.get("/dictionary", response_model=DictionaryOut)
def search_dictionary(q: str = "", limit: int = 24, lang: str = "en"):
    lang = translate.normalize_lang(lang)
    query = q.strip().lower()
    items = []
    if query:
        for entry in terminology.all_terms():
            hay = " ".join([entry["term"]] + entry.get("aliases", [])).lower()
            if query in hay:
                items.append(
                    {
                        "term": entry["term"].title(),
                        "type": "test" if entry.get("type") == "test" else "terminology",
                        "explanation": entry["plain"],
                        "extra": {
                            "measures": entry.get("measures"),
                            "unit": entry.get("unit"),
                            "reference": entry.get("ref"),
                        },
                    }
                )
        for med in medkb.all_medicines():
            hay = " ".join([med["name"]] + med.get("aliases", [])).lower()
            if query in hay:
                items.append(
                    {
                        "term": med["name"],
                        "type": "medicine",
                        "explanation": med["purpose"] + " " + med["mechanism"],
                        "extra": {
                            "drugClass": med["class"],
                            "sideEffects": med["sideEffects"],
                            "precautions": med["precautions"],
                        },
                    }
                )
    else:
        for entry in terminology.all_terms()[:14]:
            items.append(
                {
                    "term": entry["term"].title(),
                    "type": "test" if entry.get("type") == "test" else "terminology",
                    "explanation": entry["plain"],
                    "extra": {"measures": entry.get("measures"), "unit": entry.get("unit"), "reference": entry.get("ref")},
                }
            )
    items = items[: max(1, min(limit, len(items)))]

    if lang != "en":
        # Prefer stored translations when the knowledge base provides them,
        # otherwise translate on demand (bounded to keep responses fast).
        for it in items[:12]:
            tr = translate.translate_text(it["explanation"], lang)
            if tr:
                it["explanation"] = tr
    return DictionaryOut(items=items, total=len(items))
