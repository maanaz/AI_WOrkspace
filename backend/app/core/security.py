import hashlib
import logging
import time
from dataclasses import dataclass
from typing import Dict, Optional, Tuple
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import get_settings
from app.core.supabase_client import SupabaseAPIError, SupabaseClient, get_supabase_client

logger = logging.getLogger("ai_workspace.security")

bearer_scheme = HTTPBearer(auto_error=False)
limiter = Limiter(key_func=get_remote_address)

_AUTH_CACHE_TTL_SECONDS = 60.0
_AUTH_CACHE_MAX_ENTRIES = 256
# Keyed strictly by SHA-256 hash of the bearer token; never shared across users/tokens.
_auth_cache: Dict[str, Tuple["AuthenticatedUser", float]] = {}
_jwks_clients: Dict[str, jwt.PyJWKClient] = {}


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified user identity derived strictly from Supabase JWT."""

    user_id: str
    email: str
    access_token: str
    workspace_id: str


def _token_cache_key(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def invalidate_auth_cache(token: str) -> None:
    """Evict a specific token from the short-lived verification cache (e.g., on logout)."""
    _auth_cache.pop(_token_cache_key(token), None)


def _get_jwks_client(supabase_url: str) -> jwt.PyJWKClient:
    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    client = _jwks_clients.get(jwks_url)
    if client is None:
        client = jwt.PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=3600)
        _jwks_clients[jwks_url] = client
    return client


async def _verify_token_claims(token: str, sb: SupabaseClient) -> Tuple[str, str, Optional[float]]:
    """Verify JWT locally (HS256 or JWKS ES256/RS256) with Supabase Auth API fallback.

    Returns (user_id, email, exp_timestamp).
    """
    settings = get_settings()
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", "HS256")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token",
        ) from exc

    if alg == "HS256" and settings.supabase_jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
            sub = payload.get("sub")
            if not sub:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Token missing subject claim",
                )
            exp = float(payload["exp"]) if payload.get("exp") else None
            return str(sub), str(payload.get("email", "")), exp
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication token has expired",
            ) from exc
        except jwt.PyJWTError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token",
            ) from exc

    if alg in ("ES256", "RS256") and settings.supabase_url:
        try:
            jwks_client = _get_jwks_client(settings.supabase_url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
            )
            sub = payload.get("sub")
            if sub:
                exp = float(payload["exp"]) if payload.get("exp") else None
                return str(sub), str(payload.get("email", "")), exp
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication token has expired",
            ) from exc
        except Exception as exc:
            logger.debug("JWKS local verification fell back to Auth API: %s", exc)

    # Fallback: verify with Supabase Auth server
    try:
        user_data = await sb.auth_get_user(token)
        sub = user_data.get("id")
        email = user_data.get("email", "")
        if not sub:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication session",
            )
        return str(sub), str(email), None
    except SupabaseAPIError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        ) from exc


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    sb: SupabaseClient = Depends(get_supabase_client),
) -> AuthenticatedUser:
    """FastAPI dependency that authenticates the caller via Bearer JWT and resolves their workspace."""
    t0 = time.perf_counter()
    if not credentials or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    token = credentials.credentials
    cache_key = _token_cache_key(token)
    now = time.time()
    cached = _auth_cache.get(cache_key)
    if cached and cached[1] > now:
        logger.info("auth_cache_hit duration_ms=%.2f", (time.perf_counter() - t0) * 1000)
        return cached[0]

    user_id, email, exp_ts = await _verify_token_claims(token, sb)

    try:
        memberships = await sb.select(
            "workspace_members",
            columns="workspace_id,role",
            filters={"user_id": f"eq.{user_id}"},
            limit=1,
            access_token=token,
        )
    except SupabaseAPIError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to verify workspace membership",
        ) from exc

    if not memberships:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No workspace assigned to this account",
        )

    auth_user = AuthenticatedUser(
        user_id=user_id,
        email=email,
        access_token=token,
        workspace_id=str(memberships[0]["workspace_id"]),
    )
    if len(_auth_cache) >= _AUTH_CACHE_MAX_ENTRIES:
        _auth_cache.clear()
    ttl_until = now + _AUTH_CACHE_TTL_SECONDS
    if exp_ts is not None:
        ttl_until = min(ttl_until, exp_ts)
    _auth_cache[cache_key] = (auth_user, ttl_until)
    logger.info("auth_cache_miss duration_ms=%.1f", (time.perf_counter() - t0) * 1000)
    return auth_user
