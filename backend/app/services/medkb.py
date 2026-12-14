"""Medicine knowledge base: loading, matching, dosage parsing."""
import difflib
import json
import re
from functools import lru_cache
from pathlib import Path

_DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "medicines.json"


@lru_cache(maxsize=1)
def _load() -> list[dict]:
    with open(_DATA_PATH, encoding="utf-8") as fh:
        return json.load(fh)["medicines"]


def all_medicines() -> list[dict]:
    return _load()


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]", " ", s.lower()).strip()


@lru_cache(maxsize=1)
def _alias_index() -> list[tuple[str, str]]:
    """(normalized alias, canonical name) pairs sorted longest-first."""
    pairs: list[tuple[str, str]] = []
    for med in _load():
        pairs.append((_norm(med["name"]), med["name"]))
        for alias in med.get("aliases", []):
            pairs.append((_norm(alias), med["name"]))
    pairs.sort(key=lambda p: len(p[0]), reverse=True)
    return pairs


def _med_by_name(name: str) -> dict | None:
    for med in _load():
        if med["name"].lower() == name.lower():
            return med
    return None


DOSAGE_RE = re.compile(
    r"(\d+(?:[.,]\d+)?)\s*(mg|mcg|ug|g|ml|iu)\b", re.IGNORECASE
)
FREQ_MAP = [
    (re.compile(r"\b(od|once daily|once a day|1\s*-\s*0\s*-\s*0)\b", re.I), "Once daily"),
    (re.compile(r"(\d\s*-\s*\d\s*-\s*\d)", re.I), "Marked daytime schedule (e.g., 1-0-1 = morning and night)"),
    (re.compile(r"\b(bd|bid|twice daily|twice a day)\b", re.I), "Twice daily"),
    (re.compile(r"\b(tds|tid|thrice|three times|1\s*-\s*1\s*-\s*1)\b", re.I), "Three times daily"),
    (re.compile(r"\b(qid|four times)\b", re.I), "Four times daily"),
    (re.compile(r"\b(every\s*(?:8|8\s*hours|twelve|12)\s*hours?)\b", re.I), "Every 8-12 hours"),
    (re.compile(r"\bq\d+h\b", re.I), "At fixed intervals"),
    (re.compile(r"\b(sos|as needed|when required|prn)\b", re.I), "If needed"),
    (re.compile(r"\b(hs|at bedtime|night)\b", re.I), "At bedtime"),
    (re.compile(r"\b(st|stat|immediately)\b", re.I), "Immediately (as directed)"),
]
TIMING_RE = re.compile(r"(before breakfast|after food|with food|at bedtime|empty stomach|before food)", re.I)
DURATION_RE = re.compile(
    r"(?:x\s*)?(\d+)\s*(day|days|d\b|week|weeks|wk|wks|month|months|mon)\b", re.IGNORECASE
)
QTY_RE = re.compile(r"\b(\d+)\s*(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|bottle|vial|syrup|injection|sachet|sachets)\b", re.IGNORECASE)
STRENGTH_STRIP_RE = re.compile(r"^\d+\s*(?:mg|mcg|ml|g)\b", re.I)


SUPPLEMENT_ALIASES = {"calcium", "iron", "folic acid", "vitamin b12", "vitamin d", "ors", "b12"}
LAB_CONTEXT_RE = re.compile(
    r"\b(serum|urine|reference|range|profile|panel|hemogram|fasting|/dl|/hpf|ug/dl|pg/ml|mg/dl)\b",
    re.IGNORECASE,
)


def find_medicines_in_text(text: str) -> list[dict]:
    """Detect medicines mentioned in text (report documents and hints).

    Line-aware so that lab rows such as "Serum Calcium 8.9 mg/dL" do not count
    as a medicine mention, while genuine narrative mentions still do.
    """
    lines = re.split(r"[\n\r]+", text or "")
    found: dict[str, dict] = {}
    for raw in lines:
        low = " " + _norm(raw) + " "
        for alias, canonical in _alias_index():
            if len(alias) < 4:
                continue
            if f" {alias} " in low or f" {alias}s " in low:
                if alias in SUPPLEMENT_ALIASES and LAB_CONTEXT_RE.search(raw):
                    continue
                if canonical not in found:
                    med = _med_by_name(canonical)
                    if med:
                        found[canonical] = {"medicine": med, "confidence": 1.0,
                                             "dosage": None, "frequency": None,
                                             "duration": None, "raw_line": raw.strip()[:160]}
    return list(found.values())


FORM_TOKEN_RE = re.compile(r"\b(tab\b|tabs\b|tablet|tablets|cap\b|caps\b|capsule|syp\b|syrup|inj\b|injection|drops|cream|gel|sachet|powder|suspension)\b", re.IGNORECASE)
DIRECTION_HINT_RE = re.compile(
    r"(\d\s*-\s*\d\s*-\s*\d|\bmg\b|\bml\b|\bmcg\b|\bx\b|\bod\b|\bbd\b|\btds\b|\bqid\b|\bhs\b|\bsos\b|\bbefore\b|\bafter\b|\bbedtime\b|\bday\b|\bweek\b|\bmonth\b|\bsachet\b|\btablespoon\b|\bteaspoon\b)",
    re.IGNORECASE,
)


