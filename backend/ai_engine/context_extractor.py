"""AST-based source context extractor for Soteria's AI remediation engine."""

from __future__ import annotations

import ast
from collections.abc import Mapping
from dataclasses import dataclass
import textwrap
from typing import Any


# Conservative character budget for extracted code within the local model's
# 4096-token context window (llm_client.py uses num_ctx=4096, num_predict=1024).
# Character counts are heuristic approximations, not exact token counts.
DEFAULT_MAX_CHARS = 4000
DEFAULT_FALLBACK_LINES = 5
DEFAULT_MAX_IMPORT_CHARS = 1000


class ContextExtractionError(ValueError):
    """Raised when input source code or finding metadata is invalid."""


@dataclass(frozen=True)
class _FunctionMatch:
    """Internal representation of an AST function or method enclosing a line."""

    node: ast.FunctionDef | ast.AsyncFunctionDef
    name: str
    qualified_name: str
    class_name: str | None
    start_line: int
    end_line: int
    is_async: bool


def _is_valid_positive_int(value: Any) -> bool:
    """Return True when value is a strictly positive integer (excluding bool)."""

    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def _is_valid_non_negative_int(value: Any) -> bool:
    """Return True when value is a non-negative integer (excluding bool)."""

    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _to_json_safe(value: Any) -> Any:
    """Recursively convert values into JSON-serializable primitives."""

    if value is None or isinstance(value, (bool, int, float, str)):
        return value

    if isinstance(value, Mapping):
        return {str(k): _to_json_safe(v) for k, v in value.items()}

    if isinstance(value, (list, tuple, set)):
        return [_to_json_safe(item) for item in value]

    return str(value)


def _node_span(
    node: ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef,
) -> tuple[int, int]:
    """Return (start_line, end_line) including any attached decorators."""

    start_line = node.lineno
    if node.decorator_list:
        decorator_lines = [
            dec.lineno for dec in node.decorator_list if hasattr(dec, "lineno")
        ]
        if decorator_lines:
            start_line = min(start_line, *decorator_lines)

    end_line = node.end_lineno if node.end_lineno is not None else node.lineno
    return start_line, max(start_line, end_line)


def _extract_module_imports(
    tree: ast.Module,
    lines: list[str],
    max_import_chars: int,
) -> tuple[list[str], bool]:
    """Collect module-level import statements without entering classes/functions."""

    imports: list[str] = []
    used_chars = 0
    imports_truncated = False

    def _walk_module_level(statements: list[ast.stmt]) -> None:
        nonlocal used_chars, imports_truncated

        for stmt in statements:
            if isinstance(stmt, (ast.Import, ast.ImportFrom)):
                end_line = stmt.end_lineno or stmt.lineno
                segment = "\n".join(lines[stmt.lineno - 1 : end_line])
                cleaned = textwrap.dedent(segment).strip()
                if not cleaned:
                    continue

                projected = used_chars + len(cleaned)
                if projected > max_import_chars:
                    imports_truncated = True
                    continue

                imports.append(cleaned)
                used_chars = projected
                continue

            if isinstance(
                stmt,
                (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef),
            ):
                continue

            for child in ast.iter_child_nodes(stmt):
                if isinstance(child, (ast.stmt, ast.excepthandler)):
                    if isinstance(child, ast.stmt):
                        _walk_module_level([child])
                    else:
                        _walk_module_level(child.body)

    _walk_module_level(tree.body)
    return imports, imports_truncated


def _extract_decorators(
    node: ast.FunctionDef | ast.AsyncFunctionDef,
    lines: list[str],
) -> list[str]:
    """Extract decorator expressions from source lines for a function or method."""

    decorators: list[str] = []
    for dec in node.decorator_list:
        end_line = dec.end_lineno or dec.lineno
        segment = "\n".join(lines[dec.lineno - 1 : end_line])
        cleaned = textwrap.dedent(segment).strip()
        if cleaned and not cleaned.startswith("@"):
            cleaned = f"@{cleaned}"
        if cleaned:
            decorators.append(cleaned)
    return decorators


