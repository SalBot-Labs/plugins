import { formatApiError } from "../client.js";
export function errorResult(error) {
  return {
    content: [{ type: "text", text: formatApiError(error) }],
    isError: true,
  };
}
import { z } from "zod";
import { CHARACTER_LIMIT } from "../constants.js";
export const ResponseFormatSchema = z
  .enum(["markdown", "json"])
  .default("json")
  .describe(
    "Output format: 'markdown' for human-readable or 'json' for machine-readable",
  );
export function truncateField(text, limit = 200) {
  if (!text) return "";
  return text.length > limit ? text.slice(0, limit) + "..." : text;
}
export function truncate(text, label = "items") {
  if (text.length <= CHARACTER_LIMIT) return text;
  const truncated = text.slice(0, CHARACTER_LIMIT);
  return (
    truncated +
    `\n\n[Response truncated at ${CHARACTER_LIMIT} characters. Use pagination (after cursor) or filters to get more ${label}.]`
  );
}
export function formatCurrency(amount, currency) {
  if (amount === undefined || amount === null || amount === "") return "N/A";
  return `${amount} API budget units${currency ? ` (${currency})` : ""}`;
}
export function formatBudget(daily, lifetime, currency) {
  if (daily) return `${formatCurrency(daily, currency)}/day`;
  if (lifetime) return `${formatCurrency(lifetime, currency)} lifetime`;
  return "N/A";
}
export function formatDate(input) {
  if (!input) return "N/A";
  // Several Meta fields arrive as Unix timestamps rather than ISO strings
  // (scheduled_publish_time, pixel creation_time/last_fired_time, activity
  // event_time, audience time_created). Treat bare numbers below 1e12 as
  // seconds; anything larger is already milliseconds.
  const epoch =
    typeof input === "number"
      ? input
      : /^\d+$/.test(input)
        ? Number(input)
        : NaN;
  const ms = Number.isNaN(epoch) ? input : epoch < 1e12 ? epoch * 1000 : epoch;
  return new Date(ms).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function formatNumber(n) {
  if (n === undefined || n === null) return "N/A";
  const num = Number(n);
  if (isNaN(num)) return String(n);
  return num.toLocaleString();
}
export function buildPaginationNote(count, afterCursor) {
  if (!afterCursor) return "";
  return `\n\n_Showing ${count} results. Pass \`after="${afterCursor}"\` to get the next page._`;
}
