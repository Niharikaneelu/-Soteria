
import pytest

from backend.security_engine.parser import parse_source


def test_import_detection():
    source = "import sqlite3"

    result = parse_source(source)

    assert result["imports"][0]["module"] == "sqlite3"


def test_function_detection():
    source = """
def login(username, password):
    pass
"""

    result = parse_source(source)

    assert result["functions"][0]["name"] == "login"

    assert result["functions"][0]["parameters"] == [
        "username", "password"
    ]


def test_route_detection():
    source = """
@app.route("/login", methods=["POST"])
def login():
    pass
"""

    result = parse_source(source)

    assert result["routes"][0]["path"] == "/login"
    assert result["routes"][0]["methods"] == ["POST"]


def test_function_call_detection():
    source = """
def login():
    authenticate()
"""

    result = parse_source(source)

    assert result["calls"][0]["caller"] == "login"
    assert result["calls"][0]["callee"] == "authenticate"


def test_variable_detection():
    source = 'secret_key = "demo-secret"'

    result = parse_source(source)

    assert result["variables"][0]["name"] == "secret_key"


def test_class_scope():
    source = """
class Auth:
    def login(self):
        authenticate()
"""

    result = parse_source(source)

    assert result["functions"][0]["qualified_name"] == "Auth.login"
    assert result["calls"][0]["caller"] == "Auth.login"


def test_async_function():
    source = """
async def fetch_user():
    pass
"""

    result = parse_source(source)

    assert result["functions"][0]["is_async"] is True


def test_invalid_python():
    with pytest.raises(SyntaxError):
        parse_source("def invalid(")
