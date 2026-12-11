
"""Local Ollama client for Soteria's AI engine."""

import httpx


class LLMClientError(RuntimeError):
    """Raised when local LLM communication fails."""


class OllamaClient:
    """Communicate with a locally running Ollama model."""

    def __init__(
        self,
        model: str = "qwen3.5:2b-q8_0",
        timeout: float = 120.0,
    ):
        self.model = model
        self.base_url = "http://127.0.0.1:11434"
        self.timeout = timeout

    def health_check(self) -> bool:
        """Check whether the Ollama service is available."""

        try:
            response = httpx.get(
                f"{self.base_url}/api/version",
                timeout=5.0,
                trust_env=False,
            )

            response.raise_for_status()
            return True

        except httpx.HTTPError:
            return False

    def generate(
        self,
        prompt: str,
        temperature: float = 0.1,
    ) -> str:
        """Generate a response using the local model."""

        if not isinstance(prompt, str) or not prompt.strip():
            raise ValueError("Prompt cannot be empty.")

        payload = {
            "model": self.model,
            "prompt": prompt,
            "stream": False,
            "think": False,
            "options": {
                "temperature": temperature,
                "num_ctx": 4096,
                "num_predict": 1024,
            },
        }

        try:
            response = httpx.post(
                f"{self.base_url}/api/generate",
                json=payload,
                timeout=self.timeout,
                trust_env=False,
            )

            response.raise_for_status()
            data = response.json()

        except httpx.TimeoutException as exc:
            raise LLMClientError(
                "Ollama generation timed out."
            ) from exc

        except httpx.ConnectError as exc:
            raise LLMClientError(
                "Cannot connect to Ollama. "
                "Ensure Ollama is running."
            ) from exc

        except httpx.HTTPError as exc:
            raise LLMClientError(
                "Ollama API request failed."
            ) from exc

        except ValueError as exc:
            raise LLMClientError(
                "Invalid JSON response from Ollama."
            ) from exc

        if not isinstance(data, dict):
            raise LLMClientError(
                "Unexpected Ollama response format."
            )

        if data.get("done") is not True:
            raise LLMClientError(
                "Ollama generation did not complete."
            )

        if data.get("done_reason") == "length":
            raise LLMClientError(
                "Model response exceeded the token limit."
            )

        result = data.get("response")

        if not isinstance(result, str) or not result.strip():
            raise LLMClientError(
                "Ollama returned an empty response."
            )

        return result.strip()


if __name__ == "__main__":
    client = OllamaClient()

    print("Soteria AI Engine - LLM Client")
    print("Model:", client.model)
    print("Ollama available:", client.health_check())

    try:
        result = client.generate(
            "Write a Python function that adds two numbers. "
            "Return only Python code."
        )

        print("\nGenerated response:\n")
        print(result)

    except LLMClientError as exc:
        print("Error:", exc)
        raise SystemExit(1)
