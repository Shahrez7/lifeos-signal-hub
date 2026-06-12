import asyncio
import json
import os
import time
import uuid
from datetime import datetime, timezone
from typing import List, Optional

import asyncpg
import markdown as md_lib
import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

DATABASE_URL   = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
LITELLM_URL    = os.environ.get("AI_GATEWAY_URL", "http://localhost:4000")
LITELLM_KEY    = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
GEN_MODEL      = os.environ.get("GENERATION_MODEL", "generation-model")
MJML_URL       = os.environ.get("MJML_SERVER_URL", "http://localhost:15500")
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
RESEND_FROM    = os.environ.get("RESEND_FROM", "signals@yourdomain.com")
OPERATOR_PERSONA = os.environ.get("OPERATOR_PERSONA", "founder")

NEWSLETTER_SECTIONS = [
    "frontier_signals",
    "infrastructure_shifts",
    "oss_radar",
    "agent_ecosystem",
    "enterprise_moves",
    "founder_ops",
    "thesis_update",
]

SECTION_LABELS = {
    "frontier_signals":      "Frontier Signals — cutting-edge research and model releases",
    "infrastructure_shifts": "Infrastructure Shifts — compute, deployment, and platform changes",
    "oss_radar":             "Open Source Radar — notable OSS releases and community moves",
    "agent_ecosystem":       "Agent Ecosystem — agentic frameworks, tools, and multi-agent patterns",
    "enterprise_moves":      "Enterprise Moves — enterprise adoption, deals, and strategic positioning",
    "founder_ops":           "Founder Opportunities — product gaps, emerging niches, and build ideas",
    "thesis_update":         "XArchiv Thesis Update — how this week's signals update the macro narrative",
}

SECTION_SIGNAL_AFFINITY: dict[str, list[str] | None] = {
    "frontier_signals":      ["LLMs", "OSS"],
    "infrastructure_shifts": ["Infrastructure"],
    "oss_radar":             ["OSS"],
    "agent_ecosystem":       ["Agents"],
    "enterprise_moves":      ["Enterprise"],
    "founder_ops":           ["Agents", "OSS", "Infrastructure"],
    "thesis_update":         None,  # full canonical set
}

PERSONA_FRAMES = {
    "founder":    "Frame all implications as: what to build now, what position to take, what market is opening.",
    "investor":   "Frame all implications as: market timing, who benefits financially, what this signals about valuations.",
    "agency":     "Frame all implications as: new service lines to offer clients, pricing leverage, what to pitch.",
    "enterprise": "Frame all implications as: operational risk, vendor displacement, integration urgency.",
    "developer":  "Frame all implications as: what tools to evaluate, what to build with, what's worth learning.",
    "researcher": "Frame all implications as: research directions, methodology gaps, cross-domain implications.",
}

# Maps content_type to the selected_for tag in weekly_signal_selections
CONTENT_TYPE_TAG = {
    "newsletter":       "newsletter",
    "linkedin_post":    "posts",
    "x_post":           "posts",
    "linkedin_article": "research",
    "research_article": "research",
}

DEBATE_ENABLED     = os.environ.get("DEBATE_ENABLED", "false").lower() == "true"
FULL_DEBATE_TYPES  = {"newsletter", "research_article", "linkedin_article"}
LIGHT_DEBATE_TYPES = {"linkedin_post", "x_post"}
ALL_DEBATE_TYPES   = FULL_DEBATE_TYPES | LIGHT_DEBATE_TYPES


class GenerateRequest(BaseModel):
    content_type:   str
    signal_ids:     Optional[List[str]] = None
    week_iso:       Optional[str] = None
    title:          Optional[str] = None
    debate_enabled: Optional[bool] = None


class PublishRequest(BaseModel):
    content_id: str
    target:     str  # resend | ghost | listmonk (ghost/listmonk kept for compat)
    to_email:   Optional[str] = None


class SendEmailRequest(BaseModel):
    content_id: str
    to_email:   Optional[str] = None


async def _get_persona(conn) -> str:
    try:
        row = await conn.fetchrow("SELECT value FROM system_config WHERE key = 'operator_persona'")
        persona = row["value"] if row else OPERATOR_PERSONA
    except Exception:
        persona = OPERATOR_PERSONA
    return PERSONA_FRAMES.get(persona, PERSONA_FRAMES["founder"])


