"""Defensive patch suggestion generator for Soteria's local AI engine."""

from __future__ import annotations

from collections.abc import Mapping
import json
import re
from typing import Any

from backend.ai_engine.llm_client import LLMClientError, OllamaClient
from backend.ai_engine.prompt_builder import (
    DEFAULT_MAX_PROMPT_CHARS,
    build_prompt,
)


_FENCED_JSON_RE = re.compile(
    r"```(?:json)?\s*(.*?)\s*```",
    re.IGNORECASE | re.DOTALL,
)


def _insufficient_context_result(explanation: str) -> dict[str, str]:
    """Build a standard insufficient_context response without generated code."""

    return {
        "status": "insufficient_context",
        "explanation": explanation,
        "replacement_code": "",
    }


def _error_result(explanation: str) -> dict[str, str]:
    """Build a standard error response without generated code."""

    return {
        "status": "error",
        "explanation": explanation,
        "replacement_code": "",
    }


def _check_context_completeness(context: Mapping[str, Any]) -> str | None:
    """Return an explanation if context is incomplete, truncated, or invalid."""

    if context.get("truncated") is True or context.get("code_truncated") is True:
        return (
            "Extracted source context was truncated and is incomplete "
            "for safe remediation."
        )

    if context.get("syntax_valid") is False:
        return (
            "Source code contains syntax errors; cannot safely generate "
            "replacement code."
        )

    if context.get("extraction_mode") == "invalid_line_fallback":
        return (
            "Finding line number is missing or invalid; context is "
            "insufficient for safe remediation."
        )

    finding = context.get("finding")
    if not isinstance(finding, Mapping) or not finding:
        return "Finding metadata is missing from the extracted context."

    relevant_code = context.get("relevant_code")
    if not isinstance(relevant_code, str) or not relevant_code.strip():
        return "Relevant source code is missing from the extracted context."

    return None


def _parse_model_json(raw_text: str) -> dict[str, Any] | None:
    """Parse a JSON object from raw text or Markdown code fences."""

    if not isinstance(raw_text, str) or not raw_text.strip():
        return None

    stripped = raw_text.strip()
    candidates: list[str] = []

    if stripped.startswith("```") and stripped.endswith("```"):
        first_newline = stripped.find("\n")
        if first_newline != -1:
            inner = stripped[first_newline + 1 : -3].strip()
            if inner:
                candidates.append(inner)

    for match in _FENCED_JSON_RE.finditer(raw_text):
        inner = match.group(1).strip()
        if inner:
            candidates.append(inner)

    candidates.append(stripped)

    for candidate in candidates:
        if not candidate:
            continue
        try:
            parsed = json.loads(candidate)
        except ValueError:
            continue
        if isinstance(parsed, dict):
            return parsed

    return None


def _validate_model_response(parsed: dict[str, Any]) -> dict[str, str]:
    """Validate required model response fields and normalize the output dict."""

    required_keys = {"status", "explanation", "replacement_code"}
    if not required_keys.issubset(parsed.keys()):
        missing = ", ".join(sorted(required_keys - set(parsed.keys())))
        return _error_result(
            f"Model response is missing required field(s): {missing}."
        )

    status = parsed.get("status")
    explanation = parsed.get("explanation")
    replacement_code = parsed.get("replacement_code")

    if not isinstance(status, str):
        return _error_result("Model response 'status' must be a string.")
    normalized_status = status.strip().lower()

    if not isinstance(explanation, str) or not explanation.strip():
        return _error_result(
            "Model response 'explanation' must be a non-empty string."
        )

    if normalized_status == "insufficient_context":
        return _insufficient_context_result(explanation.strip())

    if normalized_status != "ok":
        return _error_result(
            f"Unexpected model response status: {status!r}."
        )

    if not isinstance(replacement_code, str) or not replacement_code.strip():
        return _error_result(
            "Model response 'replacement_code' must be a non-empty string "
            "when status is 'ok'."
        )

    return {
        "status": "ok",
        "explanation": explanation.strip(),
        "replacement_code": replacement_code.rstrip(),
    }


def generate_patch(
    context: Mapping[str, Any],
    client: OllamaClient | None = None,
    max_prompt_chars: int = DEFAULT_MAX_PROMPT_CHARS,
) -> dict[str, str]:
    """Generate an unverified defensive patch suggestion from extracted context."""

    if not isinstance(context, Mapping):
        raise ValueError("context must be a mapping.")

    incomplete_reason = _check_context_completeness(context)
    if incomplete_reason is not None:
        return _insufficient_context_result(incomplete_reason)

    try:
        prompt = build_prompt(context, max_chars=max_prompt_chars)
    except ValueError as exc:
        return _error_result(f"Failed to build prompt: {exc}")

    if "Context incomplete: relevant source code was clipped" in prompt:
        return _insufficient_context_result(
            "Relevant source code exceeded prompt character limit and was "
            "clipped."
        )

    active_client = client if client is not None else OllamaClient()

    try:
        raw_response = active_client.generate(prompt)
    except LLMClientError as exc:
        return _error_result(f"Local LLM generation failed: {exc}")

    if not isinstance(raw_response, str) or not raw_response.strip():
        return _error_result("Local LLM returned an empty response.")

    parsed = _parse_model_json(raw_response)
    if parsed is None:
        return _error_result("Local LLM returned malformed JSON.")

    return _validate_model_response(parsed)
