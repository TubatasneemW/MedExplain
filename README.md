# MedExplain — AI-Powered Medical Report Understanding System

MedExplain turns medical reports and prescriptions into plain language. It keeps the original
document on screen, highlights what matters with colour-coded evidence anchored to exact PDF
coordinates, explains every test, term and medicine in everyday words, and lets you ask a
chatbot questions that are answered **only from your own document**, with the supporting page
cited.

> Scope of use: MedExplain is an educational explanation tool. It does not diagnose disease and
> never recommends changing a medicine or dose. Unclear readings are flagged for confirmation
> with a pharmacist or doctor rather than guessed.

---

## Feature map (against the project specification)

| Specification requirement | Where it lives |
| --- | --- |
| Two-panel analysis view: original PDF left, plain-language explanation right | `frontend/src/pages/DocumentView.tsx` (desktop grid) |
| PDF page navigation | `frontend/src/components/PdfViewer.tsx` (prev/next, page x/y) |
| Colour-coded highlighting with coordinates: red = out of range, yellow = important finding, blue = terminology, green = normal | Backend produces PDF-space rects in `app/services/pdf_extract.py` + `app/services/analyzer.py`; frontend overlays them on the pdf.js canvas |
| Click a highlighted sentence → explanation appears in the right panel | `DocumentView` keeps a selected-highlight card at the top of the summary panel |
| Summary sections: overall summary, important findings, abnormal values, terminology, test results, points to discuss with the doctor | `app/services/analyzer.py` → `analysis.sections`; rendered as accordions in `DocumentView` |
| Prescription upload (PDF/image), OCR, medicine identification, dosage/frequency/duration, verification, plain-language explanation | `app/services/ocr.py`, `app/services/medkb.py`, `app/services/analyzer.py:analyze_prescription_text` |
| Medicine card: name, why prescribed, what it does, side effects, precautions, dosage as written | `frontend/src/components/MedicineCard.tsx` + `app/data/medicines.json` |
| Safety: never guess unclear names or alter dosages; flag uncertain readings | Uncertainty flagging in `medkb.extract_prescription_items`; amber banners in the UI; explicit warnings in `analysis.warnings` |
| RAG chatbot grounded in the uploaded document, source page cited | `app/services/rag.py` + `app/services/retrieval.py` (chunk retrieval) + `frontend/src/components/ChatPanel.tsx`; optional Gemini/OpenAI in `app/services/llm.py` |
| Document classification (report vs prescription) | `app/services/classify.py` |
| Mobile: tabs for Report / Summary / Medicines / Chat | `DocumentView` renders a fixed bottom tab bar below the `lg` breakpoint; desktop uses side-by-side panels |
| Multiple document upload | Dashboard multi-file dropzone uploads sequentially and opens each analysis |
| Report history | `/api/documents` list with search, kind filter and pagination |
| Download summary as PDF | `/api/documents/{id}/summary.pdf` (fpdf2 export in `app/services/export_pdf.py`) |
| Medical dictionary search | `/api/dictionary` + `frontend/src/pages/DictionaryPage.tsx` |
| Compare several reports | `/api/documents/compare` + `frontend/src/pages/ComparePage.tsx` |
| Privacy: authentication, per-user storage, access control | JWT auth in `app/security.py`, ownership checks on every document route, files stored under `uploads/<user_id>/` |

## Technology stack

- **Frontend:** React 18 + TypeScript, Vite, Tailwind CSS, Framer Motion (entrance/scroll
  reveals, staggered hero, tab morphing, toasts, typing dots), Lucide icons, Recharts
  (activity area chart, flagged-values bar chart), pdf.js (`pdfjs-dist`) for in-app PDF
  rendering with highlight overlays.
- **Backend:** Python 3.11, FastAPI, SQLAlchemy, JWT (PyJWT) with scrypt password hashing,
  PyMuPDF (text + word coordinates), pytesseract (optional OCR), fpdf2 (summary PDF export),
  httpx (optional LLM providers), numpy (lexical TF-IDF retrieval).
- **Database:** SQLite by default (zero-config), PostgreSQL-ready through `DATABASE_URL`.
- **Knowledge assets:** curated medical terminology/test dataset (`app/data/terminology.json`)
  and medicine knowledge base (`app/data/medicines.json`).

## Folder structure

```
medexplain/
├── README.md
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app + CORS + startup
│   │   ├── config.py          # paths, DB URL, JWT, LLM/OCR env config
│   │   ├── db.py, models.py, schemas.py, security.py, deps.py
│   │   ├── routers/           # auth, documents, chat, dictionary
│   │   ├── services/          # pdf_extract, classify, analyzer, medkb,
│   │   │                      # terminology, ocr, retrieval, rag, llm,
│   │   │                      # ingest, export_pdf
│   │   └── data/              # terminology.json, medicines.json
│   ├── samples/               # generated sample report + prescription PDFs
│   ├── tools/                 # make_samples.py, api_smoke_test.py
│   ├── uploads/               # per-user uploaded documents (runtime)
│   ├── data_db/               # SQLite database (runtime)
│   └── requirements.txt
└── frontend/
    ├── index.html, vite.config.ts, tailwind.config.js, tsconfig.json
    └── src/
        ├── api/               # axios client + shared types
        ├── store/auth.tsx     # auth context (JWT in localStorage)
        ├── components/        # AppHeader, PdfViewer, ChatPanel,
        │                      # MedicineCard, ui (toasts/reveal/counter)
        └── pages/             # Landing, Login/Register, Dashboard,
                               # DocumentView, DictionaryPage,
                               # ComparePage, SettingsPage, NotFound
```

