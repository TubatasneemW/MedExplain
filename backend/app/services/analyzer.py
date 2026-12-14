"""Report / prescription analysis engine.

Produces the full analysis payload consumed by the frontend:
sections, test tables, medicines, coordinate-anchored highlights and chunks
for retrieval.
"""
from __future__ import annotations

import re

from . import medkb, terminology
from .pdf_extract import ExtractedDoc, Line, PageData, full_line_rect, rect_for_substring

CATEGORY_ABNORMAL = "abnormal"      # red
CATEGORY_FINDING = "finding"         # yellow
CATEGORY_TERM = "term"              # blue
CATEGORY_NORMAL = "normal"           # green

SKIP_LABEL_RE = re.compile(
    r"(name|age|sex|gender|address|phone|email|plot|lake|road|date|time|urn|mrn|uhid|"
    r"accession|reg\b|registered|reported|referred|clinician|patient|years|\bage\b|method|"
    r"specimen|sample|type\b|collected|received|barcode|technolog|pathologist|signature|"
    r"page|laboratory|diagnostic|accredited|verified|electronically|generated|id\b|no\.|"
    r"interpretation|impression\b\s*$|advice\b\s*$)",
    re.IGNORECASE,
)

NUMBER_RE = re.compile(r"(?<![\w.])\d+(?:\.\d+)?")
RANGE_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)")
LESS_RE = re.compile(r"(?:<|less than|upto|up to)\s*(\d+(?:\.\d+)?)", re.I)
GREATER_RE = re.compile(r"(?:>|greater than|more than|above)\s*(\d+(?:\.\d+)?)", re.I)
FLAG_RE = re.compile(r"\(\s*(high|low|h|l|abnormal|a|\*)\s*\)|\b(high|low|abnormal)\b(?![a-z])", re.I)
UNIT_RE = re.compile(r"\b(g/dl|mg/dl|mmol/l|u/l|iu/l|iu/ml|ng/ml|pg/ml|ug/dl|ug/ml|mg/l|%"
                     r"|fl|pg|mm/hr|million/ul|/ul|/hpf|ratio|mm3|cells/cumm|titer|%\b)", re.I)

FINDING_KEYWORDS = [
    "impression", "conclusion", "finding", "remark", "observation", "diagnosis",
    "history", "complaint", "reveal", "detected", "seen", "suggest", "lesion",
    "mass", "nodule", "fracture", "calculus", "stone", "cyst", "effusion",
    "enlarged", "swelling", "tenderness", "raised", "reduced", "evidence of",
    "prolapse", "hernia", "blockage", "stenosis", "regurgitation", "arrhythmia",
    "murmur", "wheeze", "crepit", "rash", "edema", "pallor", "icterus",
    "cyanosis", "clubbing", "lymphadenopathy", "hepatomegaly", "splenomegaly",
    "anemia", "anaemia", "leukocytosis", "leucocytosis", "deficiency",
    "elevated", "noted", "advised", "recommended", "counseling", "warranting",
    "indicates", "correlation", "follow up", "review after", "advice",
]
NORMAL_FINDING_RE = re.compile(
    r"(no abnormality|nothing abnormal|within normal limits|no significant|"
    r"no focal|no evidence|no free fluid|normal study|unremarkable|not detected|"
    r"no lesion|no mass|no calculus|nil noteworthy)",
    re.I,
)

IMPRESSION_RE = re.compile(r"\b(impression|conclusion|findings|remarks|observation|advice|diagnosis)\b", re.I)


def _split_label_value(line_text: str) -> tuple[str | None, float | None, str | None, int]:
    """Split a report row into label, first numeric value, following unit and
    the character offset just past the value token."""
    nums = list(NUMBER_RE.finditer(line_text))
    if not nums:
        return None, None, None, 0
    first = nums[0]
    # the label is the text before the first plausible value token
    label = line_text[: first.start()].strip(" .:-\t")
    label = re.sub(r"[^A-Za-z0-9 ()/+%-]", "", label).strip()
    if len(label) < 3 or SKIP_LABEL_RE.search(label):
        return None, None, None, 0
    value = float(first.group())
    unit = None
    after = line_text[first.end(): first.end() + 22]
    mu = UNIT_RE.search(after)
    if mu and mu.start() <= 4:
        unit = mu.group(0).lower()
    return label, value, unit, first.end()


