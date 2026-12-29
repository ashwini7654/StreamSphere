import hashlib
import json
import os
import shutil
import subprocess
from dataclasses import dataclass


@dataclass(frozen=True)
class RenditionSpec:
    profile: str
    codec: str
    bitrate_kbps: int
    manifest_key: str


@dataclass(frozen=True)
class TranscodeOutput:
    mode: str  # "ffmpeg" | "deterministic_mock"
    duration_seconds: int
    width: int
    height: int
    codec: str
    renditions: list[RenditionSpec]
    thumbnail_key: str
    thumbnail_width: int
    thumbnail_height: int


def has_ffmpeg_binaries() -> bool:
    return bool(shutil.which("ffprobe") and shutil.which("ffmpeg"))


def _probe_with_ffprobe(local_path: str) -> tuple[int, int, int, str] | None:
    if not os.path.exists(local_path):
        return None
    try:
        proc = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration:stream=width,height,codec_name",
                "-of",
                "json",
                local_path,
            ],
            capture_output=True,
            text=True,
            timeout=10,
            check=True,
        )
        data = json.loads(proc.stdout)
        duration = int(float(data.get("format", {}).get("duration", 0)))
        streams = data.get("streams", [])
        video = next((s for s in streams if "width" in s), {})
        return (
            max(duration, 1),
            int(video.get("width", 1920)),
            int(video.get("height", 1080)),
            str(video.get("codec_name", "h264")),
        )
    except Exception:
        return None


def extract_and_transcode(
    *,
    storage_key: str,
    checksum_sha256: str,
    file_size_bytes: int,
) -> TranscodeOutput:
    """
    Extract metadata and produce HLS rendition/thumbnail specs.
    Uses ffprobe/ffmpeg when binaries and local file are available;
    otherwise uses a deterministic mock fallback for fast, reproducible local/CI runs.
    """
    base_slug = storage_key.replace("raw/", "").rsplit("/", 1)[0] or "asset"
    digest_int = int(hashlib.sha256(checksum_sha256.encode("utf-8")).hexdigest()[:8], 16)

    if has_ffmpeg_binaries():
        probed = _probe_with_ffprobe(storage_key)
        if probed is not None:
            duration, width, height, codec = probed
            return TranscodeOutput(
                mode="ffmpeg",
                duration_seconds=duration,
                width=width,
                height=height,
                codec=codec,
                renditions=[
                    RenditionSpec("480p", "h264", 1200, f"hls/{base_slug}/480p/index.m3u8"),
                    RenditionSpec("720p", "h264", 2800, f"hls/{base_slug}/720p/index.m3u8"),
                    RenditionSpec("1080p", "h264", 5500, f"hls/{base_slug}/1080p/index.m3u8"),
                ],
                thumbnail_key=f"thumbnails/{base_slug}/primary.jpg",
                thumbnail_width=1280,
                thumbnail_height=720,
            )

    # Deterministic mock fallback when FFmpeg binaries are absent
    mock_duration = max(60, min(7200, (file_size_bytes // 50_000) + (digest_int % 300)))
    return TranscodeOutput(
        mode="deterministic_mock",
        duration_seconds=mock_duration,
        width=1920,
        height=1080,
        codec="h264",
        renditions=[
            RenditionSpec("480p", "h264", 1200, f"hls/{base_slug}/480p/index.m3u8"),
            RenditionSpec("720p", "h264", 2800, f"hls/{base_slug}/720p/index.m3u8"),
            RenditionSpec("1080p", "h264", 5500, f"hls/{base_slug}/1080p/index.m3u8"),
        ],
        thumbnail_key=f"thumbnails/{base_slug}/primary.jpg",
        thumbnail_width=1280,
        thumbnail_height=720,
    )
