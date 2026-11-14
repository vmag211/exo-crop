"""Shared configuration: demo fields, paths and the default date range. Standard library only."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Field:
    id: str
    name: str
    county: str
    lat: float
    lon: float
    region: str  # "charlotte" | "honduras"


# Charlotte-area demo fields: points suggested by a CropScape (CDL) scan as cropland in
# recent years (USDA NASS CropScape, https://nassgeodata.gmu.edu/CropScape/). Re-check
# with `python -m pipeline.sources.cdl --scan <id>` before freezing data.
FIELDS: list[Field] = [
    Field(id="union-corn", name="Union County corn field", county="Union County, NC",
          lat=34.96, lon=-80.44, region="charlotte"),
    Field(id="rowan-soy", name="Rowan County soybean field", county="Rowan County, NC",
          lat=35.76, lon=-80.65, region="charlotte"),
    Field(id="iredell-wheat", name="Iredell County wheat field", county="Iredell County, NC",
          lat=36.01, lon=-80.75, region="charlotte"),
    # placeholder: verify (no CDL outside the US; check with FAO GAEZ / local land cover). Near Choluteca, Honduras.
    Field(id="choluteca", name="Choluteca maize farm", county="Choluteca, Honduras",
          lat=13.30, lon=-87.19, region="honduras"),
]

_BY_ID: dict[str, Field] = {f.id: f for f in FIELDS}


def get_field(field_id: str) -> Field:
    """Return the Field with this id, or raise KeyError listing the valid ids."""
    try:
        return _BY_ID[field_id]
    except KeyError:
        raise KeyError(f"Unknown field id {field_id!r}. Valid ids: {', '.join(_BY_ID)}") from None


REPO_ROOT: Path = Path(__file__).resolve().parent.parent
DATA_DIR: Path = REPO_ROOT / "data"
CACHE_DIR: Path = REPO_ROOT / ".cache" / "pipeline"

START_DATE = "2000-06-01"
END_DATE = "2025-12-31"
