"""Orchestrate VRP solve: snap → greedy → geometry."""

from __future__ import annotations

import pickle
import time as time_module
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Tuple

from fastapi import HTTPException

from app.algorithms.lviv_routing import path_to_coords_multidigraph
from app.algorithms.vehicle_params import VehicleParams, vehicle_params_from_api
from app.graph_loader import get_graph, get_turn_data
from app.vrp.aco import aco, iter_run_aco
from app.vrp.mmas import mmas, iter_run_mmas
from app.vrp.hybrid import hybrid, iter_run_hybrid
from app.vrp.genetic import chrom_to_hosp_routes, iter_run_ga, ga
from app.vrp.greedy_nn import greedy_nn, greedy_nn_assignments
from app.vrp.two_opt import apply_two_opt_all, iter_two_opt_stream
from app.vrp.hubs import HUBS_BY_ID
from app.vrp.matrix_points import build_node_index_map, load_matrix_points
from app.vrp.models import AcoParams, GaParams, HybridParams, MmasParams, VrpFleetItemIn, VrpHospitalIn, VrpSolveResponse, VrpVehicleResult
from app.vrp.routing_ctx import (
    RouteCtx,
    build_filter_cache,
    get_full_route_path,
    per_vehicle_costs,
)
from app.vrp.snap import snap_to_node

VrpContext = Tuple[Any, RouteCtx, List[Dict[str, Any]], List[Dict[str, Any]], Dict[str, Dict[str, Any]]]

DEFAULT_GA_PARAMS = GaParams()

MATRIX_DIR = Path(__file__).resolve().parents[2] / "data" / "graphs"


def _load_matrix_payload(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        with path.open("rb") as f:
            payload = pickle.load(f)
    except Exception:
        return None
    if isinstance(payload, dict) and isinstance(payload.get("matrix"), dict):
        return payload["matrix"]
    if isinstance(payload, dict):
        return payload
    return None


PRECOMPUTED_MATRICES: Dict[str, Optional[Dict[str, Any]]] = {
    "dijkstra": _load_matrix_payload(MATRIX_DIR / "dist_matrix_dijkstra.pkl"),
    "astar": _load_matrix_payload(MATRIX_DIR / "dist_matrix_astar.pkl"),
}


def _seed_ctx_cache_from_matrix(
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    routing_alg: str,
    *,
    use_signals: bool,
    use_priority: bool,
) -> bool:
    """
    Pre-fill route cache from ``dist_matrix_*.pkl`` (base mode only).

    Requires ``vrp_matrix_points.json`` or ``env_meta.pkl`` with the same
    ALL_POINTS order used to build the matrix. Without it, live routing is used.
    """
    if not use_signals or not use_priority:
        return False

    matrix_by_vtype = PRECOMPUTED_MATRICES.get(routing_alg)
    canonical = load_matrix_points()
    if not matrix_by_vtype or not canonical:
        return False

    sample_vtype = next(iter(matrix_by_vtype.keys()), None)
    if not sample_vtype:
        return False
    size = int(getattr(matrix_by_vtype[sample_vtype], "shape", [0, 0])[0] or 0)
    if size <= 4:
        return False

    node_to_idx = build_node_index_map(ctx.G, fleet, hospitals, canonical)
    if node_to_idx is None:
        return False

    # Unique matrix indices → graph nodes for this solve
    idx_to_node: Dict[int, Any] = {}
    for node, idx in node_to_idx.items():
        idx_to_node[idx] = node

    cache = ctx.cache_for(routing_alg)
    vtypes = {f["vehicle"].vehicle_type for f in fleet}
    seeded = False

    for vt in vtypes:
        mat = matrix_by_vtype.get(vt)
        if mat is None:
            continue
        seeded = True
        for idx_from, node_from in idx_to_node.items():
            if idx_from >= size:
                continue
            row = mat[idx_from]
            for idx_to, node_to in idx_to_node.items():
                if idx_from == idx_to or idx_to >= size:
                    continue
                cache[(node_from, node_to, vt)] = (float(row[idx_to]), None)

    return seeded


def _prepare_vrp(
    hospitals_in: List[VrpHospitalIn],
    fleet_in: List[VrpFleetItemIn],
) -> VrpContext:
    G = get_graph()
    if G is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Graph not loaded (lviv_road_network.pkl). "
                "Check api/data/graphs/ and startup logs."
            ),
        )

    turn_data = get_turn_data()
    if not turn_data:
        raise HTTPException(status_code=503, detail="turn_data.pkl not loaded.")

    if not fleet_in:
        raise HTTPException(status_code=400, detail="Fleet is empty.")
    if not hospitals_in:
        raise HTTPException(status_code=400, detail="No hospitals provided for VRP.")

    fleet: List[Dict[str, Any]] = []
    vehicles_vp: List[VehicleParams] = []

    for item in fleet_in:
        if item.hub_id not in HUBS_BY_ID:
            raise HTTPException(
                status_code=400,
                detail=f"Unknown hub: {item.hub_id}",
            )
        vp = vehicle_params_from_api(item.vehicle)
        fleet.append(
            {
                "id": item.id,
                "hub_id": item.hub_id,
                "name": item.name,
                "color": item.color or "#e67e22",
                "vehicle": vp,
            }
        )
        vehicles_vp.append(vp)

    max_per_hub = 5
    hub_counts: dict[str, int] = {}
    for f in fleet:
        hub_counts[f["hub_id"]] = hub_counts.get(f["hub_id"], 0) + 1
    for hub_id, count in hub_counts.items():
        if count > max_per_hub:
            raise HTTPException(
                status_code=400,
                detail=f"Hub {hub_id} allows at most {max_per_hub} vehicles.",
            )

    hospitals: List[Dict[str, Any]] = []
    for h in hospitals_in:
        node = snap_to_node(G, h.lat, h.lng)
        hospitals.append(
            {
                "id": h.id,
                "name": h.name or h.id,
                "lat": h.lat,
                "lon": h.lng,
                "node": node,
            }
        )

    hub_ids = set(hub_counts.keys())

    hubs: Dict[str, Dict[str, Any]] = {}
    for hub_id in hub_ids:
        ref = HUBS_BY_ID[hub_id]
        hubs[hub_id] = {
            "id": hub_id,
            "name": ref["name"],
            "lat": ref["lat"],
            "lon": ref["lon"],
            "node": snap_to_node(G, ref["lat"], ref["lon"]),
        }
    for f in fleet:
        f["_hub_node"] = hubs[f["hub_id"]]["node"]

    filter_cache = build_filter_cache(G, turn_data, vehicles_vp)
    ctx = RouteCtx(G=G, turn_data=turn_data, filter_cache=filter_cache)
    return G, ctx, fleet, hospitals, hubs


