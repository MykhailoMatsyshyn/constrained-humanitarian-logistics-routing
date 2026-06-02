"""Unit tests for GA chromosome operators."""

from __future__ import annotations

import random

from app.vrp.genetic import (
    chrom_to_hosp_routes,
    decode,
    encode,
    order_crossover,
    random_chromosome,
    shuffle_within_vehicle_blocks,
    swap_mutation,
    tournament_selection,
)


def test_decode_splits_evenly_across_vehicles():
    chrom = [0, 1, 2, 3, 4]
    routes = decode(chrom, n_vehicles=2)
    assert routes == [[0, 1, 2], [3, 4]]


def test_encode_is_inverse_of_decode():
    routes = [[0, 2], [1, 3]]
    assert decode(encode(routes), 2) == routes


def test_random_chromosome_is_permutation():
    random.seed(42)
    chrom = random_chromosome(6)
    assert sorted(chrom) == list(range(6))


def test_order_crossover_preserves_genes():
    random.seed(0)
    p1 = [0, 1, 2, 3, 4, 5]
    p2 = [5, 4, 3, 2, 1, 0]
    child = order_crossover(p1, p2)
    assert sorted(child) == list(range(6))


def test_swap_mutation_changes_at_least_one_gene():
    random.seed(1)
    original = list(range(8))
    mutated = swap_mutation(original, prob=1.0)
    assert mutated != original
    assert sorted(mutated) == sorted(original)


def test_tournament_selection_picks_best_cost():
    population = [[0, 1, 2], [2, 1, 0], [1, 0, 2]]
    costs = [100.0, 10.0, 50.0]
    random.seed(0)
    winner = tournament_selection(population, costs, k=3)
    assert winner == [2, 1, 0]


def test_chrom_to_hosp_routes_maps_indices():
    hospitals = [{"id": "a"}, {"id": "b"}, {"id": "c"}]
    fleet = [{"hub_id": "h1"}, {"hub_id": "h1"}]
    routes = chrom_to_hosp_routes([0, 2, 1], fleet, hospitals)
    assert routes[0][0]["id"] == "a"
    assert routes[1][0]["id"] == "b"


def test_shuffle_within_vehicle_blocks_preserves_genes():
    random.seed(3)
    chrom = [0, 1, 2, 3, 4, 5]
    shuffled = shuffle_within_vehicle_blocks(chrom, n_vehicles=2)
    assert sorted(shuffled) == list(range(6))
    assert decode(shuffled, 2) != decode(chrom, 2)


def test_tournament_selection_prefers_feasible_cost():
    population = [[0, 1, 2], [2, 1, 0], [1, 0, 2]]
    costs = [float("inf"), 10.0, float("inf")]
    random.seed(0)
    winner = tournament_selection(population, costs, k=3)
    assert winner == [2, 1, 0]
