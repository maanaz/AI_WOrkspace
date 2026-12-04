import json
from typing import Any, Dict, List, Optional
from app.agents.personas import EMPLOYEES, get_employee
from app.agents.schemas import AgentId, SupervisorRouteDecision
from app.core.security import AuthenticatedUser
from app.core.supabase_client import SupabaseAPIError, SupabaseClient
from app.services.llm_service import LLMService


class SupervisorOrchestrator:
    """Controlled multi-agent supervisor following Section 3 orchestration rules."""

    def __init__(self, sb: SupabaseClient, llm: LLMService) -> None:
        self.sb = sb
        self.llm = llm

    async def _get_or_create_conversation(
        self,
        user: AuthenticatedUser,
        agent_id: str,
        project_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        existing = await self.sb.select(
            "conversations",
            filters={
                "workspace_id": f"eq.{user.workspace_id}",
                "user_id": f"eq.{user.user_id}",
                "agent_id": f"eq.{agent_id}",
            },
            limit=1,
            access_token=user.access_token,
        )
        if existing:
            return existing[0]

        title = (
            "Company Supervisor"
            if agent_id == "supervisor"
            else f"{EMPLOYEES[agent_id].name} — {EMPLOYEES[agent_id].role}"
        )
        created = await self.sb.insert(
            "conversations",
            {
                "workspace_id": user.workspace_id,
                "user_id": user.user_id,
                "agent_id": agent_id,
                "project_id": project_id,
                "title": title,
            },
            access_token=user.access_token,
        )
        return created[0]

    async def _load_project_context(self, user: AuthenticatedUser) -> str:
        projects = await self.sb.select(
            "projects",
            columns="id,project_code,title,status,difficulty,client_requirement",
            filters={"workspace_id": f"eq.{user.workspace_id}"},
            order="created_at.desc",
            limit=2,
            access_token=user.access_token,
        )
        if not projects:
            return "Active Project: None assigned yet."

        proj = projects[0]
        tasks = await self.sb.select(
            "tasks",
            columns="title,status,priority,assigned_agent",
            filters={"project_id": f"eq.{proj['id']}", "workspace_id": f"eq.{user.workspace_id}"},
            order="order_index.asc",
            limit=8,
            access_token=user.access_token,
        )
        task_lines = "\n".join(
            f"- [{t['status']}] ({t['priority']}, reviewer: {t['assigned_agent']}) {t['title']}"
            for t in tasks
        ) or "- No tasks created yet."

        return (
            f"Active Project: {proj['project_code']} — {proj['title']} (status: {proj['status']}, difficulty: {proj['difficulty']})\n"
            f"Client Requirement: {proj['client_requirement']}\n"
            f"Tasks:\n{task_lines}"
        )

    async def _load_curated_resources_context(self, query_text: str, user: AuthenticatedUser) -> str:
        """Deterministic DB lookup for Maya so she NEVER invents URLs or certifications."""
        try:
            resources = await self.sb.select(
                "learning_resources",
                columns="title,category,difficulty,resource_type,url,is_free,has_certificate,certificate_note",
                limit=15,
                access_token=user.access_token,
            )
        except SupabaseAPIError:
            resources = []

        if not resources:
            return "[CURATED_RESOURCES]\nNo resources seeded in database yet. Do NOT invent any URLs."

        q_lower = query_text.lower()
        scored = []
        for r in resources:
            score = 0
            if r["category"].lower() in q_lower:
                score += 3
            if any(word in r["title"].lower() for word in q_lower.split() if len(word) > 3):
                score += 2
            scored.append((score, r))
        scored.sort(key=lambda x: x[0], reverse=True)
        top = [item[1] for item in scored[:6]]

        lines = ["[CURATED_RESOURCES] (Only cite URLs from this verified list):"]
        for r in top:
            cert = f" | Certificate: {r['certificate_note'] or 'Yes'}" if r["has_certificate"] else ""
            lines.append(
                f"- {r['title']} [{r['category']} | {r['resource_type']} | {r['difficulty']} | Free={r['is_free']}{cert}] -> {r['url']}"
            )
        return "\n".join(lines)

    async def _load_recent_history(self, conversation_id: str, user: AuthenticatedUser) -> List[Dict[str, str]]:
        rows = await self.sb.select(
            "messages",
            columns="sender_type,sender_agent_id,content",
            filters={"conversation_id": f"eq.{conversation_id}", "workspace_id": f"eq.{user.workspace_id}"},
            order="created_at.desc",
            limit=10,
            access_token=user.access_token,
        )
        rows.reverse()
        history: List[Dict[str, str]] = []
        for row in rows:
            role = "user" if row["sender_type"] == "user" else "assistant"
            prefix = f"[{row['sender_agent_id'].upper()}] " if row["sender_type"] == "agent" and row.get("sender_agent_id") else ""
            history.append({"role": role, "content": f"{prefix}{row['content']}"})
        return history

    async def route_intent(self, user_message: str, target_agent_id: str) -> SupervisorRouteDecision:
        """Route via lightweight router model when target is 'supervisor', or direct + selective handoff."""
        if target_agent_id in EMPLOYEES:
            # Direct 1-on-1 message: check cheaply if a single collaborator handoff is genuinely warranted
            lower = user_message.lower()
            collaborators: List[AgentId] = []
            if target_agent_id == "sarah" and any(k in lower for k in ("create a", "new project", "plan", "architecture", "kickoff")):
                collaborators = ["alex"]
            elif target_agent_id == "alex" and any(k in lower for k in ("test", "edge case", "qa")):
                collaborators = ["emma"]
            return SupervisorRouteDecision(
                primary_agent=target_agent_id,  # type: ignore[arg-type]
                collaborators=collaborators,
                intent="direct_employee_consultation",
                reason=f"User messaged {EMPLOYEES[target_agent_id].name} directly.",
            )

        router_prompt = (
            "You are the NexusAI Labs Engineering Supervisor. Route the Junior AI Engineer's message to the best single "
            "primary_agent from: sarah (PM/tasks/deadlines), alex (GenAI/RAG/LLM architecture), priya (ML/data/metrics), "
            "daniel (FastAPI/PostgreSQL/backend/auth), emma (QA/testing/pytest/evals), maya (learning/courses/interview prep). "
            "Add at most 1 collaborator ONLY if the request genuinely spans two roles. "
            "Return strict JSON: {\"primary_agent\": \"...\", \"collaborators\": [], \"intent\": \"...\", \"reason\": \"...\"}."
        )
        result = await self.llm.chat_completion(
            [
                {"role": "system", "content": router_prompt},
                {"role": "user", "content": user_message},
            ],
            use_router_model=True,
            temperature=0.1,
            json_mode=True,
        )
        try:
            parsed = json.loads(result["content"])
            decision = SupervisorRouteDecision.model_validate(parsed)
            decision.collaborators = [c for c in decision.collaborators if c != decision.primary_agent][:1]
            return decision
        except Exception:
            return SupervisorRouteDecision(
                primary_agent="sarah",
                collaborators=[],
                intent="general_triage",
                reason="Fallback to Project Manager Sarah for triage.",
            )

    async def handle_message(
        self,
        user: AuthenticatedUser,
        target_agent_id: str,
        user_message: str,
    ) -> Dict[str, Any]:
        """Full supervisor pipeline: quota -> context -> route -> agent(s) -> persist -> return."""
        quota = await self.llm.check_and_increment_quota(self.sb, user.user_id, user.access_token)
        conversation = await self._get_or_create_conversation(user, target_agent_id)
        history = await self._load_recent_history(conversation["id"], user)
        project_ctx = await self._load_project_context(user)

        # Persist user message first
        saved_user_msg = await self.sb.insert(
            "messages",
            {
                "conversation_id": conversation["id"],
                "workspace_id": user.workspace_id,
                "user_id": user.user_id,
                "sender_type": "user",
                "sender_agent_id": None,
                "content": user_message,
            },
            access_token=user.access_token,
        )

        decision = await self.route_intent(user_message, target_agent_id)
        primary = get_employee(decision.primary_agent)

        extra_ctx = ""
        if primary.id == "maya" or "maya" in decision.collaborators:
            extra_ctx = "\n\n" + await self._load_curated_resources_context(user_message + " " + project_ctx, user)

        system_msg = (
            f"{primary.system_prompt}\n\n"
            f"COMPANY & PROJECT CONTEXT:\n{project_ctx}{extra_ctx}"
        )
        llm_messages = [{"role": "system", "content": system_msg}] + history + [{"role": "user", "content": user_message}]
        primary_res = await self.llm.chat_completion(llm_messages, temperature=0.45)

        agent_responses: List[Dict[str, Any]] = []
        saved_primary = await self.sb.insert(
            "messages",
            {
                "conversation_id": conversation["id"],
                "workspace_id": user.workspace_id,
                "user_id": user.user_id,
                "sender_type": "agent",
                "sender_agent_id": primary.id,
                "content": primary_res["content"],
                "token_count": primary_res["total_tokens"],
                "metadata": {"model": primary_res["model"], "intent": decision.intent},
            },
            access_token=user.access_token,
        )
        agent_responses.append(saved_primary[0])

        await self.sb.insert(
            "agent_activity",
            {
                "workspace_id": user.workspace_id,
                "user_id": user.user_id,
                "actor_agent": "supervisor" if target_agent_id == "supervisor" else primary.id,
                "target_agent": primary.id,
                "activity_type": "message_routed",
                "summary": f"{primary.name} responded ({decision.intent})",
                "payload": {"reason": decision.reason},
            },
            access_token=user.access_token,
        )

        # Controlled collaborator handoff (max 1 collaborator per turn)
        for collab_id in decision.collaborators[:1]:
            collab = get_employee(collab_id)
            collab_system = (
                f"{collab.system_prompt}\n\n"
                f"COMPANY & PROJECT CONTEXT:\n{project_ctx}{extra_ctx}\n\n"
                f"HANDOFF INSTRUCTION: {primary.name} ({primary.role}) just responded to the Junior AI Engineer. "
                f"Provide a concise, critical peer perspective from your role ({collab.role}). "
                f"Challenge any weak assumptions or add missing technical/QA requirements."
            )
            collab_res = await self.llm.chat_completion(
                [
                    {"role": "system", "content": collab_system},
                    {"role": "user", "content": f"User asked: {user_message}\n\n{primary.name} replied:\n{primary_res['content']}"},
                ],
                use_router_model=True,
                max_tokens=512,
                temperature=0.4,
            )
            saved_collab = await self.sb.insert(
                "messages",
                {
                    "conversation_id": conversation["id"],
                    "workspace_id": user.workspace_id,
                    "user_id": user.user_id,
                    "sender_type": "agent",
                    "sender_agent_id": collab.id,
                    "content": collab_res["content"],
                    "token_count": collab_res["total_tokens"],
                    "metadata": {"model": collab_res["model"], "handoff_from": primary.id},
                },
                access_token=user.access_token,
            )
            agent_responses.append(saved_collab[0])
            await self.sb.insert(
                "agent_activity",
                {
                    "workspace_id": user.workspace_id,
                    "user_id": user.user_id,
                    "actor_agent": primary.id,
                    "target_agent": collab.id,
                    "activity_type": "agent_handoff",
                    "summary": f"{primary.name} handed off to {collab.name} for peer review",
                    "payload": {"intent": decision.intent},
                },
                access_token=user.access_token,
            )

        await self.sb.update(
            "conversations",
            {"last_message_at": saved_primary[0]["created_at"]},
            filters={"id": f"eq.{conversation['id']}"},
            access_token=user.access_token,
        )

        return {
            "conversation_id": conversation["id"],
            "routing": decision.model_dump(),
            "user_message": saved_user_msg[0],
            "agent_messages": agent_responses,
            "quota": quota,
        }
