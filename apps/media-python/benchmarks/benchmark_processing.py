import json
import statistics
import time
from app.services.media_validator import validate_media_payload
from app.services.transcoder import extract_and_transcode, has_ffmpeg_binaries

SAMPLE_ASSETS = [
    {
        "storage_key": "raw/distributed-systems-at-scale/master.mp4",
        "mime_type": "video/mp4",
        "file_size_bytes": 104_857_600,
        "checksum_sha256": "sha256-bench-distributed-systems-01",
        "container_header_hex": "000000206674797069736f6d",
    },
    {
        "storage_key": "raw/orbital-horizons/master.mp4",
        "mime_type": "video/mp4",
        "file_size_bytes": 209_715_200,
        "checksum_sha256": "sha256-bench-orbital-horizons-02",
        "container_header_hex": "00000020667479706d703432",
    },
    {
        "storage_key": "raw/neon-meridian/master.webm",
        "mime_type": "video/webm",
        "file_size_bytes": 157_286_400,
        "checksum_sha256": "sha256-bench-neon-meridian-03",
        "container_header_hex": "1a45dfa3934282886d6174726f736b61",
    },
]


def run_benchmark(iterations: int = 100) -> dict:
    latencies_ms: list[float] = []
    sample_outputs: list[dict] = []

    for i in range(iterations):
        asset = SAMPLE_ASSETS[i % len(SAMPLE_ASSETS)]
        t0 = time.perf_counter()
        container_fmt = validate_media_payload(
            mime_type=asset["mime_type"],
            file_size_bytes=asset["file_size_bytes"],
            storage_key=asset["storage_key"],
            checksum_sha256=asset["checksum_sha256"],
            container_header_hex=asset["container_header_hex"],
        )
        output = extract_and_transcode(
            storage_key=asset["storage_key"],
            checksum_sha256=asset["checksum_sha256"],
            file_size_bytes=asset["file_size_bytes"],
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms.append(elapsed_ms)

        if i < len(SAMPLE_ASSETS):
            sample_outputs.append(
                {
                    "storage_key": asset["storage_key"],
                    "container_format": container_fmt,
                    "mode": output.mode,
                    "duration_seconds": output.duration_seconds,
                    "renditions": [r.profile for r in output.renditions],
                    "thumbnail_key": output.thumbnail_key,
                }
            )

    sorted_lat = sorted(latencies_ms)
    p95_idx = min(len(sorted_lat) - 1, int(len(sorted_lat) * 0.95))
    total_ms = sum(latencies_ms)

    return {
        "iterations": iterations,
        "ffmpeg_available": has_ffmpeg_binaries(),
        "mean_ms": round(statistics.mean(latencies_ms), 4),
        "p50_ms": round(statistics.median(latencies_ms), 4),
        "p95_ms": round(sorted_lat[p95_idx], 4),
        "total_ms": round(total_ms, 2),
        "throughput_assets_per_sec": round((iterations / total_ms) * 1000.0, 2)
        if total_ms > 0
        else 0.0,
        "sample_outputs": sample_outputs,
    }


if __name__ == "__main__":
    summary = run_benchmark(100)
    print(json.dumps(summary, indent=2))
