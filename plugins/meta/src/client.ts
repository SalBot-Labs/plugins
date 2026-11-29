import { AsyncLocalStorage } from "node:async_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { GRAPH_API_VERSION, THREADS_API_BASE } from "./constants.js";
import { z } from "zod";

export interface MetaConfig {
  accessToken: string;
  threadsToken?: string;
  graphVersion: string;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): MetaConfig {
  const parsed = z
    .object({
      accessToken: z.string(),
      threadsToken: z.string().min(1).optional(),
      graphVersion: z.string().regex(/^v[0-9]+\.[0-9]+$/),
    })
    .refine((value) => Boolean(value.accessToken || value.threadsToken))
    .safeParse({
      accessToken: env.META_ACCESS_TOKEN?.trim() ?? "",
      threadsToken: env.THREADS_ACCESS_TOKEN?.trim() || undefined,
      graphVersion: env.META_GRAPH_API_VERSION ?? GRAPH_API_VERSION,
    });
  if (!parsed.success)
    throw new Error(
      "Set META_ACCESS_TOKEN or THREADS_ACCESS_TOKEN in --config or the MCP process environment. META_GRAPH_API_VERSION must look like v26.0. See --help.",
    );
  return parsed.data;
}

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: number,
    readonly subcode?: number,
  ) {
    super(message);
    this.name = "MetaApiError";
  }
}

export function formatApiError(error: unknown): string {
  if (error instanceof MetaApiError) {
    const prefix = `Meta API error${error.status ? ` (HTTP ${error.status})` : ""}${error.code ? ` [${error.code}${error.subcode ? `/${error.subcode}` : ""}]` : ""}: `;
    if (error.code === 190 && error.subcode === 2069032)
      return (
        prefix +
        "This operation needs the owning Page token. Call meta_list_pages and pass the matching page_id; this does not necessarily mean the User token expired."
      );
    if (error.code === 190 || error.status === 401)
      return (
        prefix +
        "The access token was rejected. Update META_ACCESS_TOKEN (THREADS_ACCESS_TOKEN for Threads) in your MCP configuration and restart this server."
      );
    if (error.code === 10 || error.code === 200 || error.status === 403)
      return (
        prefix +
        "Check the app permissions and your access to this Page/ad account. " +
        error.message
      );
    return prefix + error.message;
  }
  return error instanceof Error
    ? error.message
    : "Could not complete the Meta request.";
}

const secretFields = new Set([
  "access_token",
  "appsecret_proof",
  "client_secret",
  "input_token",
  "refresh_token",
  "authorization",
]);

export class MetaApiClient {
  private readonly pageTokens = new Map<string, string>();
  private readonly secrets: Set<string>;
  private readonly requests = new AsyncLocalStorage<AbortSignal>();

  constructor(private readonly config: MetaConfig) {
    this.secrets = new Set(
      [config.accessToken, config.threadsToken].filter(
        (token): token is string => Boolean(token),
      ),
    );
  }

  run<T>(signal: AbortSignal, call: () => Promise<T>): Promise<T> {
    return this.requests.run(signal, call);
  }