## Installation

Prerequisites: Python 3.11+, Node.js 18+ (built with Node 24).

```bash
# backend
cd medexplain/backend
pip install -r requirements.txt

# frontend
cd ../frontend
npm install
```

Optional extras (documented, never required):

```bash
# Real LLM answers for the chatbot (otherwise the grounded engine answers offline):
pip install nothing extra — set GEMINI_API_KEY or OPENAI_API_KEY (see below).

# Dense sentence embeddings for retrieval (otherwise lexical TF-IDF retrieval is used):
pip install sentence-transformers
set MEDEXPLAIN_EMBEDDINGS=1
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite file under `backend/data_db/medexplain.db` | Set to a PostgreSQL DSN (e.g. `postgresql+psycopg2://user:pass@localhost/medexplain`) for production. |
| `MEDEXPLAIN_JWT_SECRET` | dev value | **Change this in production.** Signs session tokens. |
| `MEDEXPLAIN_TOKEN_TTL_MINUTES` | `43200` | Session lifetime. |
| `MEDEXPLAIN_UPLOAD_DIR` | `backend/uploads/` | Where uploaded documents are stored, per user subfolder. |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | unset / `gemini-2.0-flash` | If set, chat answers are generated by Gemini over the retrieved document context, still page-cited and constrained to the document. |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | unset / `gpt-4o-mini` | Alternative provider, same grounding contract. Gemini takes precedence. |
| `TESSERACT_CMD` | unset | Full path to the Tesseract executable for prescription-image OCR (see below). |
| `MEDEXPLAIN_EMBEDDINGS` | unset | Set to `1` to enable sentence-transformers dense retrieval when the extra is installed. |

PowerShell examples:

```powershell
$env:MEDEXPLAIN_JWT_SECRET = "a-long-random-secret"
$env:GEMINI_API_KEY = "your-key"      # optional
$env:DATABASE_URL = "postgresql+psycopg2://user:pass@localhost/medexplain"   # optional
```

### OCR note (image prescriptions)

Image prescriptions are read with Tesseract through `pytesseract`. On this machine Tesseract is
not installed, so the backend **refuses to guess**: image uploads without OCR return a clear
422 message instead of invented medicine names. To enable it, install Tesseract
(`winget install UB-Mannheim.TesseractOCR` or the UB Mannheim Windows build) and, if needed,
set `TESSERACT_CMD` to its `tesseract.exe` path. Printed **PDF** prescriptions and the
**paste-text prescription** flow in the dashboard work without OCR.

## Running the application

Two terminals (PowerShell):

```powershell
# terminal 1 — backend on http://127.0.0.1:8000
cd medexplain/backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# terminal 2 — frontend on http://localhost:5173 (proxies /api to the backend)
cd medexplain/frontend
npm run dev
```

Then open **http://localhost:5173**, create an account, and upload a document. A production
build is also verified: `npm run build` succeeds and emits `frontend/dist`.

## Testing the application

```powershell
# 1. generate fresh sample documents (report + prescription PDFs)
cd medexplain/backend
python tools/make_samples.py

# 2. with the backend running, execute the 35-check end-to-end suite:
#    auth, classification, analysis sections, highlight rects by category,
#    medicine cards with preserved dosages, chat grounding + citations,
#    dictionary, stats, compare, summary-PDF download, deletion
python tools/api_smoke_test.py
```

The smoke suite prints `[PASS]/[FAIL]` per check and exits non-zero on any failure. Sample
documents live in `backend/samples/` (`sample_report.pdf`, `sample_prescription.pdf`) and can be
dragged into the dashboard dropzone for a manual walkthrough of every screen.

## Behaviour notes

- Highlight rectangles are produced by PyMuPDF in top-left page space, flipped to pdf.js
  bottom-left user space on the backend, and converted per-viewport on the frontend, so marks
  track the rendered page at any width or zoom.
- Tests are parsed from table rows (label, value, unit, printed reference range, lab flag) and
  cross-checked against the curated test dictionary; narrative lines are classified as findings
  (yellow) or normal observations (green), and remaining dictionary terms get blue highlights.
- Chat answers cite pages and are restricted to the uploaded document; when no LLM key is set,
  the deterministic grounded composer answers from retrieved chunks and the structured analysis.
- Scanned PDFs without a text layer are rejected with guidance rather than silently misread.
- Responsive: side-by-side panels on desktop/laptop; Report / Summary / Medicines / Chat tabs on
  tablets and phones; animations honour `prefers-reduced-motion`.
