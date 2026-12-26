import crypto from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextResponse } from "next/server";
import { ensureDbConfigured } from "@/lib/api-helpers";
import { createSprint12McpServer } from "@/lib/mcp-server";

export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, mcp-session-id, mcp-protocol-version",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyMcpAuth(request: Request): NextResponse | null {
  const expectedKey = process.env.MCP_API_KEY?.trim();
  if (!expectedKey) {
    return NextResponse.json(
      { error: "MCP_API_KEY is not configured" },
      { status: 503, headers: CORS_HEADERS },
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const queryToken = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  const provided = bearerToken || queryToken;

  if (!provided || !safeEqual(provided, expectedKey)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: CORS_HEADERS },
    );
  }
  return null;
}

async function handleMcpRequest(request: Request): Promise<Response> {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return withCors(unconfigured);

  const unauthorized = verifyMcpAuth(request);
  if (unauthorized) return unauthorized;

  const server = createSprint12McpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    return withCors(response);
  } catch (err) {
    console.error("MCP HTTP handler error:", err);
    return NextResponse.json(
      { error: "Internal MCP server error" },
      { status: 500, headers: CORS_HEADERS },
    );
  } finally {
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  return handleMcpRequest(request);
}

export async function GET(request: Request) {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request) {
  return handleMcpRequest(request);
}
