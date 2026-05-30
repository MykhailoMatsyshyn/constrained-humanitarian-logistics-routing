import { API_BASE } from "@/components/LvivMap/constants";
import type { VehicleParams } from "@/components/LvivMap/types";
import type { VrpFleetVehicle } from "@/components/LvivMap/vrpFleet";

export type VrpRoutingAlg = "dijkstra" | "astar";
export type VrpSolver =
  | "greedy" | "greedy+2opt"
  | "ga" | "ga+2opt"
  | "aco" | "aco+2opt"
  | "mmas" | "mmas+2opt"
  | "hybrid_mmas" | "hybrid_mmas+2opt"
  | "hybrid_aco" | "hybrid_aco+2opt";
export type GaInitMode = "random" | "seeded" | "perturbed";

export type VrpHospitalInput = {
  id: string;
  lat: number;
  lng: number;
  name?: string;
};

export type VrpVehicleRouteResult = {
  fleet_id: string;
  hub_id: string;
  name?: string;
  color: string;
  hospital_ids: string[];
  cost_sec: number;
  stops: number;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
};

export type VrpSolveResponse = {
  solver: string;
  routing_alg: string;
  ga_init_mode?: string | null;
  total_cost_sec: number;
  per_vehicle_costs: number[];
  vehicles: VrpVehicleRouteResult[];
  hospitals_covered: number;
  hospitals_total: number;
  uncovered_hospital_ids: string[];
  elapsed_ms: number;
};

export type AcoParams = {
  nAnts: number;
  nIterations: number;
  alpha: number;
  beta: number;
  rho: number;
  q0: number;
  seed: number;
};

export type MmasParams = {
  nAnts: number;
  nIterations: number;
  alpha: number;
  beta: number;
  rho: number;
  useIterBestFreq: number;
  stagnationLimit: number;
  seed: number;
};

export type HybridParams = {
  phase1Ants: number;
  phase1Iterations: number;
  alpha: number;
  beta: number;
  rho: number;
  acoQ0: number;
  popSize: number;
  nGenerations: number;
  cxProb: number;
  mutProb: number;
  elitism: number;
  tournamentK: number;
  seed: number;
};

export type VrpStreamStart = {
  type: "start";
  solver?: VrpSolver;
  ga_init_mode?: GaInitMode;
  hospitals_total: number;
  fleet_count: number;
  routing_alg: string;
  ga_pop_size?: number;
  ga_generations?: number;
  aco_iterations?: number;
  aco_ants?: number;
  hybrid_phase1_iterations?: number;
  hybrid_ga_generations?: number;
  hybrid_phase1_mode?: "mmas" | "aco";
};

export type VrpStreamStep = {
  type: "step";
  fleet_id: string;
  vehicle_index: number;
  hospital_id: string;
  hospital_ids: string[];
  stops: number;
  hospitals_covered: number;
  hospitals_total: number;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
};

export type VrpStreamGeneration = {
  type: "generation";
  generation: number;
  total_generations: number;
  best_cost_sec: number | null;
  hospitals_covered: number;
  hospitals_total: number;
  phase?: 1 | 3;
  phase_label?: string;
};

export type VrpStream2optStart = {
  type: "2opt_start";
  fleet_count: number;
};

export type VrpStream2optStep = {
  type: "2opt_step";
  vehicle_index: number;
  fleet_id: string;
  n_swaps: number;
  cost_sec: number;
  hospital_ids: string[];
  stops: number;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
};

export type VrpStreamDone = { type: "done" } & VrpSolveResponse;

export type VrpStreamError = {
  type: "error";
  detail: string;
};

export type VrpStreamEvent =
  | VrpStreamStart
  | VrpStreamStep
  | VrpStream2optStart
  | VrpStream2optStep
  | VrpStreamGeneration
  | VrpStreamDone
  | VrpStreamError;

