"""Pydantic models for ``POST /api/vrp/solve``."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field

RoutingAlg = Literal["dijkstra", "astar"]
Solver = Literal[
    "greedy", "greedy+2opt",
    "ga", "ga+2opt",
    "aco", "aco+2opt",
    "mmas", "mmas+2opt",
    "hybrid_mmas", "hybrid_mmas+2opt",
    "hybrid_aco", "hybrid_aco+2opt",
]
GaInitMode = Literal["random", "seeded", "perturbed"]


class GaParams(BaseModel):
    """Default GA hyperparameters."""

    pop_size: int = Field(100, alias="popSize")
    n_generations: int = Field(200, alias="nGenerations")
    cx_prob: float = Field(0.8, alias="cxProb")
    mut_prob: float = Field(0.2, alias="mutProb")
    elitism: int = 2
    tournament_k: int = Field(3, alias="tournamentK")
    init_mode: GaInitMode = Field("seeded", alias="initMode")
    seed: int = 42

    model_config = {"populate_by_name": True}


class AcoParams(BaseModel):
    """Default ACS hyperparameters."""

    n_ants: int = Field(20, alias="nAnts")
    n_iterations: int = Field(100, alias="nIterations")
    alpha: float = Field(1.0)
    beta: float = Field(2.0)
    rho: float = Field(0.1)
    q0: float = Field(0.9)
    seed: int = 42

    model_config = {"populate_by_name": True}


class MmasParams(BaseModel):
    """Default MMAS hyperparameters.

    Differences from ACS: no q0 (always 0.0), adds iter-best freq and
    anti-stagnation limit.
    """

    n_ants: int = Field(20, alias="nAnts")
    n_iterations: int = Field(100, alias="nIterations")
    alpha: float = Field(1.0)
    beta: float = Field(2.0)
    rho: float = Field(0.1)
    use_iter_best_freq: int = Field(5, alias="useIterBestFreq")
    stagnation_limit: int = Field(15, alias="stagnationLimit")
    seed: int = 42

    model_config = {"populate_by_name": True}


class HybridParams(BaseModel):
    """Default hybrid solver hyperparameters."""

    phase1_ants: int = Field(20, alias="phase1Ants")
    phase1_iterations: int = Field(50, alias="phase1Iterations")
    alpha: float = Field(1.0)
    beta: float = Field(2.0)
    rho: float = Field(0.1)
    aco_q0: float = Field(0.9, alias="acoQ0")
    pop_size: int = Field(100, alias="popSize")
    n_generations: int = Field(200, alias="nGenerations")
    cx_prob: float = Field(0.8, alias="cxProb")
    mut_prob: float = Field(0.2, alias="mutProb")
    elitism: int = 2
    tournament_k: int = Field(3, alias="tournamentK")
    seed: int = 42

    model_config = {"populate_by_name": True}


class VrpHospitalIn(BaseModel):
    id: str
    lat: float
    lng: float
    name: Optional[str] = None


class VrpFleetItemIn(BaseModel):
    id: str
    hub_id: str = Field(..., alias="hubId")
    color: Optional[str] = None
    name: Optional[str] = None
    vehicle: dict

    model_config = {"populate_by_name": True}


class VrpSolveRequest(BaseModel):
    hospitals: List[VrpHospitalIn]
    fleet: List[VrpFleetItemIn]
    routing_alg: RoutingAlg = "dijkstra"
    solver: Solver = "greedy"
    ga_params: Optional[GaParams] = Field(None, alias="gaParams")
    aco_params: Optional[AcoParams] = Field(None, alias="acoParams")
    mmas_params: Optional[MmasParams] = Field(None, alias="mmasParams")
    hybrid_params: Optional["HybridParams"] = Field(None, alias="hybridParams")
    use_signals: bool = True
    use_priority: bool = True

    model_config = {"populate_by_name": True}


class VrpVehicleResult(BaseModel):
    fleet_id: str
    hub_id: str
    name: Optional[str] = None
    color: str
    hospital_ids: List[str]
    cost_sec: float
    stops: int
    geometry: dict


class VrpSolveResponse(BaseModel):
    solver: str
    routing_alg: str
    ga_init_mode: Optional[str] = None
    total_cost_sec: float
    per_vehicle_costs: List[float]
    vehicles: List[VrpVehicleResult]
    hospitals_covered: int
    hospitals_total: int
    uncovered_hospital_ids: List[str]
    elapsed_ms: float
