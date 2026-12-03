import { createHash } from "node:crypto";
import type { Warehouse } from "./database.js";
import { freshness } from "./status.js";
import { period } from "./time.js";

const ratio = (a: unknown, b: unknown) =>
  a == null || b == null || Number(b) <= 0 ? null : Number(a) / Number(b);

function postHash(post: Record<string, unknown>) {
  return createHash("sha256")
    .update(JSON.stringify([post.id, post.text, post.url, post.published_at]))
    .digest("hex");
}

/**
 * Posts published in the period with their latest lifetime counts: hook (video views per
 * viewer), engagement (reactions + comments + shares per viewer), the ad spend Meta links
 * to the post and saved labels.
 */
export function contentReport(
  store: Warehouse,
  timezone: string,
  input: {
    pageId: string;
    start?: string;
    end?: string;
    limit: number;
    offset: number;
  },
) {
  const p = period(timezone, input.start, input.end);
  const rows = store.all(
    `SELECT p.id,p.published_at,p.text,p.url,m.read_at AS counts_at,m.reactions,m.comments,m.shares,
      m.viewers,m.views,m.video_views
    FROM posts p LEFT JOIN post_metrics m ON m.page_id=p.page_id AND m.post_id=p.id
      AND m.read_at=(SELECT max(read_at) FROM post_metrics WHERE page_id=p.page_id AND post_id=p.id)
    WHERE p.page_id=? AND p.published_at>=? AND p.published_at<?
    ORDER BY p.published_at DESC,p.id LIMIT ? OFFSET ?`,
    input.pageId,
    p.from,
    p.to,
    input.limit + 1,
    input.offset,
  );
  const posts = rows.slice(0, input.limit).map((row) => {
    const hash = postHash(row);
    const engaged =
      row.reactions == null || row.comments == null || row.shares == null
        ? null
        : Number(row.reactions) + Number(row.comments) + Number(row.shares);
    return {
      ...row,
      contentHash: hash,
      hook: ratio(row.video_views, row.viewers),
      engagement: ratio(engaged, row.viewers),
      adSpend: store.all(
        `SELECT d.account_id,a.currency,a.decimals,min(d.date) AS first_day,max(d.date) AS last_day,
          CASE WHEN count(d.spend_minor)=count(*) THEN sum(d.spend_minor) END AS spend_minor
        FROM ad_days d JOIN ad_accounts a ON a.id=d.account_id
        WHERE d.post_page_id=? AND d.post_id=? GROUP BY d.account_id`,
        input.pageId,
        String(row.id),
      ),
      labels: store
        .all(
          "SELECT taxonomy_hash,labels,content_hash FROM post_labels WHERE page_id=? AND post_id=?",
          input.pageId,
          String(row.id),
        )
        .map((label) => ({
          taxonomyHash: label.taxonomy_hash,
          labels: JSON.parse(String(label.labels)),
          stale: label.content_hash !== hash,
        })),
    };
  });
  return {
    pageId: input.pageId,
    publishedIn: p,
    sync:
      freshness(store, input.pageId).find((row) => row.dataset === "content") ??
      null,
    posts,
    nextOffset: rows.length > input.limit ? input.offset + input.limit : null,
  };
}

/** Stores the AI's labels for a post under a taxonomy, tied to the post text it read. */
export function labelPost(
  store: Warehouse,
  input: {
    pageId: string;
    postId: string;
    contentHash: string;
    taxonomy: Record<string, string[]>;
    labels: Record<string, string | null>;
  },
) {
  return store.transaction(() => {
    const post = store.get(
      "SELECT * FROM posts WHERE page_id=? AND id=?",
      input.pageId,
      input.postId,
    );
    if (!post) throw new Error("Chưa có bài này trong kho.");
    if (postHash(post) !== input.contentHash)
      throw new Error("Bài đã thay đổi; đọc lại báo cáo rồi gắn nhãn lại.");
    const fields = Object.keys(input.taxonomy).sort();
    if (
      !fields.length ||
      Object.keys(input.labels).length !== fields.length ||
      fields.some((field) => {
        const label = input.labels[field];
        return (
          label === undefined ||
          (label !== null && !input.taxonomy[field]!.includes(label))
        );
      })
    )
      throw new Error(
        "Mỗi trường của taxonomy cần một nhãn có trong danh sách, hoặc null khi chưa đủ dữ kiện.",
      );
    const taxonomy = JSON.stringify(
      Object.fromEntries(fields.map((field) => [field, input.taxonomy[field]])),
    );
    const taxonomyHash = createHash("sha256").update(taxonomy).digest("hex");
    store.run(
      "INSERT OR REPLACE INTO post_labels VALUES(?,?,?,?,?,?,?)",
      input.pageId,
      input.postId,
      taxonomyHash,
      taxonomy,
      input.contentHash,
      JSON.stringify(input.labels),
      Date.now(),
    );
    return { taxonomyHash };
  });
}
