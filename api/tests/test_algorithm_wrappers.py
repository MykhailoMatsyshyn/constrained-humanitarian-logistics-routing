"""Unit tests for thin algorithm entrypoints (mocked graph pipeline)."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest

from app.algorithms import astar, dijkstra


@patch("app.algorithms.dijkstra.route_shortest")
@patch("app.algorithms.dijkstra.use_lviv_router", return_value=True)
@patch("app.algorithms.dijkstra.get_turn_data", return_value={})
@patch("app.algorithms.dijkstra.get_graph")
@patch("app.algorithms.dijkstra.vehicle_params_from_api")
def test_dijkstra_delegates_to_route_shortest(
    mock_vp,
    mock_graph,
    _turn,
    _use,
    mock_route,
):
    mock_route.return_value = {
        "coords": [[24.0, 49.84], [24.01, 49.84]],
        "total_time_sec": 120.0,
        "algorithm": "dijkstra",
    }
    mock_vp.return_value = MagicMock()

    result = dijkstra.dijkstra_with_turn_restrictions(
        MagicMock(),
        49.84,
        24.0,
        49.84,
        24.01,
        vehicle_params={"vehicle_type": "P", "wheelbase": 3.35},
    )

    mock_route.assert_called_once()
    assert mock_route.call_args.kwargs["use_astar"] is False
    assert result["total_time_sec"] == 120.0


@patch("app.algorithms.astar.route_shortest")
@patch("app.algorithms.astar.use_lviv_router", return_value=True)
@patch("app.algorithms.astar.get_turn_data", return_value={})
@patch("app.algorithms.astar.get_graph")
@patch("app.algorithms.astar.vehicle_params_from_api")
def test_astar_delegates_with_use_astar_true(
    mock_vp,
    mock_graph,
    _turn,
    _use,
    mock_route,
):
    mock_route.return_value = {"coords": [], "total_time_sec": 90.0}
    mock_vp.return_value = MagicMock()

    astar.astar(
        MagicMock(),
        49.84,
        24.0,
        49.84,
        24.01,
        vehicle_params={},
    )

    assert mock_route.call_args.kwargs["use_astar"] is True


@patch("app.algorithms.dijkstra.use_lviv_router", return_value=False)
def test_dijkstra_raises_when_graph_not_configured(_use):
    import networkx as nx

    with pytest.raises(nx.NetworkXNoPath):
        dijkstra.dijkstra_with_turn_restrictions(
            nx.MultiDiGraph(),
            49.84,
            24.0,
            49.84,
            24.01,
        )
