
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import re

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from backend.ai_engine.api import (
    ai_validation_exception_handler,
    router as ai_router,
)

from backend.security_engine.parser import parse_source
from backend.security_engine.graph_builder import (
    SecurityGraphBuilder
)
from backend.security_engine.gap_detector import (
    SecurityGapDetector
)
from backend.security_engine.risk_analyzer import (
    RiskAnalyzer
)


# 1. Initialize FastAPI

app = FastAPI(
    title="Soteria Security Analysis API",
    description=(
        "Graph-aware static security analysis "
        "for Python applications."
    ),
    version="1.0.0"
)


# 2. Configure local frontend access

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"]
)

app.add_exception_handler(
    RequestValidationError,
    ai_validation_exception_handler,
)
app.include_router(ai_router)


# 3. Define request schema

class SourceRequest(BaseModel):

    filename: str = Field(
        default="app.py",
        min_length=4,
        max_length=128
    )

    source_code: str = Field(
        min_length=1,
        max_length=200000
    )

    include_bandit: bool = True

    @field_validator("filename")
    @classmethod
    def validate_filename(cls, value):

        if not re.fullmatch(
            r"[A-Za-z0-9_-][A-Za-z0-9_.-]*\.py",
            value
        ):
            raise ValueError(
                "Provide a simple Python filename."
            )

        return value


# 4. Backend information

@app.get("/")
def root():

    return {
        "project": "Soteria",
        "service": "Security Analysis API",
        "version": "1.0.0",
        "documentation": "/docs"
    }


# 5. Health check

@app.get("/health")
def health():

    return {
        "status": "healthy",
        "service": "security-engine"
    }


# 6. Complete security analysis

@app.post("/api/analyze")
def analyze_source(request: SourceRequest):

    try:

        # Store source temporarily.
        # Never execute submitted source code.

        with TemporaryDirectory(
            prefix="soteria_"
        ) as directory:

            file_path = (
                Path(directory) / "source.py"
            )

            file_path.write_text(
                request.source_code,
                encoding="utf-8"
            )

            analyzer = RiskAnalyzer()

            report = analyzer.scan(
                file_path,
                include_bandit=request.include_bandit
            )

            # Replace temporary paths with
            # the original logical filename.

            vulnerabilities = []
            gaps = []

            for finding in report["findings"]:

                finding["file"] = request.filename

                if finding["category"] == "VULNERABILITY":
                    vulnerabilities.append(finding)

                elif finding["category"] == "SECURITY_GAP":
                    gaps.append(finding)

            # Regenerate IDs using stable filenames.

            analyzer.analyze(
                vulnerabilities,
                gaps
            )

            report["file"] = request.filename

            report["findings"] = analyzer.findings

            report["summary"] = (
                analyzer.get_summary()
            )

            report["remediation_requirements"] = (
                analyzer.generate_requirements()
            )

            return report

    except SyntaxError as error:

        raise HTTPException(
            status_code=400,
            detail={
                "message": "Invalid Python syntax",
                "line": error.lineno
            }
        ) from error

    except subprocess.TimeoutExpired as error:

        raise HTTPException(
            status_code=504,
            detail="Security analysis timed out."
        ) from error

    except (
        OSError,
        RuntimeError,
        UnicodeError,
        ValueError,
        KeyError,
        RecursionError
    ) as error:

        raise HTTPException(
            status_code=500,
            detail="Security analysis failed."
        ) from error


# 7. Generate security graph

@app.post("/api/graph")
def generate_graph(request: SourceRequest):

    try:

        parsed_data = parse_source(
            request.source_code,
            request.filename
        )

        builder = SecurityGraphBuilder()

        builder.build(parsed_data)

        return builder.export_json()

    except SyntaxError as error:

        raise HTTPException(
            status_code=400,
            detail={
                "message": "Invalid Python syntax",
                "line": error.lineno
            }
        ) from error

    except (ValueError, RecursionError) as error:

        raise HTTPException(
            status_code=400,
            detail="Unable to parse source code."
        ) from error


# 8. Retrieve security rules

@app.get("/api/rules")
def get_security_rules():

    detector = SecurityGapDetector()

    return {
        "total_rules": len(detector.rules),
        "rules": detector.rules
    }
