"""FastAPI router for Soteria's local AI remediation prototype."""

from __future__ import annotations

import re
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from backend.ai_engine.llm_client import OllamaClient
from backend.ai_engine.remediation_engine import remediate


router = APIRouter(prefix="/api/ai", tags=["ai-engine"])


async def ai_validation_exception_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    """Return HTTP 422 validation details without echoing submitted input."""

    sanitized_errors = [
        {
            "loc": list(error.get("loc", ())),
            "msg": str(error.get("msg", "Invalid input.")),
            "type": str(error.get("type", "validation_error")),
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"detail": sanitized_errors},
    )


class RemediationRequest(BaseModel):
    """Input payload for single-finding defensive patch suggestion."""

    source_code: str = Field(..., min_length=1, max_length=200000)
    finding: dict[str, Any] = Field(..., min_length=1)
    filename: str | None = Field(default=None, min_length=4, max_length=128)

    @field_validator("source_code")
    @classmethod
    def validate_source_code(cls, value: str) -> str:
        """Reject empty or whitespace-only Python source code."""

        if not value.strip():
            raise ValueError("source_code cannot be blank.")
        return value

    @field_validator("finding")
    @classmethod
    def validate_finding(cls, value: dict[str, Any]) -> dict[str, Any]:
        """Reject empty finding objects."""

        if not value:
            raise ValueError("finding cannot be empty.")
        return value

    @field_validator("filename")
    @classmethod
    def validate_filename(cls, value: str | None) -> str | None:
        """Accept only simple Python filenames when filename is provided."""

        if value is None:
            return None
        if not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]*\.py", value):
            raise ValueError("Provide a simple Python filename.")
        return value


@router.get("/health")
def ai_health() -> dict[str, Any]:
    """Report AI API availability separately from live Ollama connectivity."""

    client = OllamaClient()
    return {
        "status": "healthy",
        "service": "ai-engine",
        "api_available": True,
        "ollama_available": client.health_check(),
        "model": client.model,
        "runtime": "ollama",
    }


@router.post("/remediate")
def remediate_finding(request: RemediationRequest) -> dict[str, Any]:
    """Generate and statically validate a defensive patch suggestion."""

    try:
        result = remediate(
            source_code=request.source_code,
            finding=request.finding,
            filename=request.filename,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="AI remediation failed.",
        ) from exc

    if isinstance(result, dict):
        result.setdefault("review_required", True)

    return result
