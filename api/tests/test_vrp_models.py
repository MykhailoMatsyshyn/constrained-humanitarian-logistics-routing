"""Unit tests for Pydantic VRP API models."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.vrp.models import GaParams, VrpFleetItemIn, VrpSolveRequest


def test_vrp_solve_request_accepts_camel_case_aliases():
    req = VrpSolveRequest.model_validate(
        {
            "hospitals": [{"id": "h1", "lat": 49.84, "lng": 24.01}],
            "fleet": [
                {
                    "id": "v1",
                    "hubId": "hub-1",
                    "vehicle": {"vehicle_type": "P", "wheelbase": 3.35},
                }
            ],
            "routing_alg": "dijkstra",
            "solver": "greedy",
            "gaParams": {"popSize": 50, "nGenerations": 10},
        }
    )
    assert req.ga_params is not None
    assert req.ga_params.pop_size == 50
    assert req.fleet[0].hub_id == "hub-1"


def test_ga_params_defaults_match_notebook():
    params = GaParams()
    assert params.pop_size == 100
    assert params.init_mode == "seeded"
    assert params.seed == 42


def test_vrp_solve_request_rejects_unknown_solver():
    with pytest.raises(ValidationError):
        VrpSolveRequest.model_validate(
            {
                "hospitals": [],
                "fleet": [],
                "solver": "unknown_solver",
            }
        )


def test_vrp_fleet_item_requires_hub_id():
    with pytest.raises(ValidationError):
        VrpFleetItemIn.model_validate({"id": "v1", "vehicle": {}})
