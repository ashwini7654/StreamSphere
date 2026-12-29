from app.config import get_settings

ALLOWED_MIME_TYPES = {
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
}


class MediaValidationError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def validate_media_payload(
    *,
    mime_type: str,
    file_size_bytes: int,
    storage_key: str,
    checksum_sha256: str,
    container_header_hex: str | None = None,
) -> str:
    """Validate MIME type, file size bounds, and container header integrity."""
    settings = get_settings()

    normalized_mime = mime_type.strip().lower()
    if normalized_mime not in ALLOWED_MIME_TYPES:
        raise MediaValidationError(
            "UNSUPPORTED_MEDIA_TYPE",
            f"Unsupported MIME type '{mime_type}'. Allowed: {', '.join(sorted(ALLOWED_MIME_TYPES))}",
        )

    if file_size_bytes <= 0:
        raise MediaValidationError("INVALID_FILE_SIZE", "File size must be greater than 0 bytes")

    if file_size_bytes > settings.max_media_file_size_bytes:
        raise MediaValidationError(
            "FILE_TOO_LARGE",
            f"File size {file_size_bytes} exceeds limit of {settings.max_media_file_size_bytes} bytes",
        )

    if not checksum_sha256 or len(checksum_sha256.strip()) < 8:
        raise MediaValidationError("INVALID_CHECKSUM", "A valid SHA-256 checksum is required")

    if not storage_key.strip():
        raise MediaValidationError("INVALID_STORAGE_KEY", "Storage key cannot be empty")

    if container_header_hex is not None:
        cleaned = container_header_hex.strip().lower()
        if normalized_mime in ("video/mp4", "video/quicktime"):
            # ISO BMFF 'ftyp' box signature (66747970)
            if "66747970" not in cleaned:
                raise MediaValidationError(
                    "CORRUPTED_CONTAINER",
                    "Invalid MP4/MOV container header: missing 'ftyp' signature",
                )
        elif normalized_mime == "video/webm":
            # EBML header magic bytes: 1a45dfa3
            if not cleaned.startswith("1a45dfa3"):
                raise MediaValidationError(
                    "CORRUPTED_CONTAINER",
                    "Invalid WebM container header: missing EBML signature",
                )

    return ALLOWED_MIME_TYPES[normalized_mime]
