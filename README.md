# Soteria

Soteria is a local, graph-aware security analysis and AI-assisted defensive remediation prototype for Python applications, built for the NariYukti national hackathon.

## Overview

Soteria combines static AST and graph analysis with local LLM inference so developers can inspect vulnerabilities, identify missing application-specific security controls, and review AI-suggested defensive patches without sending source code to external services.

### Core Components

- **Security Analysis & Graph Engine** (`backend/security_engine/`): Parses Python source with `ast`, builds a `NetworkX` application graph, runs custom rules (`SOT001`–`SOT003`) alongside Bandit, detects missing security mechanisms (`GAP001`–`GAP005`) using `backend/knowledge_base/security_rules.json`, and prioritizes findings with heuristic risk scores (`P1`–`P4`).
- **AI Remediation Engine** (`backend/ai_engine/`): Extracts bounded AST context for a selected finding, constructs untrusted-code-delimited prompts, queries a local Ollama model (`qwen3.5:2b-q8_0`), validates proposed Python replacements statically (`ast.parse` + `difflib`), and flags every suggestion for mandatory human review (`review_required: true`).
- **Shared FastAPI Backend** (`backend/security_api.py`): Exposes both security analysis and AI remediation endpoints under one local API with sanitized `422` validation errors.
- **Developer Dashboard** (`frontend/`): React + TypeScript + Vite interface featuring a CodeMirror Python editor, findings inspector, interactive security graph view, and diff review pane.

## Architecture

```mermaid
flowchart LR
    UI["Frontend Dashboard (React + Vite)"] -->|HTTP JSON| API["FastAPI Backend (backend/security_api.py)"]
    API --> SEC["Security Engine (AST + NetworkX + Bandit)"]
    API --> AI["AI Remediation Engine (AST Context + Validator)"]
    AI <-->|Local HTTP| LLM["Ollama (qwen3.5:2b-q8_0)"]
```

## Project Structure

```text
-Soteria/
├── backend/
│   ├── ai_engine/           # Local Ollama client, AST context extractor, prompt builder, generator, validator, router
│   ├── knowledge_base/      # Behavior-specific security gap rules (security_rules.json)
│   ├── security_engine/     # AST parser, graph builder, vulnerability scanner, gap detector, risk analyzer
│   └── security_api.py      # Shared FastAPI entrypoint
├── docs/                    # Architecture docs and API contracts
├── frontend/                # React + TypeScript + Vite dashboard
├── sample_projects/         # Sample vulnerable Python application (sample_app.py)
├── tests/                   # Backend Pytest suite (security engine + AI engine)
├── requirements.txt         # Combined Python dependencies
└── requirements-ai.txt      # Minimal AI engine dependencies
```

## Prerequisites

- **Python**: 3.11 (tested with Python 3.11.9)
- **Node.js & npm**: For running the Vite frontend
- **Ollama** (required only for AI patch generation): Running locally at `http://127.0.0.1:11434`

## Setup & Installation

### 1. Backend Environment

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### 2. Local LLM Setup (Ollama)

Install and start Ollama, then pull the configured model:

```powershell
ollama pull qwen3.5:2b-q8_0
```

### 3. Frontend Environment

```powershell
cd frontend
npm install
```

## Running Locally

Start the shared FastAPI backend from the repository root:

```powershell
python -m uvicorn backend.security_api:app --host 127.0.0.1 --port 8000
```

- API base URL: `http://127.0.0.1:8000`
- Swagger UI: `http://127.0.0.1:8000/docs`

In a separate terminal, start the frontend dev server:

```powershell
cd frontend
npm run dev
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Backend service metadata |
| `GET` | `/health` | Security engine health status |
| `POST` | `/api/analyze` | Static vulnerability and security-gap analysis |
| `POST` | `/api/graph` | Application security graph generation |
| `GET` | `/api/rules` | Security knowledge base rules |
| `GET` | `/api/ai/health` | AI router availability and live Ollama connectivity |
| `POST` | `/api/ai/remediate` | Single-finding AI defensive patch suggestion and static validation |

See [docs/api_contract.md](docs/api_contract.md) and [docs/ai_api_contract.md](docs/ai_api_contract.md) for full schemas and examples.

## Running Tests

### Backend Tests

Unit and API tests mock Ollama calls and run offline:

```powershell
python -m pytest tests/ -v
```

### Frontend Tests & Lint

```powershell
cd frontend
npm test
npm run lint
```

## Documentation

- [Security Analysis Engine](docs/security_engine.md)
- [Security Engine API Contract](docs/api_contract.md)
- [AI Remediation Engine](docs/ai_engine.md)
- [AI Engine API Contract](docs/ai_api_contract.md)

## Known Limitations & Safety Notes

- **Hackathon prototype**: Intended for local development only; no authentication or rate limiting is implemented.
- **No automatic execution or patching**: Analyzed and AI-generated code is never executed or written to disk automatically.
- **Basic validation only**: Static patch validation confirms syntax and non-empty changes—not security effectiveness or functional equivalence. Every suggestion requires human review (`review_required: true`) and independent re-verification.
- **Single-file / single-finding scope**: Analyzes one Python file at a time and generates one patch suggestion per finding. Risk scores are internal heuristics, not official CVSS scores.

## Contributors

- **Niharika C** — Security Analysis & Graph Engineering
- **Blessy Mol Charls** — AI Remediation Engine
- **Bisni K B** — Frontend Dashboard

## License

See [LICENSE](LICENSE).
