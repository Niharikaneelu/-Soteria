
"""Unit tests for Soteria's local LLM client."""

from unittest.mock import patch

import httpx
import pytest

from backend.ai_engine.llm_client import (
    OllamaClient,
    LLMClientError,
)


@pytest.fixture
def client():
    return OllamaClient()


def mock_response(data, status=200):
    return httpx.Response(
        status_code=status,
        json=data,
        request=httpx.Request(
            "POST",
            "http://127.0.0.1:11434/api/generate",
        ),
    )


def test_default_model(client):
    assert client.model == "qwen3.5:2b-q8_0"


def test_custom_model():
    client = OllamaClient(model="test-model")
    assert client.model == "test-model"


def test_health_check_success(client):
    with patch("httpx.get") as mock_get:
        mock_get.return_value = mock_response(
            {"version": "0.40.22"}
        )

        assert client.health_check() is True


def test_health_check_failure(client):
    with patch("httpx.get") as mock_get:
        mock_get.side_effect = httpx.ConnectError(
            "Connection refused"
        )

        assert client.health_check() is False


def test_successful_generation(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = mock_response({
            "done": True,
            "done_reason": "stop",
            "response": "def add(a, b): return a + b",
        })

        result = client.generate("Write an add function")

        assert result == "def add(a, b): return a + b"


def test_empty_prompt(client):
    with pytest.raises(ValueError):
        client.generate("")


def test_whitespace_prompt(client):
    with pytest.raises(ValueError):
        client.generate("   ")


def test_connection_error(client):
    with patch("httpx.post") as mock_post:
        mock_post.side_effect = httpx.ConnectError(
            "Connection refused"
        )

        with pytest.raises(
            LLMClientError,
            match="Cannot connect",
        ):
            client.generate("Test prompt")


def test_timeout_error(client):
    with patch("httpx.post") as mock_post:
        mock_post.side_effect = httpx.ReadTimeout(
            "Request timed out"
        )

        with pytest.raises(
            LLMClientError,
            match="timed out",
        ):
            client.generate("Test prompt")


def test_http_error(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = mock_response(
            {"error": "Server error"},
            status=500,
        )

        with pytest.raises(
            LLMClientError,
            match="API request failed",
        ):
            client.generate("Test prompt")


def test_invalid_json(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = httpx.Response(
            200,
            text="Invalid JSON",
            request=httpx.Request(
                "POST",
                client.base_url,
            ),
        )

        with pytest.raises(
            LLMClientError,
            match="Invalid JSON",
        ):
            client.generate("Test prompt")


def test_empty_response(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = mock_response({
            "done": True,
            "response": "",
        })

        with pytest.raises(
            LLMClientError,
            match="empty response",
        ):
            client.generate("Test prompt")


def test_incomplete_generation(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = mock_response({
            "done": False,
            "response": "Partial response",
        })

        with pytest.raises(
            LLMClientError,
            match="did not complete",
        ):
            client.generate("Test prompt")


def test_token_limit(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = mock_response({
            "done": True,
            "done_reason": "length",
            "response": "Partial code",
        })

        with pytest.raises(
            LLMClientError,
            match="token limit",
        ):
            client.generate("Test prompt")


def test_invalid_response_format(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = mock_response(
            ["unexpected", "response"]
        )

        with pytest.raises(
            LLMClientError,
            match="Unexpected Ollama response",
        ):
            client.generate("Test prompt")


def test_request_payload(client):
    with patch("httpx.post") as mock_post:
        mock_post.return_value = mock_response({
            "done": True,
            "response": "Generated code",
        })

        client.generate("Test prompt", temperature=0.2)

        payload = mock_post.call_args.kwargs["json"]

        assert payload["model"] == client.model
        assert payload["prompt"] == "Test prompt"
        assert payload["stream"] is False
        assert payload["think"] is False
        assert payload["options"]["temperature"] == 0.2
        assert payload["options"]["num_ctx"] == 4096
        assert payload["options"]["num_predict"] == 1024

        assert mock_post.call_args.kwargs["trust_env"] is False
