"""Unit tests for Soteria's basic patch validator."""

import pytest

from backend.ai_engine.patch_validator import validate_patch


def _sample_context(code=None, filename="app.py"):
    return {
        "filename": filename,
        "relevant_code": code
        if code is not None
        else (
            "def get_user(conn, username):\n"
            "    query = f\"SELECT * FROM users WHERE name = '{username}'\"\n"
            "    return conn.execute(query).fetchall()"
        ),
    }


def test_validate_patch_valid_replacement_and_diff():
    ctx = _sample_context()
    patch = {
        "status": "ok",
        "explanation": "Use parameterized query.",
        "replacement_code": (
            "def get_user(conn, username):\n"
            "    query = 'SELECT * FROM users WHERE name = ?'\n"
            "    return conn.execute(query, (username,)).fetchall()"
        ),
    }

    result = validate_patch(ctx, patch)

    assert result["valid"] is True
    assert result["syntax_valid"] is True
    assert result["original_code"] == ctx["relevant_code"]
    assert result["replacement_code"] == patch["replacement_code"]
    assert "--- a/app.py" in result["diff"]
    assert "+++ b/app.py" in result["diff"]
    assert "-    query = f\"SELECT * FROM users WHERE name = '{username}'\"" in result["diff"]
    assert "+    query = 'SELECT * FROM users WHERE name = ?'" in result["diff"]


def test_validate_patch_handles_indented_class_method():
    method_code = (
        "    def verify_user(self, conn, username):\n"
        "        q = f\"SELECT id FROM users WHERE name='{username}'\"\n"
        "        return conn.execute(q).fetchone()"
    )
    ctx = _sample_context(code=method_code, filename="auth.py")
    patch = {
        "status": "ok",
        "explanation": "Parameterize query inside class method.",
        "replacement_code": (
            "    def verify_user(self, conn, username):\n"
            "        q = 'SELECT id FROM users WHERE name = ?'\n"
            "        return conn.execute(q, (username,)).fetchone()"
        ),
    }

    result = validate_patch(ctx, patch)

    assert result["valid"] is True
    assert result["syntax_valid"] is True
    assert "--- a/auth.py" in result["diff"]


def test_validate_patch_rejects_invalid_syntax():
    ctx = _sample_context()
    patch = {
        "status": "ok",
        "explanation": "Broken syntax",
        "replacement_code": "def get_user(conn, username:\n    return None",
    }

    result = validate_patch(ctx, patch)

    assert result["valid"] is False
    assert result["syntax_valid"] is False
    assert "invalid python syntax" in result["message"].lower()
    assert result["diff"] == ""


@pytest.mark.parametrize(
    "bad_code",
    [
        "",
        "   \n\t ",
        None,
        "def get_user(conn, username):\n# [truncated to fit prompt limit]",
    ],
)
def test_validate_patch_rejects_empty_or_incomplete_replacement(bad_code):
    ctx = _sample_context()
    patch = {
        "status": "ok",
        "explanation": "Incomplete output",
        "replacement_code": bad_code,
    }

    result = validate_patch(ctx, patch)

    assert result["valid"] is False
    assert result["syntax_valid"] is False
    assert result["diff"] == ""


def test_validate_patch_rejects_unchanged_code():
    ctx = _sample_context()
    patch = {
        "status": "ok",
        "explanation": "No changes made.",
        "replacement_code": ctx["relevant_code"],
    }

    result = validate_patch(ctx, patch)

    assert result["valid"] is False
    assert result["syntax_valid"] is True
    assert "unchanged" in result["message"].lower()
    assert result["diff"] == ""


@pytest.mark.parametrize("bad_status", ["insufficient_context", "error", None])
def test_validate_patch_rejects_unsuccessful_generation(bad_status):
    ctx = _sample_context()
    patch = {
        "status": bad_status,
        "explanation": "Could not generate patch.",
        "replacement_code": "def get_user(conn, username):\n    return []",
    }

    result = validate_patch(ctx, patch)

    assert result["valid"] is False
    assert result["syntax_valid"] is False
    assert "did not succeed" in result["message"].lower()
    assert result["diff"] == ""


def test_validate_patch_does_not_execute_replacement_code(tmp_path):
    marker = tmp_path / "should_not_exist.txt"
    ctx = _sample_context()
    patch = {
        "status": "ok",
        "explanation": "Synthetic side-effect check",
        "replacement_code": (
            f"open(r'{marker}', 'w').write('ran')\n"
            "def get_user(conn, username):\n"
            "    return conn.execute('SELECT * FROM users WHERE name = ?', (username,)).fetchall()"
        ),
    }

    result = validate_patch(ctx, patch)

    assert result["valid"] is True
    assert not marker.exists()


def test_validate_patch_rejects_missing_original_and_bad_types():
    result = validate_patch({"relevant_code": "   "}, {"status": "ok", "replacement_code": "x = 1"})
    assert result["valid"] is False
    assert "missing" in result["message"].lower()

    with pytest.raises(ValueError):
        validate_patch(None, {"status": "ok"})  # type: ignore[arg-type]

    with pytest.raises(ValueError):
        validate_patch({"relevant_code": "x = 1"}, None)  # type: ignore[arg-type]
