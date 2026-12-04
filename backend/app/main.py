from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import get_settings
from app.core.logging import setup_logging
from app.db import models  # noqa: F401
from app.db.seed import seed_demo_data
from app.db.session import Base, SessionLocal, engine
from app.memory.vector_store import get_vector_store

logger = setup_logging()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    logger.info("NovaOS Core AI Backend started cleanly.")
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Secure Autonomous Personal Assistant OS - Core AI Orchestration Service",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "service": "novaos-core-backend",
            "vector_store": get_vector_store().status(),
            "groq_configured": bool(settings.groq_api_key),
        }

    app.include_router(api_router, prefix="/api")
    return app


app = create_app()

