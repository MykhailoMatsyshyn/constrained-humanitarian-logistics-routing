"""
Hybrid VRP: Phase-1 pheromone (MMAS or ACS) → Phase-2 GA seeding → Phase-3 GA.

Two variants of Phase-1 (controlled by ``phase1_mode``):
  'mmas' → Max-Min Ant System, q₀=0, min/max clip, anti-stagnation
  'aco'  → Ant Colony System, q₀=0.9, global-best deposit

Phase-2 population composition  (70 / 20 / 10 %):
  70% chromosomes from pheromone-ants with q₀=0.5
  20% random chromosomes
  10% greedy-NN chromosome copies

Phase-3: standard GA (order crossover + swap/inversion mutation).
Phase-4 (optional): 2-opt post-processing (handled in service.py).

Streaming yields "generation" events whose ``generation`` counter
runs from 1 … phase1_iterations + ga_generations so the existing
frontend progress bar works without changes.
``phase_label`` in the event indicates which phase is active.
"""

from __future__ import annotations

import random
from typing import Any, Dict, Iterator, List, Optional, Tuple

import numpy as np

from app.vrp.aco import (
    _assign_hospitals_to_vehicles,
    _build_heuristic_matrix,
    _build_one_ant_solution,
)
from app.vrp.genetic import (
    decode,
    encode,
    fitness,
    greedy_nn_local,
    inversion_mutation,
    order_crossover,
    random_chromosome,
    swap_mutation,
    tournament_selection,
    _evaluate_population,
)
from app.vrp.routing_ctx import RouteCtx

_INF = float("inf")


# ---------------------------------------------------------------------------
# Phase-2 helper: pheromone → population
# ---------------------------------------------------------------------------

def _pheromone_to_population(
    ctx: RouteCtx,
    pheromone: np.ndarray,
    eta: Dict[str, np.ndarray],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    assignment: List[List[int]],
    n: int,
    algorithm: str,
    *,
    use_signals: bool,
    use_priority: bool,
) -> List[List[int]]:
    """Build ``n`` chromosomes guided by pheromone (q₀=0.5 for diversity)."""
    population: List[List[int]] = []
    n_hospitals = len(hospitals)
    for _ in range(n):
        routes_idx, _ = _build_one_ant_solution(
            ctx, fleet, hubs, hospitals,
            pheromone, eta, assignment,
            algorithm, 1.0, 2.0, q0=0.5,
            use_signals=use_signals, use_priority=use_priority,
        )
        chrom = encode(routes_idx)
        if sorted(chrom) == list(range(n_hospitals)):
            population.append(chrom)
        else:
            population.append(random_chromosome(n_hospitals))
    return population


# ---------------------------------------------------------------------------
# Phase-1: MMAS
# ---------------------------------------------------------------------------

def _run_phase1_mmas(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    assignment: List[List[int]],
    eta: Dict[str, np.ndarray],
    algorithm: str,
    n_ants: int,
    n_iterations: int,
    alpha: float,
    beta: float,
    rho: float,
    *,
    use_signals: bool,
    use_priority: bool,
    progress_every: int,
    phase1_offset: int,
    total_steps: int,
) -> Iterator[Dict[str, Any]]:
    """Run MMAS phase, yield generation events, finally yield {"type": "pheromone", ...}."""
    n = len(hospitals)
    tau_max = 1.0
    tau_min = tau_max / (2 * n)
    pheromone = np.full((n, n), tau_max)

    best_cost = _INF
    best_idx: Optional[List[List[int]]] = None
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

        if it_best_cost < best_cost:
            best_cost, best_idx = it_best_cost, it_best_idx
            stagn = 0
            tau_max = 1.0 / (rho * best_cost)
            tau_min = tau_max / (2 * n)
        else:
            stagn += 1

        pheromone *= (1.0 - rho)
        use_iter = (it % 5 == 0)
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
        if stagn >= 15:
            pheromone = np.full((n, n), tau_max)
            stagn = 0

        overall = phase1_offset + it + 1
        if (it + 1) % progress_every == 0:
            yield {
                "type": "generation",
                "generation": overall,
                "total_generations": total_steps,
                "best_cost_sec": float(best_cost) if best_cost < _INF else None,
                "hospitals_covered": n,
                "hospitals_total": n,
                "chromosome": best_idx or [],
                "phase_label": "MMAS",
                "phase": 1,
            }

    yield {"type": "pheromone", "pheromone": pheromone, "best_idx": best_idx, "best_cost": best_cost}


# ---------------------------------------------------------------------------
# Phase-1: ACS (ACO)
# ---------------------------------------------------------------------------

