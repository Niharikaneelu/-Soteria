"""End-to-end single-finding remediation orchestrator for Soteria's AI engine."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from backend.ai_engine.context_extractor import (
    ContextExtractionError,
    extract_context,
)
from backend.ai_engine.llm_client import OllamaClient
from backend.ai_engine.patch_generator import generate_patch
from backend.ai_engine.patch_validator import validate_patch


def _build_result(
    *,
    status: str,
    finding_id: str | None,
    filename: str,
    start_line: int | None = None,
    end_line: int | None = None,
    explanation: str = "",
    original_code: str = "",
    replacement_code: str = "",
    validation: dict[str, Any] | None = None,
    diff: str = "",
) -> dict[str, Any]:
    """Assemble a JSON-serializable remediation response requiring human review."""

    return {
        "status": status,
        "finding_id": finding_id,
        "filename": filename,
        "start_line": start_line,
        "end_line": end_line,
        "explanation": explanation,
        "original_code": original_code,
        "replacement_code": replacement_code,
        "validation": validation,
        "diff": diff,
        "review_required": True,
    }


def remediate(
    source_code: str,
    finding: Mapping[str, Any],
    filename: str | None = None,
    client: OllamaClient | None = None,
) -> dict[str, Any]:
    """Extract context, generate a defensive patch, and validate it statically.

    Never executes generated code or modifies source files. All results require
    human review before any code change is applied.
    """

    fallback_finding_id = (
        finding.get("finding_id") if isinstance(finding, Mapping) else None
    )
    fallback_filename = (
        filename
        if isinstance(filename, str) and filename.strip()
        else (
            str(finding.get("file"))
            if isinstance(finding, Mapping) and finding.get("file")
            else "<unknown>"
        )
    )

    try:
        context = extract_context(source_code, finding, filename=filename)
    except ContextExtractionError as exc:
        return _build_result(
            status="error",
            finding_id=fallback_finding_id,
            filename=fallback_filename,
            explanation=f"Context extraction failed: {exc}",
        )

    finding_id = context["finding"].get("finding_id")
    resolved_filename = context["filename"]
    start_line = context.get("start_line")
    end_line = context.get("end_line")
    original_code = context.get("relevant_code", "")

    patch = generate_patch(context, client=client)
    if patch["status"] != "ok":
        return _build_result(
            status=patch["status"],
            finding_id=finding_id,
            filename=resolved_filename,
            start_line=start_line,
            end_line=end_line,
            explanation=patch["explanation"],
            original_code=original_code,
        )

    validation = validate_patch(context, patch)
    if not validation["valid"]:
        return _build_result(
            status="validation_failed",
            finding_id=finding_id,
            filename=resolved_filename,
            start_line=start_line,
            end_line=end_line,
            explanation=(
                f"{patch['explanation']} "
                f"(Validation failed: {validation['message']})"
            ),
            original_code=validation["original_code"],
            validation=validation,
        )

    return _build_result(
        status="ok",
        finding_id=finding_id,
        filename=resolved_filename,
        start_line=start_line,
        end_line=end_line,
        explanation=patch["explanation"],
        original_code=validation["original_code"],
        replacement_code=validation["replacement_code"],
        validation=validation,
        diff=validation["diff"],
    )
