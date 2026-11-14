"""Candidate rotations per region (F4, F6). Standard library only.

A rotation is a plain dict:
    {
      "id": "rye-cover",                      # stable within a field (data/scenarios.json keys on it)
      "name": "Corn → Soybean + cereal rye cover",
      "sequence": ["corn", "cereal rye (cover)", "soybean", "cereal rye (cover)"],  # display labels
      "years": [["corn", "cereal-rye"], ["soybean", "cereal-rye"]],                 # crop keys per year
      "isCurrent": bool,
      "summary": str, "hypothesis": str,
      "benefits": [str], "gaps": [str], "checkLocally": [str],
    }

`years` lists, for each year of the cycle, the crops PLANTED in that calendar year (crop keys of
crop_facts.json). A crop whose cover months wrap past December (wheat, cereal rye, ...) carries its
cover into the next year of the cycle; the cycle repeats.

Charlotte alternatives are derived from the field's current rotation (USDA CDL), so they read as
small, realistic changes: add a cereal rye cover, put crimson clover before corn, corn → wheat /
double-crop soybean, swap corn for grain sorghum, a perennial hay break.
Honduras (Choluteca): maize alone, maize + velvet bean (mucuna) relay cover, sorghum (maicillo).
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

FACTS_PATH = Path(__file__).resolve().parent / "crop_facts.json"

SUMMER_KINDS = ("cash", "forage")


@lru_cache(maxsize=1)
def load_facts() -> dict:
    """crop_facts.json (cached)."""
    return json.loads(FACTS_PATH.read_text(encoding="utf-8"))


def crop(key: str) -> dict:
    return load_facts()["crops"][key]


def label(key: str) -> str:
    return crop(key)["label"]


def normalize_crop(name: Any) -> str | None:
    """Map a CDL / free-text crop name to a crop_facts key, or None when unknown (fallow, developed, ...)."""
    if not isinstance(name, str):
        return None
    facts = load_facts()
    s = re.sub(r"\s+", " ", name.strip().lower())
    if s in facts["crops"]:
        return s
    aliases = facts["aliases"]
    if s in aliases:
        return aliases[s]
    for pattern, key in ((r"dbl crop .*soy", "soybean-dc"), (r"double.?crop.*soy", "soybean-dc"),
                         (r"sorghum", "sorghum"), (r"alfalfa", "alfalfa"), (r"\bhay\b|pasture|grass", "hay"),
                         (r"wheat", "wheat"), (r"soy", "soybean"), (r"maize", "maize"), (r"corn", "corn"),
                         (r"rye", "cereal-rye"), (r"clover", "crimson-clover"), (r"vetch", "hairy-vetch"),
                         (r"mucuna|velvet", "velvet-bean"), (r"bean", "beans"), (r"cotton", "cotton")):
        if re.search(pattern, s):
            return key
    return None


def _is_winter(key: str) -> bool:
    c = crop(key)
    return c["lifecycle"].startswith("winter")


def _is_perennial(key: str) -> bool:
    return crop(key)["lifecycle"] == "perennial"


def years_from_sequence(sequence: list[Any], region: str) -> tuple[list[list[str]], list[str]]:
    """Turn a detected rotation sequence (one crop per year, CDL names) into `years`.

    Returns (years, notes). Unknown crops are dropped (with a note). A double-crop soybean year gets
    its wheat added to the previous year of the cycle (wheat is planted the fall before)."""
    notes: list[str] = []
    keys: list[str] = []
    for item in sequence or []:
        k = normalize_crop(item)
        if k is None:
            notes.append(f"Crop '{item}' is not in the crop facts table and was left out of the scores.")
            continue
        keys.append(k)
    if not keys:
        keys = ["maize"] if region == "honduras" else ["corn", "soybean"]
        notes.append("No usable crop history, so the current rotation was assumed to be "
                     + (" → ".join(label(k) for k in keys)) + ".")
    years = [[k] for k in keys]
    n = len(years)
    for i, yr in enumerate(years):
        if yr[0] == "soybean-dc":
            prev = years[(i - 1) % n]
            if "wheat" not in prev:
                prev.append("wheat")
    return years, notes


def rotation_name(years: list[list[str]]) -> str:
    """'Corn → Wheat / double-crop soybean + cereal rye cover'."""
    parts: list[str] = []
    covers: list[str] = []
    for yr in years:
        for k in yr:
            if crop(k)["kind"] == "cover":
                nm = crop(k)["label"].replace(" (cover)", "").replace(" (mucuna cover)", " (mucuna)")
                if nm not in covers:
                    covers.append(nm)
    for cash in _harvest_years(years):
        if cash:
            parts.append(" / ".join(_title(crop(k)["label"]) if j == 0 else crop(k)["label"] for j, k in enumerate(cash)))
    # Collapse runs of the same perennial ("Hay → Hay → Hay" -> "Hay (3 years)").
    collapsed: list[str] = []
    i = 0
    while i < len(parts):
        j = i
        while j + 1 < len(parts) and parts[j + 1] == parts[i]:
            j += 1
        run = j - i + 1
        if run == 1:
            collapsed.append(parts[i])
        elif parts[i].endswith(")"):
            collapsed.append(f"{parts[i][:-1]}, {run} years)")
        else:
            collapsed.append(f"{parts[i]} ({run} years)")
        i = j + 1
    name = " → ".join(collapsed) if collapsed else "Fallow"
    if len(collapsed) == 1 and len(years) == 1 and not _is_perennial(years[0][0]):
        name = f"{name} every year"
    if covers:
        name += " + " + " and ".join(covers) + " cover"
    return name


def _title(s: str) -> str:
    return s[:1].upper() + s[1:]


def _harvest_years(years: list[list[str]]) -> list[list[str]]:
    """Cash/forage crops grouped by the cycle year they are HARVESTED in: a winter cash crop (wheat)
    planted in year i is harvested in year i+1, so it moves to the front of the next year."""
    n = len(years)
    out: list[list[str]] = [[] for _ in range(n)]
    for i, yr in enumerate(years):
        for k in yr:
            if crop(k)["kind"] not in SUMMER_KINDS:
                continue
            if _is_winter(k) and n > 1:
                out[(i + 1) % n].insert(0, k)
            else:
                out[i].append(k)
    # Keep the cycle starting where the caller started it, unless that year is now empty.
    return out


def sequence_labels(years: list[list[str]]) -> list[str]:
    """Display sequence in field order, e.g. ["corn", "cereal rye (cover)", "soybean", ...]:
    each year's harvested cash crops, then the cover crop sown that fall."""
    out: list[str] = []
    harvest = _harvest_years(years)
    for i, yr in enumerate(years):
        out.extend(label(k) for k in harvest[i])
        out.extend(label(k) for k in yr if crop(k)["kind"] == "cover")
    return out


