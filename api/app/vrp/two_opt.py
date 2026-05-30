"""
2-opt local search for VRP routes.

Improves visit order within each vehicle's route by reversing sub-sequences.
Works on top of any initial solution (Greedy, GA, …).
"""

from __future__ import annotations

from typing import Any, Dict, Iterator, List, Tuple

from app.vrp.routing_ctx import RouteCtx, get_route_cost


def two_opt_route(
    ctx: RouteCtx,
    hub: Dict[str, Any],
    hosp_seq: List[Dict[str, Any]],
    vehicle: Any,
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
    penalty_per_inf: float = 9_999.0,
) -> Tuple[List[Dict[str, Any]], float, int]:
    """
    2-opt on a single vehicle's sequence.

    Returns (improved_seq, cost, n_improvements).
    Unreachable legs replaced by ``penalty_per_inf`` instead of inf
    so the solver is not stuck when a hospital is physically inaccessible.
    """
    def cost_safe(seq: List[Dict[str, Any]]) -> float:
        raw = get_route_cost(
            ctx, hub, seq, vehicle, algorithm,
            use_signals=use_signals, use_priority=use_priority,
        )
        if raw == float("inf"):
            return float(penalty_per_inf * max(1, len(seq)))
        return raw

    if len(hosp_seq) <= 2:
        return hosp_seq[:], cost_safe(hosp_seq), 0

    best = hosp_seq[:]
    best_cost = cost_safe(best)
    improved = True
    n_imp = 0

    while improved:
        improved = False
        for i in range(len(best) - 1):
            for j in range(i + 2, len(best)):
                candidate = best[:i + 1] + best[i + 1:j + 1][::-1] + best[j + 1:]
                c = cost_safe(candidate)
                if c < best_cost - 0.01:
                    best, best_cost = candidate, c
                    improved = True
                    n_imp += 1

    return best, best_cost, n_imp


def apply_two_opt_all(
    ctx: RouteCtx,
    routes: List[List[Dict[str, Any]]],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[List[Dict[str, Any]]], List[float], float, int]:
    """Apply 2-opt to every vehicle; return (improved_routes, per_v_costs, total, n_swaps)."""
    improved: List[List[Dict[str, Any]]] = []
    costs: List[float] = []
    total_swaps = 0

    for v_idx, f in enumerate(fleet):
        hub = hubs[f["hub_id"]]
        seq, cost, n = two_opt_route(
            ctx,
            hub,
            routes[v_idx],
            f["vehicle"],
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        improved.append(seq)
        costs.append(cost)
        total_swaps += n

    total = sum(c for c in costs if c < float("inf"))
    return improved, costs, total, total_swaps


def iter_two_opt_stream(
    ctx: RouteCtx,
    G: Any,
    routes: List[List[Dict[str, Any]]],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
    get_vehicle_geometry_fn: Any,
    result_sink: List,
) -> Iterator[Dict[str, Any]]:
    """
    Yield ``2opt_start`` then ``2opt_step`` after each vehicle's 2-opt pass.

    After iteration appends ``[improved_routes, per_v_costs, total, n_swaps]``
    to ``result_sink`` so callers avoid double computation.

    ``get_vehicle_geometry_fn(f, hubs, hosp_seq) -> (coords, hospital_ids)``
    """
    yield {
        "type": "2opt_start",
        "fleet_count": len(fleet),
    }

    improved: List[List[Dict[str, Any]]] = list(routes)
    costs: List[float] = []
    total_swaps = 0

    for v_idx, f in enumerate(fleet):
        hub = hubs[f["hub_id"]]

        seq, cost, n = two_opt_route(
            ctx,
            hub,
            routes[v_idx],
            f["vehicle"],
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        improved[v_idx] = seq
        costs.append(cost)
        total_swaps += n

        coords, hospital_ids = get_vehicle_geometry_fn(f, hubs, seq)
        yield {
            "type": "2opt_step",
            "vehicle_index": v_idx,
            "fleet_id": f["id"],
            "n_swaps": n,
            "cost_sec": float(cost) if cost < float("inf") else 0.0,
            "hospital_ids": hospital_ids,
            "stops": len(seq),
            "geometry": {"type": "LineString", "coordinates": coords},
        }

    total = sum(c for c in costs if c < float("inf"))
    result_sink.append((improved, costs, total, total_swaps))
