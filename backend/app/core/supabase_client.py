import logging
import time
from typing import Any, Dict, List, Optional
import httpx
from app.core.config import get_settings

logger = logging.getLogger("ai_workspace.supabase")

_shared_http_client: Optional[httpx.AsyncClient] = None


def get_shared_http_client() -> httpx.AsyncClient:
    """Return a module-level pooled AsyncClient to reuse TCP/TLS connections."""
    global _shared_http_client
    if _shared_http_client is None or _shared_http_client.is_closed:
        _shared_http_client = httpx.AsyncClient(
            timeout=15.0,
            limits=httpx.Limits(max_keepalive_connections=20, max_connections=50),
        )
    return _shared_http_client


async def close_shared_http_client() -> None:
    global _shared_http_client
    if _shared_http_client is not None and not _shared_http_client.is_closed:
        await _shared_http_client.aclose()
        _shared_http_client = None


class SupabaseAPIError(Exception):
    """Raised when a Supabase Auth or PostgREST call fails."""

    def __init__(self, status_code: int, message: str, code: Optional[str] = None):
        self.status_code = status_code
        self.message = message
        self.code = code
        super().__init__(f"Supabase error ({status_code}): {message}")


class SupabaseClient:
    """Async httpx-based Supabase Auth & PostgREST client with connection pooling."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.base_url = self.settings.supabase_url.rstrip("/")

    def _headers(self, access_token: Optional[str] = None, use_service_role: bool = False) -> Dict[str, str]:
        if use_service_role:
            api_key = self.settings.supabase_service_role_key
            bearer = self.settings.supabase_service_role_key
        else:
            api_key = self.settings.supabase_anon_key
            bearer = access_token or self.settings.supabase_anon_key

        return {
            "apikey": api_key,
            "Authorization": f"Bearer {bearer}",
            "Content-Type": "application/json",
        }

    async def _request(
        self,
        method: str,
        path: str,
        *,
        access_token: Optional[str] = None,
        use_service_role: bool = False,
        params: Optional[Dict[str, str]] = None,
        json_body: Optional[Any] = None,
        extra_headers: Optional[Dict[str, str]] = None,
    ) -> Any:
        if not self.base_url:
            raise SupabaseAPIError(503, "Supabase URL is not configured")

        headers = self._headers(access_token=access_token, use_service_role=use_service_role)
        if extra_headers:
            headers.update(extra_headers)

        url = f"{self.base_url}{path}"
        client = get_shared_http_client()
        t0 = time.perf_counter()
        resp = await client.request(method, url, headers=headers, params=params, json=json_body)
        elapsed_ms = (time.perf_counter() - t0) * 1000
        logger.info("supabase_http method=%s path=%s status=%d duration_ms=%.1f", method, path, resp.status_code, elapsed_ms)

        if resp.status_code >= 400:
            try:
                err_data = resp.json()
                msg = err_data.get("message") or err_data.get("msg") or err_data.get("error_description") or resp.text
                code = err_data.get("code") or err_data.get("error")
            except Exception:
                msg = resp.text
                code = None
            raise SupabaseAPIError(resp.status_code, str(msg), code=code)

        if not resp.text:
            return None
        return resp.json()

    async def auth_signup(self, email: str, password: str, full_name: str) -> Dict[str, Any]:
        return await self._request(
            "POST",
            "/auth/v1/signup",
            json_body={
                "email": email,
                "password": password,
                "data": {"full_name": full_name},
            },
        )

    async def auth_login(self, email: str, password: str) -> Dict[str, Any]:
        return await self._request(
            "POST",
            "/auth/v1/token",
            params={"grant_type": "password"},
            json_body={"email": email, "password": password},
        )

    async def auth_logout(self, access_token: str) -> None:
        await self._request("POST", "/auth/v1/logout", access_token=access_token)

    async def auth_get_user(self, access_token: str) -> Dict[str, Any]:
        return await self._request("GET", "/auth/v1/user", access_token=access_token)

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
        params: Dict[str, str] = {"select": columns}
        if filters:
            params.update(filters)
        if order:
            params["order"] = order
        if limit is not None:
            params["limit"] = str(limit)

        result = await self._request(
            "GET",
            f"/rest/v1/{table}",
            params=params,
            access_token=access_token,
            use_service_role=use_service_role,
        )
        return result if isinstance(result, list) else []

    async def insert(
        self,
        table: str,
        data: Any,
        *,
        access_token: Optional[str] = None,
        use_service_role: bool = False,
        upsert: bool = False,
        on_conflict: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        prefer = "return=representation"
        if upsert:
            prefer = "resolution=merge-duplicates,return=representation"

        params = {"on_conflict": on_conflict} if on_conflict else None
        result = await self._request(
            "POST",
            f"/rest/v1/{table}",
            params=params,
            json_body=data,
            access_token=access_token,
            use_service_role=use_service_role,
            extra_headers={"Prefer": prefer},
        )
        return result if isinstance(result, list) else []

    async def update(
        self,
        table: str,
        data: Dict[str, Any],
        *,
        filters: Dict[str, str],
        access_token: Optional[str] = None,
        use_service_role: bool = False,
    ) -> List[Dict[str, Any]]:
        result = await self._request(
            "PATCH",
            f"/rest/v1/{table}",
            params=filters,
            json_body=data,
            access_token=access_token,
            use_service_role=use_service_role,
            extra_headers={"Prefer": "return=representation"},
        )
        return result if isinstance(result, list) else []

    async def delete(
        self,
        table: str,
        *,
        filters: Dict[str, str],
        access_token: Optional[str] = None,
        use_service_role: bool = False,
    ) -> List[Dict[str, Any]]:
        result = await self._request(
            "DELETE",
            f"/rest/v1/{table}",
            params=filters,
            access_token=access_token,
            use_service_role=use_service_role,
            extra_headers={"Prefer": "return=representation"},
        )
        return result if isinstance(result, list) else []


def get_supabase_client() -> SupabaseClient:
    return SupabaseClient()
