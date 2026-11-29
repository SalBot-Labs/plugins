#!/usr/bin/env node
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { createServer, readConfig, serverInfo } from "./server.js";

const help = `@salbot/meta-plugin ${serverInfo.version}
Usage: salbot-meta-plugin [--config FILE] [--help | --version]

MCP over stdio. Node.js 22 or newer.
Configuration is read from the MCP process environment.
Optional: --config FILE reads a JSON object instead of the environment.
Configuration:
  META_ACCESS_TOKEN       Meta User/System User access token
  THREADS_ACCESS_TOKEN    Separate token for Threads tools (optional)
  META_GRAPH_API_VERSION  Version, default v26.0
Use a token with permissions for the tools you need. Page tokens are cached
in memory after meta_list_pages. Set a replacement token and restart when
it expires. For Threads-only use, only THREADS_ACCESS_TOKEN is required.
`;

async function main() {
  const { values } = parseArgs({
    options: {
      config: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean" },
    },
  });
  if (values.help) {
    process.stdout.write(help);
    return;
  }
  if (values.version) {
    process.stdout.write(`${serverInfo.version}\n`);
    return;
  }
  let environment = process.env;
  if (values.config !== undefined) {
    try {
      environment = z
        .record(z.string(), z.string())
        .parse(JSON.parse(await readFile(values.config, "utf8")));
    } catch {
      throw new Error(
        "Could not read --config. Provide a readable JSON file with string configuration values; see --help.",
      );
    }
  }
  const config = readConfig(environment);
  delete process.env.META_ACCESS_TOKEN;
  delete process.env.THREADS_ACCESS_TOKEN;
  const handle = serveStdio(() => createServer(config), {
    onerror: () => console.error("MCP transport error."),
  });
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    void handle.close().catch(() => {
      process.exitCode = 1;
    });
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Could not start Meta MCP server.",
  );
  process.exitCode = 1;
});