def _find_reference(line_text: str, label: str, value_end: int) -> tuple[str | None, float | None, float | None]:
    """Locate the reference range strictly AFTER the value token, so a result
    column is never mistaken for a range, then fall back to dictionary ranges."""
    tail = line_text[value_end:]
    mr = RANGE_RE.search(tail)
    if mr:
        low, high = float(mr.group(1)), float(mr.group(2))
        if low < high:
            return f"{mr.group(1)}-{mr.group(2)}", low, high
    ml = LESS_RE.search(tail)
    if ml:
        return f"<{ml.group(1)}", 0.0, float(ml.group(1))
    mg = GREATER_RE.search(tail)
    if mg:
        return f">{mg.group(1)}", float(mg.group(1)), None
    entry = terminology.resolve_test_entry(label)
    if entry and entry.get("ref"):
        low, high = terminology.parse_reference(entry["ref"])
        return entry["ref"], low, high
    return None, None, None


def _flag_status(line_text: str) -> str | None:
    m = FLAG_RE.search(line_text)
    if not m:
        return None
    token = (m.group(1) or m.group(2) or "").lower()
    if token in ("high", "h", "*"):
        return "high"
    if token in ("low", "l"):
        return "low"
    return "abnormal"


def _status_text(status: str, value: float, unit: str | None, ref: str | None) -> str:
    unit_txt = f" {unit}" if unit else ""
    if ref:
        base = f"Your value of {value}{unit_txt} sits outside the reference range ({ref}) printed in the report."
        if status == "high":
            return base + " It is higher than the range, which usually needs a doctor's interpretation alongside your symptoms."
        if status == "low":
            return base + " It is lower than the range, which can have several everyday causes as well as medical ones."
        return base
    return f"The report marks this value ({value}{unit_txt}) as outside the expected range."


_ACRONYM_TOKENS = {
    "hba1c", "ldl", "hdl", "vldl", "tsh", "t3", "t4", "ft4", "mcv", "mch",
    "mchc", "esr", "crp", "psa", "ana", "tibc", "inr", "aptt", "wbc", "rbc",
    "sgpt", "sgot", "alp", "ggt", "bun", "psa", "na+", "k+", "hco3",
}


def _dedupe_tests(rows: list[dict]) -> list[dict]:
    def richness(t: dict) -> tuple[int, int]:
        return (1 if t.get("reference") else 0, 1 if t.get("status") in ("high", "low", "abnormal", "normal") else 0)

    out: list[dict] = []
    index: dict[tuple[str, int], dict] = {}
    for t in rows:
        key = (re.sub(r"[^a-z0-9]", "", str(t.get("name", "")).lower()), int(t.get("page", 1)))
        if not key[0]:
            continue
        prev = index.get(key)
        if prev is None or richness(t) > richness(prev):
            if prev is not None:
                out.remove(prev)
            index[key] = t
            out.append(t)
    return out


def _display(term: str) -> str:
    if len(term) <= 4:
        return term.upper()
    tokens = [
        tok.upper() if tok.lower() in _ACRONYM_TOKENS else tok.capitalize()
        for tok in term.split()
    ]
    return " ".join(tokens)


