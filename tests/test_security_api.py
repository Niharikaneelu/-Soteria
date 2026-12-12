
from pathlib import Path

from fastapi.testclient import TestClient
from backend.security_api import app


client = TestClient(app)

SAMPLE_FILE = (
    Path(__file__).resolve().parent.parent
    / "sample_projects"
    / "sample_app.py"
)


def sample_payload():
    return {
        "filename": "sample_app.py",
        "source_code": SAMPLE_FILE.read_text(
            encoding="utf-8"
        ),
        "include_bandit": False
    }


# 1. Test root endpoint
def test_root():
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["project"] == "Soteria"


# 2. Test health endpoint
def test_health():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


# 3. Test complete security analysis
def test_analyze_source():
    response = client.post(
        "/api/analyze",
        json=sample_payload()
    )

    assert response.status_code == 200

    report = response.json()

    assert report["summary"]["total_findings"] == 8
    assert report["summary"]["vulnerabilities"] == 3
    assert report["summary"]["security_gaps"] == 5


# 4. Test graph generation
def test_graph_generation():
    response = client.post(
        "/api/graph",
        json=sample_payload()
    )

    assert response.status_code == 200

    graph = response.json()

    assert graph["summary"]["total_nodes"] == 28
    assert graph["summary"]["total_edges"] == 32


# 5. Test security knowledge base
def test_security_rules():
    response = client.get("/api/rules")

    assert response.status_code == 200
    assert response.json()["total_rules"] == 5


# 6. Test invalid Python syntax
def test_invalid_python():
    response = client.post(
        "/api/analyze",
        json={
            "filename": "invalid.py",
            "source_code": "def broken(",
            "include_bandit": False
        }
    )

    assert response.status_code == 400


# 7. Test empty source code
def test_empty_source():
    response = client.post(
        "/api/analyze",
        json={
            "filename": "app.py",
            "source_code": ""
        }
    )

    assert response.status_code == 422


# 8. Test invalid filename
def test_invalid_filename():
    response = client.post(
        "/api/analyze",
        json={
            "filename": "../secret.py",
            "source_code": "print('hello')"
        }
    )

    assert response.status_code == 422


# 9. Test oversized source code
def test_oversized_source():
    response = client.post(
        "/api/analyze",
        json={
            "filename": "app.py",
            "source_code": "x" * 200001
        }
    )

    assert response.status_code == 422


# 10. Test filename preservation
def test_original_filename_preserved():
    response = client.post(
        "/api/analyze",
        json=sample_payload()
    )

    assert response.status_code == 200

    report = response.json()

    assert report["file"] == "sample_app.py"

    assert all(
        finding["file"] == "sample_app.py"
        for finding in report["findings"]
    )


# 11. Test stable finding IDs
def test_stable_finding_ids():
    first = client.post(
        "/api/analyze",
        json=sample_payload()
    )

    second = client.post(
        "/api/analyze",
        json=sample_payload()
    )

    assert first.status_code == 200
    assert second.status_code == 200

    first_ids = [
        finding["finding_id"]
        for finding in first.json()["findings"]
    ]

    second_ids = [
        finding["finding_id"]
        for finding in second.json()["findings"]
    ]

    assert first_ids == second_ids


# 12. Test Bandit integration
def test_bandit_api_integration():
    response = client.post(
        "/api/analyze",
        json={
            "filename": "app.py",
            "source_code": "assert True\n",
            "include_bandit": True
        }
    )

    assert response.status_code == 200

    assert any(
        finding["rule_id"] == "B101"
        for finding in response.json()["findings"]
    )
