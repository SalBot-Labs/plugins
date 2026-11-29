import { z } from "zod";

const configSchema = z.object({
  retailer: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/),
  edition: z.enum(["retail", "fnb"]),
  clientId: z.string().min(1).optional(),
  clientSecret: z.string().min(1).optional(),
  accessToken: z.string().min(1).optional(),
});

export type KiotVietConfig = z.infer<typeof configSchema>;

export function readConfig(
  env: NodeJS.ProcessEnv = process.env,
): KiotVietConfig {
  const result = configSchema.safeParse({
    retailer: env.KIOTVIET_RETAILER?.trim().toLowerCase(),
    edition: env.KIOTVIET_EDITION ?? "retail",
    clientId: env.KIOTVIET_CLIENT_ID?.trim(),
    clientSecret: env.KIOTVIET_CLIENT_SECRET?.trim(),
    accessToken: env.KIOTVIET_ACCESS_TOKEN?.trim(),
  });
  if (!result.success) {
    throw new Error(
      "Set KIOTVIET_RETAILER to the store slug and KIOTVIET_EDITION to retail or fnb. Check the credentials in --config or the process environment; see --help.",
    );
  }
  const config = result.data;
  const credentials = Boolean(config.clientId && config.clientSecret);
  if (
    Boolean(config.clientId) !== Boolean(config.clientSecret) ||
    credentials === Boolean(config.accessToken)
  ) {
    throw new Error(
      "Set either KIOTVIET_CLIENT_ID + KIOTVIET_CLIENT_SECRET, or KIOTVIET_ACCESS_TOKEN. Do not mix authentication modes.",
    );
  }
  return config;
}

export class KiotVietClient {
  readonly binding: { retailer: string; edition: "retail" | "fnb" };
  private token: string | undefined;
  private expiresAt = 0;
  private refreshing: Promise<string> | undefined;
  private readonly secrets: Set<string>;

  constructor(private readonly config: KiotVietConfig) {
    this.binding = { retailer: config.retailer, edition: config.edition };
    this.token = config.accessToken;
    this.secrets = new Set(
      [config.accessToken, config.clientId, config.clientSecret].filter(
        (value): value is string => Boolean(value),
      ),
    );
  }

  clean(value: unknown): unknown {
    if (typeof value === "string") {
      for (const secret of this.secrets)
        value = (value as string).replaceAll(secret, "[redacted]");
      return value;
    }
    if (Array.isArray(value)) return value.map((item) => this.clean(item));
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value)
          .filter(
            ([key]) =>
              ![
                "accesstoken",
                "clientsecret",
                "clientid",
                "password",
                "refreshtoken",
                "secret",
                "secretkey",
              ].includes(key.toLowerCase().replaceAll("_", "")),
          )
          .map(([key, item]) => [key, this.clean(item)]),
      );
    }
    return value;
  }

  private async accessToken(signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    if (this.token && (this.config.accessToken || Date.now() < this.expiresAt))
      return this.token;
    if (!this.refreshing) {
      this.refreshing = this.exchange(signal).finally(() => {
        this.refreshing = undefined;
      });
    }
    return this.refreshing;
  }

  private async exchange(signal: AbortSignal): Promise<string> {
    const retail = this.config.edition === "retail";
    const response = await fetch(
      retail
        ? "https://id.kiotviet.vn/connect/token"
        : "https://api.fnb.kiotviet.vn/identity/connect/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          [retail ? "scopes" : "scope"]: retail
            ? "PublicApi.Access"
            : "PublicApi.Access.FNB",
          client_id: this.config.clientId!,
          client_secret: this.config.clientSecret!,
        }),
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
      },
    );
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(
        `KiotViet token request failed (HTTP ${response.status}). Check the API edition, Client ID, secret and Public API permissions.`,
      );
    }
    const parsed = z
      .object({
        access_token: z.string().min(1),
        token_type: z
          .string()
          .refine((value) => value.toLowerCase() === "bearer"),
        expires_in: z.coerce.number().positive().max(31_536_000),
      })
      .safeParse(await response.json());
    if (!parsed.success)
      throw new Error("KiotViet returned an invalid token response.");
    this.token = parsed.data.access_token;
    this.secrets.add(this.token);
    const lifetime = parsed.data.expires_in * 1000;
    this.expiresAt = Date.now() + lifetime - Math.min(60_000, lifetime / 10);
    return this.token;
  }

  async request(
    path: string,
    query: URLSearchParams,
    method: string,
    body: unknown,
    signal: AbortSignal,
  ): Promise<Response> {
    const url = new URL(
      path,
      this.config.edition === "retail"
        ? "https://public.kiotapi.com"
        : "https://publicfnb.kiotapi.com",
    );
    url.search = query.toString();
    const send = (token: string) => {
      signal.throwIfAborted();
      return fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Retailer: this.config.retailer,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]),
      });
    };
    const token = await this.accessToken(signal);
    const response = await send(token);
    // Only a definitive authentication rejection can be retried, never a timeout or 5xx.
    if (response.status !== 401 || this.config.accessToken) return response;
    await response.body?.cancel();
    if (this.token === token) this.expiresAt = 0;
    return send(await this.accessToken(signal));
  }
}