def analyze_pdf_document(extract: ExtractedDoc, title: str) -> dict:
    highlights: list[dict] = []
    tests: list[dict] = []
    findings: list[dict] = []
    terms_out: list[dict] = []
    discuss: list[str] = []
    seen_terms: set[str] = set()
    term_pages: dict[str, tuple[dict, int]] = {}
    hid = 0

    full_text_lines: list[str] = []
    chunk_pages: list[tuple[str, int]] = []

    for page in extract.pages:
        for line in page.lines:
            full_text_lines.append(line.text)
            chunk_pages.append((line.text, page.index))
            label, value, unit, value_end = _split_label_value(line.text)
            status: str | None = None
            entry = terminology.resolve_test_entry(label) if label else None
            term_entry = entry
            conf = 1.0 if entry else 0.0

            if label and value is not None:
                ref_text, low, high = _find_reference(line.text, label, value_end)
                flag = _flag_status(line.text)
                if ref_text or flag or (term_entry and term_entry.get("type") == "test" and conf >= 0.6):
                    if flag:
                        status = "high" if flag == "high" else ("low" if flag == "low" else "abnormal")
                    elif low is not None or high is not None:
                        if high is not None and value > high:
                            status = "high"
                        elif low is not None and value < low:
                            status = "low"
                        else:
                            status = "normal"
                    else:
                        status = "unknown"
                    status_label = {
                        "high": "Above range", "low": "Below range",
                        "normal": "Within range", "abnormal": "Flagged abnormal",
                        "unknown": "Range not stated",
                    }[status]
                    explanation = term_entry["plain"] if term_entry else (
                        "This row reports a measured value from your document."
                    )
                    measures = term_entry.get("measures") if term_entry else None
                    test_item = {
                        "name": _display(term_entry["term"]) if term_entry and term_entry.get("type") == "test" else label.title(),
                        "raw_label": label,
                        "value": value,
                        "unit": unit or (term_entry.get("unit") if term_entry else None),
                        "reference": ref_text or (term_entry.get("ref") if term_entry else None),
                        "status": status,
                        "status_label": status_label,
                        "page": page.index + 1,
                        "measures": measures,
                        "explanation": explanation,
                    }
                    tests.append(test_item)
                    if status in ("high", "low", "abnormal"):
                        highlights.append({
                            "id": None, "page": page.index, "category": CATEGORY_ABNORMAL,
                            "rects": [full_line_rect(line, page.height)],
                            "text": line.text,
                            "title": test_item["name"],
                            "explanation": _status_text(status, value, unit, ref_text) + " " + explanation,
                            "meta": {"kind": "test", "name": test_item["name"], "value": value,
                                     "unit": unit, "reference": ref_text, "status": status},
                        })
                        discuss.append(
                            f"Ask your doctor about your {test_item['name']} result of {value}"
                            f"{(' ' + unit) if unit else ''} against the stated range "
                            f"({ref_text or 'range not printed on the report'}) and what may explain it."
                        )
                    elif status == "normal":
                        highlights.append({
                            "id": None, "page": page.index, "category": CATEGORY_NORMAL,
                            "rects": [full_line_rect(line, page.height)],
                            "text": line.text, "title": test_item["name"],
                            "explanation": f"This result ({value}{(' ' + unit) if unit else ''}) falls inside the expected range, meaning the test did not show a problem here. {explanation}",
                            "meta": {"kind": "test", "name": test_item["name"], "status": "normal"},
                        })
                    if term_entry:
                        term_pages[term_entry["term"]] = (term_entry, page.index + 1)
                    continue  # row handled

            # narrative lines
            low_text = line.text.lower()
            is_impression = bool(IMPRESSION_RE.search(line.text))
            hits = [k for k in FINDING_KEYWORDS if k in low_text]
            normal_hit = NORMAL_FINDING_RE.search(line.text)
            if len(line.text) > 8 and (hits or (is_impression and len(line.text) > 16)):
                if normal_hit:
                    explanation = (
                        "The document states that nothing abnormal was found in this part of the examination. "
                        "This is a normal observation, not a problem."
                    )
                    category = CATEGORY_NORMAL
                else:
                    matched_terms = terminology.find_terms_in_text(line.text)
                    gloss = f" {matched_terms[0]['plain']}" if matched_terms else ""
                    explanation = (
                        "The document records this as a notable observation. In plain words it describes something "
                        "the examiner saw that they considered worth writing down." + gloss
                    )
                    category = CATEGORY_FINDING
                    findings.append({
                        "text": line.text, "page": page.index + 1,
                        "explanation": explanation,
                        "normal": bool(normal_hit),
                    })
                    if not normal_hit:
                        discuss.append(
                            "Ask your doctor what this observation means for you: \"" + line.text.strip()[:140] + "\""
                        )
                highlights.append({
                    "id": None, "page": page.index, "category": category,
                    "rects": [full_line_rect(line, page.height)],
                    "text": line.text, "title": "Observation",
                    "explanation": explanation,
                    "meta": {"kind": "finding"},
                })
                for t_entry in terminology.find_terms_in_text(line.text):
                    term_pages.setdefault(t_entry["term"], (t_entry, page.index + 1))
                continue

            # terminology highlight (blue) on remaining informative lines
            matched_terms = terminology.find_terms_in_text(line.text)
            for term_entry_item in matched_terms:
                if term_entry_item["term"] in seen_terms:
                    continue
                seen_terms.add(term_entry_item["term"])
                term_pages.setdefault(term_entry_item["term"], (term_entry_item, page.index + 1))
                terms_out.append({
                    "term": _display(term_entry_item["term"]),
                    "category": "test" if term_entry_item.get("type") == "test" else "concept",
                    "measures": term_entry_item.get("measures"),
                    "explanation": term_entry_item["plain"],
                    "page": page.index + 1,
                })
                start = line.text.lower().find(term_entry_item["term"].lower())
                rect = None
                if start >= 0:
                    rect = rect_for_substring(line, page.height, start, start + len(term_entry_item["term"]))
                highlights.append({
                    "id": None, "page": page.index, "category": CATEGORY_TERM,
                    "rects": [rect] if rect else [full_line_rect(line, page.height)],
                    "text": line.text, "title": _display(term_entry_item["term"]),
                    "explanation": term_entry_item["plain"],
                    "meta": {"kind": "term", "term": term_entry_item["term"]},
                })
                break  # one term highlight per line keeps the canvas readable

    # deduplicate test rows parsed from visually merged/duplicated lines,
    # keeping the richest reading per normalized test name and page
    tests = _dedupe_tests(tests)

    # comprehensive terminology coverage for the document text
    for term, (entry, page_no) in term_pages.items():
        if term in seen_terms:
            continue
        seen_terms.add(term)
        terms_out.append({
            "term": _display(term),
            "category": "test" if entry.get("type") == "test" else "concept",
            "measures": entry.get("measures"),
            "explanation": entry["plain"],
            "page": page_no,
        })

    # medicines mentioned anywhere in the document
    med_items = medkb.find_medicines_in_text("\n".join(full_text_lines))
    medicines_payload: list[dict] = []
    for it in med_items:
        med = it["medicine"]
        medicines_payload.append(_medicine_card(med, None, None, None, None, None, 1.0, "", False))

    abnormal = [t for t in tests if t["status"] in ("high", "low", "abnormal")]
    normal = [t for t in tests if t["status"] == "normal"]
    uncertain_meds = [m for m in medicines_payload if m.get("uncertain")]

    summary = _compose_summary(
        kind="report", title=title, pages=extract.page_count,
        tests=tests, abnormal=abnormal, findings=findings,
        medicines=medicines_payload, lines=full_text_lines,
    )

    discuss.extend(
        [
            "Take this summary with you to your next appointment so nothing important is missed.",
            "MedExplain explains documents in plain language; only your treating doctor can interpret results for your specific health situation.",
        ]
    )
    for m in uncertain_meds:
        discuss.append(
            f"The name \"{m['name']}\" was matched with limited confidence. Confirm the exact medicine and dose with your pharmacist or doctor before acting on it."
        )

    for i, h in enumerate(highlights):
        h["id"] = i
    return {
        "kind": "report",
        "page_dimensions": [
            {"index": p.index, "width": p.width, "height": p.height} for p in extract.pages
        ],
        "highlights": highlights,
        "sections": {
            "summary": summary,
            "important_findings": findings,
            "abnormal_values": abnormal,
            "terminology": terms_out,
            "test_results": tests,
            "discuss": discuss,
        },
        "medicines": medicines_payload,
        "chunks": [{"text": t, "page": p + 1} for t, p in chunk_pages if len(t) > 3],
        "stats": {
            "tests": len(tests),
            "abnormal": len(abnormal),
            "normal": len(normal),
            "findings": len(findings),
            "terms": len(terms_out),
            "medicines": len(medicines_payload),
            "uncertain_medicines": len(uncertain_meds),
        },
        "warnings": [],
    }


