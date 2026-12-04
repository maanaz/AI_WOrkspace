from contextlib import asynccontextmanager
import logging
import time
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.v1 import auth, chat, dashboard, learning, projects
from app.core.config import get_settings
from app.core.security import limiter
from app.core.supabase_client import close_shared_http_client

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("ai_workspace.http")

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await close_shared_http_client()


app = FastAPI(
    title=settings.app_name,
    version="0.2.1",
    docs_url="/docs" if settings.app_env != "production" else None,
    redoc_url=None,
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

@app.middleware("http")
async def timing_middleware(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - t0) * 1000
    response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.1f}"
    logger.info("%s %s status=%d duration_ms=%.1f", request.method, request.url.path, response.status_code, elapsed_ms)
    return response


# Register CORSMiddleware last so it is the outermost middleware wrapping all responses/preflights
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(projects.router)
app.include_router(learning.router)
app.include_router(dashboard.router)


@app.get("/health", tags=["system"])
async def health_check() -> dict:
    """Lightweight health probe for Render & uptime checks."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.app_env,
        "groq_configured": bool(settings.groq_api_key),
        "supabase_configured": bool(settings.supabase_url and settings.supabase_anon_key),
    }
