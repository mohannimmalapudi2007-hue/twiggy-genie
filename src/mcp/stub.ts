import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { z } from "zod";

export const MCP_TOOL_NAMES = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
] as const;

export function createStubMcpHandler() {
  return createMcpHandler((ctx) => {
    const server = new McpServer({
      name: "twiggy-genie-mcp",
      version: "0.1.0",
    });

    const userId = (ctx.authInfo?.extra?.userId as string | undefined) ?? "anonymous";

    for (const toolName of MCP_TOOL_NAMES) {
      server.registerTool(
        toolName,
        {
          description: `Twiggy Genie tool: ${toolName} (walking skeleton stub)`,
          inputSchema: z.object({}),
        },
        async () => ({
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({ stub: true, tool: toolName, userId }),
            },
          ],
        })
      );
    }

    return server;
  });
}