def analyze_prescription_text(text: str, title: str, extract: ExtractedDoc | None = None) -> dict:
    """Analyze OCR/plain prescription text; PDF prescriptions also get highlights."""
    items = medkb.extract_prescription_items(text)
    medicines: list[dict] = []
    uncertain_lines: list[str] = []
    seen_terms: set[str] = set()
    terms_out: list[dict] = []
    highlights: list[dict] = []
    hid = 0

    raw_lines = [re.sub(r"\s+", " ", ln).strip() for ln in re.split(r"[\n\r;]+", text) if ln.strip()]

    for item in items:
        med = item["medicine"]
        card = _medicine_card(
            med, item["dosage"], item["frequency"], item["duration"],
            item.get("quantity"), item["raw_line"], item["confidence"],
            item["raw_line"], item["uncertain"],
        )
        medicines.append(card)
        if item["uncertain"]:
            uncertain_lines.append(item["raw_line"] or med["name"])

    page_dims: list[dict] = []
    chunk_rows: list[tuple[str, int]] = []
    if extract is not None:
        page_dims = [{"index": p.index, "width": p.width, "height": p.height} for p in extract.pages]
        for page in extract.pages:
            for line in page.lines:
                chunk_rows.append((line.text, page.index + 1))
                low = line.text.lower()
                if any(alias.lower() in low for alias in _alias_stream()):
                    highlights.append({
                        "id": None, "page": page.index, "category": CATEGORY_FINDING,
                        "rects": [full_line_rect(line, page.height)],
                        "text": line.text, "title": "Prescribed medicine",
                        "explanation": "This line lists a medicine with its directions as written by the prescriber. See the Medicines tab for the plain-language explanation.",
                        "meta": {"kind": "medicine_line"},
                    })
                for term_entry in terminology.find_terms_in_text(line.text):
                    if term_entry["term"] in seen_terms:
                        continue
                    seen_terms.add(term_entry["term"])
                    terms_out.append({
                        "term": _display(term_entry["term"]),
                        "category": "abbreviation" if len(term_entry["term"]) <= 4 else "concept",
                        "measures": None,
                        "explanation": term_entry["plain"],
                        "page": page.index + 1,
                    })
                    start = line.text.lower().find(term_entry["term"].lower())
                    rect = rect_for_substring(line, page.height, start, start + len(term_entry["term"])) if start >= 0 else None
                    highlights.append({
                        "id": None, "page": page.index, "category": CATEGORY_TERM,
                        "rects": [rect] if rect else [full_line_rect(line, page.height)],
                        "text": line.text, "title": _display(term_entry["term"]),
                        "explanation": term_entry["plain"],
                        "meta": {"kind": "term", "term": term_entry["term"]},
                    })
                    break

    findings = [
        {
            "text": ln, "page": 1,
            "explanation": "An instruction line from the prescription. Directions written by the prescriber apply exactly as written.",
            "normal": False,
        }
        for ln in raw_lines
        if re.search(r"\b(advice|follow|diet|rest|investigation|diagnosis|complaint)\b", ln, re.I)
    ]

    discuss = [
        "Confirm every medicine name and dose with your pharmacist, especially any flagged as uncertain.",
        "Tell your doctor about all medicines you already take, to avoid interactions.",
        "Do not stop, restart, or change any prescribed dose without medical advice.",
    ]
    warnings = []
    if uncertain_lines:
        warnings.append(
            "Some handwriting could not be matched confidently. These entries are flagged and must be verified with your pharmacist or doctor before use."
        )

    summary = _compose_summary(
        kind="prescription", title=title,
        pages=extract.page_count if extract else 0,
        tests=[], abnormal=[], findings=findings, medicines=medicines, lines=raw_lines,
    )

    for i, h in enumerate(highlights):
        h["id"] = i
    return {
        "kind": "prescription",
        "page_dimensions": page_dims,
        "highlights": highlights,
        "sections": {
            "summary": summary,
            "important_findings": findings,
            "abnormal_values": [],
            "terminology": terms_out,
            "test_results": [],
            "discuss": discuss,
        },
        "medicines": medicines,
        "chunks": (
            [{"text": t, "page": p} for t, p in chunk_rows if len(t) > 3]
            if extract is not None
            else [{"text": ln, "page": 1} for ln in raw_lines if len(ln) > 3]
        ),
        "stats": {
            "tests": 0, "abnormal": 0, "normal": 0, "findings": len(findings),
            "terms": len(terms_out), "medicines": len(medicines),
            "uncertain_medicines": len(uncertain_lines),
        },
        "warnings": warnings,
    }