function buildSolveBody(
  fleet: VrpFleetVehicle[],
  hospitals: VrpHospitalInput[],
  routingAlg: VrpRoutingAlg,
  solver: VrpSolver,
  gaInitMode: GaInitMode,
  acoParams?: Partial<AcoParams>,
  mmasParams?: Partial<MmasParams>,
  hybridParams?: Partial<HybridParams>,
) {
  const isGa = solver === "ga" || solver === "ga+2opt";
  const isAco = solver === "aco" || solver === "aco+2opt";
  const isMmas = solver === "mmas" || solver === "mmas+2opt";
  const isHybrid =
    solver === "hybrid_mmas" || solver === "hybrid_mmas+2opt" ||
    solver === "hybrid_aco" || solver === "hybrid_aco+2opt";
  return {
    hospitals,
    fleet: fleet.map((f) => ({
      id: f.id,
      hubId: f.hubId,
      color: f.color,
      name: f.name,
      vehicle: vehicleParamsToApiBody(f.vehicle),
    })),
    routing_alg: routingAlg,
    solver,
    ...(isGa
      ? {
          gaParams: {
            initMode: gaInitMode,
            popSize: 100,
            nGenerations: 200,
            cxProb: 0.8,
            mutProb: 0.2,
            elitism: 2,
            tournamentK: 3,
            seed: 42,
          },
        }
      : {}),
    ...(isAco
      ? {
          acoParams: {
            nAnts: acoParams?.nAnts ?? 20,
            nIterations: acoParams?.nIterations ?? 100,
            alpha: acoParams?.alpha ?? 1.0,
            beta: acoParams?.beta ?? 2.0,
            rho: acoParams?.rho ?? 0.1,
            q0: acoParams?.q0 ?? 0.9,
            seed: acoParams?.seed ?? 42,
          },
        }
      : {}),
    ...(isMmas
      ? {
          mmasParams: {
            nAnts: mmasParams?.nAnts ?? 20,
            nIterations: mmasParams?.nIterations ?? 100,
            alpha: mmasParams?.alpha ?? 1.0,
            beta: mmasParams?.beta ?? 2.0,
            rho: mmasParams?.rho ?? 0.1,
            useIterBestFreq: mmasParams?.useIterBestFreq ?? 5,
            stagnationLimit: mmasParams?.stagnationLimit ?? 15,
            seed: mmasParams?.seed ?? 42,
          },
        }
      : {}),
    ...(isHybrid
      ? {
          hybridParams: {
            phase1Ants: hybridParams?.phase1Ants ?? 20,
            phase1Iterations: hybridParams?.phase1Iterations ?? 50,
            alpha: hybridParams?.alpha ?? 1.0,
            beta: hybridParams?.beta ?? 2.0,
            rho: hybridParams?.rho ?? 0.1,
            acoQ0: hybridParams?.acoQ0 ?? 0.9,
            popSize: hybridParams?.popSize ?? 100,
            nGenerations: hybridParams?.nGenerations ?? 200,
            cxProb: hybridParams?.cxProb ?? 0.8,
            mutProb: hybridParams?.mutProb ?? 0.2,
            elitism: hybridParams?.elitism ?? 2,
            tournamentK: hybridParams?.tournamentK ?? 3,
            seed: hybridParams?.seed ?? 42,
          },
        }
      : {}),
    use_signals: true,
    use_priority: true,
  };
}

export function vehicleParamsToApiBody(
  v: VehicleParams,
  opts?: { use_signals?: boolean; use_priority?: boolean },
) {
  const vt = v.vehicleType ?? "P";
  return {
    height: v.height,
    width: v.width,
    weight: v.mass,
    weight_t: v.mass,
    length: v.length,
    axleCount: v.axleCount ?? 2,
    vehicle_type: vt,
    vehicleType: vt,
    wheelbase_m: v.wheelbase ?? 0,
    wheelbase_f_m: v.wheelbase_f ?? 0,
    wheelbase_r_m: v.wheelbase_r ?? 0,
    axle_load_t: v.axle_load_t ?? 0,
    vehicle_weight_t: v.tareMass ?? 0,
    cargo_weight_t: v.payloadMass ?? 0,
    use_signals: opts?.use_signals ?? true,
    use_priority: opts?.use_priority ?? true,
  };
}

export async function solveVrp(params: {
  fleet: VrpFleetVehicle[];
  hospitals: VrpHospitalInput[];
  routingAlg: VrpRoutingAlg;
  solver?: VrpSolver;
  gaInitMode?: GaInitMode;
  acoParams?: Partial<AcoParams>;
  mmasParams?: Partial<MmasParams>;
  hybridParams?: Partial<HybridParams>;
  signal?: AbortSignal;
}): Promise<VrpSolveResponse> {
  const res = await fetch(`${API_BASE}/vrp/solve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify(
      buildSolveBody(
        params.fleet,
        params.hospitals,
        params.routingAlg,
        params.solver ?? "greedy",
        params.gaInitMode ?? "seeded",
        params.acoParams,
        params.mmasParams,
        params.hybridParams,
      ),
    ),
  });

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    const detail =
      typeof payload?.detail === "string" && payload.detail
        ? payload.detail
        : `HTTP ${res.status}`;
    throw new Error(detail);
  }

  return res.json() as Promise<VrpSolveResponse>;
}

export async function solveVrpStream(params: {
  fleet: VrpFleetVehicle[];
  hospitals: VrpHospitalInput[];
  routingAlg: VrpRoutingAlg;
  solver?: VrpSolver;
  gaInitMode?: GaInitMode;
  acoParams?: Partial<AcoParams>;
  mmasParams?: Partial<MmasParams>;
  hybridParams?: Partial<HybridParams>;
  signal?: AbortSignal;
  onEvent: (event: VrpStreamEvent) => void;
}): Promise<void> {
  const res = await fetch(`${API_BASE}/vrp/solve/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify(
      buildSolveBody(
        params.fleet,
        params.hospitals,
        params.routingAlg,
        params.solver ?? "greedy",
        params.gaInitMode ?? "seeded",
        params.acoParams,
        params.mmasParams,
        params.hybridParams,
      ),
    ),
  });

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    const detail =
      typeof payload?.detail === "string" && payload.detail
        ? payload.detail
        : `HTTP ${res.status}`;
    throw new Error(detail);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error("Streaming not supported");
  }

  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    if (params.signal?.aborted) {
      await reader.cancel().catch(() => undefined);
      break;
    }

    const { done, value } = await reader.read();
    if (done) break;
    if (params.signal?.aborted) {
      await reader.cancel().catch(() => undefined);
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const event = JSON.parse(trimmed) as VrpStreamEvent;
      params.onEvent(event);
      if (event.type === "error") {
        throw new Error(
          typeof event.detail === "string" ? event.detail : "VRP failed",
        );
      }
    }
  }

  const tail = buffer.trim();
  if (tail) {
    const event = JSON.parse(tail) as VrpStreamEvent;
    params.onEvent(event);
    if (event.type === "error") {
      throw new Error(
        typeof event.detail === "string" ? event.detail : "VRP failed",
      );
    }
  }
}
