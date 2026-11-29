import { CallToolResultSchema } from "@modelcontextprotocol/core";
import type { McpServer, ToolAnnotations } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { MetaApiClient, formatApiError } from "./client.js";

interface ToolConfig {
  title?: string;
  description: string;
  inputSchema: z.ZodObject;
  annotations?: ToolAnnotations;
}

// Keep credential redaction and cancellation at the boundary of every inherited tool.
export function registerMetaTool(
  server: McpServer,
  client: MetaApiClient,
  name: string,
  config: ToolConfig,
  handler: (args: Record<string, unknown>) => Promise<unknown>,
): void {
  server.registerTool(name, config, async (args, context) => {
    try {
      const result = CallToolResultSchema.parse(
        client.clean(
          await client.run(context.mcpReq.signal, () => handler(args)),
        ),
      );
      if (
        !result.isError &&
        result.content?.length === 1 &&
        result.content[0]?.type === "text"
      ) {
        const text = result.content[0].text;
        try {
          const data: unknown = JSON.parse(text);
          return { ...result, structuredContent: { data } };
        } catch {
          /* The explicitly requested Markdown format remains text content. */
        }
      }
      return result;
    } catch (error) {
      return {
        isError: true,
        content: [
          { type: "text", text: String(client.clean(formatApiError(error))) },
        ],
      };
    }
  });
}
