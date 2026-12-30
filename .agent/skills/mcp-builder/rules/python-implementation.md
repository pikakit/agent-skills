---
title: Python MCP Server Implementation with FastMCP
summary: Build Python MCP servers with mcp.server.fastmcp.FastMCP, ToolAnnotations, Pydantic structured outputs, workspace root confinement, stderr-only logging, and stdio or streamable-http transport.
kind: code
impact: high
tags: [mcp, python, fastmcp, implementation]
applies_to: [mcp-builder]
last_reviewed: "2026-12-30"
sources:
  - title: MCP Build a Server Guide
    url: https://modelcontextprotocol.io/docs/develop/build-server
  - title: MCP 2025-11-25 Tools Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/server/tools
---

# Python MCP Server Implementation with FastMCP

Use the official Python `mcp` SDK (`mcp.server.fastmcp.FastMCP`) with typed Pydantic models (automatically producing `outputSchema` and `structuredContent`), explicit `ToolAnnotations`, path/tenant confinement, and `logging` directed strictly to `sys.stderr`.

## Incorrect

```python
# BAD: print() corrupts stdio stdout, arbitrary path read, unbounded bytes, no annotations
@mcp.tool()
def read_any_file(path: str) -> str:
    print(f"Reading {path}")  # Breaks stdio JSON-RPC stream!
    return open(path).read()  # Path traversal + unbounded memory + unclosed handle
```

Writing to `stdout` breaks `stdio` JSON-RPC framing; accepting arbitrary paths enables traversal (`../../etc/passwd`); returning raw strings omits structured schemas and size limits.

## Correct

```python
import logging
import sys
from pathlib import Path
from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

logging.basicConfig(stream=sys.stderr, level=logging.INFO)
logger = logging.getLogger("workspace-mcp")

ROOT = Path("workspace").resolve()
MAX_BYTES = 100_000
mcp = FastMCP("workspace-reader")

class FileExcerpt(BaseModel):
    relative_path: str = Field(description="Path relative to workspace root")
    content: str = Field(description="UTF-8 file contents within size limit")
    byte_length: int

def read_project_text(relative_path: str) -> FileExcerpt:
    """Pure domain function testable without MCP transport."""
    target = (ROOT / relative_path).resolve()
    if target == ROOT or ROOT not in target.parents or not target.is_file():
        raise ValueError("Path must resolve to a file inside the workspace root.")
    raw = target.read_bytes()
    if len(raw) > MAX_BYTES:
        raise ValueError(f"File exceeds {MAX_BYTES}-byte response limit.")
    return FileExcerpt(
        relative_path=target.relative_to(ROOT).as_posix(),
        content=raw.decode("utf-8"),
        byte_length=len(raw),
    )

@mcp.tool(
    annotations=ToolAnnotations(
        readOnlyHint=True,
        destructiveHint=False,
        idempotentHint=True,
        openWorldHint=False,
    )
)
def get_workspace_file(relative_path: str) -> FileExcerpt:
    """Read a bounded UTF-8 text file inside the configured workspace."""
    logger.info("reading workspace file=%s", relative_path)
    return read_project_text(relative_path)

if __name__ == "__main__":
    # Use transport="stdio" locally or transport="streamable-http" behind OAuth 2.1 + Origin checks
    mcp.run(transport="stdio")
```

## Verification

- Unit-test `read_project_text` against `../` traversal, symlink escapes outside `ROOT`, missing files, invalid UTF-8, and `>MAX_BYTES` payloads.
- Run client protocol tests confirming `tools/list` advertises `outputSchema` and `ToolAnnotations`, `tools/call` emits `structuredContent`, and zero diagnostic lines appear on `stdout`.
