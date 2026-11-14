"""Shared helpers for every pipeline module. Standard library only.

TimeSeries convention (a plain dict, produced by most source modules):
    {
        "source":   <source dict, see source()>,
        "field_id": str,
        "dates":    ["YYYY-MM-DD", ...],
        "vars":     {"<name>": [float | None, ...]},   # same length as dates
        "units":    {"<name>": "unit"},
    }
"""

from __future__ import annotations

import http.client
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from pipeline.config import CACHE_DIR, DATA_DIR

PROVIDERS = ("NASA", "USDA", "Open-Meteo", "FAO", "CoCoRaHS")

USER_AGENT = "exo-crop-pipeline/0.1 (NASA Space Apps 2026)"

_CREDENTIAL_HELP = {
    "EARTHDATA_USERNAME": "NASA Earthdata login username. Register at https://urs.earthdata.nasa.gov/users/new",
    "EARTHDATA_PASSWORD": "NASA Earthdata login password (or set EARTHDATA_TOKEN instead).",
    "EARTHDATA_TOKEN": "NASA Earthdata bearer token. Generate at https://urs.earthdata.nasa.gov/profile (Generate Token).",
    "NASS_API_KEY": "USDA NASS QuickStats key. Request at https://quickstats.nass.usda.gov/api",
    "AMS_API_KEY": "USDA AMS MyMarketNews key. Register at https://mymarketnews.ams.usda.gov/",
    "ANTHROPIC_API_KEY": "Anthropic API key from https://console.anthropic.com/",
}


class MissingCredential(RuntimeError):
    """A required environment variable is not set."""


def source(dataset: str, provider: str, url: str, years: str | None = None,
           resolution: str | None = None) -> dict:
    """Build a dict matching the frontend TS type
    Source = { dataset; provider: "NASA"|"USDA"|"Open-Meteo"|"FAO"|"CoCoRaHS"; years?; resolution?; url }.
    Optional keys are omitted when None."""
    if provider not in PROVIDERS:
        raise ValueError(f"provider must be one of {PROVIDERS}, got {provider!r}")
    out: dict[str, str] = {"dataset": dataset, "provider": provider}
    if years is not None:
        out["years"] = years
    if resolution is not None:
        out["resolution"] = resolution
    out["url"] = url
    return out


def env(name: str) -> str:
    """Return a required environment variable, or raise MissingCredential with a helpful message."""
    value = os.environ.get(name, "").strip()
    if not value:
        hint = _CREDENTIAL_HELP.get(name, "")
        raise MissingCredential(
            f"Environment variable {name} is not set. {hint} "
            f"Export it in your shell (never commit it), e.g. `export {name}=...`."
        )
    return value


def has_env(*names: str) -> bool:
    """True when every named environment variable is set and non-empty."""
    return all(os.environ.get(n, "").strip() for n in names)


def _safe_cache_path(base: Path, key: str) -> Path:
    """Map a cache key to a file under base, keeping '/' as subfolders but blocking traversal."""
    parts = [re.sub(r"[^A-Za-z0-9._=-]", "_", p) for p in key.split("/") if p not in ("", ".", "..")]
    if not parts:
        raise ValueError(f"Invalid cache key {key!r}")
    path = base.joinpath(*parts)
    if base.resolve() not in path.resolve().parents:
        raise ValueError(f"Cache key {key!r} escapes the cache directory")
    return path


