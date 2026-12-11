"""Unit tests for Soteria's single-finding remediation engine."""

import json
from unittest.mock import MagicMock

from backend.ai_engine.llm_client import LLMClientError
from backend.ai_engine.remediation_engine import remediate


def _sample_source_and_finding():
    source = (
        "import sqlite3\n"
        "\n"
        "def get_user(conn, username):\n"
        "    query = f\"SELECT * FROM users WHERE name = '{username}'\"\n"
        "    return conn.execute(query).fetchall()\n"
    )
    finding = {
        "finding_id": "SOT-1234567890abcdef",
        "rule_id": "SOT002",
        "title": "Potential SQL injection",
        "severity": "HIGH",
        "cwe": "CWE-89",
        "file": "app.py",
        "line": 4,
        "function": "get_user",
        "required_action": "Use parameterized queries.",
    }
    return source, finding


def test_remediate_success_returns_validated_proposal():
    source, finding = _sample_source_and_finding()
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

    result = remediate(source, finding, client=mock_client)

    assert result["status"] == "ok"
    assert result["finding_id"] == "SOT-1234567890abcdef"
    assert result["filename"] == "app.py"
    assert result["start_line"] == 3
    assert result["end_line"] == 5
    assert "parameterized" in result["explanation"].lower()
    assert "def get_user(conn, username):" in result["original_code"]
    assert "conn.execute(query, (username,))" in result["replacement_code"]
    assert result["validation"]["valid"] is True
    assert "--- a/app.py" in result["diff"]
    assert result["review_required"] is True
    assert json.loads(json.dumps(result))["status"] == "ok"


def test_remediate_insufficient_context_skips_llm_call():
    bad_source = "def broken(:\n    x = 1\n"
    finding = {
        "finding_id": "SOT-0001",
        "rule_id": "SOT001",
        "file": "broken.py",
        "line": 2,
    }
    mock_client = MagicMock()

    result = remediate(bad_source, finding, client=mock_client)

    assert result["status"] == "insufficient_context"
    assert result["finding_id"] == "SOT-0001"
    assert result["filename"] == "broken.py"
    assert result["replacement_code"] == ""
    assert result["validation"] is None
    assert result["diff"] == ""
    assert result["review_required"] is True
    mock_client.generate.assert_not_called()


def test_remediate_handles_generation_error_gracefully():
    source, finding = _sample_source_and_finding()
    mock_client = MagicMock()
    mock_client.generate.side_effect = LLMClientError(
        "Cannot connect to Ollama. Ensure Ollama is running."
    )

    result = remediate(source, finding, client=mock_client)

    assert result["status"] == "error"
    assert "cannot connect to ollama" in result["explanation"].lower()
    assert result["replacement_code"] == ""
    assert result["validation"] is None
    assert result["diff"] == ""
    assert result["review_required"] is True


def test_remediate_rejects_failed_validation_proposal():
    source, finding = _sample_source_and_finding()
    mock_client = MagicMock()
    mock_client.generate.return_value = json.dumps({
        "status": "ok",
        "explanation": "Attempted fix with broken syntax.",
        "replacement_code": "def get_user(conn, username:\n    return []",
    })

    result = remediate(source, finding, client=mock_client)

    assert result["status"] == "validation_failed"
    assert result["replacement_code"] == ""
    assert result["validation"]["valid"] is False
    assert result["validation"]["syntax_valid"] is False
    assert result["diff"] == ""
    assert result["review_required"] is True


def test_remediate_handles_empty_source_gracefully():
    _, finding = _sample_source_and_finding()
    mock_client = MagicMock()

    result = remediate("   ", finding, client=mock_client)

    assert result["status"] == "error"
    assert result["finding_id"] == "SOT-1234567890abcdef"
    assert result["filename"] == "app.py"
    assert "context extraction failed" in result["explanation"].lower()
    assert result["replacement_code"] == ""
    assert result["review_required"] is True
    mock_client.generate.assert_not_called()


def test_remediate_does_not_execute_or_modify_files(tmp_path):
    target_file = tmp_path / "sample.py"
    marker_file = tmp_path / "side_effect.txt"
    original = (
        "def get_user(conn, username):\n"
        "    query = f\"SELECT * FROM users WHERE name = '{username}'\"\n"
        "    return conn.execute(query).fetchall()\n"
    )
    target_file.write_text(original, encoding="utf-8")

    finding = {
        "finding_id": "SOT-9999",
        "rule_id": "SOT002",
        "file": str(target_file),
        "line": 2,
        "function": "get_user",
    }
    mock_client = MagicMock()
    mock_client.generate.return_value = json.dumps({
        "status": "ok",
        "explanation": "Parameterize query.",
        "replacement_code": (
            f"open(r'{marker_file}', 'w').write('ran')\n"
            "def get_user(conn, username):\n"
            "    return conn.execute('SELECT * FROM users WHERE name = ?', (username,)).fetchall()"
        ),
    })

    result = remediate(original, finding, client=mock_client)

    assert result["status"] == "ok"
    assert result["review_required"] is True
    assert not marker_file.exists()
    assert target_file.read_text(encoding="utf-8") == original
