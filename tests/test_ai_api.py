"""Unit tests for Soteria's AI engine FastAPI router."""

from unittest.mock import patch

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.testclient import TestClient

from backend.ai_engine.api import ai_validation_exception_handler, router


def _create_test_client() -> TestClient:
    app = FastAPI()
    app.include_router(router)
    app.add_exception_handler(
        RequestValidationError,
        ai_validation_exception_handler,
    )
    return TestClient(app)


def test_ai_health_when_ollama_is_reachable():
    client = _create_test_client()

    with patch("backend.ai_engine.api.OllamaClient") as mock_cls:
        mock_cls.return_value.health_check.return_value = True
        mock_cls.return_value.model = "qwen3.5:2b-q8_0"

        response = client.get("/api/ai/health")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["api_available"] is True
    assert data["ollama_available"] is True
    assert data["model"] == "qwen3.5:2b-q8_0"
    assert data["runtime"] == "ollama"


def test_ai_health_when_ollama_is_unavailable():
    client = _create_test_client()

    with patch("backend.ai_engine.api.OllamaClient") as mock_cls:
        mock_cls.return_value.health_check.return_value = False
        mock_cls.return_value.model = "qwen3.5:2b-q8_0"

        response = client.get("/api/ai/health")

    assert response.status_code == 200
    data = response.json()
    assert data["api_available"] is True
    assert data["ollama_available"] is False


def test_remediate_endpoint_success():
    client = _create_test_client()
    mock_result = {
        "status": "ok",
        "finding_id": "SOT-1234",
        "filename": "app.py",
        "start_line": 1,
        "end_line": 3,
        "explanation": "Use parameterized SQL queries.",
        "original_code": "def f(): pass",
        "replacement_code": "def f(): return None",
        "validation": {"valid": True, "syntax_valid": True},
        "diff": "--- a/app.py\n+++ b/app.py",
        "review_required": True,
    }

    with patch(
        "backend.ai_engine.api.remediate",
        return_value=mock_result,
    ) as mock_remediate:
        response = client.post(
            "/api/ai/remediate",
            json={
                "source_code": "def f():\n    pass\n",
                "finding": {"finding_id": "SOT-1234", "line": 2},
                "filename": "app.py",
            },
        )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["review_required"] is True
    assert data["finding_id"] == "SOT-1234"
    mock_remediate.assert_called_once_with(
        source_code="def f():\n    pass\n",
        finding={"finding_id": "SOT-1234", "line": 2},
        filename="app.py",
    )


def test_remediate_endpoint_rejects_empty_or_invalid_inputs():
    client = _create_test_client()

    blank_code = client.post(
        "/api/ai/remediate",
        json={"source_code": "   ", "finding": {"line": 1}},
    )
    assert blank_code.status_code == 422

    empty_finding = client.post(
        "/api/ai/remediate",
        json={"source_code": "x = 1", "finding": {}},
    )
    assert empty_finding.status_code == 422

    bad_filename = client.post(
        "/api/ai/remediate",
        json={
            "source_code": "x = 1",
            "finding": {"line": 1},
            "filename": "../secrets.py",
        },
    )
    assert bad_filename.status_code == 422


def test_remediate_endpoint_returns_structured_remediation_error():
    client = _create_test_client()
    mock_error_result = {
        "status": "error",
        "finding_id": "SOT-0001",
        "filename": "<unknown>",
        "start_line": 1,
        "end_line": 1,
        "explanation": "Local LLM generation failed: Cannot connect to Ollama.",
        "original_code": "x = 1",
        "replacement_code": "",
        "validation": None,
        "diff": "",
        "review_required": True,
    }

    with patch(
        "backend.ai_engine.api.remediate",
        return_value=mock_error_result,
    ):
        response = client.post(
            "/api/ai/remediate",
            json={"source_code": "x = 1", "finding": {"finding_id": "SOT-0001", "line": 1}},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "error"
    assert data["review_required"] is True
    assert data["replacement_code"] == ""


def test_remediate_endpoint_handles_unexpected_exception_without_leaking_source():
    client = _create_test_client()

    with patch(
        "backend.ai_engine.api.remediate",
        side_effect=RuntimeError("unexpected internal crash"),
    ):
        response = client.post(
            "/api/ai/remediate",
            json={
                "source_code": "SECRET = 'do-not-leak'",
                "finding": {"line": 1},
            },
        )

    assert response.status_code == 500
    assert response.json()["detail"] == "AI remediation failed."
    assert "do-not-leak" not in response.text


def test_remediate_endpoint_does_not_expose_oversized_or_invalid_source_code():
    client = _create_test_client()

    secret_marker = "TOP_SECRET_MARKER_DO_NOT_ECHO"
    oversized_source = secret_marker + ("a" * 200050)
    oversized_resp = client.post(
        "/api/ai/remediate",
        json={"source_code": oversized_source, "finding": {"line": 1}},
    )

    assert oversized_resp.status_code == 422
    assert secret_marker not in oversized_resp.text
    for item in oversized_resp.json()["detail"]:
        assert "input" not in item

    invalid_type_resp = client.post(
        "/api/ai/remediate",
        json={"source_code": 987654321, "finding": {"line": 1}},
    )

    assert invalid_type_resp.status_code == 422
    assert "987654321" not in invalid_type_resp.text
    for item in invalid_type_resp.json()["detail"]:
        assert "input" not in item
