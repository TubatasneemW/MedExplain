"""End-to-end API smoke test against a running backend."""
import json
import sys
from pathlib import Path

import httpx

BASE = "http://127.0.0.1:8000"
SAMPLES = Path(__file__).resolve().parent.parent / "samples"
FAILURES = []


def check(name, cond, detail=""):
    status = "PASS" if cond else "FAIL"
    print(f"[{status}] {name} {detail}")
    if not cond:
        FAILURES.append(name)


def main():
    c = httpx.Client(base_url=BASE, timeout=60)
    health = c.get("/api/health").json()
    check("health", c.get("/api/health").status_code == 200, str(health))

    suffix = str(int(__import__("time").time()))
    email = f"smoke{suffix}@example.com"
    r = c.post("/api/auth/register", json={"name": "Smoke Tester", "email": email, "password": "supersecret1"})
    check("register", r.status_code == 200, r.text[:120])
    token = r.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = c.get("/api/auth/me", headers=headers)
    check("me", me.status_code == 200 and me.json()["email"] == email)

    with open(SAMPLES / "sample_report.pdf", "rb") as fh:
        up = c.post(
            "/api/documents/upload",
            headers=headers,
            files={"file": ("Annual Health Report.pdf", fh, "application/pdf")},
        )
    check("report upload", up.status_code == 200, up.text[:200])
    report = up.json()
    check("report classified", report["kind"] == "report", report.get("kind", ""))
    check("report abnormal>0", report["abnormal_count"] > 0, str(report.get("abnormal_count")))

    detail = c.get(f"/api/documents/{report['id']}", headers=headers).json()
    an = detail["analysis"]
    sections = an["sections"]
    check("summary text", len(sections["summary"]) > 80)
    check("abnormal section", len(sections["abnormal_values"]) >= 4, str(len(sections["abnormal_values"])))
    check("tests parsed", len(sections["test_results"]) >= 15, str(len(sections["test_results"])))
    check("terminology extracted", len(sections["terminology"]) >= 3, str(len(sections["terminology"])))
    check("discuss points", len(sections["discuss"]) >= 3)
    check("highlights exist", len(an["highlights"]) >= 10, str(len(an["highlights"])))
    cats = {h["category"] for h in an["highlights"]}
    check("highlight categories", {"abnormal", "normal"} <= cats or "abnormal" in cats, str(cats))
    check("highlight rect format", all(isinstance(h["rects"][0], list) and len(h["rects"][0]) == 4 for h in an["highlights"][:5]))
    check("page dims", len(an["page_dimensions"]) == 2)
    check("chunks for RAG", len(an["chunks"]) > 10)

    with open(SAMPLES / "sample_prescription.pdf", "rb") as fh:
        up2 = c.post(
            "/api/documents/upload",
            headers=headers,
            files={"file": ("prescription.pdf", fh, "application/pdf")},
        )
    check("prescription upload", up2.status_code == 200, up2.text[:200])
    presc = up2.json()
    check("prescription classified", presc["kind"] == "prescription", presc.get("kind", ""))
    check("prescription medicines", presc["medicine_count"] >= 4, str(presc.get("medicine_count")))

    pdet = c.get(f"/api/documents/{presc['id']}", headers=headers).json()["analysis"]
    meds = pdet["medicines"]
    names = [m["name"] for m in meds]
    check("paracetamol card", "Paracetamol" in names, str(names))
    check("dosage preserved", any(m.get("dosage") == "500 mg" for m in meds), json.dumps([m.get("dosage") for m in meds]))
    check("frequency parsed", any(m.get("frequency") for m in meds))
    check("uncertainty flagging exists", isinstance(pdet["stats"]["uncertain_medicines"], int))
    check("med card fields", all(m.get("purpose") and m.get("mechanism") and m.get("sideEffects") and m.get("precautions") for m in meds))

    # typed prescription path
    typed = c.post(
        "/api/documents/prescriptions/text",
        headers=headers,
        json={"text": "Tab Azithromycin 500 mg OD x 3 days\nTab Cetirizine 10 mg HS x 5 days\nAdvice: rest and fluids"},
    )
    check("typed prescription", typed.status_code == 200 and typed.json()["medicine_count"] >= 2, typed.text[:160])

    # chat (grounded engine)
    qs = [
        ("What does my hemoglobin level mean?", ["hemoglobin", "10.8"]),
        ("Summarize my entire report.", ["summary", "report"]),
        ("Why is this value important?", [""]),
    ]
    for question, needles in qs:
        ans = c.post(f"/api/chat/{report['id']}", headers=headers, json={"question": question})
        ok = ans.status_code == 200
        body = ans.json() if ok else {}
        hit = ok and all(n.lower() in body.get("answer", "").lower() for n in needles if n)
        check(f"chat: {question[:28]}", ok and hit, str(body)[:160])
    hist = c.get(f"/api/chat/{report['id']}/messages", headers=headers)
    check("chat history persisted", hist.status_code == 200 and len(hist.json()) >= 6, str(len(hist.json())))

    med_chat = c.post(f"/api/chat/{presc['id']}", headers=headers, json={"question": "Explain my paracetamol medicine"})
    check("chat medicine", med_chat.status_code == 200 and "paracetamol" in med_chat.json()["answer"].lower(), med_chat.text[:160])

    # dictionary
    d = c.get("/api/dictionary", params={"q": "hemoglobin"}, headers=headers)
    check("dictionary search", d.status_code == 200 and any(i["type"] == "test" for i in d.json()["items"]))
    d2 = c.get("/api/dictionary", params={"q": "para"}, headers=headers)
    check("dictionary medicines", any(i["type"] == "medicine" for i in d2.json()["items"]))

    # stats
    stats = c.get("/api/documents/stats/summary", headers=headers)
    s = stats.json()
    check("stats", stats.status_code == 200 and s["reports"] >= 1 and s["prescriptions"] >= 2 and s["abnormal_values"] > 0, json.dumps(s)[:200])

    # compare
    with open(SAMPLES / "sample_report.pdf", "rb") as fh:
        up3 = c.post(
            "/api/documents/upload",
            headers=headers,
            files={"file": ("Second Panel Report.pdf", fh, "application/pdf")},
        )
    cmp_r = c.get(
        "/api/documents/compare",
        params={"ids": f"{report['id']},{up3.json()['id']}"},
        headers=headers,
    )
    cbody = cmp_r.json()
    check("compare rows", cmp_r.status_code == 200 and len(cbody["rows"]) >= 15, str(len(cbody.get("rows", []))))

    # summary pdf download
    pdf_r = c.get(f"/api/documents/{report['id']}/summary.pdf", headers=headers)
    check(
        "summary pdf",
        pdf_r.status_code == 200 and pdf_r.headers["content-type"] == "application/pdf" and pdf_r.content[:4] == b"%PDF",
        str(len(pdf_r.content)),
    )

    # file serving + list + delete
    f = c.get(f"/api/documents/{report['id']}/file", headers=headers)
    check("file serve", f.status_code == 200 and f.content[:4] == b"%PDF")
    lst = c.get("/api/documents", params={"page": 1, "page_size": 5}, headers=headers)
    check("list documents", lst.status_code == 200 and lst.json()["total"] >= 4)
    filt = c.get("/api/documents", params={"kind": "prescription", "q": ""}, headers=headers)
    check("list filter kind", all(i["kind"] == "prescription" for i in filt.json()["items"]))
    dele = c.delete(f"/api/documents/{up3.json()['id']}", headers=headers)
    check("delete document", dele.status_code == 200)
    lst2 = c.get("/api/documents", headers=headers)
    check("delete persisted", lst2.json()["total"] == lst.json()["total"] - 1)

    print("\nRESULT:", "ALL PASS" if not FAILURES else f"{len(FAILURES)} FAILURES -> {FAILURES}")
    sys.exit(1 if FAILURES else 0)


if __name__ == "__main__":
    main()