def _frequency_of(line: str) -> str | None:
    for rx, label in FREQ_MAP:
        if rx.search(line):
            timing = TIMING_RE.search(line)
            return f"{label}, {timing.group(1).lower()}" if timing else label
    timing = TIMING_RE.search(line)
    return f"{timing.group(1).capitalize()}" if timing else None


def extract_prescription_items(text: str) -> list[dict]:
    """Extract medicine entries with dosage/frequency/duration from raw text.

    Printed prescriptions often put the directions on the line beneath the
    medicine name, so a merge pass attaches nearby direction lines to the
    medicine they belong to.
    """
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in re.split(r"[\n\r;]+", text or "") if ln.strip()]
    items: dict[str, dict] = {}

    def register(name: str, med: dict, conf: float, line: str, idx: int):
        dosage = _first(DOSAGE_RE.findall(line))
        dosage_str = f"{dosage[0].replace(',', '.')} {dosage[1].lower()}" if dosage else None
        freq = _frequency_of(line)
        dur = _first(DURATION_RE.findall(line))
        dur_str = f"{dur[0]} {_sing(dur[1].lower())}" if dur else None
        qty = _first(QTY_RE.findall(line))
        qty_str = f"{qty[0]} {_sing(qty[1].lower())}" if qty else None
        existing = items.get(med["name"])
        item = {
            "medicine": med,
            "confidence": round(conf, 3),
            "dosage": dosage_str,
            "frequency": freq,
            "duration": dur_str,
            "quantity": qty_str,
            "raw_line": line,
            "_idx": idx,
            "uncertain": conf < 0.9 or (dosage_str is None and freq is None and dur_str is None),
        }
        if existing is None or _richer(item, existing):
            items[med["name"]] = item

    for idx, line in enumerate(lines):
        norm = _norm(line)
        candidate = STRENGTH_STRIP_RE.sub("", norm).strip()
        matched_any = False
        for alias, canonical in _alias_index():
            if len(alias) < 4:
                continue
            pattern = re.compile(rf"(^|\s){re.escape(alias)}(\s|$)")
            hit_line = pattern.search(f" {candidate} ")
            hit_norm = pattern.search(f" {norm} ")
            if hit_line or hit_norm:
                med = _med_by_name(canonical)
                if med:
                    register(canonical, med, 1.0, line, idx)
                    matched_any = True
        if matched_any:
            continue
        # fuzzy fallback only for lines that look like a medicine entry
        if not FORM_TOKEN_RE.search(line):
            continue
        tokens = [t for t in re.split(r"\s+", line) if re.search(r"[A-Za-z]", t)]
        if not tokens:
            continue
        probe = " ".join(tokens[:3])
        probe_n = _norm(probe)
        best_canonical, best_score = None, 0.0
        for alias, canonical in _alias_index():
            score = difflib.SequenceMatcher(None, probe_n, alias).ratio()
            if score > best_score:
                best_canonical, best_score = canonical, score
        if best_score >= 0.78 and best_canonical:
            med = _med_by_name(best_canonical)
            if med:
                register(med["name"], med, best_score, line, idx)

    # merge direction lines that follow each medicine line and contain no
    # medicine name themselves (typical printed layout)
    alias_probe = re.compile(
        "|".join(re.escape(a) for a, _ in _alias_index() if len(a) >= 5), re.IGNORECASE
    )
    for item in list(items.values()):
        idx = item.get("_idx")
        if not isinstance(idx, int):
            continue
        for offset in (1, 2):
            j = idx + offset
            if j >= len(lines):
                break
            follow = lines[j]
            if alias_probe.search(follow):
                break
            if not DIRECTION_HINT_RE.search(follow):
                continue
            dosage = _first(DOSAGE_RE.findall(follow))
            dosage_str = f"{dosage[0].replace(',', '.')} {dosage[1].lower()}" if dosage else None
            freq = _frequency_of(follow)
            dur = _first(DURATION_RE.findall(follow))
            dur_str = f"{dur[0]} {_sing(dur[1].lower())}" if dur else None
            qty = _first(QTY_RE.findall(follow))
            qty_str = f"{qty[0]} {_sing(qty[1].lower())}" if qty else None
            item["dosage"] = item.get("dosage") or dosage_str
            item["frequency"] = item.get("frequency") or freq
            item["duration"] = item.get("duration") or dur_str
            item["quantity"] = item.get("quantity") or qty_str
            item["raw_line"] = (item["raw_line"] + " | " + follow).strip(" |")
            item["uncertain"] = item["confidence"] < 0.9 or (
                not item.get("dosage") and not item.get("frequency") and not item.get("duration")
            )
            break

    out = list(items.values())
    out.sort(key=lambda it: -it["confidence"])
    for it in out:
        it.pop("_idx", None)
    return out

    out = list(items.values())
    out.sort(key=lambda it: -it["confidence"])
    return out


def _richer(a: dict, b: dict) -> bool:
    keys = ("dosage", "frequency", "duration", "quantity")
    return sum(bool(a[k]) for k in keys) > sum(bool(b[k]) for k in keys)


def _first(seq):
    for item in seq:
        return item
    return None


def _sing(unit: str) -> str:
    if unit.endswith("s") and not unit.endswith("ss"):
        return unit[:-1]
    mapping = {"tabs": "tablet", "caps": "capsule", "wk": "week", "wks": "weeks",
               "mon": "month", "d": "day"}
    return mapping.get(unit, unit)
