from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.core.security import AuthenticatedUser, get_current_user
from app.core.supabase_client import SupabaseClient, get_supabase_client

router = APIRouter(prefix="/api/v1/learning", tags=["learning"])


class UpdateProgressRequest(BaseModel):
    resource_id: str
    status: Literal["not_started", "in_progress", "completed"]
    progress_percent: int = Field(..., ge=0, le=100)
    notes: Optional[str] = Field(default=None, max_length=2000)


@router.get("/resources")
async def list_learning_resources(
    category: Optional[str] = Query(default=None),
    difficulty: Optional[Literal["beginner", "intermediate", "advanced"]] = Query(default=None),
    resource_type: Optional[Literal["youtube", "documentation", "course", "certification", "exercise"]] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """List curated learning resources with optional filters."""
    filters = {}
    if category:
        filters["category"] = f"eq.{category}"
    if difficulty:
        filters["difficulty"] = f"eq.{difficulty}"
    if resource_type:
        filters["resource_type"] = f"eq.{resource_type}"

    resources = await sb.select(
        "learning_resources",
        filters=filters or None,
        order="category.asc,difficulty.asc",
        access_token=user.access_token,
    )
    return {"resources": resources}


@router.get("/progress")
async def get_user_progress(
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    progress = await sb.select(
        "user_progress",
        filters={"workspace_id": f"eq.{user.workspace_id}", "user_id": f"eq.{user.user_id}"},
        access_token=user.access_token,
    )
    return {"progress": progress}


@router.put("/progress")
async def upsert_user_progress(
    payload: UpdateProgressRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    row = await sb.insert(
        "user_progress",
        {
            "workspace_id": user.workspace_id,
            "user_id": user.user_id,
            "resource_id": payload.resource_id,
            "status": payload.status,
            "progress_percent": payload.progress_percent,
            "notes": payload.notes,
        },
        access_token=user.access_token,
        upsert=True,
        on_conflict="workspace_id,user_id,resource_id",
    )
    if not row:
        raise HTTPException(status_code=400, detail="Failed to update progress")
    return {"progress": row[0]}


@router.get("/recommendations")
async def get_maya_recommendations(
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Return curated resources aligned with the user's active project (no hallucinated URLs)."""
    projects = await sb.select(
        "projects",
        columns="project_code,title,status",
        filters={"workspace_id": f"eq.{user.workspace_id}"},
        order="created_at.desc",
        limit=1,
        access_token=user.access_token,
    )
    active_code = projects[0]["project_code"] if projects else "AI-001"
    all_resources = await sb.select(
        "learning_resources",
        order="category.asc",
        access_token=user.access_token,
    )

    matched = [
        r for r in all_resources if active_code in (r.get("related_project_codes") or [])
    ]
    return {
        "active_project_code": active_code,
        "recommended_by": "maya",
        "resources": matched[:8] if matched else all_resources[:8],
    }
