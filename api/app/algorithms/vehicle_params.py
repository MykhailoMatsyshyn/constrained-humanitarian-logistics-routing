"""
AASHTO reference dimensions + VehicleParams.

Used for turn geometry (R_min) and edge attribute checks (height, weight, axle, width).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Dict, Optional

from app.algorithms.utils import as_float

# ── AASHTO-style reference (same keys as frontend vehicle types) ─────────────
AASHTO_TABLE: Dict[str, Dict[str, Any]] = {
    "P": {
        "label": "Passenger Car",
        "height": 1.30,
        "width": 2.13,
        "length": 5.79,
        "wheelbase": 3.35,
        "wheelbase_f": None,
        "wheelbase_r": None,
        "R_min": 6.1,
        "swept_path": 3.0,
        "delta_max": 28.8,
        "articulated": False,
    },
    "SU": {
        "label": "Single Unit Truck",
        "height": 4.11,
        "width": 2.44,
        "length": 9.14,
        "wheelbase": 6.10,
        "wheelbase_f": None,
        "wheelbase_r": None,
        "R_min": 12.8,
        "swept_path": 4.5,
        "delta_max": 25.5,
        "articulated": False,
    },
    "CITY-BUS": {
        "label": "City Transit Bus",
        "height": 3.20,
        "width": 2.59,
        "length": 12.19,
        "wheelbase": 7.62,
        "wheelbase_f": None,
        "wheelbase_r": None,
        "R_min": 12.0,
        "swept_path": 5.0,
        "delta_max": 32.5,
        "articulated": False,
    },
    "S-BUS-40": {
        "label": "Large School Bus (84 pass.)",
        "height": 3.20,
        "width": 2.44,
        "length": 12.19,
        "wheelbase": 6.10,
        "wheelbase_f": None,
        "wheelbase_r": None,
        "R_min": 12.0,
        "swept_path": 5.5,
        "delta_max": 27.0,
        "articulated": False,
    },
    "A-BUS": {
        "label": "Articulated Bus",
        "height": 3.35,
        "width": 2.59,
        "length": 18.29,
        "wheelbase": None,
        "wheelbase_f": 6.71,
        "wheelbase_r": 5.91,
        "R_min": 15.5,
        "swept_path": 7.0,
        "delta_max": None,
        "articulated": True,
    },
    "WB-40": {
        "label": "Intermediate Semitrailer WB-40",
        "height": 4.11,
        "width": 2.44,
        "length": 13.87,
        "wheelbase": None,
        "wheelbase_f": 3.81,
        "wheelbase_r": 8.38,
        "R_min": 13.7,
        "swept_path": 6.0,
        "delta_max": None,
        "articulated": True,
    },
    "WB-50": {
        "label": "Intermediate Semitrailer WB-50",
        "height": 4.11,
        "width": 2.59,
        "length": 16.76,
        "wheelbase": None,
        "wheelbase_f": 4.45,
        "wheelbase_r": 10.79,
        "R_min": 15.2,
        "swept_path": 6.5,
        "delta_max": None,
        "articulated": True,
    },
    "MH": {
        "label": "Motor Home",
        "height": 3.66,
        "width": 2.44,
        "length": 9.14,
        "wheelbase": 6.10,
        "wheelbase_f": None,
        "wheelbase_r": None,
        "R_min": 12.0,
        "swept_path": 4.5,
        "delta_max": 27.0,
        "articulated": False,
    },
}


@dataclass
class VehicleParams:
    vehicle_type: str
    length: float
    width: float
    height: float
    weight_t: float = 0.0
    axle_load_t: float = 0.0
    wheelbase: Optional[float] = None
    wheelbase_f: Optional[float] = None
    wheelbase_r: Optional[float] = None

    label: str = field(init=False)
    R_min: float = field(init=False)
    swept_path: float = field(init=False)
    delta_max: Optional[float] = field(init=False)
    articulated: bool = field(init=False)
    R_min_source: str = field(init=False)
    wheelbase_total: Optional[float] = field(init=False)

    @property
    def axle_load(self) -> float:
        """Notebook ``apply_edge_filter`` uses ``vehicle.axle_load``; same as ``axle_load_t``."""
        return self.axle_load_t

    def __post_init__(self) -> None:
        vt = self.vehicle_type
        if vt not in AASHTO_TABLE:
            raise ValueError(
                f"Unknown vehicle type {vt!r}. Choose from: {list(AASHTO_TABLE.keys())}"
            )
        ref = AASHTO_TABLE[vt]
        self.label = ref["label"]
        self.delta_max = ref["delta_max"]
        self.articulated = bool(ref["articulated"])

        if self.articulated:
            if self.wheelbase_f is None or self.wheelbase_r is None:
                raise ValueError(
                    f"{vt!r} is articulated — provide wheelbase_f and wheelbase_r."
                )
            self.wheelbase_total = round(self.wheelbase_f + self.wheelbase_r, 2)
            self.wheelbase = None
        else:
            if self.wheelbase is None:
                raise ValueError(
                    f"{vt!r} is non-articulated — provide wheelbase."
                )
            self.wheelbase_total = float(self.wheelbase)

        width_ratio = self.width / float(ref["width"])
        self.swept_path = round(float(ref["swept_path"]) * width_ratio, 2)

        if self.articulated:
            self.R_min = float(ref["R_min"])
            self.R_min_source = "aashto_table"
        else:
            wb = float(self.wheelbase)  # type: ignore[arg-type]
            ref_wb = float(ref["wheelbase"])
            wb_diff = abs(wb - ref_wb)
            if wb_diff <= 0.5:
                self.R_min = float(ref["R_min"])
                self.R_min_source = "aashto_table"
            else:
                dm = self.delta_max
                if dm is None:
                    self.R_min = float(ref["R_min"])
                    self.R_min_source = "aashto_table"
                else:
                    delta_rad = math.radians(dm)
                    self.R_min = round(wb / math.tan(delta_rad), 2)
                    self.R_min_source = "ackermann_recalculated"


def vehicle_params_from_api(d: Dict[str, Any]) -> VehicleParams:
    """
    Build VehicleParams from FastAPI / frontend JSON.
    Fills missing numeric fields from AASHTO_TABLE for the chosen type.
    """
    vt = str(d.get("vehicle_type") or d.get("vehicleType") or "P")
    if vt not in AASHTO_TABLE:
        vt = "P"
    ref = AASHTO_TABLE[vt]

    length = as_float(d.get("length"), default=None)
    width = as_float(d.get("width"), default=None)
    height = as_float(d.get("height"), default=None)
    if length is None:
        length = float(ref["length"])
    if width is None:
        width = float(ref["width"])
    if height is None:
        height = float(ref["height"])

    wtot = as_float(
        d.get("weight_t"), default=None
    )
    if wtot is None:
        vw = as_float(d.get("vehicle_weight_t"), default=0.0) or 0.0
        cw = as_float(d.get("cargo_weight_t"), default=0.0) or 0.0
        if vw or cw:
            wtot = vw + cw
        else:
            wtot = as_float(d.get("weight") or d.get("mass"), default=0.0) or 0.0

    axle = as_float(d.get("axle_load_t"), default=0.0) or 0.0

    wb = as_float(d.get("wheelbase_m") or d.get("wheelbase"), default=None)
    wbf = as_float(d.get("wheelbase_f_m") or d.get("wheelbase_f"), default=None)
    wbr = as_float(d.get("wheelbase_r_m") or d.get("wheelbase_r"), default=None)

    if ref["articulated"]:
        if wbf is None:
            wbf = float(ref["wheelbase_f"])
        if wbr is None:
            wbr = float(ref["wheelbase_r"])
        return VehicleParams(
            vehicle_type=vt,
            length=float(length),
            width=float(width),
            height=float(height),
            weight_t=float(wtot),
            axle_load_t=float(axle),
            wheelbase=None,
            wheelbase_f=wbf,
            wheelbase_r=wbr,
        )

    if wb is None:
        wb = float(ref["wheelbase"])
    return VehicleParams(
        vehicle_type=vt,
        length=float(length),
        width=float(width),
        height=float(height),
        weight_t=float(wtot),
        axle_load_t=float(axle),
        wheelbase=wb,
        wheelbase_f=None,
        wheelbase_r=None,
    )