def _rot(rid: str, years: list[list[str]], is_current: bool, summary: str, hypothesis: str,
         benefits: list[str] | None = None, gaps: list[str] | None = None,
         check: list[str] | None = None, name: str | None = None) -> dict:
    return {
        "id": rid, "name": name or rotation_name(years), "sequence": sequence_labels(years),
        "years": [list(y) for y in years], "isCurrent": is_current, "summary": summary,
        "hypothesis": hypothesis, "benefits": list(benefits or []), "gaps": list(gaps or []),
        "checkLocally": list(check or []),
    }


def _same(a: list[list[str]], b: list[list[str]]) -> bool:
    """Same cycle up to rotation of the starting year and crop order within a year."""
    if len(a) != len(b):
        return False
    norm_b = [sorted(y) for y in b]
    for shift in range(len(a)):
        if [sorted(y) for y in a[shift:] + a[:shift]] == norm_b:
            return True
    return False


# ---------------------------------------------------------------- Charlotte

def _add_winter_cover(years: list[list[str]], pick) -> list[list[str]]:
    """Add a cover crop in every year whose fall is free (no winter crop or perennial planted that year).
    pick(next_year_crops) -> cover key or None."""
    out = [list(y) for y in years]
    n = len(out)
    for i, yr in enumerate(out):
        if any(_is_winter(k) or _is_perennial(k) for k in yr):
            continue
        nxt = out[(i + 1) % n]
        if any(_is_perennial(k) for k in nxt):
            continue
        cover = pick(nxt)
        if cover:
            yr.append(cover)
    return out


