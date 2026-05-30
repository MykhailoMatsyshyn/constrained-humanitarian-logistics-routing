"""
Greedy nearest-neighbour VRP.

Round-robin over fleet; each step assigns the nearest unvisited hospital.
"""

from __future__ import annotations

from typing import Any, Dict, Iterator, List, Tuple

from app.vrp.routing_ctx import RouteCtx, get_travel_time, per_vehicle_costs


def greedy_nn_assignments(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Iterator[Tuple[int, List[Dict[str, Any]]]]:
    """
    Yields ``(vehicle_index, hospitals_so_far)`` after each greedy assignment.
    """
    unvisited = hospitals[:]
    routes: List[List[Dict[str, Any]]] = [[] for _ in range(len(fleet))]
    current_pos = [hubs[f["hub_id"]] for f in fleet]

    while unvisited:
        progress = False
        for v_idx, f in enumerate(fleet):
            if not unvisited:
                break

            vehicle = f["vehicle"]
            cur_node = current_pos[v_idx]["node"]

            best_cost = float("inf")
            best_h: Dict[str, Any] | None = None
            for h in unvisited:
                c = get_travel_time(
                    ctx,
                    cur_node,
                    h["node"],
                    vehicle,
                    algorithm,
                    use_signals=use_signals,
                    use_priority=use_priority,
                )
                if c < best_cost:
                    best_cost = c
                    best_h = h

            if best_h is not None and best_cost < float("inf"):
                routes[v_idx].append(best_h)
                unvisited.remove(best_h)
                current_pos[v_idx] = best_h
                progress = True
                yield v_idx, list(routes[v_idx])

        if not progress:
            break


def greedy_nn(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[List[Dict[str, Any]]], float, List[float]]:
    routes: List[List[Dict[str, Any]]] = [[] for _ in range(len(fleet))]
    for v_idx, seq in greedy_nn_assignments(
        ctx,
        hubs,
        hospitals,
        fleet,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    ):
        routes[v_idx] = seq

    per_v = per_vehicle_costs(
        ctx,
        routes,
        fleet,
        hubs,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    total = sum(c for c in per_v if c != float("inf"))
    return routes, total, per_v