def _run_phase1_aco(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    assignment: List[List[int]],
    eta: Dict[str, np.ndarray],
    algorithm: str,
    n_ants: int,
    n_iterations: int,
    alpha: float,
    beta: float,
    rho: float,
    q0: float,
    greedy_cost: float,
    *,
    use_signals: bool,
    use_priority: bool,
    progress_every: int,
    phase1_offset: int,
    total_steps: int,
) -> Iterator[Dict[str, Any]]:
    n = len(hospitals)
    tau0 = 1.0 / (n * greedy_cost) if greedy_cost > 0 else 1e-6
    pheromone = np.full((n, n), tau0)

    best_cost = _INF
    best_idx: Optional[List[List[int]]] = None

    for it in range(n_iterations):
        it_best_cost = _INF
        it_best_idx: Optional[List[List[int]]] = None
        for _ in range(n_ants):
            routes_idx, cost = _build_one_ant_solution(
                ctx, fleet, hubs, hospitals,
                pheromone, eta, assignment,
                algorithm, alpha, beta, q0=q0,
                use_signals=use_signals, use_priority=use_priority,
            )
            if cost < it_best_cost:
                it_best_cost, it_best_idx = cost, routes_idx

        if it_best_cost < best_cost:
            best_cost, best_idx = it_best_cost, it_best_idx

        pheromone *= (1.0 - rho)
        if best_idx is not None and best_cost < _INF:
            deposit = rho / best_cost
            for route in best_idx:
                for k in range(len(route) - 1):
                    i, j = route[k], route[k + 1]
                    pheromone[i, j] += deposit
                    pheromone[j, i] += deposit

        overall = phase1_offset + it + 1
        if (it + 1) % progress_every == 0:
            yield {
                "type": "generation",
                "generation": overall,
                "total_generations": total_steps,
                "best_cost_sec": float(best_cost) if best_cost < _INF else None,
                "hospitals_covered": n,
                "hospitals_total": n,
                "chromosome": best_idx or [],
                "phase_label": "ACS",
                "phase": 1,
            }

    yield {"type": "pheromone", "pheromone": pheromone, "best_idx": best_idx, "best_cost": best_cost}


# ---------------------------------------------------------------------------
# Phase-3: GA core (streaming)
# ---------------------------------------------------------------------------

def _run_phase3_ga(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str,
    population: List[List[int]],
    n_generations: int,
    cx_prob: float,
    mut_prob: float,
    elitism: int,
    tournament_k: int,
    *,
    use_signals: bool,
    use_priority: bool,
    progress_every: int,
    phase3_offset: int,
    total_steps: int,
) -> Iterator[Dict[str, Any]]:
    costs = _evaluate_population(
        ctx, population, fleet, hubs, hospitals, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )
    best_idx_pop = min(range(len(costs)), key=costs.__getitem__)
    best_cost = costs[best_idx_pop]
    best_chrom = population[best_idx_pop][:]

    for gen in range(n_generations):
        sorted_pop = sorted(range(len(costs)), key=lambda i: costs[i])
        new_pop = [population[sorted_pop[i]][:] for i in range(elitism)]
        while len(new_pop) < len(population):
            p1 = tournament_selection(population, costs, tournament_k)
            p2 = tournament_selection(population, costs, tournament_k)
            child = order_crossover(p1, p2) if random.random() < cx_prob else p1[:]
            if random.random() < mut_prob:
                child = swap_mutation(child)
                child = inversion_mutation(child)
            new_pop.append(child)
        population = new_pop
        costs = _evaluate_population(
            ctx, population, fleet, hubs, hospitals, algorithm,
            use_signals=use_signals, use_priority=use_priority,
        )
        gen_best = min(range(len(costs)), key=costs.__getitem__)
        if costs[gen_best] < best_cost:
            best_cost = costs[gen_best]
            best_chrom = population[gen_best][:]

        overall = phase3_offset + gen + 1
        if (gen + 1) % progress_every == 0 or gen + 1 == n_generations:
            covered = sum(len(r) for r in decode(best_chrom, len(fleet)))
            yield {
                "type": "generation",
                "generation": overall,
                "total_generations": total_steps,
                "best_cost_sec": float(best_cost),
                "hospitals_covered": covered,
                "hospitals_total": len(hospitals),
                "chromosome": best_chrom[:],
                "phase_label": "GA",
                "phase": 3,
            }

    yield {
        "type": "result",
        "chromosome": best_chrom,
        "best_cost_sec": float(best_cost),
    }


# ---------------------------------------------------------------------------
# Public streaming API
# ---------------------------------------------------------------------------

