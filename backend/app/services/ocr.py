"""OCR for prescription images via pytesseract when Tesseract is installed."""
from ..config import TESSERACT_CMD


def check_tesseract() -> bool:
    try:
        import pytesseract

        if TESSERACT_CMD:
            pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
        version = pytesseract.get_tesseract_version()
        return bool(version)
    except Exception:
        return False


def ocr_image(path: str) -> tuple[str, bool]:
    """Return (text, available). Never guesses: if OCR is unavailable the
    caller surfaces a clear safety error to the user."""
    if not check_tesseract():
        return "", False
    import pytesseract
    from PIL import Image

    if TESSERACT_CMD:
        pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
    text_parts: list[str] = []
    with Image.open(path) as img:
        # Try the image as-is and a high-contrast grayscale variant, keep the richer result.
        gray = img.convert("L")
        candidates = [img, gray]
        best = ""
        for candidate in candidates:
            try:
                out = pytesseract.image_to_string(candidate, config="--psm 6")
            except Exception:
                out = ""
            if len(out) > len(best):
                best = out
        text_parts.append(best)
    return "\n".join(text_parts).strip(), True
