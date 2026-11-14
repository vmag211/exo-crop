"""USDA NRCS SSURGO soil at a field point, via Soil Data Access (SDA). Static dict, no key.

SDA REST endpoint (POST JSON {"query": <T-SQL>, "format": "JSON+COLUMNNAME"}):
    https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest
Docs: https://sdmdataaccess.sc.egov.usda.gov/WebServiceHelp.aspx
Point -> map unit with the SDA table function SDA_Get_Mukey_from_intersection_with_WktWgs84.
Column definitions: SSURGO Table Column Descriptions,
    https://www.nrcs.usda.gov/resources/data-and-reports/ssurgo/stats2go-metadata

Output (cached at .cache/pipeline/ssurgo/<field_id>.json):
    {
      "source": <Source>, "field_id", "lat", "lon",
      "mukey", "musym", "muname", "areasymbol", "areaname",
      # map-unit aggregates (muaggatt, weighted over all components)
      "aws0100wta": cm (0-100 cm available water storage), "aws0150wta": cm, "aws025wta", "aws050wta",
      "aws_mm": mm 0-100 cm (= aws0100wta * 10), "awc_mm_rootzone": mm over ROOT_ZONE_CM of the dominant
      component, "root_zone_cm",
      "hydgrp": "B", "drainagecl": "Well drained", "slope_pct",
      # dominant component
      "compname", "comppct_r", "taxclname", "tfact", "wei", "nirrcapcl",
      "texture": "Sandy loam" (surface horizon), "texture_code",
      "kwfact", "kffact" (surface horizon), "om_pct", "clay_pct", "sand_pct", "silt_pct", "ksat_um_s",
      "restriction": {"kind", "depth_cm"} | None,
      "horizons": [{hzname, top_cm, bottom_cm, awc, kwfact, kffact, sand, silt, clay, om, ksat, ph, texture}],
      "components": [{compname, comppct_r, majcompflag, hydgrp, drainagecl}],
    }
Key names match the consumers: pipeline.model.planting reads aws0100wta / aws_mm, and
pipeline.analysis.findings reads kffact / kwfact.
"""

from __future__ import annotations

import json
import sys
import urllib.request
from typing import Any

from pipeline.common import USER_AGENT, log, source, write_cache
from pipeline.config import CACHE_DIR, END_DATE, FIELDS, START_DATE, Field, get_field

SDA_URL = "https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest"
ROOT_ZONE_CM = 100  # default root zone for the soil-water bucket (corn/soy/wheat in NC Piedmont)

SOURCE = source(
    "SSURGO (Soil Data Access)", "USDA",
    "https://sdmdataaccess.sc.egov.usda.gov/", resolution="1:12,000-1:24,000 soil survey map units",
)
NEEDS_CREDENTIALS: list[str] = []
REGIONS = ["charlotte"]  # SSURGO covers the US only


