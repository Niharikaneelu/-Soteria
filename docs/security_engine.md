
# Soteria — Security Analysis Engine

## Overview

Soteria is an open-source, graph-aware security
analysis and AI-assisted remediation system.

The Security Analysis Engine identifies potential
vulnerabilities and missing application-specific
security mechanisms in Python applications.

## Contributor

- Name: Niharika C
- Role: Security Analysis & Graph Engineering
- Branch: feature/security-engine

## Objectives

- Extract structural information from source code.
- Construct application security graphs.
- Detect potential security vulnerabilities.
- Identify missing security mechanisms.
- Prioritize findings using explainable risk scores.
- Generate structured remediation requirements.
- Expose analysis capabilities through REST APIs.

## Technology Stack

- Python 3.11
- Python AST
- NetworkX
- Bandit
- FastAPI
- Pydantic
- Uvicorn
- Pytest

## Architecture

```mermaid
flowchart TD
    A[Python Source Code] --> B[AST Parser]
    B --> C[Security Graph Builder]
    C --> D[Hybrid Vulnerability Scanner]
    C --> E[Security Gap Detector]
    K[Security Knowledge Base] --> E
    D --> F[Risk Analyzer]
    E --> F
    F --> G[Unified Security Report]
    G --> H[AI Remediation Engine]
    G --> I[Developer Dashboard]
    C --> I
```

## Core Modules

### 1. Source-Code Parser

File: backend/security_engine/parser.py

Extracts:

- Imports
- Classes
- Functions
- API routes
- Function calls
- Variable assignments

### 2. Security Graph Builder

File: backend/security_engine/graph_builder.py

Uses a NetworkX MultiDiGraph to represent
application components and their relationships.

Node types:

- FILE
- IMPORT
- CLASS
- FUNCTION
- ENDPOINT
- VARIABLE
- EXTERNAL_CALL

Relationship types:

- IMPORTS
- CONTAINS
- HANDLED_BY
- CALLS
- ASSIGNS

### 3. Vulnerability Scanner

File: backend/security_engine/vulnerability_scanner.py

Combines Bandit static analysis with custom
security detection rules.

| Rule | Vulnerability | CWE |
|---|---|---|
| SOT001 | Hardcoded secrets | CWE-798 |
| SOT002 | Potential SQL injection | CWE-89 |
| SOT003 | Potential path traversal | CWE-22 |

### 4. Security Gap Detector

File: backend/security_engine/gap_detector.py

Uses application behavior, graph relationships
and security knowledge rules to identify
potentially missing security mechanisms.

| Rule | Required mechanism | CWE |
|---|---|---|
| GAP001 | Login rate limiting | CWE-307 |
| GAP002 | Authentication | CWE-306 |
| GAP003 | Authorization | CWE-862 |
| GAP004 | File type validation | CWE-434 |
| GAP005 | File size limitation | CWE-400 |

### 5. Security Knowledge Base

File: backend/knowledge_base/security_rules.json

Contains behavior-specific security requirements,
protection markers, severity classifications,
CWE references and remediation recommendations.

### 6. Risk Analyzer

File: backend/security_engine/risk_analyzer.py

Combines vulnerability findings and security gaps
into a unified security report.

Risk score = Severity score x Confidence weight

Severity scores:

| Severity | Score |
|---|---|
| CRITICAL | 10 |
| HIGH | 8 |
| MEDIUM | 5 |
| LOW | 2 |
| UNDEFINED | 1 |

Confidence weights:

| Confidence | Weight |
|---|---|
| HIGH | 1.0 |
| MEDIUM | 0.8 |
| LOW | 0.5 |
| UNDEFINED | 0.5 |

The risk model is an internal heuristic and
does not represent an official CVSS score.

### 7. Security Analysis API

File: backend/security_api.py

Exposes the security engine through FastAPI.

| Method | Endpoint |
|---|---|
| GET | / |
| GET | /health |
| POST | /api/analyze |
| POST | /api/graph |
| GET | /api/rules |

See api_contract.md for integration details.

## Installation

```powershell
git clone https://github.com/Niharikaneelu/-Soteria.git
cd -Soteria
git switch feature/security-engine

python -m venv .venv
.\.venv\Scripts\Activate.ps1

python -m pip install -r requirements.txt
```

## Running Security Analysis

Custom security analysis:

```powershell
python -m backend.security_engine.risk_analyzer sample_projects/sample_app.py --custom-only
```

Complete analysis with Bandit:

```powershell
python -m backend.security_engine.risk_analyzer sample_projects/sample_app.py
```

## Running the API

```powershell
python -m uvicorn backend.security_api:app --host 127.0.0.1 --port 8000
```

Swagger documentation:

http://127.0.0.1:8000/docs

## Testing

```powershell
python -m pytest tests/ -v
```

Verified test results:

| Module | Tests passed |
|---|---:|
| Parser | 8 |
| Graph builder | 10 |
| Vulnerability scanner | 10 |
| Gap detector | 13 |
| Risk analyzer | 12 |
| Security API | 12 |
| Total | 65 |

All 65 tests passed in the development environment.

One non-blocking Starlette dependency
deprecation warning was observed.

## Sample Application Results

The intentionally vulnerable sample application
produced the following custom analysis results:

| Metric | Result |
|---|---|
| Total findings | 8 |
| Vulnerabilities | 3 |
| Security gaps | 5 |
| High severity findings | 7 |
| Medium severity findings | 1 |
| Highest risk score | 6.4 |
| Overall observed risk | HIGH |
| Graph nodes | 28 |
| Graph edges | 32 |

These results exclude additional Bandit findings.

## Privacy and Security

- Analysis is performed locally.
- Submitted source code is not intentionally executed.
- Temporary source files are removed after analysis.
- API input is validated.
- Arbitrary filesystem paths are not accepted.
- Generated reports may contain sensitive information.
- Generated reports should not be committed to Git.

## Current Limitations

- Single-file Python analysis.
- Flask-oriented application behavior detection.
- Heuristic detection may produce false positives
  and false negatives.
- No comprehensive interprocedural taint analysis.
- Security marker detection does not prove that
  a protection mechanism is effective.
- Risk scores are not official CVSS scores.
- Findings require review and verification.
- No findings does not guarantee application security.
- API is intended for local development.
- Public deployment requires additional hardening.

## Future Enhancements

- Multi-file application analysis.
- Cross-module dependency resolution.
- Data-flow and taint analysis.
- Expanded OWASP and CWE rule coverage.
- Additional web framework support.
- Improved risk prioritization.
- Sandboxed security verification.

## Integration Responsibilities

The security engine provides findings, graph data
and structured remediation requirements.

AI patch generation and patch verification are
handled by separate Soteria modules.
