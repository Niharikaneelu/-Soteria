
import json
import argparse
import subprocess
import hashlib

from collections import Counter

from backend.security_engine.vulnerability_scanner import (
    VulnerabilityScanner
)

from backend.security_engine.gap_detector import (
    SecurityGapDetector
)


class RiskAnalyzer:

    SEVERITY_SCORES = {
        "CRITICAL": 10,
        "HIGH": 8,
        "MEDIUM": 5,
        "LOW": 2,
        "UNDEFINED": 1
    }

    CONFIDENCE_WEIGHTS = {
        "HIGH": 1.0,
        "MEDIUM": 0.8,
        "LOW": 0.5,
        "UNDEFINED": 0.5
    }

    def __init__(self):
        self.findings = []

    # 1. Calculate risk score
    def calculate_risk_score(
        self, severity, confidence
    ):

        severity = str(severity).upper()
        confidence = str(confidence).upper()

        base_score = self.SEVERITY_SCORES.get(
            severity, 1
        )

        weight = self.CONFIDENCE_WEIGHTS.get(
            confidence, 0.5
        )

        return round(base_score * weight, 2)

    # 2. Assign remediation priority
    def get_priority(self, score):

        if score >= 9:
            return "P1"

        if score >= 6:
            return "P2"

        if score >= 3:
            return "P3"

        return "P4"

    # 3. Generate a deterministic finding ID
    def generate_finding_id(self, finding):

        identity = json.dumps([
            finding.get("file"),
            finding.get("line"),
            finding.get("rule_id"),
            finding.get("category"),
            finding.get("function"),
            finding.get("endpoint")
        ])

        digest = hashlib.sha256(
            identity.encode("utf-8")
        ).hexdigest()[:16]

        return f"SOT-{digest}"

    # 4. Normalize findings
    def normalize_finding(self, finding, category):

        result = finding.copy()

        result["category"] = category

        result["severity"] = str(
            result.get("severity", "UNDEFINED")
        ).upper()

        result["confidence"] = str(
            result.get("confidence", "UNDEFINED")
        ).upper()

        if result["severity"] not in self.SEVERITY_SCORES:
            result["severity"] = "UNDEFINED"

        if result["confidence"] not in self.CONFIDENCE_WEIGHTS:
            result["confidence"] = "UNDEFINED"

        score = self.calculate_risk_score(
            result["severity"],
            result["confidence"]
        )

        result["risk_score"] = score

        result["priority"] = self.get_priority(score)

        result["finding_id"] = (
            self.generate_finding_id(result)
        )

        result.setdefault(
            "status", "REVIEW_REQUIRED"
        )

        return result

    # 5. Merge and prioritize findings
    def analyze(
        self,
        vulnerability_findings,
        gap_findings
    ):

        self.findings = []

        for finding in vulnerability_findings:

            self.findings.append(
                self.normalize_finding(
                    finding,
                    "VULNERABILITY"
                )
            )

        for finding in gap_findings:

            self.findings.append(
                self.normalize_finding(
                    finding,
                    "SECURITY_GAP"
                )
            )

        # Remove exact identity duplicates
        unique = {}

        for finding in self.findings:

            finding_id = finding["finding_id"]

            if (
                finding_id not in unique
                or finding["risk_score"]
                > unique[finding_id]["risk_score"]
            ):
                unique[finding_id] = finding

        self.findings = list(unique.values())

        # Highest priority findings first
        self.findings.sort(
            key=lambda finding: (
                -finding["risk_score"],
                -self.SEVERITY_SCORES[
                    finding["severity"]
                ],
                finding.get("file", ""),
                finding.get("line") or 0,
                finding.get("rule_id", "")
            )
        )

        return self.findings

    # 6. Determine overall observed risk
    def get_overall_risk(self):

        if not self.findings:
            return "NO_FINDINGS"

        highest = max(
            finding["risk_score"]
            for finding in self.findings
        )

        if highest >= 9:
            return "CRITICAL"

        if highest >= 6:
            return "HIGH"

        if highest >= 3:
            return "MEDIUM"

        return "LOW"

    # 7. Generate security summary
    def get_summary(self):

        severity_counts = Counter(
            finding["severity"]
            for finding in self.findings
        )

        priority_counts = Counter(
            finding["priority"]
            for finding in self.findings
        )

        category_counts = Counter(
            finding["category"]
            for finding in self.findings
        )

        highest_score = max(
            (
                finding["risk_score"]
                for finding in self.findings
            ),
            default=0
        )

        return {
            "total_findings": len(self.findings),

            "vulnerabilities": category_counts[
                "VULNERABILITY"
            ],

            "security_gaps": category_counts[
                "SECURITY_GAP"
            ],

            "severity_counts": {
                level: severity_counts[level]
                for level in self.SEVERITY_SCORES
            },

            "priority_counts": {
                level: priority_counts[level]
                for level in ["P1", "P2", "P3", "P4"]
            },

            "highest_risk_score": highest_score,

            "overall_risk": self.get_overall_risk()
        }

    # 8. Generate AI remediation requirements
    def generate_requirements(self):

        requirements = []

        for finding in self.findings:

            requirements.append({
                "finding_id": finding["finding_id"],
                "rule_id": finding["rule_id"],
                "category": finding["category"],
                "title": finding["title"],
                "cwe": finding.get("cwe"),
                "file": finding["file"],
                "line": finding["line"],
                "function": finding.get("function"),
                "endpoint": finding.get("endpoint"),
                "priority": finding["priority"],
                "risk_score": finding["risk_score"],

                "required_action": finding.get(
                    "recommendation"
                ),

                "required_mechanism": finding.get(
                    "required_mechanism"
                ),

                "verification_required": True
            })

        return requirements

    # 9. Complete security analysis pipeline
    def scan(self, filename, include_bandit=True):

        vulnerability_scanner = (
            VulnerabilityScanner()
        )

        gap_detector = SecurityGapDetector()

        vulnerability_report = (
            vulnerability_scanner.scan(
                filename,
                include_bandit=include_bandit
            )
        )

        gap_report = gap_detector.scan(filename)

        self.analyze(
            vulnerability_report["findings"],
            gap_report["findings"]
        )

        return {
            "project": "Soteria",
            "schema_version": "1.0",
            "file": vulnerability_report["file"],
            "bandit_enabled": include_bandit,

            "analysis_type": (
                "STATIC_SECURITY_ANALYSIS"
            ),

            "risk_model": "SOTERIA_HEURISTIC_V1",

            "summary": self.get_summary(),

            "findings": self.findings,

            "remediation_requirements": (
                self.generate_requirements()
            ),

            "limitations": [
                "Single-file Python analysis",
                "Heuristic security detection",
                "Findings require manual review",
                "Risk scores are not CVSS scores",
                "No findings does not guarantee security"
            ]
        }


if __name__ == "__main__":

    cli = argparse.ArgumentParser(
        description="Soteria Risk Analyzer"
    )

    cli.add_argument(
        "file",
        help="Python source file to analyse"
    )

    cli.add_argument(
        "--custom-only",
        action="store_true",
        help="Disable Bandit scanning"
    )

    args = cli.parse_args()

    try:

        analyzer = RiskAnalyzer()

        report = analyzer.scan(
            args.file,
            include_bandit=not args.custom_only
        )

        print(json.dumps(report, indent=4))

    except (
        OSError,
        SyntaxError,
        UnicodeError,
        RuntimeError,
        ValueError,
        KeyError,
        subprocess.TimeoutExpired
    ) as error:

        cli.exit(
            1,
            f"Risk analysis failed: {error}\n"
        )
