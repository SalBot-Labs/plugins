import type { Warehouse } from "../database.js";
import { type Graph, graphTime } from "../graph.js";
import { addDays, localDate } from "../time.js";
import { Attempt, commit, load, message } from "./state.js";

const ACCOUNT =
  "account_id,name,currency,timezone_name,account_status,disable_reason,balance,amount_spent,spend_cap";
const ADSET =
  "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,updated_time";
const AD = "id,creative{effective_object_story_id,object_story_id}";
const INSIGHT =
  "ad_id,ad_name,adset_id,campaign_id,spend,impressions,reach,clicks,actions,action_values,date_start";

const integer = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  !Number.isFinite(Number(value))
    ? null
    : Math.round(Number(value));

/** Insights money is a decimal string in major units; the warehouse keeps minor units. */
function minor(value: unknown, decimals: number) {
  if (value === undefined || value === null || value === "") return null;
  const [whole, fraction = ""] = String(value).split(".");
  if (!/^\d+$/.test(whole ?? "") || !/^\d*$/.test(fraction)) return null;
  return Number(whole + fraction.padEnd(decimals, "0").slice(0, decimals));
}

function totals(list: unknown, convert: (value: unknown) => number | null) {
  const result: Record<string, number> = {};
  if (Array.isArray(list))
    for (const item of list as { action_type?: unknown; value?: unknown }[]) {
      const value = convert(item.value);
      if (typeof item.action_type === "string" && value !== null)
        result[item.action_type] = value;
    }
  return result;
}

/** The ad accounts to read: the configured ones, or every account the token can see. */
export async function adAccounts(
  graph: Graph,
  token: string,
  configured: string[],
) {
  if (configured.length) return configured;
  const ids: string[] = [];
  let after: string | null = null;
  do {
    const page = await graph.list(
      "/me/adaccounts",
      token,
      { fields: "account_id", limit: 100 },
      after,
    );
    ids.push(...page.data.map((row) => String(row.account_id)));
    after = page.after;
  } while (after && ids.length < 500);
  return ids;
}

/**
 * Reads one ad account: status, balance and spend cap; ad sets with budgets and status;
 * daily ad-level results for the last `days` days in the account's timezone (recent days
 * keep changing, so they are read again). The range is read in full, then stored at once.
 */
export async function collectAds(
  store: Warehouse,
  graph: Graph,
  token: string,
  accountId: string,
  input: { days: number; maxRequests: number },
) {
  const attempt = new Attempt(store, accountId, "ads");
  try {
    const all = async (path: string, params: Record<string, unknown>) => {
      const rows: Record<string, unknown>[] = [];
      let after: string | null = null;
      do {
        if (attempt.requests++ >= input.maxRequests)
          throw new Error(
            "Hết số request cho phép; tăng maxRequests hoặc rút ngắn số ngày.",
          );
        const page = await graph.list(
          path,
          token,
          { ...params, limit: 200 },
          after,
        );
        rows.push(...page.data);
        after = page.after;
      } while (after);
      return rows;
    };
    attempt.requests++;
    const info = await graph.get(`/act_${accountId}`, token, {
      fields: ACCOUNT,
    });
    const timezone = String(info.timezone_name ?? "UTC");
    const currency = String(info.currency ?? "");
    const decimals =
      new Intl.NumberFormat("en", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2;
    const until = localDate(timezone);
    const since = addDays(until, 1 - input.days);
    const adsets = await all(`/act_${accountId}/adsets`, { fields: ADSET });
    const creatives = new Map(
      (await all(`/act_${accountId}/ads`, { fields: AD })).map((ad) => [
        String(ad.id),
        ad.creative,
      ]),
    );
    const days = await all(`/act_${accountId}/insights`, {
      level: "ad",
      time_increment: 1,
      fields: INSIGHT,
      time_range: { since, until },
    });
    const readAt = Date.now();
    const { version } = load(store, accountId, "ads");
    commit(store, accountId, "ads", version, { since, until }, readAt, () => {
      store.run(
        `INSERT INTO ad_accounts VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,currency=excluded.currency,decimals=excluded.decimals,timezone=excluded.timezone,
          status=excluded.status,disable_reason=excluded.disable_reason,balance_minor=excluded.balance_minor,
          spend_cap_minor=excluded.spend_cap_minor,amount_spent_minor=excluded.amount_spent_minor,updated_at=excluded.updated_at`,
        accountId,
        typeof info.name === "string" && info.name ? info.name : accountId,
        currency,
        decimals,
        timezone,
        integer(info.account_status),
        integer(info.disable_reason),
        // Balance, cap and amount spent come from Meta in minor units already.
        integer(info.balance),
        integer(info.spend_cap),
        integer(info.amount_spent),
        readAt,
      );
      for (const adset of adsets)
        store.run(
          `INSERT INTO adsets VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(account_id,id) DO UPDATE SET
            campaign_id=excluded.campaign_id,name=excluded.name,status=excluded.status,
            effective_status=excluded.effective_status,daily_budget_minor=excluded.daily_budget_minor,
            lifetime_budget_minor=excluded.lifetime_budget_minor,changed_at=excluded.changed_at`,
          accountId,
          String(adset.id),
          adset.campaign_id ? String(adset.campaign_id) : null,
          String(adset.name || adset.id),
          typeof adset.status === "string" ? adset.status : null,
          typeof adset.effective_status === "string"
            ? adset.effective_status
            : null,
          integer(adset.daily_budget),
          integer(adset.lifetime_budget),
          graphTime(adset.updated_time),
        );
      for (const row of days) {
        const creative = (creatives.get(String(row.ad_id)) ?? {}) as Record<
          string,
          unknown
        >;
        const story = [
          creative.effective_object_story_id,
          creative.object_story_id,
        ].find(
          (value): value is string =>
            typeof value === "string" && /^\d+_\d+$/.test(value),
        );
        store.run(
          `INSERT OR REPLACE INTO ad_days VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          accountId,
          String(row.ad_id),
          String(row.date_start),
          row.adset_id ? String(row.adset_id) : null,
          row.campaign_id ? String(row.campaign_id) : null,
          String(row.ad_name || row.ad_id),
          story ? story.split("_")[0]! : null,
          story ?? null,
          minor(row.spend, decimals),
          integer(row.impressions),
          integer(row.clicks),
          integer(row.reach),
          JSON.stringify(
            totals(row.actions, (value) =>
              Number.isFinite(Number(value)) ? Number(value) : null,
            ),
          ),
          JSON.stringify(
            totals(row.action_values, (value) => minor(value, decimals)),
          ),
        );
      }
    });
    attempt.finish("complete");
    return {
      accountId,
      status: "complete",
      requests: attempt.requests,
      range: { since, until, timezone },
    };
  } catch (error) {
    attempt.finish("error", message(error));
    return {
      accountId,
      status: "error",
      requests: attempt.requests,
      error: message(error),
    };
  }
}
