"""
Load routing artifacts from pickle files:

  with open('lviv_road_network.pkl', 'rb') as f: G = pickle.load(f)
  with open('turn_data.pkl', 'rb') as f: turn_data = pickle.load(f)

Paths (relative to ``backend/``): ``data/graphs/lviv_road_network.pkl``,
``data/graphs/turn_data.pkl``.

Optional ``GRAPH_PATH`` overrides only the road network pickle (e.g. for tests).

``get_graph`` / ``get_turn_data`` use locks so concurrent ``POST /api/route`` requests
do not read a half-initialized graph (previously: flaky 503 while another thread was in ``pickle.load``).
"""
from __future__ import annotations

import os
import pickle
import threading
from typing import Any, Dict, List, Optional, Tuple

import networkx as nx
from shapely.geometry import LineString
from shapely.strtree import STRtree

_backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

GRAPHS_DIR = os.path.join(_backend_dir, "data", "graphs")
LVIV_ROAD_NETWORK_PICKLE = os.path.join(GRAPHS_DIR, "lviv_road_network.pkl")
TURN_DATA_PICKLE = os.path.join(GRAPHS_DIR, "turn_data.pkl")

_graph: Optional[Any] = None
_graph_lock = threading.Lock()

# Nearest-edge queries: O(log N) vs brute-force O(E) over ~140k edges (major latency win).
_edge_strtree: Optional[STRtree] = None
_edge_strtree_keys: Optional[List[Tuple[Any, Any, Any]]] = None

_turn_data: Optional[Dict[Tuple[Any, Any, Any], Dict[str, Any]]] = None
_turn_data_initialized = False
_turn_data_lock = threading.Lock()

# Default speed (km/h) used when edge maxspeed metadata is missing; matches notebook DEFAULT_SPEED_KMH.
DEFAULT_SPEED_KMH = 30.0


def _apply_routing_weights_notebook(G: nx.MultiDiGraph) -> None:
    """
    Same loop as notebook — recompute for every edge (time_sec primary weight).

    speed = data.get('maxspeed_best_fit', DEFAULT_SPEED_KMH) or DEFAULT_SPEED_KMH
    """
    for u, v, k, data in G.edges(keys=True, data=True):
        speed = data.get("maxspeed_best_fit", DEFAULT_SPEED_KMH) or DEFAULT_SPEED_KMH
        try:
            speed = float(speed)
        except (TypeError, ValueError):
            speed = DEFAULT_SPEED_KMH
        if speed <= 0:
            speed = DEFAULT_SPEED_KMH
        length = data.get("length", 0) or 0
        try:
            length = float(length)
        except (TypeError, ValueError):
            length = 0.0
        time_sec = (
            length / (speed / 3.6) if speed > 0 else length / (DEFAULT_SPEED_KMH / 3.6)
        )
        G[u][v][k]["time_sec"] = time_sec
        G[u][v][k]["speed_kmh"] = float(speed)
        G[u][v][k]["weight"] = time_sec


def _build_edge_spatial_index(G: nx.MultiDiGraph) -> None:
    """One STRtree over all edge LineStrings (aligned with MultiDiGraph edge keys)."""
    global _edge_strtree, _edge_strtree_keys
    keys: List[Tuple[Any, Any, Any]] = []
    geoms: List[Any] = []
    for u, v, k, data in G.edges(keys=True, data=True):
        geom = data.get("geometry")
        if geom is None:
            xu, yu = float(G.nodes[u]["x"]), float(G.nodes[u]["y"])
            xv, yv = float(G.nodes[v]["x"]), float(G.nodes[v]["y"])
            geom = LineString([(xu, yu), (xv, yv)])
        keys.append((u, v, k))
        geoms.append(geom)
    _edge_strtree = STRtree(geoms)
    _edge_strtree_keys = keys


