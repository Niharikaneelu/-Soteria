
import json
import argparse
import networkx as nx

from backend.security_engine.parser import parse_file


class SecurityGraphBuilder:

    def __init__(self):
        self.graph = nx.MultiDiGraph()

    def add_node(self, node_id, node_type, label, **attributes):
        self.graph.add_node(
            node_id,
            type=node_type,
            label=label,
            **attributes
        )

    def add_edge(self, source, target, relationship, **attributes):
        self.graph.add_edge(
            source,
            target,
            relationship=relationship,
            **attributes
        )

    def build(self, parsed_data):

        # Reset graph for each analysis
        self.graph = nx.MultiDiGraph()

        filename = parsed_data["file"]
        file_id = f"file:{filename}"

        self.add_node(
            file_id,
            "FILE",
            filename
        )

        scopes = {"<module>": file_id}

        # 1. Create import nodes
        for item in parsed_data["imports"]:

            module = item["module"]
            name = item.get("name")

            label = f"{module}.{name}" if name else module
            import_id = f"import:{label}"

            self.add_node(
                import_id,
                "IMPORT",
                label,
                module=module
            )

            self.add_edge(
                file_id,
                import_id,
                "IMPORTS",
                line=item["line"]
            )

        # 2. Create class nodes
        for item in parsed_data["classes"]:

            name = item["qualified_name"]
            class_id = f"class:{filename}:{name}"

            self.add_node(
                class_id,
                "CLASS",
                name,
                line=item["line"],
                bases=item["bases"]
            )

            scopes[name] = class_id

        # 3. Create function nodes
        for item in parsed_data["functions"]:

            name = item["qualified_name"]
            function_id = f"function:{filename}:{name}"

            self.add_node(
                function_id,
                "FUNCTION",
                name,
                parameters=item["parameters"],
                decorators=item["decorators"],
                line=item["line"],
                end_line=item["end_line"],
                is_async=item["is_async"]
            )

            scopes[name] = function_id

        # Connect classes and functions to parent scopes
        for name, node_id in scopes.items():

            if name == "<module>":
                continue

            parent_name = name.rpartition(".")[0]

            parent_id = scopes.get(parent_name, file_id)

            self.add_edge(
                parent_id,
                node_id,
                "CONTAINS"
            )

        # 4. Create endpoint nodes
        for item in parsed_data["routes"]:

            path = item["path"]
            methods = item["methods"]

            endpoint_id = (
                f"endpoint:{filename}:"
                f"{item['function']}:{item['line']}"
            )

            self.add_node(
                endpoint_id,
                "ENDPOINT",
                str(path),
                path=path,
                methods=methods,
                line=item["line"]
            )

            self.add_edge(
                file_id,
                endpoint_id,
                "CONTAINS"
            )

            handler_id = scopes.get(item["function"])

            if handler_id:
                self.add_edge(
                    endpoint_id,
                    handler_id,
                    "HANDLED_BY"
                )

        # 5. Create variable nodes
        for item in parsed_data["variables"]:

            name = item["name"]
            scope = item["scope"]

            variable_id = (
                f"variable:{filename}:"
                f"{scope}:{name}:{item['line']}"
            )

            self.add_node(
                variable_id,
                "VARIABLE",
                name,
                value=item["value"],
                scope=scope,
                line=item["line"]
            )

            scope_id = scopes.get(scope, file_id)

            self.add_edge(
                scope_id,
                variable_id,
                "ASSIGNS",
                line=item["line"]
            )

        # 6. Create function-call relationships
        for item in parsed_data["calls"]:

            caller = item["caller"]
            callee = item["callee"]

            caller_id = scopes.get(caller, file_id)

            # Resolve simple same-file function names
            candidate = scopes.get(callee)

            if (
                candidate
                and self.graph.nodes[candidate]["type"]
                == "FUNCTION"
            ):
                callee_id = candidate

            else:
                callee_id = f"external:{filename}:{callee}"

                if callee_id not in self.graph:
                    self.add_node(
                        callee_id,
                        "EXTERNAL_CALL",
                        callee
                    )

            self.add_edge(
                caller_id,
                callee_id,
                "CALLS",
                line=item["line"],
                arguments=item["arguments"],
                keywords=item["keywords"]
            )

        return self.graph

    def get_summary(self):

        node_types = {}
        edge_types = {}

        for _, data in self.graph.nodes(data=True):

            node_type = data["type"]

            node_types[node_type] = (
                node_types.get(node_type, 0) + 1
            )

        for _, _, data in self.graph.edges(data=True):

            relationship = data["relationship"]

            edge_types[relationship] = (
                edge_types.get(relationship, 0) + 1
            )

        return {
            "total_nodes": self.graph.number_of_nodes(),
            "total_edges": self.graph.number_of_edges(),
            "node_types": node_types,
            "edge_types": edge_types
        }

    def export_json(self):

        return {
            "directed": self.graph.is_directed(),
            "multigraph": self.graph.is_multigraph(),

            "nodes": [
                {
                    "id": node_id,
                    **attributes
                }
                for node_id, attributes
                in self.graph.nodes(data=True)
            ],

            "edges": [
                {
                    "source": source,
                    "target": target,
                    "key": key,
                    **attributes
                }
                for source, target, key, attributes
                in self.graph.edges(keys=True, data=True)
            ],

            "summary": self.get_summary()
        }


def build_graph(parsed_data):

    builder = SecurityGraphBuilder()

    return builder.build(parsed_data)


if __name__ == "__main__":

    cli = argparse.ArgumentParser(
        description="Soteria Application Security Graph"
    )

    cli.add_argument(
        "file",
        help="Python source file to analyse"
    )

    args = cli.parse_args()

    try:
        parsed_data = parse_file(args.file)

        builder = SecurityGraphBuilder()

        builder.build(parsed_data)

        print(json.dumps(
            builder.export_json(),
            indent=4
        ))

    except (OSError, SyntaxError, UnicodeError) as error:
        cli.exit(1, f"Graph construction failed: {error}\n")
