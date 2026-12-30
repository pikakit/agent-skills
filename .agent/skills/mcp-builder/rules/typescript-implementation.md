---
title: TypeScript MCP Server Implementation
summary: Build TypeScript MCP servers with @modelcontextprotocol/sdk McpServer, StdioServerTransport or StreamableHTTPServerTransport, Zod input/output schemas, tool annotations, structuredContent, and stderr-only logging.
kind: code
impact: high
tags: [mcp, typescript, implementation, sdk]
applies_to: [mcp-builder]
last_reviewed: "2026-12-30"
sources:
  - title: MCP Build a Server Guide
    url: https://modelcontextprotocol.io/docs/develop/build-server
  - title: MCP 2025-11-25 Tools Specification
    url: https://modelcontextprotocol.io/specification/2025-11-25/server/tools
---

# TypeScript MCP Server Implementation

Use `@modelcontextprotocol/sdk` (`McpServer`, `StdioServerTransport`, or `StreamableHTTPServerTransport`) with Zod schemas, explicit `annotations`, `outputSchema` + `structuredContent`, `isError: true` for domain errors, and `console.error` (stderr) only.

## Incorrect

```typescript
// BAD: stdout console.log breaks stdio JSON-RPC, shell exec, no annotations or outputSchema
server.tool('run_query', { cmd: z.string() }, async ({ cmd }) => {
  console.log('running:', cmd); // CORRUPTS stdio framing!
  const out = execSync(cmd).toString(); // Arbitrary command execution + unbounded output
  return { content: [{ type: 'text', text: out }] };
});
```

Logging to `stdout` breaks `stdio` clients immediately, shell execution removes argument boundaries, and omitting `annotations`/`outputSchema` hides side-effect risk and output structure.

## Correct

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const server = new McpServer({ name: 'report-server', version: '1.0.0' });

const ReportOutput = z.object({
  report: z.enum(['daily', 'weekly']),
  summary: z.string(),
  rowCount: z.number().int().nonnegative(),
});

server.registerTool(
  'get_report_summary',
  {
    title: 'Get Report Summary',
    description: 'Return a bounded summary for an allowed operational report.',
    inputSchema: {
      report: z.enum(['daily', 'weekly']).describe('Allowed report identifier'),
    },
    outputSchema: ReportOutput.shape,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ report }, extra) => {
    try {
      const data = await loadReport(report, { signal: extra.signal });
      const structured = ReportOutput.parse(data);
      return {
        content: [{ type: 'text', text: JSON.stringify(structured) }],
        structuredContent: structured,
      };
    } catch (err) {
      console.error('[report-server] loadReport failed', { report, err: String(err) });
      return {
        isError: true,
        content: [{ type: 'text', text: `Unable to load ${report} report.` }],
      };
    }
  },
);

// For local CLI/IDE tools use StdioServerTransport; for remote HTTPS use StreamableHTTPServerTransport
// with Origin validation and OAuth 2.1 middleware on the HTTP server.
await server.connect(new StdioServerTransport());
```

For remote servers, mount `StreamableHTTPServerTransport` behind HTTPS with `Origin` allowlist checks, OAuth 2.1 token validation (`iss`, `aud`, scopes), `Mcp-Session-Id` lifecycle handling, and bounded request body limits.

## Verification

- Compile with strict TypeScript (`tsc --noEmit`) and verify domain helpers independently of the MCP transport.
- Run protocol integration tests (via `InMemoryTransport` or MCP Inspector) covering `initialize`, `tools/list` annotations/schemas, `structuredContent` validation, `isError: true` error responses, `AbortSignal` cancellation, and zero non-JSON-RPC bytes on `stdout`.