def nearest_edge_key_on_loaded_graph(lon: float, lat: float) -> Tuple[Any, Any, Any]:
    """
    Closest edge to (lon, lat) on the cached ``get_graph()`` MultiDiGraph.
    Uses STRtree built at load time (~milliseconds vs ~1s brute-force per query).
    """
    if _edge_strtree is None or _edge_strtree_keys is None:
        raise RuntimeError("edge spatial index not initialized")
    from shapely.geometry import Point

    idx = int(_edge_strtree.nearest(Point(lon, lat)))
    return _edge_strtree_keys[idx]


def _resolve_graph_path() -> str:
    """
    Respect GRAPH_PATH if the file exists; otherwise fall back to lviv_road_network.pkl
    (stale .env often still points at removed G_rl_lviv.pkl → would yield 503 on every route).
    """
    raw = os.environ.get("GRAPH_PATH", "").strip()
    if not raw:
        return LVIV_ROAD_NETWORK_PICKLE
    candidate = raw if os.path.isabs(raw) else os.path.join(_backend_dir, raw)
    if os.path.isfile(candidate):
        return candidate
    print(
        f"[graph_loader] GRAPH_PATH does not exist ({candidate!r}), "
        f"using {LVIV_ROAD_NETWORK_PICKLE!r}",
    )
    return LVIV_ROAD_NETWORK_PICKLE


def get_graph() -> Optional[Any]:
    """Return the loaded graph or None. Thread-safe lazy load."""
    global _graph
    if _graph is not None:
        return _graph

    with _graph_lock:
        global _edge_strtree, _edge_strtree_keys
        if _graph is not None:
            return _graph

        path = _resolve_graph_path()
        if not path or not os.path.isfile(path):
            print(f"[graph_loader] graph not found at {path!r}")
            return None
        try:
            with open(path, "rb") as f:
                loaded = pickle.load(f)
            if isinstance(loaded, nx.MultiDiGraph):
                _apply_routing_weights_notebook(loaded)
                _build_edge_spatial_index(loaded)
            else:
                _edge_strtree = None
                _edge_strtree_keys = None
            base = os.path.basename(path)
            print("✅ Graph loaded")
            print(f"   Nodes     : {loaded.number_of_nodes():,}")
            print(f"   Edges     : {loaded.number_of_edges():,}")
            print(f"   Directed  : {loaded.is_directed()}")
            print(f"   Multigraph: {loaded.is_multigraph()}")
            print(f"   file      : {path}")
            print("✅ Routing weights added (time_sec on all edges, notebook formula)")
            if isinstance(loaded, nx.MultiDiGraph):
                print("✅ Edge STRtree built (fast nearest-edge / virtual snap)")
            _graph = loaded
            return _graph
        except Exception as e:
            print(f"[graph_loader] failed to load graph: {e}")
            return None


def get_turn_data() -> Optional[Dict[Tuple[Any, Any, Any], Dict[str, Any]]]:
    """PDR + geometry turn constraints. Thread-safe lazy load."""
    global _turn_data, _turn_data_initialized
    if _turn_data_initialized:
        return _turn_data

    with _turn_data_lock:
        if _turn_data_initialized:
            return _turn_data

        path = TURN_DATA_PICKLE
        if not os.path.isfile(path):
            print(f"[graph_loader] turn_data not found at {path!r}")
            _turn_data = None
            _turn_data_initialized = True
            return None
        try:
            with open(path, "rb") as f:
                _turn_data = pickle.load(f)
            pdr_blocked = sum(1 for d in _turn_data.values() if d.get("pdr_blocked"))
            print("✅ Turn data loaded")
            print(f"   Entries    : {len(_turn_data):,}")
            print(f"   PDR blocked: {pdr_blocked:,}")
        except Exception as e:
            print(f"[graph_loader] failed to load turn_data: {e}")
            _turn_data = None
        _turn_data_initialized = True
        return _turn_data


def _nodes_have_xy(G: Any) -> bool:
    if G.number_of_nodes() == 0:
        return False
    n = next(iter(G.nodes()))
    d = G.nodes[n]
    return "x" in d and "y" in d


def use_lviv_router() -> bool:
    """True when graph is OSMnx-style MultiDiGraph (x/y nodes), same as notebook router."""
    G = get_graph()
    return G is not None and isinstance(G, nx.MultiDiGraph) and _nodes_have_xy(G)
