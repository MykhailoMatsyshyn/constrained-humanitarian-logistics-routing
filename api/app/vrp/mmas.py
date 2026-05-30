"""
Max-Min Ant System (MMAS) for VRP.

Stützle & Hoos, 2000.

Key differences vs ACS (``aco.py``):
  q₀ = 0.0        — always probabilistic (roulette), no argmax exploitation
  τ starts at τ_max = 1.0  — unlike ACS τ₀ = 1/(N·greedy_cost)
  τ_max = 1 / (ρ·best_cost) — updated on each new global best
  τ_min = τ_max / (2N)
  np.clip(τ, τ_min, τ_max) — after every deposit
  iter-best / global-best   — alternate every ``use_iter_best_freq`` iters
  anti-stagnation reset     — τ ← τ_max if ``stagnation_limit`` iters w/o improvement
"""

from __future__ import annotations

import random
from typing import Any, Dict, Iterator, List, Optional, Tuple

import numpy as np

from app.vrp.aco import (
    _assign_hospitals_to_vehicles,
    _build_heuristic_matrix,
    _build_one_ant_solution,
    _route_cost_safe,
)
from app.vrp.routing_ctx import RouteCtx, per_vehicle_costs

_INF = float("inf")


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def mmas(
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
    use_iter_best_freq: int = 5,
    stagnation_limit: int = 15,
    seed: int = 42,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[List[Dict[str, Any]]], float, List[float]]:
    """Run MMAS and return ``(routes_as_hosp_dicts, best_cost, history)``."""
    random.seed(seed)
    np.random.seed(seed)

    n = len(hospitals)

    tau_max = 1.0
    tau_min = tau_max / (2 * n)
    pheromone = np.full((n, n), tau_max)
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
    stagn = 0

    for it in range(n_iterations):
        it_best_cost = _INF
        it_best_idx: Optional[List[List[int]]] = None

        for _ in range(n_ants):
            routes_idx, cost = _build_one_ant_solution(
                ctx, fleet, hubs, hospitals,
                pheromone, eta, assignment,
                algorithm, alpha, beta, q0=0.0,        # MMAS: no exploitation
                use_signals=use_signals, use_priority=use_priority,
            )
            if cost < it_best_cost:
                it_best_cost, it_best_idx = cost, routes_idx

        if it_best_cost < best_cost:
            best_cost, best_idx = it_best_cost, it_best_idx
            stagn = 0
            tau_max = 1.0 / (rho * best_cost)
            tau_min = tau_max / (2 * n)
        else:
            stagn += 1

        pheromone *= (1.0 - rho)

        use_iter = (it % use_iter_best_freq == 0)
        dep_routes = it_best_idx if use_iter else best_idx
        dep_cost = it_best_cost if use_iter else best_cost

        if dep_routes is not None and dep_cost < _INF:
            deposit = 1.0 / dep_cost
            for route in dep_routes:
                for k in range(len(route) - 1):
                    i, j = route[k], route[k + 1]
                    pheromone[i, j] += deposit
                    pheromone[j, i] += deposit

        pheromone = np.clip(pheromone, tau_min, tau_max)

        if stagn >= stagnation_limit:
            pheromone = np.full((n, n), tau_max)
            stagn = 0

        history.append(float(best_cost) if best_cost < _INF else 0.0)

    routes = [
        [hospitals[i] for i in (best_idx[v] if best_idx else [])]
        for v in range(len(fleet))
    ]
    return routes, float(best_cost) if best_cost < _INF else 0.0, history


def iter_run_mmas(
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
    use_iter_best_freq: int = 5,
    stagnation_limit: int = 15,
    seed: int = 42,
    use_signals: bool = True,
    use_priority: bool = True,
    progress_every: int = 10,
) -> Iterator[Dict[str, Any]]:
    """
    Streaming variant: yields ``generation`` events (same shape as GA/ACO stream),
    then a final ``result`` event.

    Also yields ``stagnation_reset`` events when anti-stagnation triggers.
    """
    random.seed(seed)
    np.random.seed(seed)

    n = len(hospitals)
    tau_max = 1.0
    tau_min = tau_max / (2 * n)
    pheromone = np.full((n, n), tau_max)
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
    stagn = 0

    for it in range(n_iterations):
        it_best_cost = _INF
        it_best_idx: Optional[List[List[int]]] = None

        for _ in range(n_ants):
            routes_idx, cost = _build_one_ant_solution(
                ctx, fleet, hubs, hospitals,
                pheromone, eta, assignment,
                algorithm, alpha, beta, q0=0.0,
                use_signals=use_signals, use_priority=use_priority,
            )
            if cost < it_best_cost:
                it_best_cost, it_best_idx = cost, routes_idx

        improved = it_best_cost < best_cost
        if improved:
            best_cost, best_idx = it_best_cost, it_best_idx
            stagn = 0
            tau_max = 1.0 / (rho * best_cost)
            tau_min = tau_max / (2 * n)
        else:
            stagn += 1

        pheromone *= (1.0 - rho)

        use_iter = (it % use_iter_best_freq == 0)
        dep_routes = it_best_idx if use_iter else best_idx
        dep_cost = it_best_cost if use_iter else best_cost

        if dep_routes is not None and dep_cost < _INF:
            deposit = 1.0 / dep_cost
            for route in dep_routes:
                for k in range(len(route) - 1):
                    i, j = route[k], route[k + 1]
                    pheromone[i, j] += deposit
                    pheromone[j, i] += deposit

        pheromone = np.clip(pheromone, tau_min, tau_max)

        reset = stagn >= stagnation_limit
        if reset:
            pheromone = np.full((n, n), tau_max)
            stagn = 0

        history.append(float(best_cost) if best_cost < _INF else 0.0)

        if (it + 1) % progress_every == 0:
            covered = sum(len(r) for r in (best_idx or []))
            yield {
                "type": "generation",
                "generation": it + 1,
                "total_generations": n_iterations,
                "best_cost_sec": float(best_cost) if best_cost < _INF else None,
                "hospitals_covered": covered,
                "hospitals_total": n,
                "chromosome": best_idx or [],
                "stagnation_reset": reset,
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