def charlotte_candidates(current_years: list[list[str]]) -> list[dict]:
    cash_seq = [[k for k in y if crop(k)["kind"] != "cover"] for y in current_years]
    cash_seq = [y for y in cash_seq if y] or [["corn"], ["soybean"]]
    all_perennial = all(all(_is_perennial(k) for k in y) for y in cash_seq)
    base = cash_seq if not all_perennial else [["corn"], ["soybean"]]
    has_corn = any("corn" in y for y in base)
    out: list[dict] = []

    # 1. Add cereal rye after every summer crop.
    rye = _add_winter_cover(base, lambda nxt: "cereal-rye")
    out.append(_rot(
        "rye-cover", rye, False,
        "Keep your crops and add a cereal rye cover over winter." if not all_perennial
        else "Move to row crops (corn → soybean) and keep the soil covered with cereal rye over winter.",
        "A winter-hardy grass cover cuts bare months, erosion and nitrate loss without changing the cash crops.",
        benefits=["No change to the cash crops you already sell.",
                  "Rye holds 25-50 lb of leftover nitrogen per acre over winter that would otherwise leach (SARE)."],
        gaps=["How much rye biomass this field grows depends on the planting date after harvest."],
        check=["Kill rye at least 10 days before planting corn (armyworm and nitrogen tie-up), and 3-4 weeks before small-seeded crops.",
               "Ask NRCS about EQIP cost-share for cover crops."]))

    # 2. Legume before corn (crimson clover), rye before everything else.
    def pick_legume(nxt: list[str]) -> str:
        return "crimson-clover" if ("corn" in nxt or (not has_corn and crop(nxt[0])["nitrogenDemand"] in ("medium", "high"))) else "cereal-rye"
    clover = _add_winter_cover(base, pick_legume)
    if any("crimson-clover" in y for y in clover):
        before = "corn" if has_corn else "the hungriest crop"
        clover_name = rotation_name([[k for k in y if crop(k)["kind"] != "cover"] for y in clover])
        clover_name = clover_name.removesuffix(" every year") + f" + crimson clover before {before}"
        if any("cereal-rye" in y for y in clover):
            clover_name += ", cereal rye before the rest"
        out.append(_rot(
            "clover-before-corn", clover, False,
            "Crimson clover over the winter before corn, cereal rye before the other crops.",
            "A legume before the hungriest crop replaces part of the corn nitrogen bill and still covers the soil all winter.",
            benefits=["Crimson clover can supply 70-150 lb N per acre to the next corn crop in Southern systems (SARE).",
                      "Flowers in April feed pollinators and beneficial insects."],
            gaps=["Clover nitrogen varies a lot with planting date and termination stage; up to 50 lb/acre less if killed early."],
            check=["Clover needs seeding 6-8 weeks before first frost: after a soybean harvest that is often too late, so ask about an earlier-maturing soybean or overseeding.",
                   "Terminate at late bloom for the most nitrogen, then wait 2-3 weeks before planting corn (seedling diseases).",
                   "Clover hosts corn earworm and tarnished plant bug: scout the following crop."],
            name=clover_name))

    # 3. Corn → wheat / double-crop soybean.
    cwd = [["corn", "wheat"], ["soybean-dc"]]
    if not _same(cwd, current_years):
        out.append(_rot(
            "corn-wheat-dcsoy", cwd, False,
            "Three crops in two years: corn, then winter wheat, then double-crop soybean right after wheat harvest.",
            "Winter wheat covers the soil through the wet season and adds a third cash crop, at the cost of more water use and a tight June planting window.",
            benefits=["Three harvests in two years.", "The field is green over the first winter."],
            gaps=["Double-crop soybean yields depend heavily on June rain at planting."],
            check=["Corn residue carries the head-scab fungus: choose scab-resistant wheat varieties.",
                   "Manage wheat stubble for Hessian fly; plant wheat on or after the NC planting-map date.",
                   "Check that your planter can no-till soybeans into wheat straw in June."]))

    # 4. Swap corn (or the thirstiest summer crop) for grain sorghum.
    if not any("sorghum" in y for y in base):
        def thirst(k: str) -> float:
            return sum(crop(k)["waterNeedMm"]) / 2
        target = "corn" if has_corn else max((k for y in base for k in y if crop(k)["kind"] == "cash"
                                               and not _is_winter(k)), key=thirst, default=None)
        if target:
            swapped = [["sorghum" if k == target else k for k in y] for y in base]
            if not _same(swapped, current_years):
                out.append(_rot(
                    "sorghum-swap", swapped, False,
                    f"Grow grain sorghum instead of {label(target)}: it uses less water and handles heat and dry spells better.",
                    "A drought- and heat-tolerant grass in place of the most water-hungry crop lowers dry-spell risk in the hottest months.",
                    benefits=["Sorghum can pause through a dry spell and recover when rain returns.",
                              "Deep roots (to about 2 m, FAO-56) reach water corn cannot."],
                    gaps=["The NC sorghum market is thinner than corn; local prices are not in our data yet."],
                    check=["Find a buyer first: ask local feed mills about sorghum contracts and price versus corn.",
                           "Scout for sugarcane aphid from boot stage; anthracnose is the main NC disease."]))

    # 5. Perennial hay break: three years of fescue/orchardgrass hay, then the current cash rotation.
    if not all_perennial:
        hay = [["hay"], ["hay"], ["hay"]] + [list(y) for y in base]
        out.append(_rot(
            "hay-break", hay, False,
            "Three years of tall fescue / orchardgrass hay, then back to your cash crops.",
            "A multi-year perennial sod builds organic matter fastest, stops erosion and breaks annual pest and weed cycles.",
            benefits=["Year-round cover with no tillage for three years.",
                      "Hay can be sold locally or fed to your own livestock."],
            gaps=["Hay income depends on a local buyer or your own livestock; establishment costs are not modelled."],
            check=["Use novel-endophyte tall fescue if livestock will eat it (fescue toxicosis).",
                   "Plan how to terminate the sod and control grubs and wireworms before the first corn crop."]))
    # When the field is already in hay, the row-crop options above are the comparison set.
    return out


