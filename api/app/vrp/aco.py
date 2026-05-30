"""
Ant Colony System (ACS) for VRP.

Implements Dorigo & Gambardella 1997 ACS variant:
  - Per-iteration pheromone update from the global-best ant only.
  - q0 exploitation vs roulette exploration.
  - Heuristic η = 1/travel_time from cached routing context.
"""

from __future__ import annotations

import random
from typing import Any, Dict, Iterator, List, Optional, Tuple

import numpy as np

from app.vrp.routing_ctx import RouteCtx, get_route_cost, get_travel_time

_INF = float("inf")
_PENALTY = 9_999.0


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _route_cost_safe(
    ctx: RouteCtx,
    hub: Dict[str, Any],
    hosp_seq: List[Dict[str, Any]],
    vehicle: Any,
    algorithm: str,
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> float:
    c = get_route_cost(
        ctx, hub, hosp_seq, vehicle, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )
    return _PENALTY * max(1, len(hosp_seq)) if c == _INF else c


def _build_pheromone_matrix(n: int, tau0: float) -> np.ndarray:
    """NxN matrix initialised to ``tau0``."""
    return np.full((n, n), tau0)


def _build_heuristic_matrix(
    ctx: RouteCtx,
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str,
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Dict[str, np.ndarray]:
    """
    eta[vtype][i, j] = 1 / travel_time(hospital_i → hospital_j).
    """
    n = len(hospitals)
    vtypes = list({f["vehicle"].vehicle_type for f in fleet})
    eta: Dict[str, np.ndarray] = {}
    for vtype in vtypes:
        vehicle = next(f["vehicle"] for f in fleet if f["vehicle"].vehicle_type == vtype)
        mat = np.zeros((n, n))
        for i in range(n):
            for j in range(n):
                if i == j:
                    continue
                t = get_travel_time(
                    ctx, hospitals[i]["node"], hospitals[j]["node"],
                    vehicle, algorithm,
                    use_signals=use_signals, use_priority=use_priority,
                )
                mat[i, j] = 0.0 if (t == _INF or t == 0.0) else 1.0 / t
        eta[vtype] = mat
    return eta


def _assign_hospitals_to_vehicles(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str,
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> List[List[int]]:
    """
    Each hospital → vehicle with minimum hub→hospital travel time.
    """
    assignment: List[List[int]] = [[] for _ in range(len(fleet))]
    for h_idx, hospital in enumerate(hospitals):
        best_v, best_c = 0, _INF
        for v_idx, f in enumerate(fleet):
            t = get_travel_time(
                ctx, hubs[f["hub_id"]]["node"], hospital["node"],
                f["vehicle"], algorithm,
                use_signals=use_signals, use_priority=use_priority,
            )
            if t < best_c:
                best_c, best_v = t, v_idx
        assignment[best_v].append(h_idx)
    return assignment


def _aco_select_next(
    current_idx: int,
    unvisited: List[int],
    pheromone: np.ndarray,
    eta_vt: np.ndarray,
    alpha: float,
    beta: float,
    q0: float,
) -> int:
    """ACS selection rule (exploitation argmax vs roulette exploration)."""
    scores = [
        (pheromone[current_idx, j] ** alpha) * (eta_vt[current_idx, j] ** beta)
        for j in unvisited
    ]
    total = sum(scores)
    if total == 0.0:
        return random.choice(unvisited)
    if random.random() < q0:
        return unvisited[int(np.argmax(scores))]
    probs = [s / total for s in scores]
    return random.choices(unvisited, weights=probs, k=1)[0]


def _build_one_ant_solution(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    pheromone: np.ndarray,
    eta: Dict[str, np.ndarray],
    assignment: List[List[int]],
    algorithm: str,
    alpha: float,
    beta: float,
    q0: float,
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[List[int]], float]:
    """
    Build one ant's solution.

    Returns ``(routes_as_idx_lists, total_cost)``.
    """
    routes: List[List[int]] = []
    total_cost = 0.0

    for v_idx, f in enumerate(fleet):
        vehicle = f["vehicle"]
        hub = hubs[f["hub_id"]]
        vt = vehicle.vehicle_type
        hosp_idx = assignment[v_idx][:]

        if not hosp_idx:
            routes.append([])
            continue

        # select first hospital from hub using η only (no pheromone from hub)
        hub_scores = []
        for j in hosp_idx:
            t = get_travel_time(
                ctx, hub["node"], hospitals[j]["node"], vehicle, algorithm,
                use_signals=use_signals, use_priority=use_priority,
            )
            hub_scores.append(0.0 if (t == _INF or t == 0.0) else (1.0 / t) ** beta)

        total_hs = sum(hub_scores)
        if total_hs == 0.0:
            first = random.choice(hosp_idx)
        elif random.random() < q0:
            first = hosp_idx[int(np.argmax(hub_scores))]
        else:
            first = random.choices(hosp_idx, weights=hub_scores, k=1)[0]

        route = [first]
        unvisited = [h for h in hosp_idx if h != first]
        current = first

        while unvisited:
            nxt = _aco_select_next(current, unvisited, pheromone, eta[vt], alpha, beta, q0)
            route.append(nxt)
            unvisited.remove(nxt)
            current = nxt

        routes.append(route)
        hosp_seq = [hospitals[i] for i in route]
        total_cost += _route_cost_safe(
            ctx, hub, hosp_seq, vehicle, algorithm,
            use_signals=use_signals, use_priority=use_priority,
        )

    return routes, total_cost


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def aco(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    n_ants: int = 20,
    n_iterations: int = 100,
    alpha: float = 1.0,
    beta: float = 2.0,
    rho: float = 0.1,
    q0: float = 0.9,
    seed: int = 42,
    greedy_cost: Optional[float] = None,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[List[Dict[str, Any]]], float, List[float]]:
    """
    Run ACS and return ``(routes_as_hosp_dicts, best_cost, history)``.
    """
    random.seed(seed)
    np.random.seed(seed)

    n = len(hospitals)
    ref_cost = greedy_cost if (greedy_cost and greedy_cost > 0) else float(n * 300.0)
    tau0 = 1.0 / (n * ref_cost)

    pheromone = _build_pheromone_matrix(n, tau0)
    eta = _build_heuristic_matrix(
        ctx, hospitals, fleet, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )
    assignment = _assign_hospitals_to_vehicles(
        ctx, fleet, hubs, hospitals, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )

    best_idx: Optional[List[List[int]]] = None
    best_cost = _INF
    history: List[float] = []

    for _ in range(n_iterations):
        it_best_cost = _INF
        it_best_idx: Optional[List[List[int]]] = None

        for _ in range(n_ants):
            routes_idx, cost = _build_one_ant_solution(
                ctx, fleet, hubs, hospitals,
                pheromone, eta, assignment,
                algorithm, alpha, beta, q0,
                use_signals=use_signals, use_priority=use_priority,
            )
            if cost < it_best_cost:
                it_best_cost, it_best_idx = cost, routes_idx

        if it_best_cost < best_cost:
            best_cost, best_idx = it_best_cost, it_best_idx

        pheromone *= (1.0 - rho)
        if best_idx is not None and best_cost > 0:
            deposit = 1.0 / best_cost
            for route in best_idx:
                for k in range(len(route) - 1):
                    i, j = route[k], route[k + 1]
                    pheromone[i, j] += rho * deposit
                    pheromone[j, i] += rho * deposit

        history.append(float(best_cost) if best_cost < _INF else 0.0)

    routes = [
        [hospitals[i] for i in (best_idx[v] if best_idx else [])]
        for v in range(len(fleet))
    ]
    return routes, float(best_cost) if best_cost < _INF else 0.0, history


def iter_run_aco(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    n_ants: int = 20,
    n_iterations: int = 100,
    alpha: float = 1.0,
    beta: float = 2.0,
    rho: float = 0.1,
    q0: float = 0.9,
    seed: int = 42,
    greedy_cost: Optional[float] = None,
    use_signals: bool = True,
    use_priority: bool = True,
    progress_every: int = 10,
) -> Iterator[Dict[str, Any]]:
    """
    Streaming variant: yields ``generation`` events each ``progress_every``
    iterations (same event shape as GA stream for frontend compatibility),
    then a final ``result`` event.
    """
    random.seed(seed)
    np.random.seed(seed)

    n = len(hospitals)
    ref_cost = greedy_cost if (greedy_cost and greedy_cost > 0) else float(n * 300.0)
    tau0 = 1.0 / (n * ref_cost)

    pheromone = _build_pheromone_matrix(n, tau0)
    eta = _build_heuristic_matrix(
        ctx, hospitals, fleet, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )
    assignment = _assign_hospitals_to_vehicles(
        ctx, fleet, hubs, hospitals, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )

    best_idx: Optional[List[List[int]]] = None
    best_cost = _INF
    history: List[float] = []

    for it in range(n_iterations):
        it_best_cost = _INF
        it_best_idx: Optional[List[List[int]]] = None

        for _ in range(n_ants):
            routes_idx, cost = _build_one_ant_solution(
                ctx, fleet, hubs, hospitals,
                pheromone, eta, assignment,
                algorithm, alpha, beta, q0,
                use_signals=use_signals, use_priority=use_priority,
            )
            if cost < it_best_cost:
                it_best_cost, it_best_idx = cost, routes_idx

        if it_best_cost < best_cost:
            best_cost, best_idx = it_best_cost, it_best_idx

        pheromone *= (1.0 - rho)
        if best_idx is not None and best_cost > 0:
            deposit = 1.0 / best_cost
            for route in best_idx:
                for k in range(len(route) - 1):
                    i, j = route[k], route[k + 1]
                    pheromone[i, j] += rho * deposit
                    pheromone[j, i] += rho * deposit

        history.append(float(best_cost) if best_cost < _INF else 0.0)

        if (it + 1) % progress_every == 0:
            covered = sum(len(r) for r in (best_idx or []))
            yield {
                "type": "generation",   # reuse GA event shape for frontend compat
                "generation": it + 1,
                "total_generations": n_iterations,
                "best_cost_sec": float(best_cost) if best_cost < _INF else None,
                "hospitals_covered": covered,
                "hospitals_total": n,
                "chromosome": best_idx or [],
            }

    routes = [
        [hospitals[i] for i in (best_idx[v] if best_idx else [])]
        for v in range(len(fleet))
    ]
    yield {
        "type": "result",
        "routes": routes,
        "best_cost_sec": float(best_cost) if best_cost < _INF else 0.0,
        "history": history,
    }
