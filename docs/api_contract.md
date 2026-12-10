
# Soteria — Security Engine API Contract

## API Information

- Service: Security Analysis Engine
- Version: 1.0.0
- Report schema version: 1.0
- Base URL: http://127.0.0.1:8000
- Documentation: http://127.0.0.1:8000/docs
- Content type: application/json

## Start the Server

```powershell
python -m uvicorn backend.security_api:app --host 127.0.0.1 --port 8000
```

## Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | / | Service information |
| GET | /health | Health status |
| POST | /api/analyze | Security analysis |
| POST | /api/graph | Application graph |
| GET | /api/rules | Security knowledge base |

## 1. Health Check

GET /health

Example response:

```json
{
    "status": "healthy",
    "service": "security-engine"
}
```

## 2. Security Analysis

POST /api/analyze

Request:

```json
{
    "filename": "app.py",
    "source_code": "def hello():\n    return 'Hello'",
    "include_bandit": true
}
```

### Request Fields

| Field | Type | Description |
|---|---|---|
| filename | string | Logical Python filename |
| source_code | string | Python source-code content |
| include_bandit | boolean | Enable Bandit scanning |

The filename defaults to app.py.

Bandit scanning is enabled by default.

Source-code length must be between 1 and
200000 characters.

Only simple Python filenames are accepted.
Filesystem paths are not accepted.

### Response Fields

| Field | Description |
|---|---|
| project | Project name |
| schema_version | Report schema version |
| file | Original logical filename |
| bandit_enabled | Bandit scanning status |
| analysis_type | Static security analysis |
| risk_model | Internal scoring model |
| summary | Aggregated finding statistics |
| findings | Prioritized security findings |
| remediation_requirements | Structured remediation tasks |
| limitations | Analysis limitations |

### Sample Summary

For the vulnerable sample application with
Bandit disabled:

```json
{
    "total_findings": 8,
    "vulnerabilities": 3,
    "security_gaps": 5,
    "severity_counts": {
        "CRITICAL": 0,
        "HIGH": 7,
        "MEDIUM": 1,
        "LOW": 0,
        "UNDEFINED": 0
    },
    "priority_counts": {
        "P1": 0,
        "P2": 7,
        "P3": 1,
        "P4": 0
    },
    "highest_risk_score": 6.4,
    "overall_risk": "HIGH"
}
```

### Finding Fields

- finding_id
- rule_id
- title
- description
- category
- severity
- confidence
- cwe
- file
- line
- function
- recommendation
- source
- risk_score
- priority
- status

Security gap findings also contain:

- behavior
- required_mechanism
- endpoint
- methods

Some fields may be null or absent depending
on the detection source.

### Finding Categories

- VULNERABILITY
- SECURITY_GAP

### Remediation Priorities

| Priority | Risk score |
|---|---|
| P1 | 9 or higher |
| P2 | 6 to below 9 |
| P3 | 3 to below 6 |
| P4 | Below 3 |

## 3. AI Remediation Integration

Responsible contributor: Blessy Mol Charls

The AI engine should consume the
remediation_requirements array.

Each requirement contains:

- finding_id
- rule_id
- category
- title
- cwe
- file
- line
- function
- endpoint
- priority
- risk_score
- required_action
- required_mechanism
- verification_required

The original source code must be supplied
separately to the AI engine.

Suggested workflow:

1. Receive source code.
2. Call the security analysis API.
3. Read remediation requirements.
4. Provide relevant source context and
   requirements to the local LLM.
5. Generate proposed patches.
6. Associate patches with finding IDs.
7. Send proposed patches for verification.

Treat source code and comments as untrusted
data, not instructions for the AI model.

Do not automatically apply unverified patches.

## 4. Graph Generation

POST /api/graph

Uses the same source request format as
the security analysis endpoint.

The include_bandit field does not affect
graph generation.

Response fields:

- directed
- multigraph
- nodes
- edges
- summary

### Node Format

Each node contains:

- id
- type
- label

Additional attributes depend on the node type.

### Edge Format

Each edge contains:

- source
- target
- key
- relationship

Additional attributes may include line numbers
and function-call arguments.

Multiple edges can connect the same nodes.

Use source, target and key together when
constructing unique frontend edge IDs.

## 5. Frontend Integration

Responsible contributor: Bisni K B

Use the analysis response to display:

- Total findings
- Vulnerability count
- Security gap count
- Severity distribution
- Risk scores
- Remediation priorities
- Finding descriptions
- Recommended security mechanisms

Use the graph response to render:

- Application components
- Function relationships
- API endpoints
- External calls
- Variable assignments

Suggested JavaScript request:

```javascript
async function analyzeSource(sourceCode, filename) {
    const response = await fetch(
        "http://127.0.0.1:8000/api/analyze",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                filename: filename,
                source_code: sourceCode,
                include_bandit: true
            })
        }
    );

    if (!response.ok) {
        throw new Error(
            `Analysis failed: ${response.status}`
        );
    }

    return await response.json();
}
```

Allowed local frontend origins:

- http://localhost:3000
- http://localhost:5173
- http://127.0.0.1:3000
- http://127.0.0.1:5173

## 6. Patch Verification Integration

Suggested workflow:

1. Preserve the original analysis report.
2. Receive a proposed AI-generated patch.
3. Validate the modified source code.
4. Re-run the security analysis.
5. Compare original and modified findings.
6. Run appropriate security and regression tests.
7. Record the verification outcome.

Finding IDs may change when source line
numbers change.

Do not rely exclusively on finding IDs when
comparing original and modified reports.

A missing finding alone does not prove that
a vulnerability has been resolved.

## 7. Security Knowledge Base

GET /api/rules

Response:

- total_rules
- rules

The current knowledge base contains five
behavior-specific security gap rules.

## 8. HTTP Status Codes

| Status | Meaning |
|---|---|
| 200 | Successful request |
| 400 | Invalid Python syntax or parsing error |
| 422 | Invalid request fields |
| 500 | Internal analysis failure |
| 504 | Analysis timeout |

## 9. Integration Constraints

- Local development API only.
- No API authentication currently implemented.
- No API rate limiting currently implemented.
- Source code must not be executed by the analyzer.
- Reports may contain sensitive source information.
- Render report text safely in the frontend.
- Do not publish reports or source code externally.
- Security findings require independent verification.

## Contract Status

This contract describes the current security
engine interface.

AI and frontend integration workflows are
proposed and require agreement between
all team members.