# ---------------------------------------------------------------- Honduras

def honduras_candidates(current_years: list[list[str]]) -> list[dict]:
    out: list[dict] = []
    alone = [["maize"]]
    if not _same(alone, current_years):
        out.append(_rot(
            "maize-alone", alone, False,
            "One primera maize crop a year, field left bare in the dry season.",
            "The common baseline in southern Honduras.",
            check=["Keep stover on the field instead of burning it."]))
    mucuna = [["maize", "velvet-bean"]]
    if not _same(mucuna, current_years):
        out.append(_rot(
            "maize-mucuna", mucuna, False,
            "Maize with velvet bean (mucuna) sown into it mid-season, left as a mulch through the dry season.",
            "A vigorous tropical legume adds nitrogen and a thick mulch that holds soil and moisture; in northern Honduras "
            "this 'abonera' system about doubled maize yields.",
            benefits=["Continuous maize-mucuna fields in northern Honduras had higher organic matter, infiltration and porosity.",
                      "The mulch smothers weeds and cuts weeding labour.",
                      "The abonera system was more profitable and less variable than the bush-fallow system (CIMMYT)."],
            gaps=["The evidence comes from the humid Atlantic coast (Atlántida); Choluteca is far drier, so mucuna "
                  "may grow less and the benefit may be smaller.",
                  "Adoption later declined in parts of Atlántida as land use changed."],
            check=["Ask a local agronomist (DICTA or an NGO) whether mucuna survives the Choluteca dry season.",
                   "Mucuna seed contains L-dopa: do not eat or feed it without processing.",
                   "Relay-sow after maize flowering so the vine does not smother the maize."]))
    sorghum = [["sorghum"]]
    if not _same(sorghum, current_years):
        out.append(_rot(
            "sorghum", sorghum, False,
            "Grow sorghum (maicillo) instead of maize: it tolerates the canicula dry spell and heat far better.",
            "In the dry corridor the mid-summer dry spell often hits maize flowering; sorghum can pause and recover.",
            benefits=["Sorghum handles heat and dry spells better than maize.",
                      "Grain is used for food (tortillas) and animal feed."],
            gaps=["Household preference for maize tortillas and local sorghum prices are not in our data."],
            check=["Ask about improved sorghum varieties for the dry corridor and bird damage at grain fill."]))
    return out


# ---------------------------------------------------------------- entry point

def current_rotation(rotation: dict | None, region: str) -> dict:
    """The field's current rotation as a catalog entry (isCurrent True)."""
    seq = (rotation or {}).get("sequence") or []
    years, notes = years_from_sequence(seq, region)
    label_text = (rotation or {}).get("label") or rotation_name(years)
    src = "USDA Cropland Data Layer" if region != "honduras" else "local information (no field-level crop map here)"
    entry = _rot(
        "current", years, True,
        f"What this field grows now ({src}).",
        "The baseline every alternative is compared with.",
        gaps=notes, name=f"{label_text} (current)" if label_text else None)
    entry["sourceLabel"] = label_text
    return entry


def candidates(field: Any, rotation: dict | None) -> list[dict]:
    """Current rotation first, then the region's alternatives (never duplicates of the current one)."""
    region = getattr(field, "region", None) or (field.get("region") if isinstance(field, dict) else None) or "charlotte"
    cur = current_rotation(rotation, region)
    alts = honduras_candidates(cur["years"]) if region == "honduras" else charlotte_candidates(cur["years"])
    seen = {cur["id"]}
    out = [cur]
    for a in alts:
        if a["id"] in seen or _same(a["years"], cur["years"]):
            continue
        seen.add(a["id"])
        out.append(a)
    return out


if __name__ == "__main__":
    for region, rot in (("charlotte", {"label": "Corn → Soybean", "sequence": ["corn", "soybean"]}),
                        ("charlotte", {"label": "Corn → Wheat/DC soy", "sequence": ["corn", "Dbl Crop WinWht/Soybeans"]}),
                        ("charlotte", {"label": "Continuous hay", "sequence": ["Other Hay/Non Alfalfa"]}),
                        ("honduras", {"label": "Maize", "sequence": ["maize"]})):
        print(f"\n[{region}] current: {rot['label']}")
        for c in candidates({"region": region}, rot):
            print(f"  {c['id']:<20} {c['name']}  years={c['years']}")
