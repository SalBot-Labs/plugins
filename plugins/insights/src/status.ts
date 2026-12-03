import type { Warehouse } from "./database.js";

const iso = (value: unknown) =>
  typeof value === "number" ? new Date(value).toISOString() : null;

/** How far each collector got for one Page or ad account, and how its last run ended. */
export function freshness(store: Warehouse, scopeId: string) {
  return store
    .all(
      "SELECT dataset,state,complete_as_of FROM sync_state WHERE scope_id=? ORDER BY dataset",
      scopeId,
    )
    .map((row) => {
      const state = JSON.parse(String(row.state));
      const last = store.get(
        "SELECT status,requests,error,started_at FROM sync_attempts WHERE scope_id=? AND dataset=? ORDER BY started_at DESC LIMIT 1",
        scopeId,
        String(row.dataset),
      );
      return {
        dataset: row.dataset,
        completeAsOf: iso(row.complete_as_of),
        inProgress: row.dataset !== "ads" && state.phase !== "idle",
        ...(row.dataset === "ads" ? { range: state } : {}),
        lastRun: last && { ...last, started_at: iso(last.started_at) },
      };
    });
}

export function sources(store: Warehouse) {
  return {
    pages: store
      .all(
        `SELECT id,name,(SELECT count(*) FROM messages m WHERE m.page_id=p.id) AS messages,
          (SELECT count(*) FROM posts s WHERE s.page_id=p.id) AS posts
        FROM pages p ORDER BY name`,
      )
      .map((page) => ({ ...page, sync: freshness(store, String(page.id)) })),
    adAccounts: store
      .all(
        `SELECT id,name,currency,timezone,(SELECT count(*) FROM ad_days d WHERE d.account_id=a.id) AS ad_days
        FROM ad_accounts a ORDER BY name`,
      )
      .map((account) => ({
        ...account,
        sync: freshness(store, String(account.id)),
      })),
  };
}

/** The Page or ad account a report is about: the given one, or the only one stored. */
export function scope(store: Warehouse, kind: "page" | "account", id?: string) {
  if (id) return id;
  const rows = store.all(
    kind === "page"
      ? "SELECT id,name FROM pages"
      : "SELECT id,name FROM ad_accounts",
  );
  if (rows.length === 1) return String(rows[0]!.id);
  throw new Error(
    rows.length
      ? `Chọn ${kind === "page" ? "pageId" : "accountId"}: ${rows.map((row) => `${row.name} (${row.id})`).join(", ")}.`
      : "Kho chưa có dữ liệu; chạy insights_sync trước.",
  );
}

/** Removes everything stored for one Page or ad account. */
export function deleteScope(store: Warehouse, scopeId: string) {
  return store.transaction(() => {
    const removed: Record<string, number> = {};
    const run = (table: string, column: string) => {
      removed[table] = Number(
        store.run(`DELETE FROM ${table} WHERE ${column}=?`, scopeId).changes,
      );
    };
    run("judgements", "page_id");
    run("review_contexts", "page_id");
    run("message_phones", "page_id");
    run("messages", "page_id");
    run("conversations", "page_id");
    run("post_metrics", "page_id");
    run("post_labels", "page_id");
    run("posts", "page_id");
    run("pages", "id");
    run("ad_actions", "account_id");
    run("ad_rules", "account_id");
    run("ad_days", "account_id");
    run("adsets", "account_id");
    run("ad_accounts", "id");
    run("sync_state", "scope_id");
    run("sync_attempts", "scope_id");
    return { scopeId, removed };
  });
}
