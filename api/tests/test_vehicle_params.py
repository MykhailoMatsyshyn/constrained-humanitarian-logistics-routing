"""Unit tests for VehicleParams and AASHTO mapping."""

from __future__ import annotations

import math
import pytest

from app.algorithms.vehicle_params import VehicleParams, vehicle_params_from_api


def test_passenger_vehicle_uses_aashto_r_min():
    vp = VehicleParams(
        vehicle_type="P",
        length=5.79,
        width=2.13,
        height=1.30,
        wheelbase=3.35,
    )
    assert vp.R_min == 6.1
    assert vp.R_min_source == "aashto_table"
    assert vp.articulated is False


def test_articulated_wb40_requires_both_wheelbases():
    vp = VehicleParams(
        vehicle_type="WB-40",
        length=13.87,
        width=2.44,
        height=4.11,
        wheelbase_f=3.81,
        wheelbase_r=8.38,
    )
    assert vp.wheelbase_total == pytest.approx(12.19, abs=0.01)
    assert vp.articulated is True


def test_unknown_vehicle_type_raises():
    with pytest.raises(ValueError, match="Unknown vehicle type"):
        VehicleParams(
            vehicle_type="UNKNOWN",
            length=5.0,
            width=2.0,
            height=1.5,
            wheelbase=3.0,
        )


def test_ackermann_recalculates_r_min_when_wheelbase_differs():
    vp = VehicleParams(
        vehicle_type="P",
        length=5.79,
        width=2.13,
        height=1.30,
        wheelbase=4.5,
    )
    assert vp.R_min_source == "ackermann_recalculated"
    expected = round(4.5 / math.tan(math.radians(28.8)), 2)
    assert vp.R_min == expected


def test_vehicle_params_from_api_sums_cargo_and_vehicle_weight():
    vp = vehicle_params_from_api(
        {
            "vehicle_type": "SU",
            "vehicle_weight_t": 8.0,
            "cargo_weight_t": 4.0,
            "wheelbase": 6.10,
        }
    )
    assert vp.weight_t == 12.0
    assert vp.vehicle_type == "SU"


def test_vehicle_params_from_api_fills_missing_dims_from_aashto():
    vp = vehicle_params_from_api({"vehicle_type": "P", "wheelbase": 3.35})
    assert vp.height == 1.30
    assert vp.width == 2.13
