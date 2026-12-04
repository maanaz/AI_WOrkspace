import asyncio
from datetime import date
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from groq import APIConnectionError, APIError, APITimeoutError, AsyncGroq, RateLimitError

from app.core.config import get_settings
from app.core.supabase_client import SupabaseAPIError, SupabaseClient


class LLMServiceError(Exception):
    """Raised when Groq inference fails after retries."""

    def __init__(self, message: str, status_code: int = 502):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class LLMService:
    """Reusable server-side Groq LLM client with retries, timeouts, and quota enforcement."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def _client(self) -> AsyncGroq:
        if not self.settings.groq_api_key:
            raise LLMServiceError("GROQ_API_KEY is not configured on the server", status_code=503)
        return AsyncGroq(
            api_key=self.settings.groq_api_key,
            timeout=self.settings.groq_timeout_seconds,
        )

    async def check_and_increment_quota(
        self,
        sb: SupabaseClient,
        user_id: str,
        access_token: str,
    ) -> Dict[str, int]:
        """Enforce per-user daily message quota and increment counter atomically-safe."""
        today_str = date.today().isoformat()
        try:
            profiles = await sb.select(
                "profiles",
                columns="id,daily_message_count,daily_message_limit,quota_reset_date",
                filters={"id": f"eq.{user_id}"},
                limit=1,
                access_token=access_token,
            )
        except SupabaseAPIError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to verify user message quota",
            ) from exc

        if not profiles:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User profile not found")

        profile = profiles[0]
        limit_val = int(profile.get("daily_message_limit") or self.settings.user_daily_message_quota)
        reset_date = str(profile.get("quota_reset_date") or today_str)
        current_count = int(profile.get("daily_message_count") or 0)

        if reset_date < today_str:
            current_count = 0

        if current_count >= limit_val:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Daily message quota ({limit_val}) reached. Resets tomorrow UTC.",
            )

        new_count = current_count + 1
        await sb.update(
            "profiles",
            {"daily_message_count": new_count, "quota_reset_date": today_str},
            filters={"id": f"eq.{user_id}"},
            access_token=access_token,
        )
        return {"used": new_count, "limit": limit_val, "remaining": max(0, limit_val - new_count)}

    async def chat_completion(
        self,
        messages: List[Dict[str, str]],
        *,
        use_router_model: bool = False,
        max_tokens: Optional[int] = None,
        temperature: float = 0.4,
        json_mode: bool = False,
        max_retries: int = 2,
    ) -> Dict[str, Any]:
        """Execute a Groq chat completion with exponential backoff on rate limits/transient errors."""
        model = self.settings.groq_router_model if use_router_model else self.settings.groq_primary_model
        token_cap = max_tokens or (
            self.settings.groq_router_max_tokens if use_router_model else self.settings.groq_max_tokens
        )

        client = self._client()
        kwargs: Dict[str, Any] = {
            "model": model,
            "messages": messages,
            "max_tokens": token_cap,
            "temperature": temperature,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}

        last_error: Optional[Exception] = None
        for attempt in range(max_retries + 1):
            try:
                response = await client.chat.completions.create(**kwargs)
                content = (response.choices[0].message.content or "").strip()
                usage = getattr(response, "usage", None)
                total_tokens = int(getattr(usage, "total_tokens", 0) or 0)
                return {
                    "content": content,
                    "model": model,
                    "total_tokens": total_tokens,
                }
            except RateLimitError as exc:
                last_error = exc
                if attempt < max_retries:
                    await asyncio.sleep(1.5 * (2**attempt))
                    continue
                raise LLMServiceError(
                    "AI colleague is temporarily rate-limited by the LLM provider. Please retry in a few seconds.",
                    status_code=429,
                ) from exc
            except APITimeoutError as exc:
                last_error = exc
                if attempt < max_retries:
                    await asyncio.sleep(1.0)
                    continue
                raise LLMServiceError("LLM request timed out. Please try again.", status_code=504) from exc
            except (APIConnectionError, APIError) as exc:
                last_error = exc
                if attempt < max_retries:
                    await asyncio.sleep(1.0 * (attempt + 1))
                    continue
                raise LLMServiceError(f"LLM provider error: {getattr(exc, 'message', str(exc))}", status_code=502) from exc

        raise LLMServiceError(f"LLM request failed: {last_error}", status_code=502)


def get_llm_service() -> LLMService:
    return LLMService()
