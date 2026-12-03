import { resolve } from "node:path";
import { z } from "zod";

export interface Config {
  dataDir: string;
  warehouse: string;
  timezone: string;
  graphVersion: string;
  /** Token of one Facebook Page: inbox and posts of that Page. */
  pageToken?: string;
  /** User or System User token with ads_read (and ads_management to pause/reopen). */
  adsToken?: string;
  /** Ad account IDs to read; empty means every account the ads token can see. */
  adAccounts: string[];
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = z
    .object({
      dataDir: z
        .string()
        .min(1)
        .refine((value) => !value.includes("${")),
      warehouse: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
      timezone: z.string().min(1),
      graphVersion: z.string().regex(/^v\d+\.\d+$/),
      pageToken: z.string().min(1).optional(),
      adsToken: z.string().min(1).optional(),
      adAccounts: z.array(z.string().regex(/^\d+$/)),
    })
    .safeParse({
      dataDir: env.INSIGHTS_DATA_DIR,
      warehouse: env.INSIGHTS_WAREHOUSE,
      timezone: env.INSIGHTS_TIMEZONE || "Asia/Ho_Chi_Minh",
      graphVersion: env.META_GRAPH_VERSION || "v26.0",
      pageToken: env.META_PAGE_TOKEN?.trim() || undefined,
      adsToken: env.META_ADS_TOKEN?.trim() || undefined,
      adAccounts: (env.META_AD_ACCOUNTS ?? "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((id) => id.replace(/^act_/, "")),
    });
  if (!parsed.success)
    throw new Error(
      "Cấu hình Insights chưa hợp lệ: cần thư mục dữ liệu, tên kho (chữ thường, số, gạch ngang), Page token hoặc token quảng cáo. Xem --help.",
    );
  if (!parsed.data.pageToken && !parsed.data.adsToken)
    throw new Error("Nhập Page token hoặc token quảng cáo.");
  new Intl.DateTimeFormat("vi", { timeZone: parsed.data.timezone });
  return { ...parsed.data, dataDir: resolve(parsed.data.dataDir) };
}
