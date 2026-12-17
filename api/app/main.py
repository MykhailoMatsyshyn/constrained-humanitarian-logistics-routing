"""
FastAPI app — backend entrypoint.
Run locally: uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
"""
import os
from pathlib import Path

from dotenv import load_dotenv

# Load backend/.env before application imports so GRAPH_PATH and related settings are defined.
_env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_env_path)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import routes as routes_router
from app.routers import turning_hazards as turning_hazards_router
from app.routers import turn_restrictions as turn_restrictions_router
from app.routers import turn_data_map as turn_data_map_router
from app.routers import vrp as vrp_router
from app.routers import userdata as userdata_router
from app.graph_loader import get_graph

_DEFAULT_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]


def _cors_origins() -> list[str]:
    """Comma-separated CORS_ORIGINS env; merges with localhost defaults."""
    raw = os.environ.get("CORS_ORIGINS", "").strip()
    if not raw:
        return list(_DEFAULT_CORS_ORIGINS)
    extra = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    merged: list[str] = []
    for origin in _DEFAULT_CORS_ORIGINS + extra:
        if origin not in merged:
            merged.append(origin)
    return merged


app = FastAPI(
    title="Humanitarian Route API",
    description="Route and VRP API for humanitarian logistics in Lviv",
    version="0.1.0",
)

# CORS: local dev origins plus comma-separated CORS_ORIGINS (e.g. Vercel production URL).
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(routes_router.router, prefix="/api", tags=["routes"])
app.include_router(vrp_router.router, prefix="/api", tags=["vrp"])
app.include_router(turning_hazards_router.router, prefix="/api", tags=["data"])
app.include_router(turn_restrictions_router.router, prefix="/api", tags=["data"])
app.include_router(turn_data_map_router.router, prefix="/api", tags=["data"])
app.include_router(userdata_router.router, prefix="/api", tags=["userdata"])


def _graph_warmup_enabled() -> bool:
    """GRAPH_WARMUP=0 on Render free tier (512 MB) — defer load until first /api/route."""
    return os.environ.get("GRAPH_WARMUP", "1").strip().lower() not in (
        "0",
        "false",
        "no",
        "off",
    )


@app.on_event("startup")
def warmup_graphs():
    """Optional preload of road graph (turn_data loads lazily on first Dijkstra/A*)."""
    if not _graph_warmup_enabled():
        print("[startup] GRAPH_WARMUP disabled — graph loads on first routing request")
        return
    try:
        get_graph()
    except Exception as e:
        print(f"[startup] graph warmup failed: {e}")


@app.get("/")
def root():
    """Check that backend is up."""
    return {"status": "ok", "message": "Humanitarian Route API"}


@app.get("/health")
def health():
    """Health check."""
    return {"status": "healthy"}