async def llm_call(messages: list, model: str = GEN_MODEL) -> tuple[str, str, float]:
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(
            f"{LITELLM_URL}/v1/chat/completions",
            headers={"Authorization": f"Bearer {LITELLM_KEY}"},
            json={"model": model, "messages": messages, "temperature": 0.7},
        )
        resp.raise_for_status()
        data = resp.json()
    text       = data["choices"][0]["message"]["content"]
    model_used = data.get("model", model)
    cost       = data.get("response_cost") or 0.0
    return text, model_used, float(cost)


async def render_mjml(template_vars: dict) -> str:
    mjml_path = os.path.join(os.path.dirname(__file__), "..", "..", "..", "packages", "templates", "newsletter.mjml")
    try:
        with open(mjml_path) as f:
            template = f.read()
    except FileNotFoundError:
        return ""
    rendered = template
    for key, val in template_vars.items():
        rendered = rendered.replace("{{ " + key + " }}", str(val or ""))
    for attempt in range(3):
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(f"{MJML_URL}/render", json={"mjml": rendered})
                if resp.status_code == 200:
                    return resp.json().get("html", "")
        except Exception:
            if attempt < 2:
                await asyncio.sleep(2 ** attempt)
    return ""


async def _send_via_resend(to: str, subject: str, html: str) -> dict:
    if not RESEND_API_KEY:
        raise HTTPException(status_code=503, detail="RESEND_API_KEY not configured")
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
            json={"from": RESEND_FROM, "to": [to], "subject": subject, "html": html},
        )
        resp.raise_for_status()
        return resp.json()


