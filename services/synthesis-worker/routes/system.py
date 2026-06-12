"""GET/POST /system/config — runtime flags (autonomous_mode, etc.)."""
import os
import asyncpg
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")


class ConfigUpdate(BaseModel):
    key: str
    value: str


@router.get("/system/config")
async def get_config():
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        rows = await conn.fetch("SELECT key, value, updated_at FROM system_config ORDER BY key")
        return {r["key"]: {"value": r["value"], "updated_at": r["updated_at"].isoformat()} for r in rows}
    finally:
        await conn.close()


@router.post("/system/config")
async def set_config(req: ConfigUpdate):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        await conn.execute(
            """INSERT INTO system_config (key, value, updated_at)
               VALUES ($1, $2, NOW())
               ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()""",
            req.key, req.value,
        )
        return {"key": req.key, "value": req.value}
    finally:
        await conn.close()


@router.post("/system/autonomous/enable")
async def enable_autonomous():
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        await conn.execute(
            "INSERT INTO system_config (key, value, updated_at) VALUES ('autonomous_mode', 'true', NOW()) "
            "ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()"
        )
        return {"autonomous_mode": True}
    finally:
        await conn.close()


@router.post("/system/autonomous/disable")
async def disable_autonomous():
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        await conn.execute(
            "INSERT INTO system_config (key, value, updated_at) VALUES ('autonomous_mode', 'false', NOW()) "
            "ON CONFLICT (key) DO UPDATE SET value = 'false', updated_at = NOW()"
        )
        # Cancel pending Temporal workflows (best-effort — requires Temporal client)
        try:
            from temporalio.client import Client
            client = await Client.connect(
                os.environ.get("TEMPORAL_HOST", "temporal:7233"),
                namespace=os.environ.get("TEMPORAL_NAMESPACE", "lifeos"),
            )
            async for wf in client.list_workflows('WorkflowType="WeeklyIntelligenceWorkflow" AND ExecutionStatus="Running"'):
                handle = client.get_workflow_handle(wf.id)
                await handle.cancel()
        except Exception:
            pass  # Temporal not available — flag set in DB is sufficient

        return {"autonomous_mode": False}
    finally:
        await conn.close()
