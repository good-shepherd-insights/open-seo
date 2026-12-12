import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { describeError, asAppError } from "@/server/lib/errors";
import { statusForAppError } from "@/server/lib/http-errors";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import {
  apiKeyErrorResponse,
  authenticateApiKey,
  getApiKey,
} from "@/server/mcp/api-key-auth";
import { createMcpToolContext, type ToolContext } from "@/server/mcp/context";
import { instrumentMcpToolHandler } from "@/server/mcp/instrumentation";
import { objectSchema } from "@/server/mcp/output-schemas";
import {
  registerOpenSeoTools,
  type OpenSeoToolDefinition,
  type ToolArgs,
  type ToolSchema,
} from "@/server/mcp/server";

// The REST API (/api/v1/{tool}): every OpenSEO tool, as the MCP server and
// the Every App gateway serve it, called with a JSON body and an API key. A
// tool added to registerOpenSeoTools is served here with no change.

type RestTool = {
  name: string;
  title?: string;
  description?: string;
  input: z.ZodType;
  output: z.ZodType | undefined;
  run: (args: unknown, context: ToolContext) => Promise<CallToolResult>;
};

function restTool<Input extends ToolSchema>(
  tool: OpenSeoToolDefinition<Input>,
): RestTool {
  const output = objectSchema(tool.config.outputSchema);
  const handler = instrumentMcpToolHandler(tool.name, output, tool.handler);
  return {
    name: tool.name,
    title: tool.config.title,
    description: tool.config.description,
    input: objectSchema(tool.config.inputSchema),
    output,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- handleRestToolRequest validates args against this tool's own input schema first
    run: async (args, context) => handler(args as ToolArgs<Input>, context),
  };
}

let registry: Map<string, RestTool> | undefined;

/** Every tool by name, built once per isolate. */
export function restTools() {
  if (!registry) {
    const tools = new Map<string, RestTool>();
    registerOpenSeoTools((tool) => {
      tools.set(tool.name, restTool(tool));
    });
    registry = tools;
  }
  return registry;
}

/** The one error shape, also used by the API key refusals. */
function restError(status: number, error: string, description: string) {
  return Response.json({ error, error_description: description }, { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOf(result: CallToolResult) {
  return result.content
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n\n");
}

/** POST /api/v1/{tool}: runs the tool as the API key's user, in its org. */
export async function handleRestToolRequest(
  request: Request,
  toolName: string,
  env: unknown,
): Promise<Response> {
  // API keys exist only where Better Auth signs people in.
  if (!(await isHostedServerAuthMode())) {
    return restError(404, "not_found", "The REST API needs hosted mode.");
  }
  const apiKey = getApiKey(request);
  if (!apiKey) return apiKeyErrorResponse(null);

  try {
    const props = await authenticateApiKey(apiKey, request, env);
    if (props instanceof Response) return props;
    const tool = restTools().get(toolName);
    if (!tool) {
      return restError(404, "unknown_tool", `No tool named ${toolName}.`);
    }
    const body: unknown = await request.json().catch(() => undefined);
    if (!isRecord(body)) {
      return restError(400, "invalid_request", "Send a JSON object body.");
    }
    const args = tool.input.safeParse(body);
    if (!args.success) {
      return restError(400, "invalid_request", z.prettifyError(args.error));
    }
    const result = await tool.run(args.data, createMcpToolContext({}, props));
    if (result.isError) {
      return restError(422, "tool_error", textOf(result) || "The tool failed.");
    }
    return Response.json(
      isRecord(result.structuredContent)
        ? result.structuredContent
        : { text: textOf(result) },
    );
  } catch (error) {
    const appError = asAppError(error);
    if (appError) {
      return restError(
        statusForAppError(appError.code),
        appError.code.toLowerCase(),
        appError.message,
      );
    }
    console.error(`[rest-api] 500 (${toolName}): ${describeError(error)}`);
    return restError(500, "internal_error", "The request failed.");
  }
}
