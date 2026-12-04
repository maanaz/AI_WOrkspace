import asyncio
from datetime import date
from typing import Any, Dict, List, Optional
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from app.agents.supervisor import SupervisorOrchestrator
from app.core.security import AuthenticatedUser, get_current_user
from app.core.supabase_client import SupabaseClient, get_supabase_client
from app.main import app
from app.services.llm_service import LLMService


@pytest.fixture(autouse=True)
def _reset_dependency_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


class FakeScopedSupabase(SupabaseClient):
    """In-memory RLS-simulating Supabase double for deterministic isolation & API tests."""

    def __init__(self) -> None:
        super().__init__()
        self.profiles = {
            "user-a": {
                "id": "user-a",
                "email": "alice@nexusai.dev",
                "full_name": "Alice",
                "designation": "Junior AI Engineer",
                "daily_message_count": 0,
                "daily_message_limit": 40,
                "quota_reset_date": date.today().isoformat(),
            },
            "user-b": {
                "id": "user-b",
                "email": "bob@nexusai.dev",
                "full_name": "Bob",
                "designation": "Junior AI Engineer",
                "daily_message_count": 40,
                "daily_message_limit": 40,
                "quota_reset_date": date.today().isoformat(),
            },
        }
        self.projects = [
            {
                "id": "proj-a1",
                "workspace_id": "ws-a",
                "project_code": "AI-001",
                "title": "Customer Support RAG Assistant",
                "client_requirement": "Answer support questions from internal PDFs with citations.",
                "description": "RAG pipeline",
                "difficulty": "intermediate",
                "status": "assigned",
            }
        ]
        self.tasks = [
            {
                "id": "task-a1",
                "workspace_id": "ws-a",
                "project_id": "proj-a1",
                "title": "Design RAG Chunking",
                "instructions": "Document chunk size and overlap.",
                "priority": "high",
                "status": "todo",
                "assigned_agent": "alex",
                "order_index": 1,
            }
        ]
        self.conversations: List[Dict[str, Any]] = []
        self.messages: List[Dict[str, Any]] = []
        self.activity: List[Dict[str, Any]] = []
        self.learning_resources = [
            {
                "id": "res-1",
                "title": "LangChain RAG Tutorial (Official Docs)",
                "category": "RAG",
                "difficulty": "intermediate",
                "resource_type": "documentation",
                "url": "https://python.langchain.com/docs/tutorials/rag/",
                "is_free": True,
                "has_certificate": False,
                "certificate_note": None,
                "related_project_codes": ["AI-001"],
            }
        ]

    async def select(
        self,
        table: str,
        *,
        columns: str = "*",
        filters: Optional[Dict[str, str]] = None,
        order: Optional[str] = None,
        limit: Optional[int] = None,
        access_token: Optional[str] = None,
        use_service_role: bool = False,
    ) -> List[Dict[str, Any]]:
        filters = filters or {}
        if table == "profiles":
            uid = filters.get("id", "").replace("eq.", "")
            return [self.profiles[uid]] if uid in self.profiles else []
        if table == "projects":
            ws = filters.get("workspace_id", "").replace("eq.", "")
            pid = filters.get("id", "").replace("eq.", "")
            rows = [p for p in self.projects if p["workspace_id"] == ws]
            if pid:
                rows = [p for p in rows if p["id"] == pid]
            return rows[:limit] if limit else rows
        if table == "tasks":
            ws = filters.get("workspace_id", "").replace("eq.", "")
            pid = filters.get("project_id", "").replace("eq.", "")
            rows = [t for t in self.tasks if t["workspace_id"] == ws]
            if pid:
                rows = [t for t in rows if t["project_id"] == pid]
            return rows[:limit] if limit else rows
        if table == "conversations":
            ws = filters.get("workspace_id", "").replace("eq.", "")
            uid = filters.get("user_id", "").replace("eq.", "")
            aid = filters.get("agent_id", "").replace("eq.", "")
            rows = [c for c in self.conversations if c["workspace_id"] == ws and c["user_id"] == uid]
            if aid:
                rows = [c for c in rows if c["agent_id"] == aid]
            return rows[:limit] if limit else rows
        if table == "messages":
            cid = filters.get("conversation_id", "").replace("eq.", "")
            ws = filters.get("workspace_id", "").replace("eq.", "")
            return [m for m in self.messages if m["conversation_id"] == cid and m["workspace_id"] == ws]
        if table == "learning_resources":
            return self.learning_resources
        return []

    async def insert(self, table: str, data: Any, **kwargs: Any) -> List[Dict[str, Any]]:
        items = data if isinstance(data, list) else [data]
        saved = []
        for idx, item in enumerate(items):
            row = {"id": f"{table}-{len(self.messages) + idx + 1}", "created_at": "2026-12-03T12:00:00Z", **item}
            if table == "conversations":
                self.conversations.append(row)
            elif table == "messages":
                self.messages.append(row)
            elif table == "agent_activity":
                self.activity.append(row)
            saved.append(row)
        return saved

    async def update(self, table: str, data: Dict[str, Any], *, filters: Dict[str, str], **kwargs: Any) -> List[Dict[str, Any]]:
        if table == "profiles":
            uid = filters.get("id", "").replace("eq.", "")
            if uid in self.profiles:
                self.profiles[uid].update(data)
                return [self.profiles[uid]]
        if table == "tasks":
            tid = filters.get("id", "").replace("eq.", "")
            ws = filters.get("workspace_id", "").replace("eq.", "")
            for t in self.tasks:
                if t["id"] == tid and t["workspace_id"] == ws:
                    t.update(data)
                    return [t]
        if table == "conversations":
            cid = filters.get("id", "").replace("eq.", "")
            for c in self.conversations:
                if c["id"] == cid:
                    c.update(data)
                    return [c]
        return []


