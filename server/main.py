"""
Optional Momentum 2.0 Backend (FastAPI + SQLAlchemy + OpenAI-compatible AI Proxy).
- Works with SQLite by default or PostgreSQL via DATABASE_URL.
- Proxies AI requests to local Ollama or any OpenAI-compatible cloud API.
- API keys live ONLY in server environment variables (never exposed to frontend).
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Any, Literal

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import Column, DateTime, String, Text, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./momentum.db")
AI_BASE_URL = os.getenv("AI_BASE_URL", "http://localhost:11434/v1").rstrip("/")
AI_MODEL = os.getenv("AI_MODEL", "llama3.2")
AI_API_KEY = os.getenv("AI_API_KEY", "")
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,https://arteshman.github.io").split(",") if o.strip()]

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


class WorkspaceSnapshot(Base):
    __tablename__ = "workspace_snapshots"
    workspace_key = Column(String(128), primary_key=True, index=True)
    payload_json = Column(Text, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


Base.metadata.create_all(bind=engine)

app = FastAPI(title="Momentum 2.0 API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ParseHabitRequest(BaseModel):
    text: str = Field(min_length=2, max_length=300)


class ParsedHabitResponse(BaseModel):
    title: str
    category: str = "General"
    type: Literal["binary", "quantity", "time"] = "binary"
    frequency: Literal["daily", "weekly", "monthly", "custom"] = "daily"
    targetValue: int = 1
    unit: str = ""
    weeklyTarget: int = 5


class GoalPlanRequest(BaseModel):
    goal: str = Field(min_length=3, max_length=400)
    today: str


class GoalPlanTask(BaseModel):
    title: str
    estimatedHours: float = Field(ge=0.5, le=40)
    priority: int = Field(ge=1, le=4)
    dueDate: str


class GoalPlanResponse(BaseModel):
    goalTitle: str
    tasks: list[GoalPlanTask]


class WeeklyAnalysisRequest(BaseModel):
    habits: list[dict[str, Any]] = []
    tasksActive: list[dict[str, Any]] = []
    focusMin7: int = 0
    weeklyCapacityHours: float = 14


class WeeklyAnalysisResponse(BaseModel):
    summary: str
    recommendations: list[str]
    scheduleRisks: list[str]


async def call_llm_json(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    if not AI_API_KEY and "localhost" not in AI_BASE_URL and "127.0.0.1" not in AI_BASE_URL:
        raise HTTPException(status_code=503, detail="AI_API_KEY is not configured on the server.")
    headers = {"Content-Type": "application/json"}
    if AI_API_KEY:
        headers["Authorization"] = f"Bearer {AI_API_KEY}"
    body = {
        "model": AI_MODEL,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        res = await client.post(f"{AI_BASE_URL}/chat/completions", headers=headers, json=body)
        if res.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"LLM provider error: {res.status_code}")
        content = res.json()["choices"][0]["message"]["content"]
        return json.loads(content)


@app.get("/api/health")
def health():
    return {"status": "ok", "model": AI_MODEL, "database": DATABASE_URL.split(":")[0]}


@app.post("/api/ai/parse-habit", response_model=ParsedHabitResponse)
async def parse_habit(req: ParseHabitRequest):
    raw = await call_llm_json(
        "Extract a habit as JSON with keys: title, category, type (binary|quantity|time), frequency (daily|weekly|monthly|custom), targetValue (int), unit (str), weeklyTarget (1..7).",
        req.text,
    )
    return ParsedHabitResponse(**raw)


@app.post("/api/ai/goal-plan", response_model=GoalPlanResponse)
async def goal_plan(req: GoalPlanRequest):
    raw = await call_llm_json(
        f"Break the goal into 4-6 realistic tasks starting from {req.today}. Return JSON with keys: goalTitle, tasks (list of {{title, estimatedHours, priority (1..4), dueDate (YYYY-MM-DD)}}).",
        req.goal,
    )
    return GoalPlanResponse(**raw)


@app.post("/api/ai/analyze-weekly", response_model=WeeklyAnalysisResponse)
async def analyze_weekly(req: WeeklyAnalysisRequest):
    raw = await call_llm_json(
        "Analyze weekly productivity data. Return JSON with keys: summary (str), recommendations (list[str]), scheduleRisks (list[str]). Be concise and practical.",
        req.model_dump_json(),
    )
    return WeeklyAnalysisResponse(**raw)


@app.put("/api/state/{workspace_key}")
def save_state(workspace_key: str, payload: dict[str, Any]):
    if len(workspace_key) < 8:
        raise HTTPException(status_code=400, detail="workspace_key must be at least 8 characters")
    with SessionLocal() as db:
        row = db.get(WorkspaceSnapshot, workspace_key)
        now = datetime.now(timezone.utc)
        if row:
            row.payload_json = json.dumps(payload)
            row.updated_at = now
        else:
            db.add(WorkspaceSnapshot(workspace_key=workspace_key, payload_json=json.dumps(payload), updated_at=now))
        db.commit()
    return {"ok": True, "updatedAt": now.isoformat()}


@app.get("/api/state/{workspace_key}")
def load_state(workspace_key: str):
    with SessionLocal() as db:
        row = db.get(WorkspaceSnapshot, workspace_key)
        if not row:
            raise HTTPException(status_code=404, detail="Snapshot not found")
        return {"data": json.loads(row.payload_json), "updatedAt": row.updated_at.isoformat()}
