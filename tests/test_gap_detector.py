
from backend.security_engine.parser import parse_source
from backend.security_engine.graph_builder import build_graph
from backend.security_engine.gap_detector import (
    SecurityGapDetector
)


def detect_gaps(source):

    parsed = parse_source(source, "app.py")
    graph = build_graph(parsed)

    detector = SecurityGapDetector()

    return detector.detect(parsed, graph)


def rule_ids(findings):

    return {
        finding["rule_id"]
        for finding in findings
    }


def test_missing_rate_limiting():

    source = """
@app.route("/login", methods=["POST"])
def login():
    return "login"
"""

    assert "GAP001" in rule_ids(
        detect_gaps(source)
    )


def test_rate_limit_decorator():

    source = """
@app.route("/login", methods=["POST"])
@limiter.limit("5 per minute")
def login():
    return "login"
"""

    assert "GAP001" not in rule_ids(
        detect_gaps(source)
    )


def test_missing_admin_authentication():

    source = """
@app.route("/admin")
def admin():
    return "dashboard"
"""

    assert "GAP002" in rule_ids(
        detect_gaps(source)
    )


def test_admin_authentication_present():

    source = """
@app.route("/admin")
@login_required
def admin():
    return "dashboard"
"""

    assert "GAP002" not in rule_ids(
        detect_gaps(source)
    )


def test_missing_authorization():

    source = """
@app.route("/admin")
@login_required
def admin():
    return "dashboard"
"""

    assert "GAP003" in rule_ids(
        detect_gaps(source)
    )


def test_authorization_present():

    source = """
@app.route("/admin")
@login_required
@roles_required("admin")
def admin():
    return "dashboard"
"""

    assert detect_gaps(source) == []


def test_missing_file_validation():

    source = """
@app.route("/upload", methods=["POST"])
def upload():
    file = request.files["file"]
    file.save("uploads/test.txt")
"""

    assert "GAP004" in rule_ids(
        detect_gaps(source)
    )


def test_file_validation_present():

    source = """
@app.route("/upload", methods=["POST"])
def upload():
    file = request.files["file"]

    if not allowed_file(file.filename):
        return "Invalid file", 400

    file.save("uploads/test.txt")
"""

    assert "GAP004" not in rule_ids(
        detect_gaps(source)
    )


def test_missing_upload_size_limit():

    source = """
@app.route("/upload", methods=["POST"])
def upload():
    file = request.files["file"]
"""

    assert "GAP005" in rule_ids(
        detect_gaps(source)
    )


def test_global_upload_size_limit():

    source = """
app.config["MAX_CONTENT_LENGTH"] = 1048576

@app.route("/upload", methods=["POST"])
def upload():
    file = request.files["file"]
"""

    assert "GAP005" not in rule_ids(
        detect_gaps(source)
    )


def test_graph_traversal():

    source = """
def protect_login():
    check_rate_limit()

@app.route("/login", methods=["POST"])
def login():
    protect_login()
"""

    assert "GAP001" not in rule_ids(
        detect_gaps(source)
    )


def test_unrelated_endpoint():

    source = """
@app.route("/about")
def about():
    return "About us"
"""

    assert detect_gaps(source) == []


def test_gap_finding_schema():

    source = """
@app.route("/admin")
def admin():
    return "dashboard"
"""

    findings = detect_gaps(source)

    required_fields = {
        "rule_id",
        "title",
        "required_mechanism",
        "severity",
        "confidence",
        "cwe",
        "file",
        "line",
        "function",
        "endpoint",
        "recommendation",
        "status"
    }

    assert required_fields.issubset(
        findings[0].keys()
    )