def _find_enclosing_scope(
    tree: ast.Module,
    target_line: int,
) -> tuple[_FunctionMatch | None, str | None]:
    """Find the innermost enclosing function/method and class for target_line."""

    best_func: _FunctionMatch | None = None
    best_class: str | None = None

    def _visit_block(
        statements: list[ast.stmt],
        scope_stack: list[str],
        class_stack: list[str],
    ) -> None:
        nonlocal best_func, best_class

        for stmt in statements:
            if isinstance(stmt, ast.ClassDef):
                start_line, end_line = _node_span(stmt)
                if start_line <= target_line <= end_line:
                    best_class = stmt.name
                    _visit_block(
                        stmt.body,
                        scope_stack + [stmt.name],
                        class_stack + [stmt.name],
                    )
                continue

            if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
                start_line, end_line = _node_span(stmt)
                if start_line <= target_line <= end_line:
                    qualified_name = ".".join(scope_stack + [stmt.name])
                    current_class = class_stack[-1] if class_stack else None
                    best_func = _FunctionMatch(
                        node=stmt,
                        name=stmt.name,
                        qualified_name=qualified_name,
                        class_name=current_class,
                        start_line=start_line,
                        end_line=end_line,
                        is_async=isinstance(stmt, ast.AsyncFunctionDef),
                    )
                    _visit_block(
                        stmt.body,
                        scope_stack + [stmt.name],
                        class_stack,
                    )
                continue

            for child in ast.iter_child_nodes(stmt):
                if isinstance(child, ast.stmt):
                    _visit_block([child], scope_stack, class_stack)
                elif isinstance(child, ast.excepthandler):
                    _visit_block(child.body, scope_stack, class_stack)

    _visit_block(tree.body, [], [])
    return best_func, best_class


def _find_function_by_name(
    tree: ast.Module,
    function_name: str,
) -> _FunctionMatch | None:
    """Locate a function/method in AST by qualified or simple name."""

    if not function_name or function_name == "<module>":
        return None

    exact_match: _FunctionMatch | None = None
    simple_match: _FunctionMatch | None = None

    def _visit_block(
        statements: list[ast.stmt],
        scope_stack: list[str],
        class_stack: list[str],
    ) -> None:
        nonlocal exact_match, simple_match

        for stmt in statements:
            if isinstance(stmt, ast.ClassDef):
                _visit_block(
                    stmt.body,
                    scope_stack + [stmt.name],
                    class_stack + [stmt.name],
                )
                continue

            if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
                start_line, end_line = _node_span(stmt)
                qualified_name = ".".join(scope_stack + [stmt.name])
                match = _FunctionMatch(
                    node=stmt,
                    name=stmt.name,
                    qualified_name=qualified_name,
                    class_name=class_stack[-1] if class_stack else None,
                    start_line=start_line,
                    end_line=end_line,
                    is_async=isinstance(stmt, ast.AsyncFunctionDef),
                )
                if qualified_name == function_name and exact_match is None:
                    exact_match = match
                if stmt.name == function_name and simple_match is None:
                    simple_match = match

                _visit_block(
                    stmt.body,
                    scope_stack + [stmt.name],
                    class_stack,
                )
                continue

            for child in ast.iter_child_nodes(stmt):
                if isinstance(child, ast.stmt):
                    _visit_block([child], scope_stack, class_stack)
                elif isinstance(child, ast.excepthandler):
                    _visit_block(child.body, scope_stack, class_stack)

    _visit_block(tree.body, [], [])
    return exact_match or simple_match


def _truncate_window(
    lines: list[str],
    cand_start: int,
    cand_end: int,
    target_line: int | None,
    max_chars: int,
) -> tuple[int, int, str, bool, list[str]]:
    """Bound extracted lines to max_chars while preserving target_line."""

    warnings: list[str] = []
    full_slice = lines[cand_start - 1 : cand_end]
    full_text = "\n".join(full_slice)
    if len(full_text) <= max_chars:
        return cand_start, cand_end, full_text, False, warnings

    if target_line is None or not (cand_start <= target_line <= cand_end):
        selected: list[str] = []
        total_len = 0
        actual_end = cand_start - 1

        for idx in range(cand_start, cand_end + 1):
            line_text = lines[idx - 1]
            added_len = len(line_text) if not selected else 1 + len(line_text)
            if total_len + added_len > max_chars:
                if not selected:
                    selected.append(line_text[:max_chars])
                    actual_end = idx
                break
            selected.append(line_text)
            total_len += added_len
            actual_end = idx

        return (
            cand_start,
            max(cand_start, actual_end),
            "\n".join(selected),
            True,
            warnings,
        )

    target_text = lines[target_line - 1]
    if len(target_text) > max_chars:
        warnings.append(
            "Target line exceeded max_chars limit and was clipped."
        )
        return (
            target_line,
            target_line,
            target_text[:max_chars],
            True,
            warnings,
        )

    start = target_line
    end = target_line
    current_len = len(target_text)
    prefer_above = True

    while start > cand_start or end < cand_end:
        added = False

        for try_above in (prefer_above, not prefer_above):
            if try_above and start > cand_start:
                candidate = lines[start - 2]
                if current_len + 1 + len(candidate) <= max_chars:
                    start -= 1
                    current_len += 1 + len(candidate)
                    added = True
                    break
            elif not try_above and end < cand_end:
                candidate = lines[end]
                if current_len + 1 + len(candidate) <= max_chars:
                    end += 1
                    current_len += 1 + len(candidate)
                    added = True
                    break

        if not added:
            break
        prefer_above = not prefer_above

    truncated_text = "\n".join(lines[start - 1 : end])
    return start, end, truncated_text, True, warnings