@router.post("/generate")
async def generate_content(req: GenerateRequest):
    conn      = await asyncpg.connect(DATABASE_URL)
    run_id    = str(uuid.uuid4())
    started   = time.time()

    try:
        week_iso     = req.week_iso or datetime.now(timezone.utc).strftime("%G-W%V")
        content_tag  = CONTENT_TYPE_TAG.get(req.content_type, "newsletter")
        persona_frame = await _get_persona(conn)

        # ── Signal selection: explicit > canonical weekly set > auto
        if req.signal_ids:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw, s.category, s.url,
                          COALESCE(ss.score, 0) as score
                   FROM signals s
                   LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
                   WHERE s.id = ANY($1::uuid[]) AND s.duplicate_of IS NULL""",
                [uuid.UUID(sid) for sid in req.signal_ids],
            )
        else:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw, s.category, s.url,
                          COALESCE(ss.score, 0) as score
                   FROM weekly_signal_selections wss
                   JOIN signals s ON s.id = wss.signal_id
                   LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
                   WHERE wss.week_iso = $1 AND $2 = ANY(wss.selected_for)
                     AND s.duplicate_of IS NULL
                   ORDER BY wss.global_rank ASC""",
                week_iso, content_tag,
            )
            if not rows:
                # No canonical set — auto-trigger selection, then retry
                try:
                    async with httpx.AsyncClient(timeout=60) as _sel_client:
                        sel_resp = await _sel_client.post(
                            "http://localhost:8001/select",
                            json={"week_iso": week_iso, "force": False},
                        )
                        if sel_resp.status_code == 200:
                            rows = await conn.fetch(
                                """SELECT s.id, s.title, s.summary_raw, s.category, s.url,
                                          COALESCE(ss.score, 0) as score
                                   FROM weekly_signal_selections wss
                                   JOIN signals s ON s.id = wss.signal_id
                                   LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
                                   WHERE wss.week_iso = $1 AND $2 = ANY(wss.selected_for)
                                     AND s.duplicate_of IS NULL
                                   ORDER BY wss.global_rank ASC""",
                                week_iso, content_tag,
                            )
                except Exception:
                    pass
            if not rows:
                # Hard fallback: auto-select top signals
                limit = 15 if req.content_type == "newsletter" else 5
                rows = await conn.fetch(
                    """SELECT s.id, s.title, s.summary_raw, s.category, s.url,
                              COALESCE(ss.score, 0) as score
                       FROM signals s
                       LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
                       WHERE s.duplicate_of IS NULL
                         AND s.ingested_at >= NOW() - INTERVAL '14 days'
                       ORDER BY score DESC, s.ingested_at DESC
                       LIMIT $1""",
                    limit,
                )

        if not rows:
            raise HTTPException(status_code=422, detail="No signals found for generation")

        signals = [
            {
                "id":       str(r["id"]),
                "title":    r["title"] or "",
                "summary":  r["summary_raw"] or "",
                "category": r["category"] or "Uncategorized",
                "url":      r["url"] or "",
                "score":    r["score"] or 0,
            }
            for r in rows
        ]

        await conn.execute(
            """INSERT INTO agent_runs (id, workflow, step, status, input, created_at)
               VALUES ($1, $2, $3, 'running', $4, NOW())""",
            uuid.UUID(run_id), "content-generation", req.content_type,
            json.dumps({"content_type": req.content_type, "signal_count": len(signals), "week_iso": week_iso}),
        )

        body_md    = ""
        body_html  = ""
        total_cost = 0.0
        model_used = GEN_MODEL
        title      = req.title or ""

        SYSTEM = (
            "You are the chief analyst at XArchiv, a premium AI intelligence service for founders, "
            "operators, and investors. Your mandate: prioritize 'what changes?' over 'what happened?'. "
            "40% description, 60% strategic implication. Write in compressed blocks and sharp bullets — "
            "not essays. Express conviction. Take positions. Name winners and losers explicitly. "
            "Every factual claim traces to a numbered source signal. Never pad. Never hedge without reason.\n\n"
            f"PERSONA FRAMING: {persona_frame}"
        )

        def fmt_signals(sigs: list, with_url: bool = True) -> str:
            lines = []
            for i, s in enumerate(sigs):
                url_part = f"\n   URL: {s['url']}" if with_url and s["url"] else ""
                lines.append(
                    f"[{i+1}] [{s['category']} | Score {s['score']}] {s['title']}\n"
                    f"   {s['summary']}{url_part}"
                )
            return "\n\n".join(lines)

        async def fetch_analyses(sig_ids: list, dims: list | None = None) -> str:
            rows = await conn.fetch(
                "SELECT dimension, body FROM analyses WHERE signal_id = ANY($1::uuid[]) ORDER BY dimension",
                sig_ids,
            )
            if not rows:
                return ""
            by_dim: dict = {}
            for r in rows:
                by_dim.setdefault(r["dimension"], []).append(r["body"])
            selected_dims = dims or ["strategic", "opportunity", "risk", "economic", "ecosystem", "infrastructure"]
            parts = []
            for d in selected_dims:
                if d in by_dim:
                    parts.append(f"[{d.upper()}] {by_dim[d][0]}")
            return "\n".join(parts)

        # ── NEWSLETTER ──
        if req.content_type == "newsletter":
            if not title:
                title = f"XArchiv Signal Brief · {week_iso}"
            sig_ids      = [uuid.UUID(s["id"]) for s in signals]
            analysis_ctx = await fetch_analyses(sig_ids)

            async def gen_section(section: str) -> tuple[str, str, float]:
                affinity = SECTION_SIGNAL_AFFINITY.get(section)
                if affinity is not None:
                    section_sigs = [s for s in signals if s["category"] in affinity] or signals
                else:
                    section_sigs = signals
                label = SECTION_LABELS[section]
                msgs = [
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": (
                        f"Write the **{label}** section for the {week_iso} XArchiv edition.\n\n"
                        f"SOURCE SIGNALS (cite by number e.g. [1], [2]):\n{fmt_signals(section_sigs)}\n\n"
                        + (f"PRE-COMPUTED ANALYSIS CONTEXT:\n{analysis_ctx}\n\n" if analysis_ctx else "")
                        + "FORMAT — follow exactly:\n"
                        "**[One-sentence thesis — high conviction, names what shifts]**\n\n"
                        "What's changing:\n"
                        "• [tight implication, cite source]\n"
                        "• [tight implication, cite source]\n"
                        "• [tight implication, cite source]\n\n"
                        "Strategic read:\n"
                        "[2–3 sentences pushing the so-what: who wins, what gets commoditized, "
                        "what infra bottleneck emerges, which SaaS categories compress, GPU economics impact]\n\n"
                        "For builders:\n"
                        "[1–2 sentences — concrete action or decision implication]\n\n"
                        "Sources: [list numbers used]\n\n"
                        "Rules: 180–280 words total. No filler. No passive voice. "
                        "Name specific companies, models, or technologies. Take a position."
                    )},
                ]
                text, m, cost = await llm_call(msgs)
                return section, text, cost

            results      = await asyncio.gather(*[gen_section(s) for s in NEWSLETTER_SECTIONS])
            section_texts = {sec: text for sec, text, _ in results}
            total_cost   = sum(c for _, _, c in results)

            body_md = f"# {title}\n\n"
            for sec in NEWSLETTER_SECTIONS:
                body_md += f"## {SECTION_LABELS[sec]}\n\n{section_texts[sec]}\n\n---\n\n"

            top_signals_html = "<br/>".join(
                f"• <a href='{s['url']}'>{s['title']}</a>" if s["url"] else f"• {s['title']}"
                for s in sorted(signals, key=lambda x: -x["score"])[:8]
            )
            template_vars = {
                "title":            title,
                "preview":          f"{week_iso} AI infrastructure signals — top picks curated by XArchiv",
                "week_iso":         week_iso,
                "signal_count":     len(signals),
                "generated_at":     datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
                "top_signals_html": top_signals_html,
                "unsubscribe_url":  "{{ unsubscribe_url }}",
                **section_texts,
            }
            body_html = await render_mjml(template_vars)

        # ── LINKEDIN POST ──
        elif req.content_type == "linkedin_post":
            s = signals[0]
            if not title:
                title = f"LinkedIn Post — {s['title'][:70]}"
            sig_ids      = [uuid.UUID(s["id"])]
            analysis_ctx = await fetch_analyses(sig_ids, ["strategic", "opportunity", "risk", "economic"])
            msgs = [
                {"role": "system", "content": SYSTEM},
                {"role": "user", "content": (
                    f"Write a LinkedIn post based on this signal:\n\n"
                    f"[1] {s['title']}\n{s['summary']}\n"
                    + (f"URL: {s['url']}\n" if s["url"] else "")
                    + (f"\nAnalysis context:\n{analysis_ctx}\n" if analysis_ctx else "")
                    + "\nFORMAT — follow exactly:\n"
                    "[Thesis hook — one sentence, strong conviction, not a summary]\n\n"
                    "What's actually happening:\n"
                    "• [compressed fact or shift, cite [1]]\n"
                    "• [compressed fact or shift]\n\n"
                    "Why this changes things:\n"
                    "[2–3 sentences: name who wins, what becomes obsolete, what gets compressed. "
                    "Be specific — company names, categories, cost structures.]\n\n"
                    "[Closing provocation for founders or operators — one sentence]\n\n"
                    + (f"Source: {s['url']}\n" if s["url"] else "")
                    + "\nRules: 120–200 words. Plain text only — no markdown, no hashtags, no emojis. "
                    "First line must stand alone as a hook. Express a real opinion."
                )},
            ]
            body_md, model_used, total_cost = await llm_call(msgs)

        # ── X POST (THREAD) ──
        elif req.content_type == "x_post":
            s = signals[0]
            if not title:
                title = f"X Thread — {s['title'][:70]}"
            sig_ids      = [uuid.UUID(s["id"])]
            analysis_ctx = await fetch_analyses(sig_ids, ["strategic", "opportunity", "risk"])
            msgs = [
                {"role": "system", "content": SYSTEM},
                {"role": "user", "content": (
                    f"Write an X (Twitter) thread based on this signal:\n\n"
                    f"[1] {s['title']}\n{s['summary']}\n"
                    + (f"URL: {s['url']}\n" if s["url"] else "")
                    + (f"\nAnalysis context:\n{analysis_ctx}\n" if analysis_ctx else "")
                    + "\nFORMAT — write exactly 5 tweets, numbered 1/ through 5/:\n\n"
                    "1/ [Thesis hook — strong one-sentence claim about what shifts. Under 240 chars.]\n\n"
                    "2/ What's actually happening: [2–3 tight sentences, cite the signal, be specific]\n\n"
                    "3/ Who wins: [bullet list — max 3 items, specific names]\n"
                    "   Who loses: [bullet list — max 3 items, specific names]\n\n"
                    "4/ What this means for builders:\n"
                    "   • [implication 1]\n"
                    "   • [implication 2]\n"
                    "   • [implication 3]\n\n"
                    "5/ [Closing thesis or open question — provocative, under 240 chars]\n"
                    + (f"   Source: {s['url']}" if s["url"] else "")
                    + "\n\nRules: each tweet under 280 chars. Plain text, no emojis, no hashtags. "
                    "Strong opinions. Name specific technologies and companies."
                )},
            ]
            body_md, model_used, total_cost = await llm_call(msgs)

        # ── LINKEDIN ARTICLE ──
        elif req.content_type == "linkedin_article":
            if not title:
                title = f"LinkedIn Article — {week_iso}"
            sig_ids      = [uuid.UUID(s["id"]) for s in signals]
            analysis_ctx = await fetch_analyses(sig_ids)
            msgs = [
                {"role": "system", "content": SYSTEM},
                {"role": "user", "content": (
                    f"Write a LinkedIn article: \"{title}\"\n\n"
                    f"SOURCE SIGNALS (cite by number):\n{fmt_signals(signals)}\n\n"
                    + (f"ANALYSIS CONTEXT:\n{analysis_ctx}\n\n" if analysis_ctx else "")
                    + "STRUCTURE (use ## for each heading):\n\n"
                    "## [Thesis hook — one declarative sentence naming the shift]\n"
                    "[2–3 sentences expanding the thesis, no preamble]\n\n"
                    "## What's Actually Happening\n"
                    "[200–250 words: factual synthesis with source citations. "
                    "Bullet-heavy. Each bullet = one concrete shift.]\n\n"
                    "## The Structural Implications\n"
                    "[200–250 words answering: Who wins? What startups become obsolete? "
                    "What capabilities get commoditized? What infra bottlenecks emerge? "
                    "Which SaaS categories compress? GPU economics impact?]\n\n"
                    "## What Builders and Operators Should Do\n"
                    "[150–200 words: concrete, prioritized. Not 'consider exploring' — "
                    "specific decisions, specific timelines, specific bets.]\n\n"
                    "## The Thesis\n"
                    "[2–3 sentences: macro narrative update. Where does this fit in the "
                    "5-year AI infrastructure story?]\n\n"
                    "Total: 900–1300 words. Dense. Compressed. Take positions. Cite sources."
                )},
            ]
            body_md, model_used, total_cost = await llm_call(msgs)

        # ── RESEARCH ARTICLE ──
        elif req.content_type == "research_article":
            if not title:
                title = f"Research Brief — {week_iso}"
            sig_ids      = [uuid.UUID(s["id"]) for s in signals]
            analysis_ctx = await fetch_analyses(sig_ids)
            msgs = [
                {"role": "system", "content": SYSTEM},
                {"role": "user", "content": (
                    f"Write a research brief: \"{title}\"\n\n"
                    f"SOURCE SIGNALS (cite by number):\n{fmt_signals(signals)}\n\n"
                    + (f"DIMENSION ANALYSES:\n{analysis_ctx}\n\n" if analysis_ctx else "")
                    + "STRUCTURE:\n\n"
                    "## Executive Summary\n"
                    "[150 words: 3–5 bullets. Each bullet = one high-conviction claim with citation.]\n\n"
                    "## Signal Synthesis\n"
                    "[400–500 words: what the signals collectively say. "
                    "Group by theme. Cite sources. Compress ruthlessly.]\n\n"
                    "## Ecosystem Map\n"
                    "[300–400 words: winners, losers, emerging chokepoints, "
                    "commoditization vectors, new leverage points. Use a table if helpful.]\n\n"
                    "## Strategic Positioning\n"
                    "[300–400 words: what incumbents, startups, and investors should do differently. "
                    "Specific. Opinionated. Prioritized.]\n\n"
                    "## Risks and Blind Spots\n"
                    "[200–300 words: what the consensus is missing. "
                    "Contrarian reads. Second-order effects.]\n\n"
                    "## Founder and Operator Opportunities\n"
                    "[200–300 words: specific product gaps, infrastructure niches, "
                    "distribution advantages opening up right now.]\n\n"
                    "## Thesis Implications\n"
                    "[150–200 words: how these signals update the macro AI narrative. "
                    "What do you now believe that you didn't before?]\n\n"
                    "Total: 2000–3000 words. Dense. Precise. Every claim sourced or labeled as inference."
                )},
            ]
            body_md, model_used, total_cost = await llm_call(msgs)

        else:
            raise HTTPException(status_code=400, detail=f"Unknown content_type: {req.content_type}")

        # ── DEBATE LOOP ──
        run_debate = req.debate_enabled if req.debate_enabled is not None else DEBATE_ENABLED
        debate_meta: dict = {}
        if run_debate and req.content_type in ALL_DEBATE_TYPES:
            try:
                from agents.debate_graph import run_debate as _run_debate
                debate_result = await _run_debate(
                    content_id=   "pending",
                    body=          body_md,
                    content_type=  req.content_type,
                    signals=       signals,
                )
                if debate_result.get("final_body"):
                    body_md = debate_result["final_body"]
                total_cost += debate_result.get("cost_usd", 0.0)
                debate_meta = {
                    "debate_score":     debate_result.get("score", 0.0),
                    "debate_subscores": debate_result.get("subscores", {}),
                    "debate_rounds":    debate_result.get("rounds", 1),
                }
            except Exception as de:
                debate_meta = {"debate_error": str(de)[:200]}

        latency_ms = int((time.time() - started) * 1000)

        content_id = str(uuid.uuid4())
        meta = {"model": model_used, "cost_usd": total_cost, "signal_count": len(signals),
                "week_iso": week_iso, "persona": OPERATOR_PERSONA}
        if debate_meta:
            meta.update(debate_meta)

        await conn.execute(
            """INSERT INTO content_items (id, type, title, status, body_md, body_html, week_iso, meta, created_at, updated_at)
               VALUES ($1, $2::content_type, $3, 'ready'::content_status, $4, $5, $6, $7, NOW(), NOW())""",
            uuid.UUID(content_id), req.content_type, title,
            body_md, body_html or None, week_iso, json.dumps(meta),
        )

        for s in signals:
            await conn.execute(
                "INSERT INTO content_sources (content_id, signal_id, weight) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                uuid.UUID(content_id), uuid.UUID(s["id"]), 1.0,
            )

        await conn.execute(
            """UPDATE agent_runs SET status='success', output=$1, model=$2, latency_ms=$3, cost_usd=$4
               WHERE id=$5""",
            json.dumps({"content_id": content_id, "sections": len(NEWSLETTER_SECTIONS) if req.content_type == "newsletter" else 1}),
            model_used, latency_ms, str(total_cost) if total_cost else None,
            uuid.UUID(run_id),
        )

        return {"content_id": content_id, "status": "ready", "title": title, "cost_usd": total_cost}

    except Exception as e:
        await conn.execute(
            "UPDATE agent_runs SET status='failed', error=$1 WHERE id=$2",
            str(e), uuid.UUID(run_id),
        )
        raise
    finally:
        await conn.close()


