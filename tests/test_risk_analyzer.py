
from pathlib import Path

from backend.security_engine.risk_analyzer import (
    RiskAnalyzer
)


def sample_finding(
    severity="HIGH",
    confidence="MEDIUM"
):

    return {
        "rule_id": "SOT001",
        "title": "Hardcoded secret",
        "severity": severity,
        "confidence": confidence,
        "cwe": "CWE-798",
        "file": "app.py",
        "line": 7,
        "function": "<module>",
        "recommendation": "Use environment variables"
    }


def test_high_risk_score():

    analyzer = RiskAnalyzer()

    assert analyzer.calculate_risk_score(
        "HIGH", "MEDIUM"
    ) == 6.4


def test_medium_risk_score():

    analyzer = RiskAnalyzer()

    assert analyzer.calculate_risk_score(
        "MEDIUM", "MEDIUM"
    ) == 4.0


def test_critical_risk_score():

    analyzer = RiskAnalyzer()

    assert analyzer.calculate_risk_score(
        "CRITICAL", "HIGH"
    ) == 10.0


def test_priority_assignment():

    analyzer = RiskAnalyzer()

    assert analyzer.get_priority(10) == "P1"
    assert analyzer.get_priority(6.4) == "P2"
    assert analyzer.get_priority(4) == "P3"
    assert analyzer.get_priority(1) == "P4"


def test_finding_normalization():

    analyzer = RiskAnalyzer()

    result = analyzer.normalize_finding(
        sample_finding(),
        "VULNERABILITY"
    )

    assert result["risk_score"] == 6.4
    assert result["priority"] == "P2"
    assert result["category"] == "VULNERABILITY"
    assert "finding_id" in result


def test_merge_findings():

    analyzer = RiskAnalyzer()

    vulnerability = sample_finding()

    gap = sample_finding()
    gap["rule_id"] = "GAP001"

    findings = analyzer.analyze(
        [vulnerability],
        [gap]
    )

    assert len(findings) == 2


def test_risk_sorting():

    analyzer = RiskAnalyzer()

    low = sample_finding("LOW", "HIGH")

    high = sample_finding("HIGH", "HIGH")
    high["rule_id"] = "SOT002"

    findings = analyzer.analyze(
        [low, high],
        []
    )

    assert findings[0]["severity"] == "HIGH"


def test_duplicate_findings():

    analyzer = RiskAnalyzer()

    finding = sample_finding()

    findings = analyzer.analyze(
        [finding, finding],
        []
    )

    assert len(findings) == 1


def test_empty_report():

    analyzer = RiskAnalyzer()

    analyzer.analyze([], [])

    summary = analyzer.get_summary()

    assert summary["total_findings"] == 0

    assert summary["overall_risk"] == "NO_FINDINGS"


def test_overall_risk():

    analyzer = RiskAnalyzer()

    analyzer.analyze(
        [sample_finding()],
        []
    )

    assert analyzer.get_overall_risk() == "HIGH"


def test_remediation_requirements():

    analyzer = RiskAnalyzer()

    analyzer.analyze(
        [sample_finding()],
        []
    )

    requirements = analyzer.generate_requirements()

    assert len(requirements) == 1

    assert requirements[0]["verification_required"]

    assert requirements[0]["required_action"] == (
        "Use environment variables"
    )


def test_complete_security_pipeline():

    sample_file = (
        Path(__file__).resolve().parent.parent
        / "sample_projects"
        / "sample_app.py"
    )

    analyzer = RiskAnalyzer()

    report = analyzer.scan(
        sample_file,
        include_bandit=False
    )

    assert report["summary"]["total_findings"] == 8

    assert report["summary"]["vulnerabilities"] == 3

    assert report["summary"]["security_gaps"] == 5

    assert report["summary"]["overall_risk"] == "HIGH"

    assert len(
        report["remediation_requirements"]
    ) == 8