class ContextExtractor:
    """Extract bounded, AST-aware Python code context for security findings."""

    def __init__(
        self,
        max_chars: int = DEFAULT_MAX_CHARS,
        fallback_lines: int = DEFAULT_FALLBACK_LINES,
        max_import_chars: int = DEFAULT_MAX_IMPORT_CHARS,
    ) -> None:
        if not _is_valid_positive_int(max_chars):
            raise ContextExtractionError(
                "max_chars must be a positive integer."
            )
        if not _is_valid_non_negative_int(fallback_lines):
            raise ContextExtractionError(
                "fallback_lines must be a non-negative integer."
            )
        if not _is_valid_positive_int(max_import_chars):
            raise ContextExtractionError(
                "max_import_chars must be a positive integer."
            )

        self.max_chars = max_chars
        self.fallback_lines = fallback_lines
        self.max_import_chars = max_import_chars

    def _normalize_finding(
        self,
        finding: Mapping[str, Any],
        resolved_filename: str,
    ) -> dict[str, Any]:
        """Normalize security engine finding or remediation requirement fields."""

        normalized = _to_json_safe(dict(finding))
        required_action = normalized.get("required_action")
        if required_action is None:
            required_action = normalized.get("recommendation")

        canonical: dict[str, Any] = {
            "finding_id": normalized.get("finding_id"),
            "rule_id": normalized.get("rule_id"),
            "category": normalized.get("category"),
            "title": normalized.get("title"),
            "description": normalized.get("description"),
            "severity": normalized.get("severity"),
            "confidence": normalized.get("confidence"),
            "cwe": normalized.get("cwe"),
            "file": resolved_filename,
            "line": normalized.get("line"),
            "function": normalized.get("function"),
            "endpoint": normalized.get("endpoint"),
            "methods": normalized.get("methods"),
            "behavior": normalized.get("behavior"),
            "priority": normalized.get("priority"),
            "risk_score": normalized.get("risk_score"),
            "required_action": required_action,
            "required_mechanism": normalized.get("required_mechanism"),
            "verification_required": normalized.get(
                "verification_required", True
            ),
            "source": normalized.get("source"),
            "status": normalized.get("status"),
        }

        for key, value in normalized.items():
            if key not in canonical:
                canonical[key] = value

        return canonical

    def _resolve_target_line(
        self,
        raw_line: Any,
        total_lines: int,
    ) -> tuple[int | None, str | None]:
        """Validate raw_line against source bounds; return (target_line, warning)."""

        if raw_line is None:
            return None, "Finding line number is missing; using fallback context."

        if isinstance(raw_line, bool) or not isinstance(raw_line, int):
            return None, "Finding line number is invalid; using fallback context."

        if raw_line < 1 or raw_line > total_lines:
            return (
                None,
                f"Finding line number {raw_line} is outside 1..{total_lines}; "
                "using fallback context.",
            )

        return raw_line, None

    def extract(
        self,
        source_code: str,
        finding: Mapping[str, Any],
        filename: str | None = None,
    ) -> dict[str, Any]:
        """Extract structured AST-backed context for a single security finding."""

        if not isinstance(source_code, str) or not source_code.strip():
            raise ContextExtractionError("Source code cannot be empty.")

        if not isinstance(finding, Mapping) or not finding:
            raise ContextExtractionError(
                "Finding must be a non-empty mapping."
            )

        lines = source_code.splitlines()
        total_lines = len(lines)

        raw_filename = (
            filename
            if isinstance(filename, str) and filename.strip()
            else finding.get("file")
        )
        resolved_filename = (
            raw_filename.strip()
            if isinstance(raw_filename, str) and raw_filename.strip()
            else "<unknown>"
        )

        normalized_finding = self._normalize_finding(finding, resolved_filename)
        warnings: list[str] = []

        raw_line = finding.get("line")
        target_line, line_warning = self._resolve_target_line(
            raw_line, total_lines
        )
        if line_warning is not None:
            warnings.append(line_warning)

        tree: ast.Module | None = None
        syntax_valid = True
        try:
            tree = ast.parse(source_code, filename=resolved_filename)
        except (SyntaxError, ValueError):
            syntax_valid = False
            warnings.append(
                "Source code has invalid Python syntax; "
                "using line-based fallback."
            )

        imports: list[str] = []
        imports_truncated = False
        decorators: list[str] = []
        function_match: _FunctionMatch | None = None
        class_name: str | None = None
        extraction_mode = "surrounding_fallback"

        if tree is not None:
            imports, imports_truncated = _extract_module_imports(
                tree, lines, self.max_import_chars
            )
            if imports_truncated:
                warnings.append(
                    "Module imports exceeded max_import_chars limit "
                    "and were partially omitted."
                )

            if target_line is not None:
                function_match, class_name = _find_enclosing_scope(
                    tree, target_line
                )
            else:
                func_hint = finding.get("function")
                if isinstance(func_hint, str) and func_hint.strip():
                    function_match = _find_function_by_name(
                        tree, func_hint.strip()
                    )
                    if function_match is not None:
                        class_name = function_match.class_name
                        extraction_mode = "ast_function_by_name"

        if function_match is not None:
            cand_start = function_match.start_line
            cand_end = function_match.end_line
            decorators = _extract_decorators(function_match.node, lines)
            if target_line is not None:
                extraction_mode = "ast_function"
        else:
            if not syntax_valid:
                extraction_mode = "syntax_fallback"
            elif target_line is None:
                extraction_mode = "invalid_line_fallback"
            else:
                extraction_mode = "surrounding_fallback"

            if target_line is not None:
                cand_start = max(1, target_line - self.fallback_lines)
                cand_end = min(total_lines, target_line + self.fallback_lines)
            elif (
                isinstance(raw_line, int)
                and not isinstance(raw_line, bool)
                and raw_line > total_lines
            ):
                window = max(1, 2 * self.fallback_lines + 1)
                cand_start = max(1, total_lines - window + 1)
                cand_end = total_lines
            else:
                window = max(1, 2 * self.fallback_lines + 1)
                cand_start = 1
                cand_end = min(total_lines, window)

        start_line, end_line, relevant_code, code_truncated, trunc_warnings = (
            _truncate_window(
                lines=lines,
                cand_start=cand_start,
                cand_end=cand_end,
                target_line=target_line,
                max_chars=self.max_chars,
            )
        )
        warnings.extend(trunc_warnings)

        if code_truncated:
            warnings.append(
                f"Extracted code exceeded max_chars ({self.max_chars}) "
                f"and was truncated to lines {start_line}-{end_line}."
            )

        target_line_content = (
            lines[target_line - 1] if target_line is not None else None
        )

        function_name = (
            function_match.name if function_match is not None else None
        )
        qualified_name = (
            function_match.qualified_name
            if function_match is not None
            else (class_name if class_name is not None else "<module>")
        )
        is_async = (
            function_match.is_async if function_match is not None else False
        )

        return {
            "filename": resolved_filename,
            "finding": normalized_finding,
            "function_name": function_name,
            "qualified_name": qualified_name,
            "class_name": class_name,
            "is_async": is_async,
            "start_line": start_line,
            "end_line": end_line,
            "target_line": target_line,
            "target_line_content": target_line_content,
            "relevant_code": relevant_code,
            "imports": imports,
            "decorators": decorators,
            "truncated": code_truncated or imports_truncated,
            "code_truncated": code_truncated,
            "imports_truncated": imports_truncated,
            "max_chars": self.max_chars,
            "syntax_valid": syntax_valid,
            "extraction_mode": extraction_mode,
            "warnings": warnings,
        }


def extract_context(
    source_code: str,
    finding: Mapping[str, Any],
    filename: str | None = None,
    max_chars: int = DEFAULT_MAX_CHARS,
    fallback_lines: int = DEFAULT_FALLBACK_LINES,
    max_import_chars: int = DEFAULT_MAX_IMPORT_CHARS,
) -> dict[str, Any]:
    """Convenience wrapper to extract context for a single security finding."""

    extractor = ContextExtractor(
        max_chars=max_chars,
        fallback_lines=fallback_lines,
        max_import_chars=max_import_chars,
    )
    return extractor.extract(
        source_code=source_code,
        finding=finding,
        filename=filename,
    )