def _vehicle_geometry(
    G: Any,
    ctx: RouteCtx,
    f: Dict[str, Any],
    hubs: Dict[str, Dict[str, Any]],
    hosp_seq: List[Dict[str, Any]],
    routing_alg: str,
    *,
    use_signals: bool,
    use_priority: bool,
) -> Tuple[List[List[float]], List[str]]:
    hospital_ids = [h["id"] for h in hosp_seq]
    node_path = get_full_route_path(
        ctx,
        hubs[f["hub_id"]],
        hosp_seq,
        f["vehicle"],
        routing_alg,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    coords = (
        path_to_coords_multidigraph(G, node_path)
        if len(node_path) >= 2
        else []
    )
    return coords, hospital_ids


def _build_response(
    G: Any,
    ctx: RouteCtx,
    fleet: List[Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    routes: List[List[Dict[str, Any]]],
    per_vehicle: List[float],
    total_cost: float,
    routing_alg: str,
    elapsed_ms: float,
    *,
    solver: str = "greedy",
    ga_init_mode: Optional[str] = None,
    use_signals: bool,
    use_priority: bool,
) -> VrpSolveResponse:
    covered_ids: set[str] = set()
    vehicle_results: List[VrpVehicleResult] = []

    for v_idx, f in enumerate(fleet):
        hosp_seq = routes[v_idx]
        hospital_ids = [h["id"] for h in hosp_seq]
        covered_ids.update(hospital_ids)
        coords, _ = _vehicle_geometry(
            G,
            ctx,
            f,
            hubs,
            hosp_seq,
            routing_alg,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        vehicle_results.append(
            VrpVehicleResult(
                fleet_id=f["id"],
                hub_id=f["hub_id"],
                name=f.get("name"),
                color=f["color"],
                hospital_ids=hospital_ids,
                cost_sec=float(per_vehicle[v_idx])
                if per_vehicle[v_idx] != float("inf")
                else 0.0,
                stops=len(hospital_ids),
                geometry={"type": "LineString", "coordinates": coords},
            )
        )

    all_ids = {h["id"] for h in hospitals}
    uncovered = sorted(all_ids - covered_ids)

    return VrpSolveResponse(
        solver=solver,
        routing_alg=routing_alg,
        ga_init_mode=ga_init_mode,
        total_cost_sec=float(total_cost),
        per_vehicle_costs=[float(c) if c != float("inf") else 0.0 for c in per_vehicle],
        vehicles=vehicle_results,
        hospitals_covered=len(covered_ids),
        hospitals_total=len(hospitals),
        uncovered_hospital_ids=uncovered,
        elapsed_ms=round(elapsed_ms, 1),
    )


def iter_solve_vrp_stream(
    hospitals_in: List[VrpHospitalIn],
    fleet_in: List[VrpFleetItemIn],
    routing_alg: str,
    *,
    solver: str = "greedy",
    ga_params: Optional[GaParams] = None,
    aco_params: Optional[AcoParams] = None,
    mmas_params: Optional[MmasParams] = None,
    hybrid_params: Optional[HybridParams] = None,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Iterator[Dict[str, Any]]:
    """
    NDJSON stream: start → step/generation → done.

    Greedy/Greedy+2opt: ``step`` after each assignment.
    GA/GA+2opt: ``generation`` each progress tick, then ``step`` per vehicle.
    ACO/ACO+2opt: ``generation`` (=iteration) each progress tick, then ``step`` per vehicle.
    MMAS/MMAS+2opt: same ``generation`` events, then ``step`` per vehicle.
    """
    if solver in ("ga", "ga+2opt"):
        yield from _iter_solve_ga_stream(
            hospitals_in,
            fleet_in,
            routing_alg,
            solver=solver,
            ga_params=ga_params,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        return

    if solver in ("aco", "aco+2opt"):
        yield from _iter_solve_aco_stream(
            hospitals_in,
            fleet_in,
            routing_alg,
            solver=solver,
            aco_params=aco_params,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        return

    if solver in ("mmas", "mmas+2opt"):
        yield from _iter_solve_mmas_stream(
            hospitals_in,
            fleet_in,
            routing_alg,
            solver=solver,
            mmas_params=mmas_params,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        return

    if solver in ("hybrid_mmas", "hybrid_mmas+2opt", "hybrid_aco", "hybrid_aco+2opt"):
        yield from _iter_solve_hybrid_stream(
            hospitals_in,
            fleet_in,
            routing_alg,
            solver=solver,
            hybrid_params=hybrid_params,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        return

    G, ctx, fleet, hospitals, hubs = _prepare_vrp(hospitals_in, fleet_in)
    matrix_active = _seed_ctx_cache_from_matrix(
        ctx,
        fleet,
        hospitals,
        routing_alg,
        use_signals=use_signals,
        use_priority=use_priority,
    )

    use_two_opt = solver == "greedy+2opt"

    yield {
        "type": "start",
        "solver": solver,
        "hospitals_total": len(hospitals),
        "fleet_count": len(fleet),
        "routing_alg": routing_alg,
        "matrix_active": matrix_active,
    }

    t0 = time_module.perf_counter()
    routes: List[List[Dict[str, Any]]] = [[] for _ in range(len(fleet))]
    covered = 0

    for v_idx, hosp_seq in greedy_nn_assignments(
        ctx,
        hubs,
        hospitals,
        fleet,
        routing_alg,
        use_signals=use_signals,
        use_priority=use_priority,
    ):
        routes[v_idx] = hosp_seq
        covered += 1
        f = fleet[v_idx]
        coords, hospital_ids = _vehicle_geometry(
            G,
            ctx,
            f,
            hubs,
            hosp_seq,
            routing_alg,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        yield {
            "type": "step",
            "fleet_id": f["id"],
            "vehicle_index": v_idx,
            "hospital_id": hospital_ids[-1],
            "hospital_ids": hospital_ids,
            "stops": len(hospital_ids),
            "hospitals_covered": covered,
            "hospitals_total": len(hospitals),
            "geometry": {"type": "LineString", "coordinates": coords},
        }

    if use_two_opt:
        def _geom_fn(f: Dict[str, Any], hubs_: Dict[str, Any], seq: List[Dict[str, Any]]):
            return _vehicle_geometry(
                G, ctx, f, hubs_, seq, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )

        two_opt_sink: List = []
        for event in iter_two_opt_stream(
            ctx,
            G,
            routes,
            fleet,
            hubs,
            routing_alg,
            use_signals=use_signals,
            use_priority=use_priority,
            get_vehicle_geometry_fn=_geom_fn,
            result_sink=two_opt_sink,
        ):
            yield event

        routes, per_v_list, total, _ = two_opt_sink[0]
    else:
        per_v_list = per_vehicle_costs(
            ctx,
            routes,
            fleet,
            hubs,
            routing_alg,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        total = sum(c for c in per_v_list if c != float("inf"))

    elapsed_ms = (time_module.perf_counter() - t0) * 1000

    result = _build_response(
        G,
        ctx,
        fleet,
        hospitals,
        hubs,
        routes,
        per_v_list,
        total,
        routing_alg,
        elapsed_ms,
        solver=solver,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    yield {"type": "done", **result.model_dump()}


def _iter_solve_ga_stream(
    hospitals_in: List[VrpHospitalIn],
    fleet_in: List[VrpFleetItemIn],
    routing_alg: str,
    *,
    solver: str = "ga",
    ga_params: Optional[GaParams] = None,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Iterator[Dict[str, Any]]:
    params = ga_params or DEFAULT_GA_PARAMS
    G, ctx, fleet, hospitals, hubs = _prepare_vrp(hospitals_in, fleet_in)
    matrix_active = _seed_ctx_cache_from_matrix(
        ctx,
        fleet,
        hospitals,
        routing_alg,
        use_signals=use_signals,
        use_priority=use_priority,
    )

    yield {
        "type": "start",
        "solver": solver,
        "ga_init_mode": params.init_mode,
        "hospitals_total": len(hospitals),
        "fleet_count": len(fleet),
        "routing_alg": routing_alg,
        "matrix_active": matrix_active,
        "ga_pop_size": params.pop_size,
        "ga_generations": params.n_generations,
    }

    t0 = time_module.perf_counter()
    best_chrom: List[int] = []
    best_cost = float("inf")
    progress_every = max(1, params.n_generations // 20)

    for event in iter_run_ga(
        ctx,
        fleet,
        hubs,
        hospitals,
        routing_alg,
        pop_size=params.pop_size,
        n_generations=params.n_generations,
        cx_prob=params.cx_prob,
        mut_prob=params.mut_prob,
        elitism=params.elitism,
        tournament_k=params.tournament_k,
        init_mode=params.init_mode,
        seed=params.seed,
        use_signals=use_signals,
        use_priority=use_priority,
        progress_every=progress_every,
    ):
        if event["type"] == "generation":
            gen = event["generation"]
            best_cost = event["best_cost_sec"]
            best_chrom = event["chromosome"]
            routes = chrom_to_hosp_routes(best_chrom, fleet, hospitals)
            covered = sum(len(r) for r in routes)
            yield {
                "type": "generation",
                "generation": gen,
                "total_generations": event["total_generations"],
                "best_cost_sec": best_cost,
                "hospitals_covered": covered,
                "hospitals_total": len(hospitals),
            }
            for v_idx, f in enumerate(fleet):
                hosp_seq = routes[v_idx]
                if not hosp_seq:
                    continue
                coords, hospital_ids = _vehicle_geometry(
                    G,
                    ctx,
                    f,
                    hubs,
                    hosp_seq,
                    routing_alg,
                    use_signals=use_signals,
                    use_priority=use_priority,
                )
                if len(coords) < 2:
                    continue
                yield {
                    "type": "step",
                    "fleet_id": f["id"],
                    "vehicle_index": v_idx,
                    "hospital_id": hospital_ids[-1] if hospital_ids else "",
                    "hospital_ids": hospital_ids,
                    "stops": len(hospital_ids),
                    "hospitals_covered": covered,
                    "hospitals_total": len(hospitals),
                    "geometry": {"type": "LineString", "coordinates": coords},
                }
            continue

        if event["type"] == "result":
            best_chrom = event["chromosome"]
            best_cost = event["best_cost_sec"]

    routes = chrom_to_hosp_routes(best_chrom, fleet, hospitals)

    if solver == "ga+2opt":
        def _geom_fn(f: Dict[str, Any], hubs_: Dict[str, Any], seq: List[Dict[str, Any]]):
            return _vehicle_geometry(
                G, ctx, f, hubs_, seq, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )

        two_opt_sink: List = []
        for event in iter_two_opt_stream(
            ctx,
            G,
            routes,
            fleet,
            hubs,
            routing_alg,
            use_signals=use_signals,
            use_priority=use_priority,
            get_vehicle_geometry_fn=_geom_fn,
            result_sink=two_opt_sink,
        ):
            yield event
        routes, per_v, total, _ = two_opt_sink[0]
    else:
        per_v = per_vehicle_costs(
            ctx,
            routes,
            fleet,
            hubs,
            routing_alg,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        total = sum(c for c in per_v if c != float("inf"))

    elapsed_ms = (time_module.perf_counter() - t0) * 1000

    result = _build_response(
        G,
        ctx,
        fleet,
        hospitals,
        hubs,
        routes,
        per_v,
        total if best_cost == float("inf") else best_cost,
        routing_alg,
        elapsed_ms,
        solver=solver,
        ga_init_mode=params.init_mode,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    yield {"type": "done", **result.model_dump()}


def _iter_solve_aco_stream(
    hospitals_in: List[VrpHospitalIn],
    fleet_in: List[VrpFleetItemIn],
    routing_alg: str,
    *,
    solver: str = "aco",
    aco_params: Optional[AcoParams] = None,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Iterator[Dict[str, Any]]:
    params = aco_params or AcoParams()

    G, ctx, fleet, hospitals, hubs = _prepare_vrp(hospitals_in, fleet_in)
    matrix_active = _seed_ctx_cache_from_matrix(
        ctx, fleet, hospitals, routing_alg,
        use_signals=use_signals, use_priority=use_priority,
    )

    # quick greedy reference for τ₀ initialisation (fast — cached paths)
    greedy_routes, greedy_cost, _ = greedy_nn(
        ctx, hubs, hospitals, fleet, routing_alg,
        use_signals=use_signals, use_priority=use_priority,
    )

    yield {
        "type": "start",
        "solver": solver,
        "hospitals_total": len(hospitals),
        "fleet_count": len(fleet),
        "routing_alg": routing_alg,
        "matrix_active": matrix_active,
        "aco_iterations": params.n_iterations,
        "aco_ants": params.n_ants,
    }

    t0 = time_module.perf_counter()
    best_routes: List[List[Dict[str, Any]]] = greedy_routes
    best_cost = float("inf")
    progress_every = max(1, params.n_iterations // 20)

    for event in iter_run_aco(
        ctx,
        hubs,
        hospitals,
        fleet,
        routing_alg,
        n_ants=params.n_ants,
        n_iterations=params.n_iterations,
        alpha=params.alpha,
        beta=params.beta,
        rho=params.rho,
        q0=params.q0,
        seed=params.seed,
        greedy_cost=greedy_cost,
        use_signals=use_signals,
        use_priority=use_priority,
        progress_every=progress_every,
    ):
        if event["type"] == "generation":
            best_cost = event["best_cost_sec"] or best_cost
            # emit geometry for current best routes (taken from chromosome)
            idx_routes = event["chromosome"]
            best_routes = [
                [hospitals[i] for i in (idx_routes[v] if idx_routes else [])]
                for v in range(len(fleet))
            ]
            covered = sum(len(r) for r in best_routes)
            yield {
                "type": "generation",
                "generation": event["generation"],
                "total_generations": event["total_generations"],
                "best_cost_sec": best_cost,
                "hospitals_covered": covered,
                "hospitals_total": len(hospitals),
            }
            for v_idx, f in enumerate(fleet):
                hosp_seq = best_routes[v_idx]
                if not hosp_seq:
                    continue
                coords, hospital_ids = _vehicle_geometry(
                    G, ctx, f, hubs, hosp_seq, routing_alg,
                    use_signals=use_signals, use_priority=use_priority,
                )
                if len(coords) < 2:
                    continue
                yield {
                    "type": "step",
                    "fleet_id": f["id"],
                    "vehicle_index": v_idx,
                    "hospital_id": hospital_ids[-1] if hospital_ids else "",
                    "hospital_ids": hospital_ids,
                    "stops": len(hospital_ids),
                    "hospitals_covered": covered,
                    "hospitals_total": len(hospitals),
                    "geometry": {"type": "LineString", "coordinates": coords},
                }
            continue

        if event["type"] == "result":
            best_routes = event["routes"]
            best_cost = event["best_cost_sec"]

    if solver == "aco+2opt":
        def _geom_fn(f: Dict[str, Any], hubs_: Dict[str, Any], seq: List[Dict[str, Any]]):
            return _vehicle_geometry(
                G, ctx, f, hubs_, seq, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )

        two_opt_sink: List = []
        for event in iter_two_opt_stream(
            ctx, G, best_routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
            get_vehicle_geometry_fn=_geom_fn,
            result_sink=two_opt_sink,
        ):
            yield event
        best_routes, per_v, total, _ = two_opt_sink[0]
    else:
        per_v = per_vehicle_costs(
            ctx, best_routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
        )
        total = sum(c for c in per_v if c != float("inf"))

    elapsed_ms = (time_module.perf_counter() - t0) * 1000

    result = _build_response(
        G, ctx, fleet, hospitals, hubs,
        best_routes, per_v, total, routing_alg, elapsed_ms,
        solver=solver,
        use_signals=use_signals, use_priority=use_priority,
    )
    yield {"type": "done", **result.model_dump()}


def _iter_solve_mmas_stream(
    hospitals_in: List[VrpHospitalIn],
    fleet_in: List[VrpFleetItemIn],
    routing_alg: str,
    *,
    solver: str = "mmas",
    mmas_params: Optional[MmasParams] = None,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Iterator[Dict[str, Any]]:
    DEFAULT_MMAS = MmasParams()
    params = mmas_params or DEFAULT_MMAS

    G, ctx, fleet, hospitals, hubs = _prepare_vrp(hospitals_in, fleet_in)
    matrix_active = _seed_ctx_cache_from_matrix(
        ctx, fleet, hospitals, routing_alg,
        use_signals=use_signals, use_priority=use_priority,
    )

    yield {
        "type": "start",
        "solver": solver,
        "hospitals_total": len(hospitals),
        "fleet_count": len(fleet),
        "routing_alg": routing_alg,
        "matrix_active": matrix_active,
        "aco_iterations": params.n_iterations,
        "aco_ants": params.n_ants,
    }

    t0 = time_module.perf_counter()
    best_routes: List[List[Dict[str, Any]]] = [[] for _ in range(len(fleet))]
    best_cost = float("inf")
    progress_every = max(1, params.n_iterations // 20)

    for event in iter_run_mmas(
        ctx,
        hubs,
        hospitals,
        fleet,
        routing_alg,
        n_ants=params.n_ants,
        n_iterations=params.n_iterations,
        alpha=params.alpha,
        beta=params.beta,
        rho=params.rho,
        use_iter_best_freq=params.use_iter_best_freq,
        stagnation_limit=params.stagnation_limit,
        seed=params.seed,
        use_signals=use_signals,
        use_priority=use_priority,
        progress_every=progress_every,
    ):
        if event["type"] == "generation":
            best_cost = event["best_cost_sec"] or best_cost
            idx_routes = event["chromosome"]
            best_routes = [
                [hospitals[i] for i in (idx_routes[v] if idx_routes else [])]
                for v in range(len(fleet))
            ]
            covered = sum(len(r) for r in best_routes)
            yield {
                "type": "generation",
                "generation": event["generation"],
                "total_generations": event["total_generations"],
                "best_cost_sec": best_cost,
                "hospitals_covered": covered,
                "hospitals_total": len(hospitals),
            }
            for v_idx, f in enumerate(fleet):
                hosp_seq = best_routes[v_idx]
                if not hosp_seq:
                    continue
                coords, hospital_ids = _vehicle_geometry(
                    G, ctx, f, hubs, hosp_seq, routing_alg,
                    use_signals=use_signals, use_priority=use_priority,
                )
                if len(coords) < 2:
                    continue
                yield {
                    "type": "step",
                    "fleet_id": f["id"],
                    "vehicle_index": v_idx,
                    "hospital_id": hospital_ids[-1] if hospital_ids else "",
                    "hospital_ids": hospital_ids,
                    "stops": len(hospital_ids),
                    "hospitals_covered": covered,
                    "hospitals_total": len(hospitals),
                    "geometry": {"type": "LineString", "coordinates": coords},
                }
            continue

        if event["type"] == "result":
            best_routes = event["routes"]
            best_cost = event["best_cost_sec"]

    if solver == "mmas+2opt":
        def _geom_fn(f: Dict[str, Any], hubs_: Dict[str, Any], seq: List[Dict[str, Any]]):
            return _vehicle_geometry(
                G, ctx, f, hubs_, seq, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )

        two_opt_sink: List = []
        for event in iter_two_opt_stream(
            ctx, G, best_routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
            get_vehicle_geometry_fn=_geom_fn,
            result_sink=two_opt_sink,
        ):
            yield event
        best_routes, per_v, total, _ = two_opt_sink[0]
    else:
        per_v = per_vehicle_costs(
            ctx, best_routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
        )
        total = sum(c for c in per_v if c != float("inf"))

    elapsed_ms = (time_module.perf_counter() - t0) * 1000

    result = _build_response(
        G, ctx, fleet, hospitals, hubs,
        best_routes, per_v, total, routing_alg, elapsed_ms,
        solver=solver,
        use_signals=use_signals, use_priority=use_priority,
    )
    yield {"type": "done", **result.model_dump()}


def _iter_solve_hybrid_stream(
    hospitals_in: List[VrpHospitalIn],
    fleet_in: List[VrpFleetItemIn],
    routing_alg: str,
    *,
    solver: str = "hybrid_mmas",
    hybrid_params: Optional[HybridParams] = None,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Iterator[Dict[str, Any]]:
    params = hybrid_params or HybridParams()

    # phase1_mode derived from solver name: hybrid_mmas* → mmas, hybrid_aco* → aco
    phase1_mode = "aco" if solver.startswith("hybrid_aco") else "mmas"

    G, ctx, fleet, hospitals, hubs = _prepare_vrp(hospitals_in, fleet_in)
    matrix_active = _seed_ctx_cache_from_matrix(
        ctx, fleet, hospitals, routing_alg,
        use_signals=use_signals, use_priority=use_priority,
    )

    total_steps = params.phase1_iterations + params.n_generations
    phase_label = "ACS" if phase1_mode == "aco" else "MMAS"

    yield {
        "type": "start",
        "solver": solver,
        "hospitals_total": len(hospitals),
        "fleet_count": len(fleet),
        "routing_alg": routing_alg,
        "matrix_active": matrix_active,
        # reuse aco_iterations field for the combined total
        "aco_iterations": total_steps,
        "aco_ants": params.phase1_ants,
        "hybrid_phase1_iterations": params.phase1_iterations,
        "hybrid_ga_generations": params.n_generations,
        "hybrid_phase1_mode": phase1_mode,
    }

    t0 = time_module.perf_counter()
    best_routes: List[List[Dict[str, Any]]] = [[] for _ in range(len(fleet))]
    best_cost = float("inf")
    best_chrom: List[int] = []

    for event in iter_run_hybrid(
        ctx, hubs, hospitals, fleet, routing_alg,
        phase1_mode=phase1_mode,
        phase1_ants=params.phase1_ants,
        phase1_iterations=params.phase1_iterations,
        alpha=params.alpha, beta=params.beta,
        rho=params.rho, aco_q0=params.aco_q0,
        pop_size=params.pop_size, n_generations=params.n_generations,
        cx_prob=params.cx_prob, mut_prob=params.mut_prob,
        elitism=params.elitism, tournament_k=params.tournament_k,
        seed=params.seed,
        use_signals=use_signals, use_priority=use_priority,
    ):
        if event["type"] == "generation":
            best_cost = event["best_cost_sec"] or best_cost
            idx_routes = event["chromosome"]
            # Phase 1 events have index-routes; phase 3 uses chrom (flat)
            if event.get("phase") == 3 and isinstance(idx_routes, list) and idx_routes:
                # decode chromosome from flat list
                from app.vrp.genetic import decode as _decode
                if idx_routes and isinstance(idx_routes[0], int):
                    decoded = _decode(idx_routes, len(fleet))
                    best_routes = [[hospitals[i] for i in r] for r in decoded]
                else:
                    best_routes = [[hospitals[i] for i in r] for r in idx_routes]
            elif event.get("phase") == 1 and isinstance(idx_routes, list) and idx_routes:
                best_routes = [[hospitals[i] for i in r] for r in idx_routes]

            covered = sum(len(r) for r in best_routes)
            yield {
                "type": "generation",
                "generation": event["generation"],
                "total_generations": event["total_generations"],
                "best_cost_sec": best_cost,
                "hospitals_covered": covered,
                "hospitals_total": len(hospitals),
                "phase_label": event.get("phase_label", phase_label),
                "phase": event.get("phase", 1),
            }
            for v_idx, f in enumerate(fleet):
                hosp_seq = best_routes[v_idx]
                if not hosp_seq:
                    continue
                coords, hospital_ids = _vehicle_geometry(
                    G, ctx, f, hubs, hosp_seq, routing_alg,
                    use_signals=use_signals, use_priority=use_priority,
                )
                if len(coords) < 2:
                    continue
                yield {
                    "type": "step",
                    "fleet_id": f["id"],
                    "vehicle_index": v_idx,
                    "hospital_id": hospital_ids[-1] if hospital_ids else "",
                    "hospital_ids": hospital_ids,
                    "stops": len(hospital_ids),
                    "hospitals_covered": covered,
                    "hospitals_total": len(hospitals),
                    "geometry": {"type": "LineString", "coordinates": coords},
                }
            continue

        if event["type"] == "result":
            best_chrom = event["chromosome"]
            best_cost = event["best_cost_sec"]
            from app.vrp.genetic import chrom_to_hosp_routes
            best_routes = chrom_to_hosp_routes(best_chrom, fleet, hospitals)

    use_2opt = solver.endswith("+2opt")
    if use_2opt:
        def _geom_fn(f: Dict[str, Any], hubs_: Dict[str, Any], seq: List[Dict[str, Any]]):
            return _vehicle_geometry(
                G, ctx, f, hubs_, seq, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )

        two_opt_sink: List = []
        for event in iter_two_opt_stream(
            ctx, G, best_routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
            get_vehicle_geometry_fn=_geom_fn,
            result_sink=two_opt_sink,
        ):
            yield event
        best_routes, per_v, total, _ = two_opt_sink[0]
    else:
        per_v = per_vehicle_costs(
            ctx, best_routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
        )
        total = sum(c for c in per_v if c != float("inf"))

    elapsed_ms = (time_module.perf_counter() - t0) * 1000
    result = _build_response(
        G, ctx, fleet, hospitals, hubs,
        best_routes, per_v, total, routing_alg, elapsed_ms,
        solver=solver,
        use_signals=use_signals, use_priority=use_priority,
    )
    yield {"type": "done", **result.model_dump()}


def solve_vrp(
    hospitals_in: List[VrpHospitalIn],
    fleet_in: List[VrpFleetItemIn],
    routing_alg: str,
    *,
    solver: str = "greedy",
    ga_params: Optional[GaParams] = None,
    aco_params: Optional[AcoParams] = None,
    mmas_params: Optional[MmasParams] = None,
    hybrid_params: Optional[HybridParams] = None,
    use_signals: bool = True,
    use_priority: bool = True,
) -> VrpSolveResponse:
    G, ctx, fleet, hospitals, hubs = _prepare_vrp(hospitals_in, fleet_in)
    _seed_ctx_cache_from_matrix(
        ctx,
        fleet,
        hospitals,
        routing_alg,
        use_signals=use_signals,
        use_priority=use_priority,
    )

    ga_p = ga_params or DEFAULT_GA_PARAMS
    aco_p = aco_params or AcoParams()
    mmas_p = mmas_params or MmasParams()
    hybrid_p = hybrid_params or HybridParams()
    t0 = time_module.perf_counter()

    if solver in ("hybrid_mmas", "hybrid_mmas+2opt", "hybrid_aco", "hybrid_aco+2opt"):
        phase1_mode = "aco" if solver.startswith("hybrid_aco") else "mmas"
        routes, total_cost = hybrid(
            ctx, hubs, hospitals, fleet, routing_alg,
            phase1_mode=phase1_mode,
            phase1_ants=hybrid_p.phase1_ants,
            phase1_iterations=hybrid_p.phase1_iterations,
            alpha=hybrid_p.alpha, beta=hybrid_p.beta,
            rho=hybrid_p.rho, aco_q0=hybrid_p.aco_q0,
            pop_size=hybrid_p.pop_size, n_generations=hybrid_p.n_generations,
            cx_prob=hybrid_p.cx_prob, mut_prob=hybrid_p.mut_prob,
            elitism=hybrid_p.elitism, tournament_k=hybrid_p.tournament_k,
            seed=hybrid_p.seed,
            use_signals=use_signals, use_priority=use_priority,
        )
        per_vehicle = per_vehicle_costs(
            ctx, routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
        )
        total_cost = sum(c for c in per_vehicle if c != float("inf"))
        if solver.endswith("+2opt"):
            routes, per_vehicle, total_cost, _ = apply_two_opt_all(
                ctx, routes, fleet, hubs, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )
        elapsed_ms = (time_module.perf_counter() - t0) * 1000
        return _build_response(
            G, ctx, fleet, hospitals, hubs,
            routes, per_vehicle, total_cost, routing_alg, elapsed_ms,
            solver=solver, use_signals=use_signals, use_priority=use_priority,
        )

    if solver in ("mmas", "mmas+2opt"):
        routes, total_cost, _ = mmas(
            ctx, hubs, hospitals, fleet, routing_alg,
            n_ants=mmas_p.n_ants, n_iterations=mmas_p.n_iterations,
            alpha=mmas_p.alpha, beta=mmas_p.beta,
            rho=mmas_p.rho,
            use_iter_best_freq=mmas_p.use_iter_best_freq,
            stagnation_limit=mmas_p.stagnation_limit,
            seed=mmas_p.seed,
            use_signals=use_signals, use_priority=use_priority,
        )
        per_vehicle = per_vehicle_costs(
            ctx, routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
        )
        total_cost = sum(c for c in per_vehicle if c != float("inf"))
        if solver == "mmas+2opt":
            routes, per_vehicle, total_cost, _ = apply_two_opt_all(
                ctx, routes, fleet, hubs, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )
        elapsed_ms = (time_module.perf_counter() - t0) * 1000
        return _build_response(
            G, ctx, fleet, hospitals, hubs,
            routes, per_vehicle, total_cost, routing_alg, elapsed_ms,
            solver=solver, use_signals=use_signals, use_priority=use_priority,
        )

    if solver in ("aco", "aco+2opt"):
        greedy_routes, greedy_cost, _ = greedy_nn(
            ctx, hubs, hospitals, fleet, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
        )
        routes, total_cost, _ = aco(
            ctx, hubs, hospitals, fleet, routing_alg,
            n_ants=aco_p.n_ants, n_iterations=aco_p.n_iterations,
            alpha=aco_p.alpha, beta=aco_p.beta,
            rho=aco_p.rho, q0=aco_p.q0, seed=aco_p.seed,
            greedy_cost=greedy_cost,
            use_signals=use_signals, use_priority=use_priority,
        )
        per_vehicle = per_vehicle_costs(
            ctx, routes, fleet, hubs, routing_alg,
            use_signals=use_signals, use_priority=use_priority,
        )
        total_cost = sum(c for c in per_vehicle if c != float("inf"))
        if solver == "aco+2opt":
            routes, per_vehicle, total_cost, _ = apply_two_opt_all(
                ctx, routes, fleet, hubs, routing_alg,
                use_signals=use_signals, use_priority=use_priority,
            )
        elapsed_ms = (time_module.perf_counter() - t0) * 1000
        return _build_response(
            G, ctx, fleet, hospitals, hubs,
            routes, per_vehicle, total_cost, routing_alg, elapsed_ms,
            solver=solver, use_signals=use_signals, use_priority=use_priority,
        )

    if solver in ("ga", "ga+2opt"):
        routes, total_cost, per_vehicle = ga(
            ctx,
            hubs,
            hospitals,
            fleet,
            routing_alg,
            init_mode=ga_p.init_mode,
            pop_size=ga_p.pop_size,
            n_generations=ga_p.n_generations,
            cx_prob=ga_p.cx_prob,
            mut_prob=ga_p.mut_prob,
            elitism=ga_p.elitism,
            tournament_k=ga_p.tournament_k,
            seed=ga_p.seed,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        if solver == "ga+2opt":
            routes, per_vehicle, total_cost, _ = apply_two_opt_all(
                ctx,
                routes,
                fleet,
                hubs,
                routing_alg,
                use_signals=use_signals,
                use_priority=use_priority,
            )
        elapsed_ms = (time_module.perf_counter() - t0) * 1000
        return _build_response(
            G,
            ctx,
            fleet,
            hospitals,
            hubs,
            routes,
            per_vehicle,
            total_cost,
            routing_alg,
            elapsed_ms,
            solver=solver,
            ga_init_mode=ga_p.init_mode,
            use_signals=use_signals,
            use_priority=use_priority,
        )

    routes, total_cost, per_vehicle = greedy_nn(
        ctx,
        hubs,
        hospitals,
        fleet,
        routing_alg,
        use_signals=use_signals,
        use_priority=use_priority,
    )

    if solver == "greedy+2opt":
        routes, per_vehicle, total_cost, _ = apply_two_opt_all(
            ctx,
            routes,
            fleet,
            hubs,
            routing_alg,
            use_signals=use_signals,
            use_priority=use_priority,
        )

    elapsed_ms = (time_module.perf_counter() - t0) * 1000

    return _build_response(
        G,
        ctx,
        fleet,
        hospitals,
        hubs,
        routes,
        per_vehicle,
        total_cost,
        routing_alg,
        elapsed_ms,
        solver=solver,
        use_signals=use_signals,
        use_priority=use_priority,
    )