def _alias_stream() -> list[str]:
    out: list[str] = []
    for med in medkb.all_medicines():
        out.append(med["name"].lower())
        out.extend(a.lower() for a in med.get("aliases", []) if len(a) >= 5)
    return out


def _medicine_card(med, dosage, frequency, duration, quantity, why_line, confidence, raw_line, uncertain) -> dict:
    return {
        "name": med["name"],
        "drugClass": med["class"],
        "purpose": med["purpose"],
        "mechanism": med["mechanism"],
        "sideEffects": med["sideEffects"],
        "precautions": med["precautions"],
        "dosage": dosage,           # exactly as written; never modified
        "frequency": frequency,
        "duration": duration,
        "quantity": quantity,
        "confidence": confidence,
        "uncertain": bool(uncertain),
        "raw_line": raw_line or "",
    }


def _compose_summary(kind, title, pages, tests, abnormal, findings, medicines, lines) -> str:
    if kind == "prescription":
        named = ", ".join(m["name"] for m in medicines[:6]) or "no recognizable medicine names"
        more = f" and {len(medicines) - 6} more" if len(medicines) > 6 else ""
        return (
            f"This document is a prescription titled \"{title}\". "
            f"The system recognized {len(medicines)} medicine entry entries: {named}{more}. "
            "Each medicine is explained in plain language in the Medicines section, with the dose kept exactly as written. "
            "Entries the system could not read confidently are flagged for confirmation with your pharmacist."
        )
    ab_names = ", ".join(t["name"] for t in abnormal[:8]) or "none"
    more_ab = f", and {len(abnormal) - 8} more" if len(abnormal) > 8 else ""
    findings_txt = ""
    notable = [f for f in findings if not f["normal"]]
    if notable:
        findings_txt = " The report also records notable observations, including: \"" + notable[0]["text"][:160] + "\"."
    elif findings:
        findings_txt = " The report's observations state that no abnormality was noted."
    med_txt = ""
    if medicines:
        med_txt = f" Medicines mentioned in the document: {', '.join(m['name'] for m in medicines[:5])}."
    return (
        f"This document is a medical report titled \"{title}\" spanning {pages} page(s). "
        f"The analysis identified {len(tests)} measurable test rows, of which {len(abnormal)} fall outside the reference ranges printed in the report: {ab_names}{more_ab}. "
        f"{findings_txt}{med_txt} "
        "The sections below explain every test, flag abnormal values, translate the medical terminology used, and list questions worth raising with your doctor."
    )