def iter_run_hybrid(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    phase1_mode: str = "mmas",
    phase1_ants: int = 20,
    phase1_iterations: int = 50,
    alpha: float = 1.0,
    beta: float = 2.0,
    rho: float = 0.1,
    aco_q0: float = 0.9,
    pop_size: int = 100,
    n_generations: int = 200,
    cx_prob: float = 0.8,
    mut_prob: float = 0.2,
    elitism: int = 2,
    tournament_k: int = 3,
    seed: int = 42,
    use_signals: bool = True,
    use_priority: bool = True,
    progress_every: int = 10,
) -> Iterator[Dict[str, Any]]:
    """
    Streaming Hybrid: yields generation events across both phases, then result.

    Phase-1 events: ``phase=1``, ``phase_label="MMAS"`` or ``"ACS"``.
    Phase-3 events: ``phase=3``, ``phase_label="GA"``.
    ``generation`` is a monotone counter spanning the full run (1..total_steps).
    """
    random.seed(seed)
    np.random.seed(seed)

    n = len(hospitals)
    total_steps = phase1_iterations + n_generations

    eta = _build_heuristic_matrix(
        ctx, hospitals, fleet, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )
    assignment = _assign_hospitals_to_vehicles(
        ctx, fleet, hubs, hospitals, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )

    # ---- Phase 1 --------------------------------------------------------
    greedy_cost: float = _INF
    if phase1_mode == "aco":
        from app.vrp.greedy_nn import greedy_nn
        _, greedy_cost, _ = greedy_nn(
            ctx, hubs, hospitals, fleet, algorithm,
            use_signals=use_signals, use_priority=use_priority,
        )

    pheromone: Optional[np.ndarray] = None
    best_idx_p1: Optional[List[List[int]]] = None

    phase1_gen = _run_phase1_mmas if phase1_mode == "mmas" else _run_phase1_aco
    phase1_kwargs: Dict[str, Any] = dict(
        ctx=ctx, fleet=fleet, hubs=hubs, hospitals=hospitals,
        assignment=assignment, eta=eta, algorithm=algorithm,
        n_ants=phase1_ants, n_iterations=phase1_iterations,
        alpha=alpha, beta=beta, rho=rho,
        use_signals=use_signals, use_priority=use_priority,
        progress_every=progress_every,
        phase1_offset=0, total_steps=total_steps,
    )
    if phase1_mode == "aco":
        phase1_kwargs["q0"] = aco_q0
        phase1_kwargs["greedy_cost"] = greedy_cost

    for event in phase1_gen(**phase1_kwargs):  # type: ignore[operator]
        if event["type"] == "pheromone":
            pheromone = event["pheromone"]
            best_idx_p1 = event["best_idx"]
        else:
            yield event

    assert pheromone is not None

    # ---- Phase 2: seed population ----------------------------------------
    n_pher = int(pop_size * 0.7)
    n_rand = int(pop_size * 0.2)
    n_grdy = pop_size - n_pher - n_rand

    pop_pher = _pheromone_to_population(
        ctx, pheromone, eta, fleet, hubs, hospitals, assignment,
        n_pher, algorithm, use_signals=use_signals, use_priority=use_priority,
    )
    pop_rand = [random_chromosome(n) for _ in range(n_rand)]

    greedy_routes = greedy_nn_local(
        ctx, hubs, hospitals, fleet, algorithm,
        use_signals=use_signals, use_priority=use_priority,
    )
    h_idx = {h["id"]: i for i, h in enumerate(hospitals)}
    greedy_chrom = encode([[h_idx[h["id"]] for h in r] for r in greedy_routes])
    pop_grdy = [greedy_chrom[:] for _ in range(n_grdy)]

    population = pop_pher + pop_rand + pop_grdy

    # ---- Phase 3: GA -----------------------------------------------------
    progress_every_ga = max(1, n_generations // 20)
    for event in _run_phase3_ga(
        ctx, fleet, hubs, hospitals, algorithm,
        population, n_generations, cx_prob, mut_prob, elitism, tournament_k,
        use_signals=use_signals, use_priority=use_priority,
        progress_every=progress_every_ga,
        phase3_offset=phase1_iterations,
        total_steps=total_steps,
    ):
        yield event


# ---------------------------------------------------------------------------
# Public synchronous API
# ---------------------------------------------------------------------------

def hybrid(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    phase1_mode: str = "mmas",
    phase1_ants: int = 20,
    phase1_iterations: int = 50,
    alpha: float = 1.0,
    beta: float = 2.0,
    rho: float = 0.1,
    aco_q0: float = 0.9,
    pop_size: int = 100,
    n_generations: int = 200,
    cx_prob: float = 0.8,
    mut_prob: float = 0.2,
    elitism: int = 2,
    tournament_k: int = 3,
    seed: int = 42,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[List[Dict[str, Any]]], float]:
    """
    Synchronous hybrid.  Returns ``(hospital_routes, best_cost)``.
    """
    from app.vrp.genetic import decode, chrom_to_hosp_routes

    best_chrom: List[int] = []
    best_cost = _INF

    for event in iter_run_hybrid(
        ctx, hubs, hospitals, fleet, algorithm,
        phase1_mode=phase1_mode,
        phase1_ants=phase1_ants, phase1_iterations=phase1_iterations,
        alpha=alpha, beta=beta, rho=rho, aco_q0=aco_q0,
        pop_size=pop_size, n_generations=n_generations,
        cx_prob=cx_prob, mut_prob=mut_prob, elitism=elitism,
        tournament_k=tournament_k, seed=seed,
        use_signals=use_signals, use_priority=use_priority,
        progress_every=n_generations,  # suppress intermediate events
    ):
        if event["type"] == "result":
            best_chrom = event["chromosome"]
            best_cost = event["best_cost_sec"]

    routes = chrom_to_hosp_routes(best_chrom, fleet, hospitals)
    return routes, float(best_cost)
