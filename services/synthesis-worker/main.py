import asyncio
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from qdrant_client import QdrantClient
from qdrant_client.models import VectorParams, Distance
import meilisearch

from routes.embed import router as embed_router
from routes.cluster import router as cluster_router
from routes.analyze import router as analyze_router
from routes.generate import router as generate_router
from routes.debate import router as debate_router
from routes.ecosystem import router as ecosystem_router
from routes.trend_predict import router as trend_router
from routes.opportunity import router as opportunity_router
from routes.system import router as system_router
from routes.select import router as select_router
from routes.arxiv import router as arxiv_router
from routes.entities import router as entities_router

QDRANT_URL = os.environ.get("QDRANT_URL", "http://localhost:6333")
QDRANT_COLLECTION = os.environ.get("QDRANT_COLLECTION", "signals")
EMBEDDING_DIM = int(os.environ.get("EMBEDDING_DIM", "1536"))
MEILI_URL = os.environ.get("MEILISEARCH_URL", "http://localhost:7700")
MEILI_KEY = os.environ.get("MEILISEARCH_MASTER_KEY", "lifeos-meilisearch-dev")
STARTUP_TIMEOUT_SEC = float(os.environ.get("SYNTHESIS_STARTUP_TIMEOUT_SEC", "15"))
_init_status = "pending"  # pending | ready | degraded | unavailable | skipped


def _init_qdrant() -> None:
    qd = QdrantClient(url=QDRANT_URL, timeout=10, prefer_grpc=False)
    try:
        qd.get_collection(QDRANT_COLLECTION)
    except Exception:
        qd.create_collection(
            collection_name=QDRANT_COLLECTION,
            vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
        )


def _init_meilisearch() -> None:
    meili = meilisearch.Client(MEILI_URL, MEILI_KEY)
    try:
        meili.create_index("signals", {"primaryKey": "id"})
    except Exception:
        pass  # index already exists
    meili.index("signals").update_settings({
        "searchableAttributes": ["title", "summary", "category", "source"],
        "filterableAttributes": ["category", "source"],
        "sortableAttributes": ["score", "published_at"],
        "displayedAttributes": ["id", "title", "summary", "category", "source", "score", "published_at"],
    })


async def _run_startup_step(name: str, fn) -> bool:
    print(f"[startup] {name}…")
    try:
        await asyncio.wait_for(
            asyncio.to_thread(fn),
            timeout=STARTUP_TIMEOUT_SEC,
        )
        print(f"[startup] {name} ok")
        return True
    except asyncio.TimeoutError:
        print(f"[startup] {name} timed out after {STARTUP_TIMEOUT_SEC}s ({QDRANT_URL if name == 'Qdrant' else MEILI_URL})")
        return False
    except Exception as e:
        print(f"[startup] {name} warning: {e}")
        return False


async def _background_startup() -> None:
    global _init_status
    if os.environ.get("SYNTHESIS_SKIP_STARTUP_INIT", "").strip() == "1":
        print("[startup] skipped (SYNTHESIS_SKIP_STARTUP_INIT=1)")
        _init_status = "skipped"
        return
    q_ok = await _run_startup_step("Qdrant", _init_qdrant)
    m_ok = await _run_startup_step("Meilisearch", _init_meilisearch)
    if q_ok and m_ok:
        _init_status = "ready"
    elif q_ok or m_ok:
        _init_status = "degraded"
    else:
        _init_status = "unavailable"


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Do not block Uvicorn — init Qdrant/Meili in the background so /health works immediately.
    task = asyncio.create_task(_background_startup())
    yield
    task.cancel()


app = FastAPI(title="LifeOS Synthesis Worker", lifespan=lifespan)
app.include_router(embed_router)
app.include_router(cluster_router)
app.include_router(analyze_router)
app.include_router(generate_router)
app.include_router(debate_router)
app.include_router(ecosystem_router)
app.include_router(trend_router)
app.include_router(opportunity_router)
app.include_router(system_router)
app.include_router(select_router)
app.include_router(arxiv_router)
app.include_router(entities_router)


@app.get("/health")
def health():
    return {"status": "ok", "vector_index": _init_status}
