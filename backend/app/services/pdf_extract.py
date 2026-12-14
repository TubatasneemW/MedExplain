"""PDF text extraction retaining page numbers and word coordinates.

Coordinates come from PyMuPDF with a top-left origin. For pdf.js (bottom-left
origin) consumers, ``to_pdf_js_rect`` flips them using the page height; the
resulting rect [x1, y1, x2, y2] can be passed straight to
``viewport.convertToViewportRectangle``.
"""
from dataclasses import dataclass, field


@dataclass
class Word:
    text: str
    x0: float
    y0: float
    x1: float
    y1: float


@dataclass
class Line:
    page: int
    text: str
    y0: float
    y1: float
    x0: float
    x1: float
    words: list[Word] = field(default_factory=list)


@dataclass
class PageData:
    index: int  # 0-based
    width: float
    height: float
    lines: list[Line] = field(default_factory=list)


@dataclass
class ExtractedDoc:
    pages: list[PageData]
    mime_kind: str  # "pdf" | "image"

    @property
    def page_count(self) -> int:
        return len(self.pages)

    @property
    def full_text(self) -> str:
        parts = []
        for page in self.pages:
            for line in page.lines:
                parts.append(line.text)
            parts.append("")
        return "\n".join(parts)


def to_pdf_js_rect(x0: float, y0: float, x1: float, y1: float, page_height: float) -> list[float]:
    """Flip a PyMuPDF top-left rect into pdf.js bottom-left user space."""
    return [x0, page_height - y1, x1, page_height - y0]


def _cluster_rows(words: list[tuple]) -> list[dict]:
    """Cluster words into visual rows by vertical overlap, ignoring PDF blocks."""
    rows: list[dict] = []
    for w in sorted(words, key=lambda t: (t[1], t[0])):
        y0, y1 = float(w[1]), float(w[3])
        h = max(1.0, y1 - y0)
        placed = False
        for row in rows:
            overlap = min(row["y1"], y1) - max(row["y0"], y0)
            if overlap > 0.45 * min(row["h"], h):
                row["words"].append(w)
                row["y0"] = min(row["y0"], y0)
                row["y1"] = max(row["y1"], y1)
                row["h"] = row["y1"] - row["y0"]
                placed = True
                break
        if not placed:
            rows.append({"y0": y0, "y1": y1, "h": h, "words": [w]})
    return rows


def extract_pdf(path: str) -> ExtractedDoc:
    import fitz  # PyMuPDF

    doc = fitz.open(path)
    pages: list[PageData] = []
    for pno in range(len(doc)):
        page = doc[pno]
        rect = page.rect
        words = page.get_text("words")  # x0,y0,x1,y1,word,block,line,word_no
        page_lines: list[Line] = []
        for row in _cluster_rows(list(words)):
            ws = sorted(row["words"], key=lambda w: w[0])
            text = " ".join(str(w[4]) for w in ws)
            if not text.strip():
                continue
            x0 = min(float(w[0]) for w in ws)
            y0 = min(float(w[1]) for w in ws)
            x1 = max(float(w[2]) for w in ws)
            y1 = max(float(w[3]) for w in ws)
            # Slightly pad vertically so the highlight band covers text.
            pad = max(1.5, (y1 - y0) * 0.18)
            page_lines.append(
                Line(
                    page=pno,
                    text=text,
                    y0=max(0.0, y0 - pad),
                    y1=y1 + pad,
                    x0=x0 - 1.0,
                    x1=x1 + 1.0,
                    words=[Word(str(w[4]), float(w[0]), float(w[1]), float(w[2]), float(w[3])) for w in ws],
                )
            )
        page_lines.sort(key=lambda ln: (ln.y0, ln.x0))
        pages.append(PageData(index=pno, width=rect.width, height=rect.height, lines=page_lines))
    doc.close()
    return ExtractedDoc(pages=pages, mime_kind="pdf")


def rect_for_substring(line: Line, page_height: float, start: int, end: int) -> list[float] | None:
    """Approximate the PDF rect covering ``line.text[start:end]``."""
    text = line.text
    if start >= end or start >= len(text):
        return None
    # Walk word offsets to find overlapping words.
    pos = 0
    hits: list[Word] = []
    for word in line.words:
        token = word.text
        token_start = text.find(token, pos)
        if token_start < 0:
            token_start = pos
        token_end = token_start + len(token)
        pos = token_end
        if token_start < end and token_end > start:
            hits.append(word)
    if not hits:
        return None
    x0 = min(w.x0 for w in hits) - 1.0
    x1 = max(w.x1 for w in hits) + 1.0
    y0 = min(w.y0 for w in hits) - 1.5
    y1 = max(w.y1 for w in hits) + 1.5
    return to_pdf_js_rect(x0, y0, x1, y1, page_height)


def full_line_rect(line: Line, page_height: float) -> list[float]:
    return to_pdf_js_rect(line.x0, line.y0, line.x1, line.y1, page_height)