@router.post("/send-email")
async def send_email(req: SendEmailRequest):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        row = await conn.fetchrow(
            "SELECT id, title, body_md, body_html FROM content_items WHERE id = $1",
            uuid.UUID(req.content_id),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Content item not found")

        body_html = row["body_html"] or md_lib.markdown(row["body_md"] or "", extensions=["extra", "nl2br"])
        to_addr   = req.to_email or os.environ.get("OPERATOR_EMAIL", RESEND_FROM)

        result = await _send_via_resend(to=to_addr, subject=row["title"], html=body_html)

        await conn.execute(
            "UPDATE content_items SET status='published', published_at=NOW(), meta=meta || $1::jsonb WHERE id=$2",
            json.dumps({"resend_id": result.get("id"), "sent_to": to_addr}),
            uuid.UUID(req.content_id),
        )
        return {"sent": True, "to": to_addr, "resend_id": result.get("id")}
    finally:
        await conn.close()


@router.get("/content/{content_id}/preview")
async def email_preview(content_id: str):
    """Returns the body_html for in-browser preview."""
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        row = await conn.fetchrow(
            "SELECT body_md, body_html FROM content_items WHERE id = $1",
            uuid.UUID(content_id),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Content item not found")
        html = row["body_html"] or md_lib.markdown(row["body_md"] or "", extensions=["extra", "nl2br"])
        from fastapi.responses import HTMLResponse
        return HTMLResponse(content=html)
    finally:
        await conn.close()


@router.post("/publish")
async def publish_content(req: PublishRequest):
    """Legacy publish endpoint. Use /send-email for Resend delivery."""
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        row = await conn.fetchrow(
            "SELECT id, type, title, body_md, body_html, status FROM content_items WHERE id = $1",
            uuid.UUID(req.content_id),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Content item not found")

        if req.target == "resend":
            return await send_email(SendEmailRequest(
                content_id=req.content_id,
                to_email=req.to_email,
            ))

        raise HTTPException(status_code=400, detail=f"Publish target '{req.target}' removed. Use /send-email.")
    finally:
        await conn.close()
