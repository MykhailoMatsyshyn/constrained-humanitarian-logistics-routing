#!/usr/bin/env python3
"""
Export ``vrp_matrix_points.json`` from ``env_meta.pkl``.

Usage:
  python scripts/export_vrp_matrix_points.py
  python scripts/export_vrp_matrix_points.py /path/to/env_meta.pkl
"""

from __future__ import annotations

import json
import pickle
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_IN = ROOT / "data" / "graphs" / "env_meta.pkl"
DEFAULT_OUT = ROOT / "data" / "graphs" / "vrp_matrix_points.json"


def main() -> None:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_IN
    if not src.exists():
        print(f"Missing {src}")
        print("Copy env_meta.pkl to api/data/graphs/")
        sys.exit(1)

    with src.open("rb") as f:
        meta = pickle.load(f)

    all_points = meta.get("ALL_POINTS")
    if not isinstance(all_points, list):
        print("env_meta.pkl has no ALL_POINTS")
        sys.exit(1)

    points = []
    for i, pt in enumerate(all_points):
        points.append(
            {
                "index": i,
                "kind": "hub" if i < 4 else "hospital",
                "lat": pt["lat"],
                "lon": pt["lon"],
                "name": pt.get("name"),
            }
        )

    out = {"version": 1, "source": str(src.name), "points": points}
    DEFAULT_OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(points)} points → {DEFAULT_OUT}")


if __name__ == "__main__":
    main()
