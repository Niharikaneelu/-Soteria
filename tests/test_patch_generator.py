"""Unit tests for Soteria's defensive patch suggestion generator."""

import json
from unittest.mock import MagicMock, patch

import pytest

from backend.ai_engine.context_extractor import extract_context
from backend.ai_engine.llm_client import LLMClientError
from backend.ai_engine.patch_generator import generate_patch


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
        "required_action": "Use parameterized queries.",
    }
    return extract_context(source, finding)


def test_generate_patch_success():
    ctx = _sample_context()
    mock_client = MagicMock()
    mock_client.generate.return_value = json.dumps({
        "status": "ok",
        "explanation": "Use a parameterized SQLite query.",
        "replacement_code": (
            "def get_user(conn, username):\n"
            "    query = 'SELECT * FROM users WHERE name = ?'\n"
            "    return conn.execute(query, (username,)).fetchall()"
        ),
    })

    result = generate_patch(ctx, client=mock_client)

    assert result["status"] == "ok"
    assert "parameterized" in result["explanation"].lower()
    assert "conn.execute(query, (username,))" in result["replacement_code"]
    mock_client.generate.assert_called_once()


def test_generate_patch_strips_markdown_code_fences():
    ctx = _sample_context()
    mock_client = MagicMock()
    mock_client.generate.return_value = (
        "```json\n"
        '{\n'
        '  "status": "ok",\n'
        '  "explanation": "Use bound SQL parameters.",\n'
        '  "replacement_code": "def get_user(conn, username):\\n    return conn.execute(\\"SELECT * FROM users WHERE name = ?\\", (username,)).fetchall()"\n'
        "}\n"
        "```"
    )

    result = generate_patch(ctx, client=mock_client)

    assert result["status"] == "ok"
    assert result["explanation"] == "Use bound SQL parameters."
    assert "SELECT * FROM users WHERE name = ?" in result["replacement_code"]


def test_generate_patch_handles_malformed_json():
    ctx = _sample_context()
    mock_client = MagicMock()
    mock_client.generate.return_value = "Here is the fix: {status: ok, broken"

    result = generate_patch(ctx, client=mock_client)

    assert result["status"] == "error"
    assert "malformed json" in result["explanation"].lower()
    assert result["replacement_code"] == ""


def test_generate_patch_handles_missing_required_fields():
    ctx = _sample_context()
    mock_client = MagicMock()
    mock_client.generate.return_value = json.dumps({
        "status": "ok",
        "explanation": "Missing replacement_code field.",
    })

    result = generate_patch(ctx, client=mock_client)

    assert result["status"] == "error"
    assert "missing required field" in result["explanation"].lower()
    assert result["replacement_code"] == ""


def test_generate_patch_handles_empty_response():
    ctx = _sample_context()
    mock_client = MagicMock()
    mock_client.generate.return_value = "   "

    result = generate_patch(ctx, client=mock_client)

    assert result["status"] == "error"
    assert "empty response" in result["explanation"].lower()
    assert result["replacement_code"] == ""


@pytest.mark.parametrize(
    "bad_updates",
    [
        {"truncated": True},
        {"syntax_valid": False},
        {"extraction_mode": "invalid_line_fallback"},
        {"relevant_code": ""},
        {"finding": {}},
    ],
)
def test_generate_patch_incomplete_context_skips_llm_call(bad_updates):
    ctx = _sample_context()
    ctx.update(bad_updates)
    mock_client = MagicMock()

    result = generate_patch(ctx, client=mock_client)

    assert result["status"] == "insufficient_context"
    assert result["replacement_code"] == ""
    mock_client.generate.assert_not_called()


def test_generate_patch_handles_model_insufficient_context():
    ctx = _sample_context()
    mock_client = MagicMock()
    mock_client.generate.return_value = json.dumps({
        "status": "insufficient_context",
        "explanation": "Database helper signature is unknown.",
        "replacement_code": "should be cleared",
    })

    result = generate_patch(ctx, client=mock_client)

    assert result["status"] == "insufficient_context"
    assert result["explanation"] == "Database helper signature is unknown."
    assert result["replacement_code"] == ""


def test_generate_patch_handles_ollama_connection_error():
    ctx = _sample_context()

    with patch(
        "backend.ai_engine.patch_generator.OllamaClient"
    ) as mock_cls:
        mock_cls.return_value.generate.side_effect = LLMClientError(
            "Cannot connect to Ollama. Ensure Ollama is running."
        )

        result = generate_patch(ctx)

    assert result["status"] == "error"
    assert "cannot connect to ollama" in result["explanation"].lower()
    assert result["replacement_code"] == ""