def http_get(url: str, params: dict | None = None, headers: dict | None = None,
             cache_key: str | None = None, as_json: bool = True, timeout: int = 60,
             retries: int = 3) -> Any:
    """GET a URL with urllib. Returns parsed JSON (as_json=True) or raw bytes.

    If cache_key is given, the response body is stored at CACHE_DIR/http/<cache_key> and later calls
    with the same key return the cached body without touching the network (so the pipeline can re-run
    offline). Retries with exponential backoff on connection errors, 429 and 5xx."""
    cache_path = _safe_cache_path(CACHE_DIR / "http", cache_key) if cache_key else None
    if cache_path is not None and cache_path.exists():
        body = cache_path.read_bytes()
        return json.loads(body) if as_json else body

    full_url = url
    if params:
        query = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None}, doseq=True)
        full_url = f"{url}{'&' if '?' in url else '?'}{query}"
    req_headers = {"User-Agent": USER_AGENT}
    if as_json:
        req_headers["Accept"] = "application/json"
    req_headers.update(headers or {})

    last_err: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(full_url, headers=req_headers, method="GET")
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = resp.read()
            break
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code not in (429, 500, 502, 503, 504) or attempt == retries:
                detail = ""
                try:
                    detail = e.read(500).decode("utf-8", "replace")
                except Exception:
                    pass
                raise RuntimeError(f"HTTP {e.code} for {_redact(full_url)}: {detail}") from e
        except (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException) as e:
            # HTTPException covers IncompleteRead (truncated bodies seen through proxies); retry it.
            last_err = e
            if attempt == retries:
                raise RuntimeError(f"Request failed for {_redact(full_url)}: {e}") from e
        time.sleep(min(2 ** attempt, 30))
    else:  # pragma: no cover
        raise RuntimeError(f"Request failed for {_redact(full_url)}: {last_err}")

    parsed = json.loads(body) if as_json else body  # parse before caching so bad JSON is not cached
    if cache_path is not None:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = cache_path.with_suffix(cache_path.suffix + ".tmp")
        tmp.write_bytes(body)
        tmp.replace(cache_path)
    return parsed


def _redact(url: str) -> str:
    """Hide API keys / tokens in URLs before they reach logs or error messages."""
    return re.sub(r"(?i)((?:key|token|api_key|password)=)[^&]+", r"\1***", url)


def earthdata_headers() -> dict:
    """Authorization header for NASA Earthdata when EARTHDATA_TOKEN is set, else {}.
    (Username/password login is handled by the modules that need it, e.g. via earthaccess.)"""
    token = os.environ.get("EARTHDATA_TOKEN", "").strip()
    return {"Authorization": f"Bearer {token}"} if token else {}


def _clean(obj: Any) -> Any:
    """Make an object strict-JSON safe: NaN/inf -> None, tuples/sets -> lists, Paths -> str."""
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return {str(k): _clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [_clean(v) for v in obj]
    if isinstance(obj, Path):
        return str(obj)
    if hasattr(obj, "item") and callable(obj.item):  # numpy scalars, without importing numpy
        try:
            return _clean(obj.item())
        except Exception:
            pass
    if hasattr(obj, "tolist") and callable(obj.tolist):  # numpy arrays
        return _clean(obj.tolist())
    return obj


def _write_json(path: Path, obj: Any) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(_clean(obj), indent=2, ensure_ascii=False, allow_nan=False)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text + "\n", encoding="utf-8")
    tmp.replace(path)
    return path


def write_cache(source_name: str, field_id: str, obj: Any) -> Path:
    """Write a source result to CACHE_DIR/<source_name>/<field_id>.json."""
    return _write_json(_safe_cache_path(CACHE_DIR, f"{source_name}/{field_id}.json"), obj)


def read_cache(source_name: str, field_id: str) -> Any:
    """Read CACHE_DIR/<source_name>/<field_id>.json, or None if it does not exist."""
    path = _safe_cache_path(CACHE_DIR, f"{source_name}/{field_id}.json")
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def write_data(relpath: str, obj: Any) -> Path:
    """Write pretty UTF-8 JSON to DATA_DIR/<relpath> (e.g. "fields/union-corn.json")."""
    return _write_json(_safe_cache_path(DATA_DIR, relpath), obj)


def log(msg: str) -> None:
    """Progress message to stderr (keeps stdout clean for summaries)."""
    print(msg, file=sys.stderr, flush=True)
