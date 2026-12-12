
import ast
import json
import argparse
from pathlib import Path

import networkx as nx

from backend.security_engine.parser import parse_file
from backend.security_engine.graph_builder import build_graph


DEFAULT_RULES_PATH = (
    Path(__file__).resolve().parent.parent
    / "knowledge_base"
    / "security_rules.json"
)


class SecurityGapDetector:

    def __init__(self, rules_path=None):

        self.rules_path = Path(
            rules_path or DEFAULT_RULES_PATH
        )

        self.rules = self.load_rules()
        self.findings = []

    # 1. Load security knowledge base
    def load_rules(self):

        with self.rules_path.open(
            "r", encoding="utf-8"
        ) as file:

            return json.load(file)

    # 2. Find endpoint handler
    def get_handler(self, graph, endpoint_id):

        for _, target, data in graph.out_edges(
            endpoint_id, data=True
        ):

            if data["relationship"] == "HANDLED_BY":
                return target

        return None

    # 3. Traverse reachable function calls
    def get_reachable_calls(self, graph, handler_id):

        visited = set()
        pending = [handler_id]
        calls = set()

        while pending:

            current = pending.pop()

            if current in visited:
                continue

            visited.add(current)

            for _, target, edge in graph.out_edges(
                current, data=True
            ):

                if edge["relationship"] != "CALLS":
                    continue

                target_data = graph.nodes[target]

                calls.add(target_data["label"])

                if target_data["type"] == "FUNCTION":
                    pending.append(target)

        return calls, visited

    # 4. Identify application behaviour
    def identify_behaviors(
        self, endpoint, handler, calls, variables
    ):

        behaviors = set()

        path = str(endpoint.get("path", "")).lower()
        function = handler["label"].lower()

        segments = set(
            path.replace("-", "/")
                .replace("_", "/")
                .split("/")
        )

        function_parts = set(
            function.replace(".", "_").split("_")
        )

        terms = segments | function_parts

        methods = endpoint.get("methods", [])

        if isinstance(methods, str):
            methods = [methods]

        methods = {
            str(method).upper()
            for method in methods
        }

        if (
            terms & {"login", "signin", "authenticate"}
            and methods & {"POST", "PUT"}
        ):
            behaviors.add("LOGIN")

        if "admin" in terms:
            behaviors.add("ADMIN")

        uses_uploaded_files = any(
            "request.files" in str(item.get("value", ""))
            for item in variables
        )

        saves_file = any(
            call.endswith(".save")
            for call in calls
        )

        if (
            uses_uploaded_files
            or (
                "upload" in terms
                and saves_file
            )
        ):
            behaviors.add("UPLOAD")

        return behaviors

    # 5. Extract decorator names
    def get_decorator_names(self, decorators):

        names = set()

        for decorator in decorators:

            try:
                expression = ast.parse(
                    decorator, mode="eval"
                ).body

                if isinstance(expression, ast.Call):
                    expression = expression.func

                names.add(ast.unparse(expression))

            except SyntaxError:
                continue

        return names

    # 6. Check global upload size configuration
    def has_upload_limit(self, parsed_data):

        for variable in parsed_data["variables"]:

            name = variable["name"]
            value = variable["value"]

            if "MAX_CONTENT_LENGTH" not in name:
                continue

            try:
                limit = ast.literal_eval(value)

            except (ValueError, SyntaxError, TypeError):
                continue

            if type(limit) is int and limit > 0:
                return True

        return False

    # 7. Check evidence of required protection
    def protection_present(
        self,
        rule,
        handler,
        calls,
        parsed_data
    ):

        decorators = self.get_decorator_names(
            handler.get("decorators", [])
        )

        observed_names = decorators | calls

        for marker in rule["protection_markers"]:

            for observed in observed_names:

                if (
                    observed == marker
                    or observed.endswith("." + marker)
                ):
                    return True

        if rule["rule_id"] == "GAP005":

            if self.has_upload_limit(parsed_data):
                return True

        return False

    # 8. Generate a structured gap finding
    def add_gap(
        self,
        rule,
        endpoint,
        handler,
        filename
    ):

        self.findings.append({
            "rule_id": rule["rule_id"],
            "title": rule["title"],
            "description": (
                "The endpoint exhibits "
                + rule["behavior"].lower()
                + " behavior, but the expected "
                "protection was not recognized."
            ),
            "category": "SECURITY_GAP",
            "behavior": rule["behavior"],
            "required_mechanism": (
                rule["required_mechanism"]
            ),
            "severity": rule["severity"],
            "confidence": rule["confidence"],
            "cwe": rule["cwe"],
            "file": filename,
            "line": endpoint["line"],
            "function": handler["label"],
            "endpoint": endpoint["path"],
            "methods": endpoint["methods"],
            "recommendation": rule["recommendation"],
            "source": "SOTERIA_GAP_ENGINE",
            "status": "REVIEW_REQUIRED"
        })

    # 9. Analyse application graph
    def detect(self, parsed_data, graph):

        self.findings = []

        for endpoint_id, endpoint in graph.nodes(
            data=True
        ):

            if endpoint["type"] != "ENDPOINT":
                continue

            handler_id = self.get_handler(
                graph, endpoint_id
            )

            if handler_id is None:
                continue

            handler = graph.nodes[handler_id]

            calls, visited = self.get_reachable_calls(
                graph, handler_id
            )

            scopes = {
                graph.nodes[node_id]["label"]
                for node_id in visited
            }

            variables = [
                variable
                for variable in parsed_data["variables"]
                if variable["scope"] in scopes
            ]

            behaviors = self.identify_behaviors(
                endpoint,
                handler,
                calls,
                variables
            )

            for rule in self.rules:

                if rule["behavior"] not in behaviors:
                    continue

                if not self.protection_present(
                    rule,
                    handler,
                    calls,
                    parsed_data
                ):

                    self.add_gap(
                        rule,
                        endpoint,
                        handler,
                        parsed_data["file"]
                    )

        return self.findings

    # 10. Generate summary
    def get_summary(self):

        summary = {
            "total": len(self.findings),
            "HIGH": 0,
            "MEDIUM": 0,
            "LOW": 0
        }

        for finding in self.findings:

            severity = finding["severity"]

            summary[severity] = (
                summary.get(severity, 0) + 1
            )

        return summary

    # 11. Analyse a Python file
    def scan(self, filename):

        parsed_data = parse_file(filename)
        graph = build_graph(parsed_data)

        self.detect(parsed_data, graph)

        return {
            "file": parsed_data["file"],
            "findings": self.findings,
            "summary": self.get_summary()
        }


if __name__ == "__main__":

    cli = argparse.ArgumentParser(
        description="Soteria Security Gap Detector"
    )

    cli.add_argument(
        "file",
        help="Python source file to analyse"
    )

    args = cli.parse_args()

    try:

        detector = SecurityGapDetector()

        report = detector.scan(args.file)

        print(json.dumps(report, indent=4))

    except (
        OSError,
        SyntaxError,
        UnicodeError,
        ValueError,
        KeyError
    ) as error:

        cli.exit(
            1,
            f"Security gap detection failed: {error}\n"
        )
