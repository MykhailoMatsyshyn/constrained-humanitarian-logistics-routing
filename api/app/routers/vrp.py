"""
VRP endpoints — multi-vehicle routing (Greedy NN, etc.).

Point-to-point routing stays on ``POST /api/route``.
"""

import json
import math
from typing import Any, Iterator

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.vrp.models import VrpSolveRequest, VrpSolveResponse
from app.vrp.service import iter_solve_vrp_stream, solve_vrp

router = APIRouter()


def _json_safe(value: Any) -> Any:
    """Replace non-JSON floats (inf/nan) so browser ``JSON.parse`` won't fail."""
    if isinstance(value, float):
        if math.isinf(value) or math.isnan(value):
            return None
        return value
    if isinstance(value, dict):
        return {k: _json_safe(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_json_safe(v) for v in value]
    return value


def _ndjson_stream(events: Iterator[dict]) -> Iterator[str]:
    for event in events:
        yield json.dumps(_json_safe(event), ensure_ascii=False, allow_nan=False) + "\n"


@router.post("/vrp/solve", response_model=VrpSolveResponse)
def post_vrp_solve(request: VrpSolveRequest) -> VrpSolveResponse:
    """
    Solve VRP for user fleet + hospital list.

    ``routing_alg``: dijkstra | astar (same graph engine as ``/api/route``).
    ``solver``: greedy (nearest-neighbour) | ga | aco | mmas | hybrid variants.
    """
    return solve_vrp(
        request.hospitals,
        request.fleet,
        request.routing_alg,
        solver=request.solver,
        ga_params=request.ga_params,
        aco_params=request.aco_params,
        mmas_params=request.mmas_params,
        hybrid_params=request.hybrid_params,
        use_signals=request.use_signals,
        use_priority=request.use_priority,
    )


@router.post("/vrp/solve/stream")
def post_vrp_solve_stream(request: VrpSolveRequest) -> StreamingResponse:
    """
    Same solver as ``/vrp/solve``, but streams NDJSON:

    - ``start`` — counts
    - ``step`` — partial route geometry (greedy: each assignment; ga: best-so-far)
    - ``generation`` — GA progress (generation, best cost)
    - ``done`` — full ``VrpSolveResponse`` payload
    - ``error`` — ``{"detail": "..."}``
    """

    def generate() -> Iterator[str]:
        try:
            events = iter_solve_vrp_stream(
                request.hospitals,
                request.fleet,
                request.routing_alg,
                solver=request.solver,
                ga_params=request.ga_params,
                aco_params=request.aco_params,
                mmas_params=request.mmas_params,
                hybrid_params=request.hybrid_params,
                use_signals=request.use_signals,
                use_priority=request.use_priority,
            )
            yield from _ndjson_stream(events)
        except HTTPException as e:
            yield (
                json.dumps({"type": "error", "detail": e.detail}, ensure_ascii=False)
                + "\n"
            )
        except Exception as e:
            yield (
                json.dumps({"type": "error", "detail": str(e)}, ensure_ascii=False)
                + "\n"
            )

    return StreamingResponse(
        generate(),
        media_type="application/x-ndjson",
    )