def test_openapi_registers_all_routers() -> None:
    client = TestClient(app)
    resp = client.get("/openapi.json")
    assert resp.status_code == 200
    paths = resp.json()["paths"].keys()
    for expected in [
        "/health",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/me",
        "/api/v1/chat/employees",
        "/api/v1/chat/send",
        "/api/v1/projects",
        "/api/v1/projects/seed-initial",
        "/api/v1/learning/resources",
        "/api/v1/learning/recommendations",
        "/api/v1/dashboard/summary",
        "/api/v1/dashboard/performance",
    ]:
        assert expected in paths, f"Missing route in OpenAPI: {expected}"


def test_unauthenticated_requests_are_rejected() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    assert client.get("/api/v1/projects").status_code == 401
    assert client.get("/api/v1/chat/employees").status_code == 401
    assert client.post("/api/v1/chat/send", json={"agent_id": "sarah", "message": "Hi"}).status_code == 401


def test_cross_user_isolation_blocks_user_b_from_user_a_project() -> None:
    fake_sb = FakeScopedSupabase()
    user_b = AuthenticatedUser(user_id="user-b", email="bob@nexusai.dev", access_token="tok-b", workspace_id="ws-b")

    app.dependency_overrides[get_current_user] = lambda: user_b
    app.dependency_overrides[get_supabase_client] = lambda: fake_sb

    client = TestClient(app)
    # User B lists projects -> sees 0 (proj-a1 belongs to ws-a)
    assert client.get("/api/v1/projects").json()["projects"] == []
    # User B tries to read User A's project directly -> 404
    assert client.get("/api/v1/projects/proj-a1").status_code == 404
    # User B tries to update User A's task -> 404
    assert client.patch("/api/v1/projects/tasks/task-a1", json={"status": "done"}).status_code == 404

    app.dependency_overrides.clear()


