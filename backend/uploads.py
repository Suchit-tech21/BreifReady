"""Validate the optional design / logo images a client attaches to the form."""
import base64
import binascii

MAX_FILES = 3
MAX_BYTES = 2 * 1024 * 1024
SIGNATURES = {"image/png": b"\x89PNG\r\n\x1a\n", "image/jpeg": b"\xff\xd8\xff", "image/webp": b"RIFF"}


def clean_images(files) -> list[dict]:
    """Return safe image records, or raise ValueError with a message for the client."""
    if not files:
        return []
    if not isinstance(files, list) or len(files) > MAX_FILES:
        raise ValueError(f"You can upload up to {MAX_FILES} images.")
    cleaned = []
    for f in files:
        try:
            header, encoded = f["data"].split(",", 1)
            mime = header.removeprefix("data:").removesuffix(";base64")
            raw = base64.b64decode(encoded, validate=True)
        except (KeyError, TypeError, ValueError, AttributeError, binascii.Error):
            raise ValueError("One image could not be read.")
        # check the real file contents, not only the declared type
        if mime not in SIGNATURES or not raw.startswith(SIGNATURES[mime]) or (mime == "image/webp" and raw[8:12] != b"WEBP"):
            raise ValueError("Only PNG, JPG or WEBP images are allowed.")
        if len(raw) > MAX_BYTES:
            raise ValueError("Each image must be 2 MB or smaller.")
        cleaned.append({"name": str(f.get("name") or "image")[:100], "data": f"data:{mime};base64,{encoded}"})
    return cleaned
