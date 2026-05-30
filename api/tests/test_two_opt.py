"""Unit tests for 2-opt local search."""

from __future__ import annotations

from app.vrp.two_opt import apply_two_opt_all, two_opt_route


def test_two_opt_improves_suboptimal_order(two_opt_ctx, passenger_vehicle):
    hub = {"node": 1}
    h2 = {"id": "h2", "node": 2}
    h3 = {"id": "h3", "node": 3}
    h4 = {"id": "h4", "node": 4}
    bad_order = [h2, h3, h4]

    improved, cost, n_swaps = two_opt_route(
        two_opt_ctx,
        hub,
        bad_order,
        passenger_vehicle,
        algorithm="dijkstra",
        use_signals=False,
        use_priority=False,
    )

    assert n_swaps >= 1
    assert [h["node"] for h in improved] == [2, 4, 3]
    assert cost == 20.0


def test_two_opt_short_sequence_unchanged(two_opt_ctx, passenger_vehicle):
    hub = {"node": 1}
    seq = [{"node": 2}]
    out, cost, n = two_opt_route(
        two_opt_ctx,
        hub,
        seq,
        passenger_vehicle,
        use_signals=False,
        use_priority=False,
    )
    assert out == seq
    assert n == 0
    assert cost == 10.0


def test_apply_two_opt_all_returns_per_vehicle_costs(two_opt_ctx, passenger_vehicle):
    hubs = {"hub-1": {"node": 1}}
    fleet = [{"id": "v1", "hub_id": "hub-1", "vehicle": passenger_vehicle}]
    routes = [[{"node": 2}, {"node": 3}, {"node": 4}]]

    improved, costs, total, swaps = apply_two_opt_all(
        two_opt_ctx,
        routes,
        fleet,
        hubs,
        algorithm="dijkstra",
        use_signals=False,
        use_priority=False,
    )

    assert len(improved) == 1
    assert costs[0] == 20.0
    assert total == 20.0
    assert swaps >= 1
