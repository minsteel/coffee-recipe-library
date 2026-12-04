#!/usr/bin/env python3
"""Validate every recipe under recipes/ and write library.json for the app.

Usage: python3 scripts/build_library.py
Exits non-zero if any recipe is invalid.
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECIPE_DIRS = ["seed", "active", "candidates", "retired"]
REQUIRED = ["id", "name", "family", "status", "version", "mode", "drippers",
            "roastRange", "dose_g", "water_g", "ice_g", "temp_c_by_roast",
            "grind_um_by_roast", "pours", "levers", "targetTime_s", "sources"]
STATUSES = {"seed", "candidate", "active", "retired"}
DRIPPERS = set(json.loads((ROOT / "equipment.json").read_text())["drippers"])
ROASTERS = json.loads((ROOT / "roasters.json").read_text())["roasters"]
ROASTER_IDS = {x["id"] for x in ROASTERS}


COMANDANTE_UM = 30  # 코만단테 C40 1클릭 ≈ 30µm


def fill_grind(r):
    """코만단테 클릭만 적힌 레시피는 µm 값을 채워 넣는다 (앱은 µm로 받아 사용자 그라인더 단위로 환산)."""
    ref = r.get("grind_ref") or {}
    clicks = ref.get("clicks_by_roast")
    if clicks and "grind_um_by_roast" not in r:
        per = ref.get("um_per_click", COMANDANTE_UM)
        r["grind_um_by_roast"] = {k: round(v * per) for k, v in clicks.items()}


def validate(r, path):
    errs = []
    fill_grind(r)
    for k in REQUIRED:
        if k not in r:
            errs.append(f"missing '{k}'")
    if errs:
        return errs
    if r["status"] not in STATUSES:
        errs.append(f"bad status {r['status']}")
    if path.parent.name == "candidates" and r["status"] != "candidate":
        errs.append("files in candidates/ must have status 'candidate'")
    if r["mode"] not in {"hot", "iced"}:
        errs.append("mode must be hot|iced")
    if r["mode"] == "iced" and r["ice_g"] <= 0:
        errs.append("iced recipe needs ice_g > 0")
    if r["water_g"] + r["ice_g"] > 350:
        errs.append("water+ice exceeds 350 g server limit")
    unknown = set(r["drippers"]) - DRIPPERS
    if unknown:
        errs.append(f"unknown drippers {sorted(unknown)}")
    lo, hi = r["roastRange"]
    for roast in range(lo, hi + 1):
        for table in ("temp_c_by_roast", "grind_um_by_roast"):
            if str(roast) not in r[table]:
                errs.append(f"{table} missing roast {roast}")
    for t in r["temp_c_by_roast"].values():
        if not 80 <= t <= 96:
            errs.append(f"temp {t} out of 80-96")
    for g in r["grind_um_by_roast"].values():
        if not 400 <= g <= 1100:
            errs.append(f"grind {g}um out of 400-1100")
    pours = r["pours"]
    last_t, last_g = -1, 0
    for p in pours:
        if p["t_s"] <= last_t or p["cumulative_g"] <= last_g:
            errs.append("pours must increase in time and water")
            break
        last_t, last_g = p["t_s"], p["cumulative_g"]
    if pours and pours[-1]["cumulative_g"] != r["water_g"]:
        errs.append(f"last pour {pours[-1]['cumulative_g']} != water_g {r['water_g']}")
    ref = r.get("grind_ref")
    if ref and ref.get("clicks_by_roast"):
        per = ref.get("um_per_click", COMANDANTE_UM)
        for k, c in ref["clicks_by_roast"].items():
            um = r["grind_um_by_roast"].get(k)
            if um is not None and abs(c * per - um) > per:
                errs.append(f"grind_ref roast {k}: {c} clicks x {per} != {um}um")
    ro = r.get("roaster")
    if ro is not None:
        if ro.get("id") not in ROASTER_IDS:
            errs.append(f"roaster id {ro.get('id')} not in roasters.json")
        if not set(ro.get("process", [])) <= {"washed", "natural", "honey", "other"}:
            errs.append("roaster.process must be washed|natural|honey|other")
        if not isinstance(ro.get("beans", []), list):
            errs.append("roaster.beans must be a list")
    if r.get("grind_estimated") and not r.get("grind_basis"):
        errs.append("grind_estimated needs grind_basis (what the estimate was based on)")
    if r.get("grind_estimated") and not ro:
        errs.append("grind_estimated is only allowed for roaster recipes")
    if r.get("pours_estimated") and not r.get("pour_basis"):
        errs.append("pours_estimated needs pour_basis")
    if path.stem != r["id"]:
        errs.append(f"file name must equal id ({r['id']})")
    return errs


def main():
    recipes, failed, seen = [], False, set()
    for d in RECIPE_DIRS:
        for path in sorted((ROOT / "recipes" / d).glob("*.json")):
            try:
                r = json.loads(path.read_text())
            except json.JSONDecodeError as e:
                print(f"FAIL {path.relative_to(ROOT)}: {e}")
                failed = True
                continue
            errs = validate(r, path)
            if r.get("id") in seen:
                errs.append("duplicate id")
            seen.add(r.get("id"))
            if errs:
                failed = True
                print(f"FAIL {path.relative_to(ROOT)}: " + "; ".join(errs))
            else:
                recipes.append(r)
                print(f"ok   {path.relative_to(ROOT)}")
    if failed:
        sys.exit(1)
    lib = {
        "schemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "equipment": json.loads((ROOT / "equipment.json").read_text()),
        "roasters": ROASTERS,
        "recipes": recipes,
    }
    (ROOT / "library.json").write_text(json.dumps(lib, ensure_ascii=False, indent=2) + "\n")
    print(f"library.json: {len(recipes)} recipes")


if __name__ == "__main__":
    main()