  clean(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((item) => this.clean(item));
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value)
          .filter(([key]) => !secretFields.has(key.toLowerCase()))
          .map(([key, item]) => [key, this.clean(item)]),
      );
    if (typeof value !== "string") return value;
    let text = value;
    if (["{", "["].includes(text.trimStart()[0] ?? "")) {
      try {
        text = JSON.stringify(this.clean(JSON.parse(text)));
      } catch {
        /* Plain text need not be JSON. */
      }
    }
    if (URL.canParse(text)) {
      const url = new URL(text);
      for (const key of [...url.searchParams.keys()])
        if (secretFields.has(key.toLowerCase())) url.searchParams.delete(key);
      text = url.toString();
    }
    for (const secret of [...this.secrets].sort(
      (a, b) => b.length - a.length,
    )) {
      text = text
        .replaceAll(secret, "[redacted]")
        .replaceAll(encodeURIComponent(secret), "[redacted]");
    }
    return text;
  }

  cachePageToken(pageId: string, token: string): void {
    if (!token) return;
    this.pageTokens.set(pageId, token);
    this.secrets.add(token);
  }

  requirePageToken(pageId: string): string {
    const token = this.pageTokens.get(pageId);
    if (!token)
      throw new Error(
        "No token cached for this Page. Call meta_list_pages, including further pages if needed, and use a Page ID from its results.",
      );
    return token;
  }

  get(path: string, params: Record<string, unknown> = {}) {
    return this.request("GET", path, this.config.accessToken, params);
  }

  async getWithToken(
    path: string,
    token: string,
    params: Record<string, unknown> = {},
  ) {
    try {
      return await this.request("GET", path, token, params);
    } catch (error) {
      const pages = [...this.pageTokens].filter(
        ([, cached]) => cached === token,
      );
      if (
        !(error instanceof MetaApiError) ||
        error.code !== 190 ||
        error.subcode !== 2069032 ||
        pages.length !== 1
      )
        throw error;
      const pageId = pages[0]![0];
      const freshToken = await this.refreshPageToken(pageId, token);
      return this.request("GET", path, freshToken, params);
    }
  }

  private async refreshPageToken(
    pageId: string,
    staleToken: string,
  ): Promise<string> {
    let after: string | undefined;
    const seen = new Set<string>();
    for (let page = 0; page < 10; page++) {
      const result = await this.get("/me/accounts", {
        fields: "id,access_token",
        limit: 100,
        after,
      });
      const entries = Array.isArray(result.data) ? result.data : [];
      const match = entries.find((entry) => entry.id === pageId);
      if (typeof match?.access_token === "string" && match.access_token) {
        const current = this.pageTokens.get(pageId);
        const fresh =
          current && current !== staleToken ? current : match.access_token;
        this.cachePageToken(pageId, fresh);
        return fresh;
      }
      const paging = result.paging as
        { next?: string; cursors?: { after?: string } } | undefined;
      const cursor = paging?.cursors?.after;
      if (!paging?.next || !cursor || seen.has(cursor)) break;
      seen.add(cursor);
      after = cursor;
    }
    throw new Error(
      "Could not refresh this Page token. Call meta_list_pages to verify the current Page grant.",
    );
  }

  getUserToken(): string {
    return this.config.accessToken;
  }
  getPageToken(pageId: string): string | undefined {
    return this.pageTokens.get(pageId);
  }
  getPageTokenCount(): number {
    return this.pageTokens.size;
  }
  getGraphVersion(): string {
    return this.config.graphVersion;
  }
  hasThreadsToken(): boolean {
    return Boolean(this.config.threadsToken);
  }

  debugToken() {
    return this.request(
      "GET",
      "/debug_token",
      this.config.accessToken,
      { input_token: this.config.accessToken },
      false,
      true,
    );
  }

  threadsGet(path: string, params: Record<string, unknown> = {}) {
    return this.request("GET", path, this.requireThreadsToken(), params, true);
  }

  threadsPost(path: string, fields: Record<string, unknown> = {}) {
    return this.request("POST", path, this.requireThreadsToken(), fields, true);
  }

  threadsDelete(path: string) {
    return this.request("DELETE", path, this.requireThreadsToken(), {}, true);
  }

  async publishThreadsContainer(userId: string, containerId: string) {
    const status = await this.pollContainerStatus(containerId, "threads");
    if (status !== "FINISHED")
      throw new Error(
        `Threads container ${containerId} is ${status}; it was not published. Inspect the existing container before retrying.`,
      );
    return this.threadsPost(`/${userId}/threads_publish`, {
      creation_id: containerId,
    });
  }

  private requireThreadsToken(): string {
    if (!this.config.threadsToken)
      throw new Error(
        "Set THREADS_ACCESS_TOKEN in your MCP server environment to use Threads tools.",
      );
    return this.config.threadsToken;
  }

  async pollContainerStatus(
    containerId: string,
    platform = "instagram",
    maxAttempts = 12,
  ): Promise<string> {
    const field = platform === "threads" ? "status" : "status_code";
    let status = "IN_PROGRESS";
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const result =
        platform === "threads"
          ? await this.threadsGet(`/${containerId}`, { fields: field })
          : await this.get(`/${containerId}`, { fields: field });
      status =
        typeof result[field] === "string" ? result[field] : "IN_PROGRESS";
      if (status !== "IN_PROGRESS") return status;
      if (attempt + 1 < maxAttempts)
        await delay(5000, undefined, { signal: this.requests.getStore() });
    }
    return status;
  }

  async postUploadUrl(uploadUrl: string, fileUrl: string, token: string) {
    const url = new URL(uploadUrl);
    const file = new URL(fileUrl);
    if (
      url.origin !== "https://rupload.facebook.com" ||
      url.username ||
      url.password ||
      url.hash
    )
      throw new Error("Unexpected Meta upload destination.");
    if (
      !["https:", "http:"].includes(file.protocol) ||
      file.username ||
      file.password
    )
      throw new Error("Use a public HTTP(S) video URL.");
    return this.fetchJson(
      url,
      {
        method: "POST",
        headers: { Authorization: `OAuth ${token}`, file_url: file.toString() },
      },
      120_000,
    );
  }

  async publishPageReel(
    pageId: string,
    videoUrl: string,
    description?: string,
    title?: string,
  ) {
    const token = this.requirePageToken(pageId);
    const path = `/${pageId}/video_reels`;
    const upload = await this.post(path, { upload_phase: "start" }, token);
    if (
      typeof upload.upload_url !== "string" ||
      typeof upload.video_id !== "string"
    )
      throw new Error("Meta did not return a video upload session.");
    await this.postUploadUrl(upload.upload_url, videoUrl, token);
    const result = await this.post(
      path,
      {
        upload_phase: "finish",
        video_id: upload.video_id,
        video_state: "PUBLISHED",
        description,
        title,
      },
      token,
    );
    return { ...result, id: upload.video_id };
  }

  async downloadChart(chartUrl: string): Promise<Buffer> {
    const url = new URL(chartUrl);
    if (
      url.origin !== "https://quickchart.io" ||
      url.pathname !== "/chart" ||
      url.username ||
      url.password
    )
      throw new Error("Unexpected chart destination.");
    const signal = this.requestSignal(30_000);
    const response = await fetch(url, { redirect: "error", signal });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.startsWith("image/png")
    )
      throw new Error("QuickChart did not return a PNG image.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (!response.body) throw new Error("Empty chart response.");
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 10 * 1024 * 1024)
        throw new Error("Chart image exceeds 10 MB.");
      chunks.push(chunk);
    }
    signal.throwIfAborted();
    const data = Buffer.concat(chunks);
    if (
      !data
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
      throw new Error("Invalid chart PNG.");
    return data;
  }

  private requestSignal(timeoutMs: number): AbortSignal {
    const signal = this.requests.getStore();
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(timeoutMs);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }

  post(
    path: string,
    fields: Record<string, unknown> = {},
    token = this.config.accessToken,
  ) {
    return this.request("POST", path, token, fields);
  }

  delete(
    path: string,
    token = this.config.accessToken,
    params: Record<string, unknown> = {},
  ) {
    return this.request("DELETE", path, token, params);
  }

  private async request(
    method: string,
    path: string,
    token: string,
    params: Record<string, unknown>,
    threads = false,
    inspectToken = false,
  ): Promise<Record<string, unknown>> {
    if (!token)
      throw new Error(
        "Set META_ACCESS_TOKEN in your MCP server environment to use Meta tools.",
      );
    if (
      !path.startsWith("/") ||
      path
        .slice(1)
        .split("/")
        .some(
          (part) =>
            !/^[A-Za-z0-9_.-]+$/.test(part) || part === "." || part === "..",
        )
    ) {
      throw new Error("Invalid Meta resource ID or path.");
    }
    const url = new URL(
      `${threads ? THREADS_API_BASE : `https://graph.facebook.com/${this.config.graphVersion}`}${path}`,
    );
    const fields = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (
        secretFields.has(key.toLowerCase()) &&
        !(
          inspectToken &&
          path === "/debug_token" &&
          key === "input_token" &&
          value === this.config.accessToken
        )
      )
        throw new Error(
          "Credentials belong in server configuration, not request parameters.",
        );
      if (value !== undefined && value !== null)
        fields.set(
          key,
          typeof value === "object" ? JSON.stringify(value) : String(value),
        );
    }
    if (method !== "POST") url.search = fields.toString();
    return this.fetchJson(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(method === "POST"
          ? { "Content-Type": "application/x-www-form-urlencoded" }
          : {}),
      },
      body: method === "POST" ? fields : undefined,
    });
  }

  private async fetchJson(
    url: URL,
    init: RequestInit,
    timeoutMs = 30_000,
  ): Promise<Record<string, unknown>> {
    const method = init.method ?? "GET";
    const signal = this.requestSignal(timeoutMs);
    let response: Response;
    let raw: string;
    try {
      response = await fetch(url, {
        ...init,
        redirect: "error",
        signal,
      });
      raw = await response.text();
    } catch {
      throw new MetaApiError(
        (signal?.aborted
          ? "Request cancelled."
          : "No response from Meta; check the connection.") +
          (method === "GET"
            ? ""
            : " The write outcome may be unknown. Inspect the record or conversation before retrying."),
      );
    }
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new MetaApiError(
        "Meta returned a non-JSON response." +
          (method === "GET" ? "" : " Check the write outcome before retrying."),
        response.status,
      );
    }
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new MetaApiError(
        "Meta returned an unexpected response format.",
        response.status,
      );
    const record = value as Record<string, unknown>;
    if (!response.ok || record.error || record.success === false) {
      const failure =
        record.error && typeof record.error === "object"
          ? (record.error as Record<string, unknown>)
          : {};
      throw new MetaApiError(
        typeof failure.message === "string"
          ? failure.message
          : "The API rejected this request.",
        response.status,
        typeof failure.code === "number" ? failure.code : undefined,
        typeof failure.error_subcode === "number"
          ? failure.error_subcode
          : undefined,
      );
    }
    return record;
  }
}
