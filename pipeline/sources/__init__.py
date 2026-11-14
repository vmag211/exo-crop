"""Data source modules.

Each module pipeline/sources/<name>.py exposes:
    SOURCE: dict                      (built with pipeline.common.source)
    NEEDS_CREDENTIALS: list[str]      (env var names, [] if none)
    fetch(field, start=START_DATE, end=END_DATE) -> dict
        A TimeSeries dict, or a plain dict for static data; also calls write_cache(<name>, field.id, result).
    REGIONS: list[str]                (optional; e.g. ["charlotte"]; default is every region)

pipeline.build discovers these modules automatically.
"""
