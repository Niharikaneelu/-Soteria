
import ast
import json
import tokenize
from pathlib import Path


class SourceCodeParser(ast.NodeVisitor):

    def __init__(self):
        self.imports = []
        self.functions = []
        self.classes = []
        self.routes = []
        self.calls = []
        self.variables = []
        self.scope = []

    def current_scope(self):
        return ".".join(self.scope) or "<module>"

    # Extract import statements
    def visit_Import(self, node):
        for alias in node.names:
            self.imports.append({
                "module": alias.name,
                "alias": alias.asname,
                "line": node.lineno
            })

        self.generic_visit(node)

    # Extract from-import statements
    def visit_ImportFrom(self, node):
        for alias in node.names:
            self.imports.append({
                "module": "." * node.level + (node.module or ""),
                "name": alias.name,
                "alias": alias.asname,
                "line": node.lineno
            })

        self.generic_visit(node)

    # Extract classes
    def visit_ClassDef(self, node):
        qualified_name = ".".join(self.scope + [node.name])

        self.classes.append({
            "name": node.name,
            "qualified_name": qualified_name,
            "bases": [ast.unparse(base) for base in node.bases],
            "line": node.lineno
        })

        self.scope.append(node.name)
        self.generic_visit(node)
        self.scope.pop()

    # Extract functions and parameters
    def visit_FunctionDef(self, node):
        qualified_name = ".".join(self.scope + [node.name])

        args = node.args
        parameters = [
            arg.arg for arg in
            args.posonlyargs + args.args + args.kwonlyargs
        ]

        if args.vararg:
            parameters.append("*" + args.vararg.arg)

        if args.kwarg:
            parameters.append("**" + args.kwarg.arg)

        self.functions.append({
            "name": node.name,
            "qualified_name": qualified_name,
            "parameters": parameters,
            "decorators": [
                ast.unparse(d) for d in node.decorator_list
            ],
            "line": node.lineno,
            "end_line": node.end_lineno,
            "is_async": isinstance(node, ast.AsyncFunctionDef)
        })

        self.extract_routes(node, qualified_name)

        self.scope.append(node.name)

        for statement in node.body:
            self.visit(statement)

        self.scope.pop()

    # Support asynchronous functions
    visit_AsyncFunctionDef = visit_FunctionDef

    # Extract Flask routes
    def extract_routes(self, node, qualified_name):
        for decorator in node.decorator_list:

            if not isinstance(decorator, ast.Call):
                continue

            if not isinstance(decorator.func, ast.Attribute):
                continue

            route_type = decorator.func.attr

            if route_type not in (
                "route", "get", "post",
                "put", "delete", "patch"
            ):
                continue

            path = None

            if decorator.args:
                path = ast.unparse(decorator.args[0])

                if isinstance(decorator.args[0], ast.Constant):
                    path = decorator.args[0].value

            methods = (
                ["GET"] if route_type == "route"
                else [route_type.upper()]
            )

            for keyword in decorator.keywords:
                if keyword.arg == "methods":
                    try:
                        methods = ast.literal_eval(keyword.value)
                    except (ValueError, SyntaxError):
                        methods = ["UNKNOWN"]

                if keyword.arg == "rule":
                    path = (
                        keyword.value.value
                        if isinstance(keyword.value, ast.Constant)
                        else ast.unparse(keyword.value)
                    )

            self.routes.append({
                "path": path,
                "methods": methods,
                "function": qualified_name,
                "line": decorator.lineno
            })

    # Extract function calls
    def visit_Call(self, node):
        self.calls.append({
            "caller": self.current_scope(),
            "callee": ast.unparse(node.func),
            "arguments": [
                ast.unparse(arg) for arg in node.args
            ],
            "keywords": [
                ast.unparse(keyword)
                for keyword in node.keywords
            ],
            "line": node.lineno
        })

        self.generic_visit(node)

    # Extract variable assignments
    def visit_Assign(self, node):
        for target in node.targets:
            self.variables.append({
                "name": ast.unparse(target),
                "value": ast.unparse(node.value),
                "scope": self.current_scope(),
                "line": node.lineno
            })

        self.generic_visit(node)

    # Extract annotated assignments
    def visit_AnnAssign(self, node):
        self.variables.append({
            "name": ast.unparse(node.target),
            "value": (
                ast.unparse(node.value)
                if node.value is not None else None
            ),
            "scope": self.current_scope(),
            "line": node.lineno
        })

        self.generic_visit(node)

    # Return structured analysis
    def get_result(self):
        return {
            "imports": self.imports,
            "classes": self.classes,
            "functions": self.functions,
            "routes": self.routes,
            "calls": self.calls,
            "variables": self.variables
        }


def parse_source(source_code, filename="<unknown>"):
    tree = ast.parse(source_code, filename=filename)

    parser = SourceCodeParser()
    parser.visit(tree)

    return {
        "file": filename,
        **parser.get_result()
    }


def parse_file(file_path):
    path = Path(file_path)

    with tokenize.open(str(path)) as file:
        source_code = file.read()

    return parse_source(source_code, str(path))


if __name__ == "__main__":
    import argparse

    cli = argparse.ArgumentParser(
        description="Soteria source code parser"
    )

    cli.add_argument("file", help="Python file to analyse")
    args = cli.parse_args()

    try:
        result = parse_file(args.file)
        print(json.dumps(result, indent=4))

    except (OSError, SyntaxError, UnicodeError) as error:
        cli.exit(1, f"Parsing failed: {error}\n")
