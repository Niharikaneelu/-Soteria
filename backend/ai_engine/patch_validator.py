"""Basic static patch validator for Soteria's AI remediation prototype."""

from __future__ import annotations

import ast
from collections.abc import Mapping
import difflib
import textwrap
from typing import Any


def _result(
    *,
    valid: bool,
    message: str,
    syntax_valid: bool,
    original_code: str,
    replacement_code: str,
    diff: str = "",
) -> dict[str, Any]:
    """Build a consistent validation result dictionary."""

    return {
        "valid": valid,
        "message": message,
        "syntax_valid": syntax_valid,
        "original_code": original_code,
        "replacement_code": replacement_code,
        "diff": diff,
    }


def validate_patch(
    context: Mapping[str, Any],
    patch: Mapping[str, Any],
) -> dict[str, Any]:
    """Perform basic static validation on an unverified patch suggestion.

    Note: ``valid=True`` confirms only basic structural and syntax checks.
    It does not guarantee security or functional correctness.
    """

    if not isinstance(context, Mapping):
        raise ValueError("context must be a mapping.")
    if not isinstance(patch, Mapping):
        raise ValueError("patch must be a mapping.")

    raw_original = context.get("relevant_code")
    original_code = raw_original if isinstance(raw_original, str) else ""

    raw_replacement = patch.get("replacement_code")
    replacement_code = (
        raw_replacement if isinstance(raw_replacement, str) else ""
    )

    if not original_code.strip():
        return _result(
            valid=False,
            message="Original source code is missing from context.",
            syntax_valid=False,
            original_code=original_code,
            replacement_code=replacement_code,
        )

    status = patch.get("status")
    if status != "ok":
        return _result(
            valid=False,
            message=f"Patch generation did not succeed (status: {status!r}).",
            syntax_valid=False,
            original_code=original_code,
            replacement_code=replacement_code,
        )

    if not replacement_code.strip():
        return _result(
            valid=False,
            message="Replacement code is empty or missing.",
            syntax_valid=False,
            original_code=original_code,
            replacement_code=replacement_code,
        )

    if "# [truncated to fit prompt limit]" in replacement_code:
        return _result(
            valid=False,
            message="Replacement code appears incomplete due to truncation.",
            syntax_valid=False,
            original_code=original_code,
            replacement_code=replacement_code,
        )

    try:
        ast.parse(textwrap.dedent(replacement_code))
    except (SyntaxError, ValueError) as exc:
        detail = getattr(exc, "msg", str(exc))
        lineno = getattr(exc, "lineno", None)
        location = f" (line {lineno})" if lineno is not None else ""
        return _result(
            valid=False,
            message=f"Replacement code has invalid Python syntax: {detail}{location}.",
            syntax_valid=False,
            original_code=original_code,
            replacement_code=replacement_code,
        )

    if (
        textwrap.dedent(original_code).strip()
        == textwrap.dedent(replacement_code).strip()
    ):
        return _result(
            valid=False,
            message="Replacement code is unchanged from the original code.",
            syntax_valid=True,
            original_code=original_code,
            replacement_code=replacement_code,
        )

    filename = str(context.get("filename") or "source.py")
    diff = "\n".join(
        difflib.unified_diff(
            original_code.splitlines(),
            replacement_code.splitlines(),
            fromfile=f"a/{filename}",
            tofile=f"b/{filename}",
            lineterm="",
        )
    )

    return _result(
        valid=True,
        message=(
            "Basic validation passed. Manual security and functional "
            "review still required."
        ),
        syntax_valid=True,
        original_code=original_code,
        replacement_code=replacement_code,
        diff=diff,
    )