def sda_query(sql: str, cache_key: str | None = None, timeout: int = 90, retries: int = 2) -> list[dict]:
    """Run a T-SQL query on Soil Data Access; return rows as dicts (strings or None).
    An empty result comes back from SDA as {} and is returned as []."""
    import time

    cache_path = None
    if cache_key:
        from pipeline.common import _safe_cache_path  # shared helper: keeps cache keys inside CACHE_DIR
        cache_path = _safe_cache_path(CACHE_DIR / "http", f"ssurgo/{cache_key}.json")
        if cache_path.exists():
            return _rows(json.loads(cache_path.read_text(encoding="utf-8")))
    payload = json.dumps({"query": sql, "format": "JSON+COLUMNNAME"}).encode("utf-8")
    last: Exception | None = None
    for attempt in range(retries + 1):
        try:
            # Source: https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest (USDA NRCS Soil Data Access)
            req = urllib.request.Request(SDA_URL, data=payload, method="POST", headers={
                "Content-Type": "application/json", "Accept": "application/json", "User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = resp.read()
            data = json.loads(body) if body.strip() else {}
            break
        except Exception as e:  # SDA returns HTTP 500 with a message for bad SQL; retry only transient errors
            last = e
            msg = ""
            if hasattr(e, "read"):
                try:
                    msg = e.read(400).decode("utf-8", "replace")  # type: ignore[union-attr]
                except Exception:
                    pass
            if "Invalid" in msg or "syntax" in msg.lower() or attempt == retries:
                raise RuntimeError(f"Soil Data Access query failed: {e} {msg}".strip()) from e
            time.sleep(2 ** attempt)
    else:  # pragma: no cover
        raise RuntimeError(f"Soil Data Access query failed: {last}")
    if cache_path is not None:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(data), encoding="utf-8")
    return _rows(data)


def _rows(data: Any) -> list[dict]:
    table = (data or {}).get("Table") or []
    if not table:
        return []
    cols = table[0]
    return [dict(zip(cols, row)) for row in table[1:]]


def _num(v: Any) -> float | None:
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _str(v: Any) -> str | None:
    return v.strip() if isinstance(v, str) and v.strip() else None


def _int_id(v: Any) -> str:
    s = str(v).strip()
    if not s.isdigit():  # keys are interpolated into SQL: only digits allowed
        raise ValueError(f"Unexpected SSURGO key {v!r}")
    return s


def water_mm(horizons: list[dict], depth_cm: float) -> float | None:
    """Available water (mm) in 0-depth_cm: sum of awc_r (cm/cm) x horizon thickness (cm) x 10."""
    total, covered = 0.0, 0.0
    for h in horizons:
        top, bot, awc = h["top_cm"], h["bottom_cm"], h["awc"]
        if top is None or bot is None or top >= depth_cm:
            continue
        thick = min(bot, depth_cm) - top
        if thick <= 0:
            continue
        if awc is not None:
            total += awc * thick * 10.0
            covered += thick
    return round(total, 1) if covered > 0 else None


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    """Soil properties of the SSURGO map unit under the field point (start/end are ignored: static)."""
    if field.region != "charlotte":
        raise ValueError(f"SSURGO covers the US only; field {field.id} is in {field.region}")
    lon, lat = round(field.lon, 6), round(field.lat, 6)
    tag = f"{lat:.5f}_{lon:.5f}"
    mu = sda_query(
        "SELECT mu.mukey, mu.musym, mu.muname, l.areasymbol, l.areaname, "
        "ma.aws025wta, ma.aws050wta, ma.aws0100wta, ma.aws0150wta, ma.hydgrpdcd, ma.drclassdcd, "
        "ma.slopegradwta, ma.brockdepmin, ma.wtdepannmin, ma.flodfreqdcd "
        "FROM mapunit mu JOIN legend l ON l.lkey = mu.lkey "
        "LEFT JOIN muaggatt ma ON ma.mukey = mu.mukey "
        "WHERE mu.mukey IN (SELECT * FROM SDA_Get_Mukey_from_intersection_with_WktWgs84("
        f"'point({lon} {lat})'))",
        cache_key=f"mapunit/{tag}")
    if not mu:
        raise RuntimeError(f"No SSURGO map unit at {lat}, {lon} ({field.id})")
    m = mu[0]
    mukey = _int_id(m["mukey"])

    comps = sda_query(
        "SELECT cokey, compname, comppct_r, majcompflag, hydgrp, drainagecl, slope_r, tfact, wei, "
        f"taxclname, nirrcapcl FROM component WHERE mukey = '{mukey}' ORDER BY comppct_r DESC",
        cache_key=f"component/{mukey}")
    dom = next((c for c in comps if (_str(c.get("majcompflag")) or "") == "Yes"), comps[0] if comps else None)

    horizons: list[dict] = []
    restriction = None
    if dom is not None:
        cokey = _int_id(dom["cokey"])
        hz = sda_query(
            "SELECT ch.hzname, ch.hzdept_r, ch.hzdepb_r, ch.awc_r, ch.kwfact, ch.kffact, ch.sandtotal_r, "
            "ch.silttotal_r, ch.claytotal_r, ch.om_r, ch.ksat_r, ch.ph1to1h2o_r, tg.texdesc, tg.texture "
            "FROM chorizon ch LEFT JOIN chtexturegrp tg ON tg.chkey = ch.chkey AND tg.rvindicator = 'Yes' "
            f"WHERE ch.cokey = '{cokey}' ORDER BY ch.hzdept_r",
            cache_key=f"chorizon/{cokey}")
        for h in hz:
            horizons.append({
                "hzname": _str(h.get("hzname")), "top_cm": _num(h.get("hzdept_r")),
                "bottom_cm": _num(h.get("hzdepb_r")), "awc": _num(h.get("awc_r")),
                "kwfact": _num(h.get("kwfact")), "kffact": _num(h.get("kffact")),
                "sand": _num(h.get("sandtotal_r")), "silt": _num(h.get("silttotal_r")),
                "clay": _num(h.get("claytotal_r")), "om": _num(h.get("om_r")),
                "ksat": _num(h.get("ksat_r")), "ph": _num(h.get("ph1to1h2o_r")),
                "texture": _str(h.get("texdesc")), "texture_code": _str(h.get("texture")),
            })
        res = sda_query(
            f"SELECT TOP 1 reskind, resdept_r FROM corestrictions WHERE cokey = '{cokey}' ORDER BY resdept_r",
            cache_key=f"corestrictions/{cokey}")
        if res:
            restriction = {"kind": _str(res[0].get("reskind")), "depth_cm": _num(res[0].get("resdept_r"))}

    # Surface = first horizon with a texture that is not an organic litter layer.
    surface = next((h for h in horizons if h["texture"] and h["clay"] is not None), horizons[0] if horizons else {})
    root_cm = ROOT_ZONE_CM
    if restriction and restriction["depth_cm"]:
        root_cm = min(root_cm, int(restriction["depth_cm"]))
    aws0100 = _num(m.get("aws0100wta"))
    result = {
        "source": SOURCE, "field_id": field.id, "lat": field.lat, "lon": field.lon,
        "mukey": mukey, "musym": _str(m.get("musym")), "muname": _str(m.get("muname")),
        "areasymbol": _str(m.get("areasymbol")), "areaname": _str(m.get("areaname")),
        "aws025wta": _num(m.get("aws025wta")), "aws050wta": _num(m.get("aws050wta")),
        "aws0100wta": aws0100, "aws0150wta": _num(m.get("aws0150wta")),
        "aws_mm": round(aws0100 * 10, 1) if aws0100 is not None else None,
        "root_zone_cm": root_cm, "awc_mm_rootzone": water_mm(horizons, root_cm),
        "awc_mm_0_30": water_mm(horizons, 30), "awc_mm_0_60": water_mm(horizons, 60),
        "hydgrp": _str(m.get("hydgrpdcd")) or (_str(dom.get("hydgrp")) if dom else None),
        "drainagecl": _str(m.get("drclassdcd")) or (_str(dom.get("drainagecl")) if dom else None),
        "slope_pct": _num(m.get("slopegradwta")) if m.get("slopegradwta") is not None else (
            _num(dom.get("slope_r")) if dom else None),
        "bedrock_depth_min_cm": _num(m.get("brockdepmin")),
        "water_table_min_cm": _num(m.get("wtdepannmin")),
        "flooding": _str(m.get("flodfreqdcd")),
        "compname": _str(dom.get("compname")) if dom else None,
        "comppct_r": _num(dom.get("comppct_r")) if dom else None,
        "taxclname": _str(dom.get("taxclname")) if dom else None,
        "tfact": _num(dom.get("tfact")) if dom else None,
        "wei": _num(dom.get("wei")) if dom else None,
        "nirrcapcl": _str(dom.get("nirrcapcl")) if dom else None,
        "texture": surface.get("texture"), "texture_code": surface.get("texture_code"),
        "kwfact": surface.get("kwfact"), "kffact": surface.get("kffact"),
        "om_pct": surface.get("om"), "clay_pct": surface.get("clay"), "sand_pct": surface.get("sand"),
        "silt_pct": surface.get("silt"), "ksat_um_s": surface.get("ksat"), "ph": surface.get("ph"),
        "restriction": restriction, "horizons": horizons,
        "components": [{"compname": _str(c.get("compname")), "comppct_r": _num(c.get("comppct_r")),
                        "majcompflag": _str(c.get("majcompflag")), "hydgrp": _str(c.get("hydgrp")),
                        "drainagecl": _str(c.get("drainagecl"))} for c in comps],
        "units": {"aws0100wta": "cm", "aws0150wta": "cm", "aws_mm": "mm", "awc_mm_rootzone": "mm",
                  "slope_pct": "%", "kwfact": "t·ac·h/(100·ac·ft·tonf·in) (US K)", "om_pct": "%",
                  "ksat_um_s": "µm/s", "tfact": "t/ac/yr"},
    }
    write_cache("ssurgo", field.id, result)
    return result


def _main(argv: list[str]) -> None:
    ids = argv or [f.id for f in FIELDS if f.region == "charlotte"]
    for fid in ids:
        f = get_field(fid)
        try:
            r = fetch(f)
        except Exception as e:
            log(f"[ssurgo] {fid}: {e}")
            continue
        print(f"{fid} ({f.lat}, {f.lon}) {r['areasymbol']} mukey {r['mukey']}: {r['muname']}")
        print(f"  {r['compname']} {r['comppct_r']}% | {r['texture']} | AWS 0-100 cm {r['aws_mm']} mm, "
              f"root zone {r['root_zone_cm']} cm {r['awc_mm_rootzone']} mm | Kw {r['kwfact']} Kf {r['kffact']} "
              f"| HSG {r['hydgrp']} | {r['drainagecl']} | slope {r['slope_pct']}% | flooding {r['flooding']}")


if __name__ == "__main__":
    _main(sys.argv[1:])
