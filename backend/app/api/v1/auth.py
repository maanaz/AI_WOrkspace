import asyncio
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field

from app.core.security import AuthenticatedUser, get_current_user, invalidate_auth_cache, limiter
from app.core.supabase_client import SupabaseAPIError, SupabaseClient, get_supabase_client

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=80)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/register", status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
async def register(
    request: Request,
    payload: RegisterRequest,
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Register a new Junior AI Engineer via Supabase Auth."""
    try:
        result = await sb.auth_signup(payload.email, payload.password, payload.full_name)
    except SupabaseAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    return {
        "message": "Registration successful",
        "user": {
            "id": result.get("id") or (result.get("user") or {}).get("id"),
            "email": payload.email,
        },
        "session_available": bool(result.get("access_token")),
        "access_token": result.get("access_token"),
        "refresh_token": result.get("refresh_token"),
    }


@router.post("/login")
@limiter.limit("15/minute")
async def login(
    request: Request,
    payload: LoginRequest,
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Authenticate user with email/password and return Supabase JWT session."""
    try:
        result = await sb.auth_login(payload.email, payload.password)
    except SupabaseAPIError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=exc.message) from exc

    return {
        "access_token": result.get("access_token"),
        "refresh_token": result.get("refresh_token"),
        "token_type": result.get("token_type", "bearer"),
        "expires_in": result.get("expires_in"),
        "user": result.get("user"),
    }


@router.post("/logout")
async def logout(
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Invalidate current Supabase session."""
    invalidate_auth_cache(user.access_token)
    try:
        await sb.auth_logout(user.access_token)
    except SupabaseAPIError:
        pass
    return {"message": "Logged out"}


@router.get("/me")
async def get_me(
    user: AuthenticatedUser = Depends(get_current_user),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> dict:
    """Return authenticated user's profile, workspace, and message quota."""
    profiles, workspaces = await asyncio.gather(
        sb.select(
            "profiles",
            filters={"id": f"eq.{user.user_id}"},
            limit=1,
            access_token=user.access_token,
        ),
        sb.select(
            "workspaces",
            filters={"id": f"eq.{user.workspace_id}"},
            limit=1,
            access_token=user.access_token,
        ),
    )
    if not profiles:
        raise HTTPException(status_code=404, detail="Profile not found")

    return {
        "profile": profiles[0],
        "workspace": workspaces[0] if workspaces else None,
    }
