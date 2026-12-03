#!/usr/bin/env node
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { readConfig } from "./config.js";
import { createServer, serverInfo } from "./server.js";

async function main() {
  const { values } = parseArgs({
    options: {
      config: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean" },
    },
  });
  if (values.help) {
    process.stdout.write(
      `SalBot Insights ${serverInfo.version}
Usage: salbot-insights-plugin [--config FILE] [--help | --version]
MCP over stdio. Node 24.21 or newer with SQLite 3.51.3 or newer.
  INSIGHTS_DATA_DIR    Persistent directory for warehouses
  INSIGHTS_WAREHOUSE   Warehouse name, e.g. shop-a; connections with the same name share it
  INSIGHTS_TIMEZONE    Report timezone, default Asia/Ho_Chi_Minh
  META_PAGE_TOKEN      Page access token: inbox and posts of that Page
  META_ADS_TOKEN       User or System User token with ads_read (ads_management to pause/reopen)
  META_AD_ACCOUNTS     Ad account IDs, comma separated; default every account the ads token sees
  META_GRAPH_VERSION   Graph API version, default v26.0
--config FILE reads these as strings from a JSON object instead of the environment.
`,
    );
    return;
  }
  if (values.version) {
    process.stdout.write(serverInfo.version + "\n");
    return;
  }
  let environment = process.env;
  if (values.config) {
    try {
      environment = z
        .record(z.string(), z.string())
        .parse(JSON.parse(await readFile(values.config, "utf8")));
    } catch {
      throw new Error(
        "Không đọc được --config. Cần file JSON gồm các giá trị chuỗi; xem --help.",
      );
    }
  }
  const config = readConfig(environment);
  delete process.env.META_PAGE_TOKEN;
  delete process.env.META_ADS_TOKEN;
  const instances = new Set<ReturnType<typeof createServer>>();
  const handle = serveStdio(
    () => {
      const instance = createServer(config);
      instances.add(instance);
      return instance.server;
    },
    { onerror: () => console.error("Kết nối MCP Insights bị gián đoạn.") },
  );
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    void handle
      .close()
      .finally(() => {
        for (const instance of instances) instance.close();
      })
      .catch(() => {
        process.exitCode = 1;
      });
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}

main().catch((error) => {
  console.error(
    error instanceof Error
      ? error.message
      : "Không khởi động được SalBot Insights.",
  );
  process.exitCode = 1;
});
