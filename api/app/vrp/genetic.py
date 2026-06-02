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


def _vehicle_sizes(n: int, n_vehicles: int) -> List[int]:
    return [n // n_vehicles + (1 if v < n % n_vehicles else 0) for v in range(n_vehicles)]


def decode(chromosome: List[int], n_vehicles: int) -> List[List[int]]:
    n, routes, start = len(chromosome), [], 0
    for size in _vehicle_sizes(n, n_vehicles):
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
    return population[
        min(candidates, key=lambda i: (costs[i] == float("inf"), costs[i]))
    ][:]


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


def shuffle_within_vehicle_blocks(
    chromosome: List[int],
    n_vehicles: int,
) -> List[int]:
    """Randomize visit order inside each vehicle block; keep fleet load split."""
    blocks = decode(chromosome, n_vehicles)
    _shuffle_blocks_in_place(blocks)
    return encode(blocks)


def _shuffle_blocks_in_place(blocks: List[List[int]]) -> None:
    for block in blocks:
        random.shuffle(block)


def random_nn_chromosome(
    ctx: RouteCtx,
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    fleet: List[Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    top_k: int = 5,
    use_signals: bool = True,
    use_priority: bool = True,
) -> List[int]:
    """
    Build a random-but-local chromosome: fill each vehicle block with random
    nearest-neighbour picks (top-k by travel time), cycling vehicles in shuffled order.
    """
    n = len(hospitals)
    n_v = len(fleet)
    sizes = _vehicle_sizes(n, n_v)
    routes: List[List[int]] = [[] for _ in range(n_v)]
    unvisited = set(range(n))

    v_order = list(range(n_v))
    random.shuffle(v_order)
    v_cycle = 0

    while unvisited:
        assigned = False
        for _ in range(n_v):
            v_idx = v_order[v_cycle % n_v]
            v_cycle += 1
            if len(routes[v_idx]) >= sizes[v_idx]:
                continue

            cur_node = (
                hubs[fleet[v_idx]["hub_id"]]["node"]
                if not routes[v_idx]
                else hospitals[routes[v_idx][-1]]["node"]
            )
            scored: List[Tuple[float, int]] = []
            for hi in unvisited:
                c = get_travel_time(
                    ctx,
                    cur_node,
                    hospitals[hi]["node"],
                    fleet[v_idx]["vehicle"],
                    algorithm,
                    use_signals=use_signals,
                    use_priority=use_priority,
                )
                scored.append((c, hi))
            scored.sort(key=lambda x: x[0])
            reachable = [pair for pair in scored if pair[0] != float("inf")]
            if reachable:
                k = min(top_k, len(reachable))
                pick = random.choice(reachable[:k])[1]
            else:
                pick = random.choice(list(unvisited))
            routes[v_idx].append(pick)
            unvisited.remove(pick)
            assigned = True
            break

        if not assigned:
            for hi in list(unvisited):
                v_idx = min(range(n_v), key=lambda v: len(routes[v]))
                routes[v_idx].append(hi)
                unvisited.remove(hi)

    blocks = decode(encode(routes), n_v)
    _shuffle_blocks_in_place(blocks)
    return encode(blocks)


def _repair_infeasible_chromosome(
    ctx: RouteCtx,
    chromosome: List[int],
    fallback: List[int],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str,
    *,
    use_signals: bool,
    use_priority: bool,
    max_attempts: int = 2,
) -> List[int]:
    cost = fitness(
        ctx,
        chromosome,
        fleet,
        hubs,
        hospitals,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    if cost != float("inf"):
        return chromosome[:]

    n_v = len(fleet)
    for _ in range(max_attempts):
        candidate = random_nn_chromosome(
            ctx,
            hubs,
            hospitals,
            fleet,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        cost = fitness(
            ctx,
            candidate,
            fleet,
            hubs,
            hospitals,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        if cost != float("inf"):
            return candidate

    shuffled = shuffle_within_vehicle_blocks(fallback, n_v)
    cost = fitness(
        ctx,
        shuffled,
        fleet,
        hubs,
        hospitals,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    return shuffled if cost != float("inf") else fallback[:]


def init_population_seeded(
    greedy_chromosome: List[int],
    pop_size: int,
    n_vehicles: int,
) -> List[List[int]]:
    """Greedy seed + local shuffles within each vehicle block."""
    population = [greedy_chromosome[:]]
    for _ in range(1, pop_size):
        blocks = decode(greedy_chromosome, n_vehicles)
        _shuffle_blocks_in_place(blocks)
        chrom = encode(blocks)
        chrom = swap_mutation(chrom, 0.05)
        chrom = inversion_mutation(chrom, 0.15)
        population.append(chrom)
    return population


def init_population_random(
    ctx: RouteCtx,
    greedy_chromosome: List[int],
    pop_size: int,
    n_hospitals: int,
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str,
    *,
    use_signals: bool,
    use_priority: bool,
) -> List[List[int]]:
    """
    Diverse random start: greedy + random-NN constructions + block shuffles.

    Pure global shuffles decode into geographically incoherent per-vehicle routes
    (many ``inf`` legs); random-NN keeps load split but picks locally reachable hops.
    """
    population = [greedy_chromosome[:]]
    n_v = len(fleet)
    n_nn = max(1, int((pop_size - 1) * 0.55))
    n_block = max(0, int((pop_size - 1) * 0.30))
    n_full = max(0, pop_size - 1 - n_nn - n_block)

    for _ in range(n_nn):
        population.append(
            random_nn_chromosome(
                ctx,
                hubs,
                hospitals,
                fleet,
                algorithm,
                use_signals=use_signals,
                use_priority=use_priority,
            )
        )
    for _ in range(n_block):
        population.append(shuffle_within_vehicle_blocks(greedy_chromosome, n_v))
    for _ in range(n_full):
        population.append(random_chromosome(n_hospitals))

    return population


def _repair_infeasible_in_population(
    ctx: RouteCtx,
    population: List[List[int]],
    costs: List[float],
    fallback: List[int],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    algorithm: str,
    *,
    use_signals: bool,
    use_priority: bool,
    skip_first: int = 1,
) -> List[float]:
    """Replace ``inf`` individuals after evaluation (cheaper than per-child repair)."""
    n_v = len(fleet)
    out = costs[:]
    for i in range(skip_first, len(population)):
        if out[i] != float("inf"):
            continue
        candidate = shuffle_within_vehicle_blocks(fallback, n_v)
        out[i] = fitness(
            ctx,
            candidate,
            fleet,
            hubs,
            hospitals,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        if out[i] != float("inf"):
            population[i] = candidate
            continue
        population[i] = fallback[:]
        out[i] = fitness(
            ctx,
            population[i],
            fleet,
            hubs,
            hospitals,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
    return out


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

    n_vehicles = len(fleet)
    if init_mode == "random":
        population = init_population_random(
            ctx,
            greedy_chrom,
            pop_size,
            n_hospitals,
            fleet,
            hubs,
            hospitals,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
    elif init_mode == "seeded":
        population = init_population_seeded(greedy_chrom, pop_size, n_vehicles)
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
    if init_mode == "random":
        costs = _repair_infeasible_in_population(
            ctx,
            population,
            costs,
            greedy_chrom,
            fleet,
            hubs,
            hospitals,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
    best_idx = min(
        range(len(costs)),
        key=lambda i: (costs[i] == float("inf"), costs[i]),
    )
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
        sorted_idx = sorted(
            range(len(costs)),
            key=lambda i: (costs[i] == float("inf"), costs[i]),
        )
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
        if init_mode == "random":
            costs = _repair_infeasible_in_population(
                ctx,
                population,
                costs,
                best_chrom,
                fleet,
                hubs,
                hospitals,
                algorithm,
                use_signals=use_signals,
                use_priority=use_priority,
                skip_first=elitism,
            )
        gen_best = min(
            range(len(costs)),
            key=lambda i: (costs[i] == float("inf"), costs[i]),
        )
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
