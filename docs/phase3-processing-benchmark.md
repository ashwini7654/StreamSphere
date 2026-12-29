# Phase 3 Media Processing Benchmark

Benchmark executed via `apps/media-python/benchmarks/benchmark_processing.py` against 3 sample assets (`video/mp4`, `video/webm`) over 100 iterations.

## Environment & Mode
- **Python**: `3.13.1` (Windows)
- **FFmpeg Binaries Available**: `false` (exercised `deterministic_mock` fallback)
- **Iterations**: `100`

## Latency & Throughput Summary
| Metric | Value |
| --- | --- |
| Mean Latency | `3.3281 ms` |
| P50 Latency | `3.2461 ms` |
| P95 Latency | `4.2953 ms` |
| Total Elapsed | `332.81 ms` |
| Throughput | `300.47 assets/sec` |

## Sample Input & Output
```json
{
  "sample_outputs": [
    {
      "storage_key": "raw/distributed-systems-at-scale/master.mp4",
      "container_format": "mp4",
      "mode": "deterministic_mock",
      "duration_seconds": 2366,
      "renditions": ["480p", "720p", "1080p"],
      "thumbnail_key": "thumbnails/distributed-systems-at-scale/primary.jpg"
    },
    {
      "storage_key": "raw/orbital-horizons/master.mp4",
      "container_format": "mp4",
      "mode": "deterministic_mock",
      "duration_seconds": 4467,
      "renditions": ["480p", "720p", "1080p"],
      "thumbnail_key": "thumbnails/orbital-horizons/primary.jpg"
    },
    {
      "storage_key": "raw/neon-meridian/master.webm",
      "container_format": "webm",
      "mode": "deterministic_mock",
      "duration_seconds": 3211,
      "renditions": ["480p", "720p", "1080p"],
      "thumbnail_key": "thumbnails/neon-meridian/primary.jpg"
    }
  ]
}
```
