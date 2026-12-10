
import networkx as nx

from backend.security_engine.parser import parse_source
from backend.security_engine.graph_builder import (
    SecurityGraphBuilder,
    build_graph
)


def test_graph_type():

    parsed = parse_source("import sqlite3")

    graph = build_graph(parsed)

    assert isinstance(graph, nx.MultiDiGraph)


def test_file_node():

    parsed = parse_source("x = 10", "app.py")

    graph = build_graph(parsed)

    assert "file:app.py" in graph.nodes


def test_import_node():

    parsed = parse_source("import sqlite3")

    graph = build_graph(parsed)

    assert "import:sqlite3" in graph.nodes


def test_function_node():

    parsed = parse_source(
        "def login():\n    pass",
        "app.py"
    )

    graph = build_graph(parsed)

    assert "function:app.py:login" in graph.nodes


def test_endpoint_relationship():

    source = """
@app.route("/login", methods=["POST"])
def login():
    pass
"""

    graph = build_graph(
        parse_source(source, "app.py")
    )

    relationships = [
        data["relationship"]
        for _, _, data in graph.edges(data=True)
    ]

    assert "HANDLED_BY" in relationships


def test_internal_function_call():

    source = """
def authenticate():
    pass

def login():
    authenticate()
"""

    graph = build_graph(
        parse_source(source, "app.py")
    )

    assert graph.has_edge(
        "function:app.py:login",
        "function:app.py:authenticate"
    )


def test_external_function_call():

    source = """
def login():
    cursor.execute(query)
"""

    graph = build_graph(
        parse_source(source, "app.py")
    )

    assert "external:app.py:cursor.execute" in graph


def test_multiple_calls():

    source = """
def login():
    request.form.get("username")
    request.form.get("password")
"""

    graph = build_graph(
        parse_source(source, "app.py")
    )

    assert graph.number_of_edges(
        "function:app.py:login",
        "external:app.py:request.form.get"
    ) == 2


def test_variable_node():

    graph = build_graph(
        parse_source("password = 'demo'", "app.py")
    )

    variables = [
        data for _, data in graph.nodes(data=True)
        if data["type"] == "VARIABLE"
    ]

    assert len(variables) == 1
    assert variables[0]["label"] == "password"


def test_json_export():

    builder = SecurityGraphBuilder()

    builder.build(
        parse_source("x = 10", "app.py")
    )

    result = builder.export_json()

    assert "nodes" in result
    assert "edges" in result
    assert "summary" in result
    assert result["directed"] is True
    assert result["summary"]["total_nodes"] == 2
