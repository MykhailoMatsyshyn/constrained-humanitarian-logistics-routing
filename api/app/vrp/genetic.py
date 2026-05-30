"""
Genetic Algorithm VRP.

Permutation chromosome split evenly across fleet vehicles; fitness = sum of
per-vehicle route costs via ``get_route_cost``.
"""

from __future__ import annotations

import random
import time as time_module
from typing import Any, Dict, Iterator, List, Tuple

from app.vrp.routing_ctx import RouteCtx, get_route_cost, get_travel_time


def random_chromosome(n: int) -> List[int]:
    chrom = list(range(n))
    random.shuffle(chrom)
    return chrom


def decode(chromosome: List[int], n_vehicles: int) -> List[List[int]]:
    n, routes, start = len(chromosome), [], 0
    for v in range(n_vehicles):
        size = n // n_vehicles + (1 if v < n % n_vehicles else 0)
        routes.append(chromosome[start : start + size])
        start += size
    return routes


def encode(routes: List[List[int]]) -> List[int]:
    return [h for route in routes for h in route]


def chrom_to_hosp_routes(
    chromosome: List[int],
    fleet: List[Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
) -> List[List[Dict[str, Any]]]:
    return [[hospitals[i] for i in r] for r in decode(chromosome, len(fleet))]


def fitness(
    ctx: RouteCtx,
    chromosome: List[int],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> float:
    routes = decode(chromosome, len(fleet))
    total = 0.0
    for v_idx, f in enumerate(fleet):
        hosp_seq = [hospitals[i] for i in routes[v_idx]]
        total += get_route_cost(
            ctx,
            hubs[f["hub_id"]],
            hosp_seq,
            f["vehicle"],
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
    return total


def tournament_selection(
    population: List[List[int]],
    costs: List[float],
    k: int = 3,
) -> List[int]:
    candidates = random.sample(range(len(population)), k)
    return population[min(candidates, key=lambda i: costs[i])][:]


def order_crossover(parent1: List[int], parent2: List[int]) -> List[int]:
    n = len(parent1)
    start = random.randint(0, n - 2)
    end = random.randint(start + 1, n)
    child: List[int | None] = [None] * n
    child[start:end] = parent1[start:end]
    seg_set = set(parent1[start:end])
    fill = [x for x in parent2 if x not in seg_set]
    idx = 0
    for i in range(n):
        if child[i] is None:
            child[i] = fill[idx]
            idx += 1
    return child  # type: ignore[return-value]


def swap_mutation(chromosome: List[int], prob: float = 0.02) -> List[int]:
    chrom = chromosome[:]
    for i in range(len(chrom)):
        if random.random() < prob:
            j = random.randint(0, len(chrom) - 1)
            chrom[i], chrom[j] = chrom[j], chrom[i]
    return chrom


def inversion_mutation(chromosome: List[int], prob: float = 0.05) -> List[int]:
    if random.random() > prob:
        return chromosome[:]
    chrom = chromosome[:]
    i = random.randint(0, len(chrom) - 2)
    j = random.randint(i + 1, len(chrom))
    chrom[i:j] = chrom[i:j][::-1]
    return chrom


def init_population_perturbed(
    greedy_chromosome: List[int],
    pop_size: int,
    n_hospitals: int,
) -> List[List[int]]:
    population = [greedy_chromosome[:]]
    for i in range(1, pop_size):
        noise_level = i / pop_size
        chrom = greedy_chromosome[:]
        if noise_level < 0.3:
            for _ in range(random.randint(1, 3)):
                i1 = random.randint(0, n_hospitals - 1)
                i2 = random.randint(0, n_hospitals - 1)
                chrom[i1], chrom[i2] = chrom[i2], chrom[i1]
        elif noise_level < 0.6:
            chrom = swap_mutation(chrom, 0.05)
            chrom = inversion_mutation(chrom, 0.3)
        elif noise_level < 0.8:
            chrom = swap_mutation(chrom, 0.1)
            chrom = inversion_mutation(chrom, 0.8)
            chrom = inversion_mutation(chrom, 0.5)
        else:
            chrom = swap_mutation(chrom, 0.3)
            chrom = inversion_mutation(chrom, 1.0)
            chrom = inversion_mutation(chrom, 0.8)
        population.append(chrom)
    return population


def greedy_nn_local(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> List[List[Dict[str, Any]]]:
    """Greedy NN for GA seeding (notebook ``greedy_nn_local`` — no stall break)."""
    unvisited = hospitals[:]
    routes: List[List[Dict[str, Any]]] = [[] for _ in range(len(fleet))]
    current_pos = [hubs[f["hub_id"]] for f in fleet]
    while unvisited:
        for v_idx, f in enumerate(fleet):
            if not unvisited:
                break
            cur_node = current_pos[v_idx]["node"]
            best_cost = float("inf")
            best_h: Dict[str, Any] | None = None
            for h in unvisited:
                c = get_travel_time(
                    ctx,
                    cur_node,
                    h["node"],
                    f["vehicle"],
                    algorithm,
                    use_signals=use_signals,
                    use_priority=use_priority,
                )
                if c < best_cost:
                    best_cost = c
                    best_h = h
            if best_h is not None:
                routes[v_idx].append(best_h)
                unvisited.remove(best_h)
                current_pos[v_idx] = best_h
    return routes


def _evaluate_population(
    ctx: RouteCtx,
    population: List[List[int]],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str,
    *,
    use_signals: bool,
    use_priority: bool,
) -> List[float]:
    return [
        fitness(
            ctx,
            c,
            fleet,
            hubs,
            hospitals,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        for c in population
    ]


def run_ga(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    pop_size: int = 100,
    n_generations: int = 200,
    cx_prob: float = 0.8,
    mut_prob: float = 0.2,
    elitism: int = 2,
    tournament_k: int = 3,
    init_mode: str = "seeded",
    seed: int = 42,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[int], float, List[float], float]:
    """
    Run GA; returns ``(best_chromosome, best_cost, history, elapsed_sec)``.
    """
    best_chrom, best_cost, history, elapsed = _run_ga_core(
        ctx,
        fleet,
        hubs,
        hospitals,
        algorithm,
        pop_size=pop_size,
        n_generations=n_generations,
        cx_prob=cx_prob,
        mut_prob=mut_prob,
        elitism=elitism,
        tournament_k=tournament_k,
        init_mode=init_mode,
        seed=seed,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    return best_chrom, best_cost, history, elapsed


def iter_run_ga(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    pop_size: int = 100,
    n_generations: int = 200,
    cx_prob: float = 0.8,
    mut_prob: float = 0.2,
    elitism: int = 2,
    tournament_k: int = 3,
    init_mode: str = "seeded",
    seed: int = 42,
    use_signals: bool = True,
    use_priority: bool = True,
    progress_every: int = 1,
) -> Iterator[Dict[str, Any]]:
    """
    Yields generation progress dicts, then a final ``{"type": "result", ...}``.
    """
    random.seed(seed)

    n_hospitals = len(hospitals)
    t_start = time_module.perf_counter()

    greedy_r = greedy_nn_local(
        ctx,
        hubs,
        hospitals,
        fleet,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    h_idx = {h["id"]: i for i, h in enumerate(hospitals)}
    greedy_chrom = encode([[h_idx[h["id"]] for h in r] for r in greedy_r])

    if init_mode == "random":
        population = [random_chromosome(n_hospitals) for _ in range(pop_size)]
    elif init_mode == "seeded":
        population = [random_chromosome(n_hospitals) for _ in range(pop_size)]
        population[0] = greedy_chrom
    elif init_mode == "perturbed":
        population = init_population_perturbed(greedy_chrom, pop_size, n_hospitals)
    else:
        raise ValueError(init_mode)

    costs = _evaluate_population(
        ctx,
        population,
        fleet,
        hubs,
        hospitals,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    best_idx = min(range(len(costs)), key=costs.__getitem__)
    best_cost = costs[best_idx]
    best_chrom = population[best_idx][:]
    history = [best_cost]

    yield {
        "type": "generation",
        "generation": 0,
        "total_generations": n_generations,
        "best_cost_sec": float(best_cost),
        "chromosome": best_chrom[:],
    }

    for gen in range(n_generations):
        sorted_idx = sorted(range(len(costs)), key=lambda i: costs[i])
        new_pop = [population[sorted_idx[i]][:] for i in range(elitism)]
        while len(new_pop) < pop_size:
            p1 = tournament_selection(population, costs, tournament_k)
            p2 = tournament_selection(population, costs, tournament_k)
            child = (
                order_crossover(p1, p2)
                if random.random() < cx_prob
                else p1[:]
            )
            if random.random() < mut_prob:
                child = swap_mutation(child)
                child = inversion_mutation(child)
            new_pop.append(child)
        population = new_pop
        costs = _evaluate_population(
            ctx,
            population,
            fleet,
            hubs,
            hospitals,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        gen_best = min(range(len(costs)), key=costs.__getitem__)
        if costs[gen_best] < best_cost:
            best_cost = costs[gen_best]
            best_chrom = population[gen_best][:]
        history.append(best_cost)

        gen_num = gen + 1
        if progress_every <= 1 or gen_num % progress_every == 0 or gen_num == n_generations:
            yield {
                "type": "generation",
                "generation": gen_num,
                "total_generations": n_generations,
                "best_cost_sec": float(best_cost),
                "chromosome": best_chrom[:],
            }

    elapsed = time_module.perf_counter() - t_start
    yield {
        "type": "result",
        "chromosome": best_chrom,
        "best_cost_sec": float(best_cost),
        "history": [float(x) for x in history],
        "elapsed_sec": elapsed,
    }


def _run_ga_core(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str,
    *,
    pop_size: int,
    n_generations: int,
    cx_prob: float,
    mut_prob: float,
    elitism: int,
    tournament_k: int,
    init_mode: str,
    seed: int,
    use_signals: bool,
    use_priority: bool,
) -> Tuple[List[int], float, List[float], float]:
    best_chrom: List[int] = []
    best_cost = float("inf")
    history: List[float] = []
    elapsed = 0.0

    for event in iter_run_ga(
        ctx,
        fleet,
        hubs,
        hospitals,
        algorithm,
        pop_size=pop_size,
        n_generations=n_generations,
        cx_prob=cx_prob,
        mut_prob=mut_prob,
        elitism=elitism,
        tournament_k=tournament_k,
        init_mode=init_mode,
        seed=seed,
        use_signals=use_signals,
        use_priority=use_priority,
        progress_every=n_generations,
    ):
        if event["type"] == "result":
            best_chrom = event["chromosome"]
            best_cost = event["best_cost_sec"]
            history = event["history"]
            elapsed = event["elapsed_sec"]

    return best_chrom, best_cost, history, elapsed


def ga(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    init_mode: str = "seeded",
    pop_size: int = 100,
    n_generations: int = 200,
    cx_prob: float = 0.8,
    mut_prob: float = 0.2,
    elitism: int = 2,
    tournament_k: int = 3,
    seed: int = 42,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[List[List[Dict[str, Any]]], float, List[float]]:
    """Full GA solve → ``(hospital_routes, total_cost, per_vehicle_costs)``."""
    from app.vrp.routing_ctx import per_vehicle_costs

    best_chrom, best_cost, _history, _elapsed = run_ga(
        ctx,
        fleet,
        hubs,
        hospitals,
        algorithm,
        pop_size=pop_size,
        n_generations=n_generations,
        cx_prob=cx_prob,
        mut_prob=mut_prob,
        elitism=elitism,
        tournament_k=tournament_k,
        init_mode=init_mode,
        seed=seed,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    hosp_routes = chrom_to_hosp_routes(best_chrom, fleet, hospitals)
    per_v = per_vehicle_costs(
        ctx,
        hosp_routes,
        fleet,
        hubs,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    return hosp_routes, best_cost, per_v
