// Adapted from @oliverames/meta-mcp-server 3.0.1; see LICENSE.
import { registerMetaTool } from "../register.js";
import { z } from "zod";
import {
  errorResult,
  formatDate,
  ResponseFormatSchema,
} from "../services/utils.js";
export function registerUtilityTools(server, client) {
  registerMetaTool(
    server,
    client,
    "meta_debug_token",
    {
      title: "Debug Access Token",
      description: `Inspects the current Meta access token to show its type, expiry, permissions, and associated app/user.

Useful for diagnosing "permission denied" errors or checking when a token expires.

No arguments needed — inspects the META_ACCESS_TOKEN configured in your MCP env.`,
      inputSchema: z
        .object({
          response_format: ResponseFormatSchema,
        })
        .strict(),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ response_format }) => {
      try {
        const data = await client.debugToken();
        const info = data.data;
        if (response_format === "json") {
          return {
            content: [{ type: "text", text: JSON.stringify(info, null, 2) }],
          };
        }
        const expiresAt =
          info.expires_at === 0
            ? "No scheduled expiry"
            : info.expires_at
              ? formatDate(info.expires_at)
              : "Unknown";
        const dataAccessExpires = info.data_access_expires_at
          ? formatDate(
              new Date(info.data_access_expires_at * 1000).toISOString(),
            )
          : "Unknown";
        const lines = [
          `# Token Info`,
          "",
          `- **Valid**: ${info.is_valid ? "Yes" : "**NO — token is invalid or expired!**"}`,
          `- **Type**: ${info.type}`,
          `- **App**: ${info.application} (\`${info.app_id}\`)`,
          info.user_id ? `- **User ID**: \`${info.user_id}\`` : "",
          info.profile_id ? `- **Profile ID**: \`${info.profile_id}\`` : "",
          `- **Expires**: ${expiresAt}`,
          `- **Data Access Expires**: ${dataAccessExpires}`,
          "",
          `## Permissions (${info.scopes?.length ?? 0})`,
          "",
          ...(info.scopes?.map((s) => `- \`${s}\``) ?? ["_No scopes_"]),
        ].filter(Boolean);
        if (!info.is_valid) {
          lines.push(
            "",
            "## Action Required",
            "Your token is invalid. Generate a new one at:",
            "https://developers.facebook.com/tools/explorer/",
          );
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
      } catch (error) {
        return errorResult(error);
      }
    },
  );
  registerMetaTool(
    server,
    client,
    "meta_health_check",
    {
      title: "Meta MCP Health Check",
      description: `Checks the health of the Meta MCP server: token status, cached tokens, API connectivity.

Returns: Token validity, number of cached page tokens, Threads token status, and API reachability.`,
      inputSchema: z
        .object({
          response_format: ResponseFormatSchema,
        })
        .strict(),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ response_format }) => {
      try {
        const checks = {};
        // Check if Meta token is configured
        const hasToken = !!client.getUserToken();
        checks["META_ACCESS_TOKEN"] = hasToken
          ? "Configured"
          : "NOT SET — add to MCP env config";
        // Check if Threads token is configured
        checks["THREADS_ACCESS_TOKEN"] = client.hasThreadsToken()
          ? "Configured"
          : "Not set (optional)";
        // Check cached page tokens
        checks["Cached page tokens"] = `${client.getPageTokenCount()} pages`;
        // Check API connectivity
        if (hasToken) {
          try {
            await client.get("/me", { fields: "id" });
            checks["Graph API"] = "Connected";
          } catch {
            checks["Graph API"] = "ERROR — token may be invalid or expired";
          }
        } else {
          checks["Graph API"] = "Skipped (no token)";
        }
        if (client.hasThreadsToken()) {
          try {
            await client.threadsGet("/me", { fields: "id" });
            checks["Threads API"] = "Connected";
          } catch {
            checks["Threads API"] = "ERROR — Threads token may be invalid";
          }
        } else {
          checks["Threads API"] = "Skipped (no token)";
        }
        if (response_format === "json") {
          return {
            content: [{ type: "text", text: JSON.stringify(checks, null, 2) }],
          };
        }
        const lines = [
          `# Meta MCP Health Check`,
          "",
          ...Object.entries(checks).map(
            ([k, v]) =>
              `- **${k}**: ${v.startsWith("ERROR") || v.startsWith("NOT SET") ? `⚠️ ${v}` : `✅ ${v}`}`,
          ),
          "",
          `_Graph API: ${client.getGraphVersion()}_`,
        ];
        return { content: [{ type: "text", text: lines.join("\n") }] };
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
