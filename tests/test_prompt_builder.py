"""Unit tests for Soteria's defensive remediation prompt builder."""

import pytest

from backend.ai_engine.context_extractor import extract_context
from backend.ai_engine.prompt_builder import (
    DEFAULT_MAX_PROMPT_CHARS,
    build_prompt,
)


def _sample_context():
    source = (
        "import sqlite3\n"
        "\n"
        "def get_user(conn, username):\n"
        "    query = f\"SELECT * FROM users WHERE name = '{username}'\"\n"
        "    return conn.execute(query).fetchall()\n"
    )
    finding = {
        "rule_id": "SOT002",
        "title": "Potential SQL injection",
        "severity": "HIGH",
        "cwe": "CWE-89",
        "file": "app.py",
        "line": 4,
        "function": "get_user",
        "required_action": "Use parameterized queries instead of f-strings.",
    }
    return extract_context(source, finding)


def test_build_prompt_includes_finding_code_and_imports():
    ctx = _sample_context()

    prompt = build_prompt(ctx)

    assert "Potential SQL injection" in prompt
    assert "HIGH" in prompt
    assert "Use parameterized queries instead of f-strings." in prompt
    assert "import sqlite3" in prompt
    assert "def get_user(conn, username):" in prompt
    assert len(prompt) <= DEFAULT_MAX_PROMPT_CHARS


def test_build_prompt_includes_safety_and_preservation_instructions():
    ctx = _sample_context()

    prompt = build_prompt(ctx)

    assert "untrusted data" in prompt.lower()
    assert "preserve existing functionality" in prompt.lower()
    assert "minimal defensive fix" in prompt.lower()
    assert "<UNTRUSTED_CODE>" in prompt
    assert "</UNTRUSTED_CODE>" in prompt


def test_build_prompt_requests_expected_json_response_schema():
    ctx = _sample_context()

    prompt = build_prompt(ctx)

    assert '"status"' in prompt
    assert '"explanation"' in prompt
    assert '"replacement_code"' in prompt
    assert "insufficient_context" in prompt


def test_build_prompt_handles_missing_imports_and_recommendation_fallback():
    ctx = {
        "filename": "gap.py",
        "finding": {
            "title": "Missing authentication",
            "recommendation": "Require user login before handling requests.",
            "required_mechanism": "Authentication",
        },
        "relevant_code": "def admin():\n    return 'ok'",
        "imports": [],
        "start_line": 1,
        "end_line": 2,
    }

    prompt = build_prompt(ctx)

    assert "Missing authentication" in prompt
    assert "UNSPECIFIED" in prompt
    assert "Require user login before handling requests." in prompt
    assert "Authentication" in prompt
    assert "# None" in prompt


def test_build_prompt_enforces_configurable_max_chars():
    long_body = "\n".join(f"    x_{i} = {i}" for i in range(150))
    ctx = {
        "filename": "big.py",
        "finding": {
            "title": "Hardcoded secret",
            "severity": "HIGH",
            "required_action": "Load secret from environment.",
        },
        "relevant_code": f"def big():\n{long_body}",
        "imports": ["import os", "import sys", "import json"],
        "start_line": 1,
        "end_line": 151,
    }

    prompt = build_prompt(ctx, max_chars=1400)

    assert len(prompt) <= 1400
    assert "[truncated to fit prompt limit]" in prompt
    assert '"replacement_code"' in prompt
    assert "untrusted data" in prompt.lower()


@pytest.mark.parametrize(
    "bad_context,max_chars",
    [
        (None, DEFAULT_MAX_PROMPT_CHARS),
        ({}, DEFAULT_MAX_PROMPT_CHARS),
        ({"relevant_code": "x = 1"}, DEFAULT_MAX_PROMPT_CHARS),
        ({"finding": {"title": "Test"}, "relevant_code": "   "}, DEFAULT_MAX_PROMPT_CHARS),
        ({"finding": {"title": "Test"}, "relevant_code": "x = 1"}, 0),
        ({"finding": {"title": "Test"}, "relevant_code": "x = 1"}, -10),
        ({"finding": {"title": "Test"}, "relevant_code": "x = 1"}, True),
        ({"finding": {"title": "Test"}, "relevant_code": "x = 1"}, 100),
    ],
)
def test_build_prompt_rejects_invalid_inputs(bad_context, max_chars):
    with pytest.raises(ValueError):
        build_prompt(bad_context, max_chars=max_chars)  # type: ignore[arg-type]


def test_build_prompt_surfaces_truncated_and_invalid_syntax_flags():
    ctx = {
        "filename": "broken.py",
        "finding": {"title": "Syntax issue", "severity": "MEDIUM"},
        "relevant_code": "def broken(:\n    pass",
        "imports": [],
        "start_line": 1,
        "end_line": 2,
        "truncated": True,
        "syntax_valid": False,
    }

    prompt = build_prompt(ctx)

    assert "Context truncated: yes" in prompt
    assert "Syntax valid: no" in prompt


def test_build_prompt_marks_clipped_code_as_incomplete_and_within_limit():
    long_body = "\n".join(f"    line_{i} = 'value_{i}'" for i in range(120))
    ctx = {
        "filename": "clipped.py",
        "finding": {
            "title": "Potential SQL injection",
            "severity": "HIGH",
            "required_action": "Use parameterized queries.",
        },
        "relevant_code": f"def handle_request():\n{long_body}",
        "imports": ["import sqlite3"],
        "start_line": 1,
        "end_line": 121,
    }

    prompt = build_prompt(ctx, max_chars=1500)

    assert len(prompt) <= 1500
    assert "context incomplete" in prompt.lower()
    assert 'return status "insufficient_context" instead of generating replacement_code' in prompt.lower()