def test_quota_limit_blocks_user_at_daily_cap() -> None:
    fake_sb = FakeScopedSupabase()
    user_b = AuthenticatedUser(user_id="user-b", email="bob@nexusai.dev", access_token="tok-b", workspace_id="ws-b")

    app.dependency_overrides[get_current_user] = lambda: user_b
    app.dependency_overrides[get_supabase_client] = lambda: fake_sb

    client = TestClient(app)
    resp = client.post("/api/v1/chat/send", json={"agent_id": "alex", "message": "Review my RAG design"})
    assert resp.status_code == 429
    assert "quota" in resp.json()["detail"].lower()

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_supervisor_routes_and_persists_messages() -> None:
    fake_sb = FakeScopedSupabase()
    user_a = AuthenticatedUser(user_id="user-a", email="alice@nexusai.dev", access_token="tok-a", workspace_id="ws-a")

    fake_llm = LLMService()
    fake_llm.chat_completion = AsyncMock(  # type: ignore[method-assign]
        return_value={"content": "Use recursive chunking (500 tokens, 50 overlap) and evaluate recall@5.", "model": "mock", "total_tokens": 42}
    )

    orchestrator = SupervisorOrchestrator(fake_sb, fake_llm)
    result = await asyncio.wait_for(
        orchestrator.handle_message(user_a, "alex", "How should I chunk PDFs for AI-001?"),
        timeout=10.0,
    )

    assert result["routing"]["primary_agent"] == "alex"
    assert len(result["agent_messages"]) == 1
    assert len(fake_sb.messages) == 2  # 1 user + 1 agent
    assert fake_sb.profiles["user-a"]["daily_message_count"] == 1


@pytest.mark.asyncio
async def test_maya_curated_resources_grounding() -> None:
    fake_sb = FakeScopedSupabase()
    user_a = AuthenticatedUser(user_id="user-a", email="alice@nexusai.dev", access_token="tok-a", workspace_id="ws-a")
    orchestrator = SupervisorOrchestrator(fake_sb, LLMService())

    ctx = await asyncio.wait_for(
        orchestrator._load_curated_resources_context("I need help with RAG", user_a),
        timeout=10.0,
    )
    assert "https://python.langchain.com/docs/tutorials/rag/" in ctx
    assert "[CURATED_RESOURCES]" in ctx


def test_seed_initial_project_creates_ai_001() -> None:
    fake_sb = FakeScopedSupabase()
    # Start with empty projects for user-b's workspace
    user_b = AuthenticatedUser(user_id="user-b", email="bob@nexusai.dev", access_token="tok-b", workspace_id="ws-b")
    app.dependency_overrides[get_current_user] = lambda: user_b
    app.dependency_overrides[get_supabase_client] = lambda: fake_sb

    client = TestClient(app)
    resp = client.post("/api/v1/projects/seed-initial")
    assert resp.status_code == 201
    data = resp.json()
    assert data["seeded"] is True
    assert data["project"]["project_code"] == "AI-001"
    assert len(data["tasks"]) == 5


def test_auth_cache_key_isolated_and_invalidated_on_logout() -> None:
    from app.core.security import _auth_cache, _token_cache_key, invalidate_auth_cache

    _auth_cache.clear()
    user_a = AuthenticatedUser(user_id="user-a", email="a@nexusai.dev", access_token="tok-a", workspace_id="ws-a")
    _auth_cache[_token_cache_key("tok-a")] = (user_a, 9999999999.0)

    assert _token_cache_key("tok-b") not in _auth_cache
    invalidate_auth_cache("tok-a")
    assert _token_cache_key("tok-a") not in _auth_cache


@pytest.mark.parametrize(
    "origin",
    [
        "https://ai-workspace-eyq.pages.dev",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
)
def test_cors_preflight_for_login(origin: str) -> None:
    client = TestClient(app)
    resp = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == origin
    assert resp.headers.get("access-control-allow-credentials") == "true"
    allowed_methods = resp.headers.get("access-control-allow-methods", "")
    for method in ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]:
        assert method in allowed_methods
    allowed_headers = resp.headers.get("access-control-allow-headers", "").lower()
    assert "authorization" in allowed_headers
    assert "content-type" in allowed_headers
