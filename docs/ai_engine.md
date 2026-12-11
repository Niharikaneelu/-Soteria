# Soteria — AI Remediation Engine

## Purpose

The AI Remediation Engine is Soteria's local, privacy-preserving defensive remediation prototype. Given Python source code and a structured security finding (or `remediation_requirements` item) from the Security Analysis Engine, it extracts bounded AST context, prompts a local Ollama model (`qwen3.5:2b-q8_0`), parses a minimal defensive fix suggestion, runs basic static validation, and returns a unified diff for human review.

- **Contributor**: Blessy Mol Charls
- **Branch**: `feature/ai-engine`
- **Runtime**: Local Ollama (`http://127.0.0.1:11434`), model `qwen3.5:2b-q8_0` (`num_ctx=4096`, `num_predict=1024`)

## Module Responsibilities

| Module | Responsibility |
|---|---|
| `backend/ai_engine/llm_client.py` | `OllamaClient` and `LLMClientError` for local `/api/version` health checks and `/api/generate` calls (`trust_env=False`, `think=False`). |
| `backend/ai_engine/context_extractor.py` | `ContextExtractor` and `extract_context()` using `ast` to extract enclosing functions, async functions, methods, nested functions, decorators, module-level imports, and bounded line fallbacks with target-preserving truncation. |
| `backend/ai_engine/prompt_builder.py` | `build_prompt()` formatting finding metadata, imports, and `<UNTRUSTED_CODE>` blocks with defensive preservation rules and a conservative `max_chars` limit (`6000` default). |
| `backend/ai_engine/patch_generator.py` | `generate_patch()` gating incomplete/truncated/invalid-syntax context as `insufficient_context`, calling `OllamaClient`, stripping Markdown fences, and validating JSON fields (`status`, `explanation`, `replacement_code`). |
| `backend/ai_engine/patch_validator.py` | `validate_patch()` running basic static checks (`status == "ok"`, non-empty/non-truncated code, `ast.parse(textwrap.dedent(...))`, unchanged-code rejection) and generating a snippet-level `difflib.unified_diff`. |
| `backend/ai_engine/remediation_engine.py` | `remediate()` orchestrating extraction, generation, and validation into a single JSON-serializable dictionary with `review_required: True`. |
| `backend/ai_engine/api.py` | FastAPI `APIRouter` exposing `GET /api/ai/health` and `POST /api/ai/remediate`. |

## Architecture

```mermaid
flowchart TD
    A["Python Source + Security Finding"] --> B["context_extractor.extract_context"]
    B --> C["patch_generator.generate_patch"]
    C --> D["prompt_builder.build_prompt"]
    D --> E["llm_client.OllamaClient"]
    E --> C
    C -->|status == ok| F["patch_validator.validate_patch"]
    C -->|insufficient_context or error| G["remediation_engine.remediate Result"]
    F --> G
    G --> H["FastAPI Router (/api/ai/remediate)"]
```

## Installation and Environment Setup

Requires Python 3.11 (tested with Python 3.11.9).

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-ai.txt
```

Current AI dependencies in `requirements-ai.txt`:
- `httpx==0.29.0`
- `pytest==9.2.0`
- `fastapi==0.166.0`

## Ollama and Model Setup

1. Install and start Ollama locally on `http://127.0.0.1:11434`.
2. Pull the local model used by `OllamaClient`:

```powershell
ollama pull qwen3.5:2b-q8_0
```

## Using the Remediation Engine

```python
from backend.ai_engine.remediation_engine import remediate

result = remediate(source_code, finding, filename="app.py")
```

`remediate()` returns a JSON-serializable dictionary containing `status`, `finding_id`, `filename`, `start_line`, `end_line`, `explanation`, `original_code`, `replacement_code`, `validation`, `diff`, and `review_required` (`True`).

## Running Tests

Unit tests use mocked LLM and remediation responses and do not require Ollama or network access:

```powershell
python -m pytest tests/ -v
```

## Known Limitations

- **Single-finding scope**: Processes one finding and one Python snippet at a time; no multi-file or batch remediation.
- **Approximate context budgeting**: `DEFAULT_MAX_CHARS` (`4000`) and `DEFAULT_MAX_PROMPT_CHARS` (`6000`) are heuristic character limits for the 4096-token window, not exact tokenizer counts.
- **Basic validation only**: `validation.valid == True` confirms only non-empty, changed, syntactically valid Python. It does **not** guarantee that a vulnerability is fixed or that application behavior is preserved.
- **No automatic execution or patching**: Generated code is never executed or written to disk; all suggestions require human review and independent re-verification.
- **Single-attempt generation**: Malformed LLM JSON or missing fields return `status: "error"` without automated retries.
