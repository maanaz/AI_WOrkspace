from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.agents.personas import EMPLOYEES
from app.agents.supervisor import SupervisorOrchestrator
from app.core.config import get_settings
from app.core.security import AuthenticatedUser, get_current_user, limiter
from app.core.supabase_client import SupabaseAPIError, SupabaseClient, get_supabase_client
from app.services.llm_service import LLMService, LLMServiceError, get_llm_service

router = APIRouter(prefix="/api/v1/chat", tags=["chat"])

TargetAgent = Literal["sarah", "alex", "priya", "daniel", "emma", "maya", "supervisor"]


class SendMessageRequest(BaseModel):
    agent_id: TargetAgent
    message: str = Field(..., min_length=1, max_length=4000)


@router.get("/employees")
async def list_employees(user: AuthenticatedUser = Depends(get_current_user)) -> dict:
    """Return all six AI employees with their roles, expertise, and availability."""
    return {
        "employees": [
            {
                "id": emp.id,
                "name": emp.name,
                "role": emp.role,
                "expertise": emp.expertise,
                "accent_color": emp.accent_color,
                "availability": emp.availability,
            }
            for emp in EMPLOYEES.values()
        ]
    }


@router.get("/conversations")
async def list_conversations(
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """List persisted conversations for the authenticated user's workspace."""
    conversations = await sb.select(
        "conversations",
        filters={"workspace_id": f"eq.{user.workspace_id}", "user_id": f"eq.{user.user_id}"},
        order="last_message_at.desc",
        access_token=user.access_token,
    )
    return {"conversations": conversations}


@router.get("/conversations/{agent_id}/messages")
async def get_conversation_messages(
    agent_id: TargetAgent,
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Fetch persistent message history with a specific AI employee."""
    convs = await sb.select(
        "conversations",
        filters={
            "workspace_id": f"eq.{user.workspace_id}",
            "user_id": f"eq.{user.user_id}",
            "agent_id": f"eq.{agent_id}",
        },
        limit=1,
        access_token=user.access_token,
    )
    if not convs:
        return {"conversation_id": None, "messages": []}

    messages = await sb.select(
        "messages",
        columns="id,conversation_id,sender_type,sender_agent_id,content,token_count,created_at",
        filters={"conversation_id": f"eq.{convs[0]['id']}", "workspace_id": f"eq.{user.workspace_id}"},
        order="created_at.desc",
        limit=50,
        access_token=user.access_token,
    )
    messages.reverse()
    return {"conversation_id": convs[0]["id"], "messages": messages}


@router.delete("/conversations/{agent_id}")
async def clear_conversation(
    agent_id: TargetAgent,
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Clear conversation history with a specific AI employee."""
    convs = await sb.select(
        "conversations",
        filters={
            "workspace_id": f"eq.{user.workspace_id}",
            "user_id": f"eq.{user.user_id}",
            "agent_id": f"eq.{agent_id}",
        },
        limit=1,
        access_token=user.access_token,
    )
    if not convs:
        return {"cleared": False}

    await sb.delete(
        "conversations",
        filters={"id": f"eq.{convs[0]['id']}", "user_id": f"eq.{user.user_id}"},
        access_token=user.access_token,
    )
    return {"cleared": True}


@router.post("/send")
@limiter.limit("20/minute")
async def send_message(
    request: Request,
    payload: SendMessageRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
    llm: LLMService = Depends(get_llm_service),
) -> dict:
    """Send a message to an AI employee or the Supervisor orchestrator."""
    settings = get_settings()
    cleaned = payload.message.strip()
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Message cannot be empty")
    if len(cleaned) > settings.max_user_message_chars:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Message exceeds {settings.max_user_message_chars} character limit",
        )

    orchestrator = SupervisorOrchestrator(sb, llm)
    try:
        return await orchestrator.handle_message(user, payload.agent_id, cleaned)
    except LLMServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    except SupabaseAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
