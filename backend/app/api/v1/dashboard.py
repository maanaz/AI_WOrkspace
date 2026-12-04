import asyncio
from fastapi import APIRouter, Depends

from app.core.security import AuthenticatedUser, get_current_user
from app.core.supabase_client import SupabaseClient, get_supabase_client

router = APIRouter(prefix="/api/v1/dashboard", tags=["dashboard"])


@router.get("/summary")
async def get_dashboard_summary(
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Aggregate real workspace data concurrently for the Engineering Dashboard."""
    profiles, projects, tasks, conversations, activity = await asyncio.gather(
        sb.select(
            "profiles",
            columns="id,full_name,designation,daily_message_count,daily_message_limit",
            filters={"id": f"eq.{user.user_id}"},
            limit=1,
            access_token=user.access_token,
        ),
        sb.select(
            "projects",
            filters={"workspace_id": f"eq.{user.workspace_id}"},
            order="created_at.desc",
            access_token=user.access_token,
        ),
        sb.select(
            "tasks",
            filters={"workspace_id": f"eq.{user.workspace_id}"},
            order="order_index.asc",
            access_token=user.access_token,
        ),
        sb.select(
            "conversations",
            filters={"workspace_id": f"eq.{user.workspace_id}", "user_id": f"eq.{user.user_id}"},
            order="last_message_at.desc",
            limit=5,
            access_token=user.access_token,
        ),
        sb.select(
            "agent_activity",
            filters={"workspace_id": f"eq.{user.workspace_id}", "user_id": f"eq.{user.user_id}"},
            order="created_at.desc",
            limit=10,
            access_token=user.access_token,
        ),
    )

    total_tasks = len(tasks)
    done_tasks = sum(1 for t in tasks if t["status"] == "done")
    progress_pct = round((done_tasks / total_tasks) * 100) if total_tasks > 0 else 0

    return {
        "profile": profiles[0] if profiles else None,
        "current_project": projects[0] if projects else None,
        "pending_tasks": [t for t in tasks if t["status"] != "done"],
        "project_progress_percent": progress_pct,
        "recent_conversations": conversations,
        "activity_feed": activity,
    }


@router.get("/performance")
async def get_performance_report(
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Compute observable, rubric-based performance metrics concurrently."""
    projects, tasks, reviews, progress = await asyncio.gather(
        sb.select(
            "projects",
            columns="id,status",
            filters={"workspace_id": f"eq.{user.workspace_id}"},
            access_token=user.access_token,
        ),
        sb.select(
            "tasks",
            columns="id,status",
            filters={"workspace_id": f"eq.{user.workspace_id}"},
            access_token=user.access_token,
        ),
        sb.select(
            "project_reviews",
            filters={"workspace_id": f"eq.{user.workspace_id}"},
            order="created_at.desc",
            access_token=user.access_token,
        ),
        sb.select(
            "user_progress",
            columns="id,status",
            filters={"workspace_id": f"eq.{user.workspace_id}", "user_id": f"eq.{user.user_id}"},
            access_token=user.access_token,
        ),
    )

    return {
        "projects_completed": sum(1 for p in projects if p["status"] == "completed"),
        "projects_total": len(projects),
        "tasks_completed": sum(1 for t in tasks if t["status"] == "done"),
        "tasks_total": len(tasks),
        "reviews": reviews,
        "learning_completed": sum(1 for lp in progress if lp["status"] == "completed"),
        "learning_in_progress": sum(1 for lp in progress if lp["status"] == "in_progress"),
    }
