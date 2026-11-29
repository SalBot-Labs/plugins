#!/usr/bin/env node
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { createServer, readConfig, serverInfo } from "./server.js";

const help = `@salbot/kiotviet-plugin ${serverInfo.version}
Usage: salbot-kiotviet-plugin [--config FILE] [--help | --version]

MCP over stdio. Node.js 22 or newer.
Configuration is read from the MCP process environment.
Optional: --config FILE reads a JSON object instead of the environment.
Configuration:
  KIOTVIET_RETAILER       Store slug (before .kiotviet.vn)
  KIOTVIET_EDITION        retail (default) or fnb
  KIOTVIET_CLIENT_ID      Public API Client ID
  KIOTVIET_CLIENT_SECRET  Public API secret
Alternatively set KIOTVIET_ACCESS_TOKEN instead of the client credentials.
Client credentials refresh automatically; a supplied token does not.
Use one process per store. Never put credentials in tool arguments.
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
  for (const key of [
    "KIOTVIET_CLIENT_ID",
    "KIOTVIET_CLIENT_SECRET",
    "KIOTVIET_ACCESS_TOKEN",
  ])
    delete process.env[key];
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
    error instanceof Error
      ? error.message
      : "Could not start KiotViet MCP server.",
  );
  process.exitCode = 1;
});
