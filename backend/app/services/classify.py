"""Heuristic document classification: medical report vs prescription."""

REPORT_SIGNALS = [
    "reference range", "reference interval", "biological reference", "method",
    "specimen", "specimen type", "test name", "result", "units", "value",
    "hemoglobin", "leucocyte", "wbc", "platelet", "serum", "urine routine",
    "blood count", "profile", "panel", "laboratory", "pathology", "patient name",
    "accession", "referred by", "interpretation", "mg/dl", "g/dl", "u/l",
    "investigation", "report",
]

PRESCRIPTION_SIGNALS = [
    "rx", "prescription", "dr.", "dr ", "chief complaint", "diagnosis",
    "tab ", "tab.", "cap ", "cap.", "syrup", "bd", "tds", "od ", "hs",
    "1-0-1", "1-1-1", "x 5 days", "x5 days", "days)", "advice", "follow up",
    "follow-up", "sos", "stat", "chemist", "dispense", "next visit",
]

PRESCRIPTION_MED_HINT = ["tab", "cap", "syrup", "cream", "gel", "drops", "injection", "sachet"]


def classify_text(text: str, filename: str = "", has_medicines: bool = False) -> str:
    low = " " + (text or "").lower() + " "
    report_score = sum(1 for s in REPORT_SIGNALS if s in low)
    presc_score = sum(1 for s in PRESCRIPTION_SIGNALS if f" {s} " in low or f" {s}" in low)
    if has_medicines:
        presc_score += 2
    fn = filename.lower()
    if "prescription" in fn or "rx" in fn.split("-")[0]:
        presc_score += 2
    if "report" in fn or "lab" in fn or "test" in fn:
        report_score += 1
    if presc_score > report_score:
        return "prescription"
    return "report"
