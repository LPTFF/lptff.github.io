import policy from "../../extension/content-freshness.json";

export const STALE_AFTER_MS = 48 * 60 * 60 * 1000;
export type FreshnessTimestamp = string | number | Date | null | undefined;

export interface FreshnessInput {
  freshness?: {
    state?: string | null;
    label?: string | null;
    checkedAt?: FreshnessTimestamp;
    updatedAt?: FreshnessTimestamp;
    isStale?: boolean;
    isExpired?: boolean;
  } | null;
  updatedAt?: FreshnessTimestamp;
  status?: string | null;
  isFallback?: boolean;
  note?: string | null;
  sourceLabel?: string | null;
  now?: number;
}

export interface FreshnessState {
  state: string;
  label: string;
  checkedAt: number;
  updatedAt: number | null;
  ageMs: number | null;
  ageHours: number | null;
  isStale: boolean;
  isDegraded: boolean;
  isFallback: boolean;
  title: string;
  message: string;
  asOf: string;
  sourceLabel: string;
}

const rawFreshnessErrorPattern =
  /ConnectionError|ConnectionResetError|HTTPSConnectionPool|TimeoutError|ReadTimeout|Max retries exceeded|HTTP\s*请求异常|\b104\b|traceback/i;

export function humanizeFreshnessNote(note?: string | null): string {
  if (!note) return "";
  return rawFreshnessErrorPattern.test(note) ? "部分来源拉取失败，当前沿用历史快照" : note;
}

function toTimestamp(value: FreshnessTimestamp): number | null {
  if (value instanceof Date) {
    const timestamp = value.getTime();
    return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
  }
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  const normalizedValue = value.trim();
  if (!normalizedValue) return null;
  const numericValue = Number(normalizedValue);
  if (Number.isFinite(numericValue) && numericValue <= 0) return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
}

export function getFreshnessAgeHours(updatedAt: FreshnessTimestamp, now = Date.now()): number | null {
  const timestamp = toTimestamp(updatedAt);
  if (timestamp === null) return null;
  return Math.max(0, now - timestamp) / (60 * 60 * 1000);
}

export function getFreshnessAgeDays(updatedAt: FreshnessTimestamp, now = Date.now()): number | null {
  const ageHours = getFreshnessAgeHours(updatedAt, now);
  return ageHours === null ? null : ageHours / 24;
}

export function isStale(
  updatedAt: FreshnessTimestamp,
  now = Date.now(),
  status?: string | null,
  isFallback = false
): boolean {
  const normalizedStatus = String(status || "").toLowerCase();
  const timestamp = toTimestamp(updatedAt);
  const ageMs = timestamp === null ? Infinity : Math.max(0, now - timestamp);
  return (
    isFallback ||
    ["degraded", "fallback", "stale", "preserved"].includes(normalizedStatus) ||
    ageMs > STALE_AFTER_MS
  );
}

export function formatAsOfTime(updatedAt: FreshnessTimestamp): string {
  const timestamp = toTimestamp(updatedAt);
  if (timestamp === null) return "时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

export function formatFreshnessAge(updatedAt: FreshnessTimestamp, now = Date.now()): string {
  const ageHours = getFreshnessAgeHours(updatedAt, now);
  if (ageHours === null) return "时长未知";
  if (ageHours < 1) return `${Math.max(1, Math.floor(ageHours * 60))} 分钟`;
  if (ageHours < 24) return `${Math.floor(ageHours)} 小时`;
  return `${Math.floor(ageHours / 24)} 天`;
}

export function getDegradedTitle(normalTitle: string, degradedTitle: string, stale: boolean): string {
  return stale ? degradedTitle : normalTitle;
}

export function buildFreshnessState(input: FreshnessInput = {}): FreshnessState {
  const now = input.now ?? Date.now();
  const source = input.freshness || {};
  const updatedAt = toTimestamp(input.updatedAt ?? source.updatedAt ?? source.checkedAt);
  const status = String(input.status || source.state || "").toLowerCase();
  const fallback = Boolean(input.isFallback) || ["fallback", "preserved"].includes(status);
  const stale = source.isStale === true || source.isExpired === true || isStale(updatedAt, now, status, fallback);
  const degraded = stale || ["degraded", "fallback", "preserved", "stale"].includes(status);
  const ageMs = updatedAt === null ? null : Math.max(0, now - updatedAt);
  const ageHours = ageMs === null ? null : ageMs / (60 * 60 * 1000);
  const state = source.state || (degraded ? "stale" : updatedAt === null ? "unknown" : "fresh");
  const title = getDegradedTitle("数据已更新", "数据暂非实时", degraded);
  const reason =
    humanizeFreshnessNote(input.note) ||
    (fallback
      ? "当前沿用最后一次有效快照"
      : updatedAt === null
      ? "更新时间未知，无法确认实时性"
      : degraded
      ? "数据已超过 48 小时未更新"
      : "");

  return {
    state,
    label: source.label || (degraded ? "数据已过期" : updatedAt === null ? "更新时间未知" : "数据正常"),
    checkedAt: updatedAt || 0,
    updatedAt,
    ageMs,
    ageHours,
    isStale: stale,
    isDegraded: degraded,
    isFallback: fallback,
    title,
    message: reason,
    asOf: formatAsOfTime(updatedAt),
    sourceLabel: input.sourceLabel || "",
  };
}

export function resolveFreshnessBannerView(
  input: Omit<FreshnessInput, "now"> & { showWhenFresh?: boolean },
  now = Date.now()
) {
  const state = buildFreshnessState({ ...input, now });
  const normalizedStatus = String(input.status || input.freshness?.state || "").toLowerCase();
  const hasExplicitWarning =
    Boolean(input.isFallback) ||
    ["degraded", "error", "failed", "fallback", "partial", "preserved", "stale", "expired"].includes(
      normalizedStatus
    ) ||
    input.freshness?.isStale === true ||
    input.freshness?.isExpired === true;
  const isWarning =
    hasExplicitWarning || (state.updatedAt !== null && (state.isDegraded || state.isStale));
  const isUnknownTime = state.updatedAt === null && !isWarning;
  const isVisible = isWarning || isUnknownTime || (input.showWhenFresh ?? true);
  const bannerTitle = isWarning ? "数据暂非实时" : isUnknownTime ? "更新时间未知" : "数据已更新";

  return {
    state,
    hasExplicitWarning,
    isWarning,
    isUnknownTime,
    isVisible,
    bannerTitle,
    formattedAsOf: state.updatedAt === null ? "" : `截至 ${state.asOf}`,
    humanizedNote: humanizeFreshnessNote(input.note),
  };
}

export function collectionFreshness(meta: any, uids: string[], now = Date.now()) {
  const states = uids.map((uid) => meta?.sources?.find((item: any) => item.uid === uid));
  const times = states.map((item) => Number(item?.lastSuccessAt || (["success", "completed"].includes(item?.state) ? meta?.updatedAt : 0)));
  const validTimes = times.filter((t) => t > 0 && t <= now + 60000);
  const checkedAt = validTimes.length === uids.length && uids.length > 0 ? Math.min(...validTimes) : (validTimes.length ? Math.max(...validTimes) : 0);

  if (meta?.state === "running") return { state: "running", label: "正在采集", checkedAt };

  const failedAuthors = states.filter((item) => item && !["success", "completed", "unknown"].includes(item.state));
  if (failedAuthors.length > 0 || ["failed", "cancelled"].includes(meta?.state)) {
    if (validTimes.length > 0) {
      return { state: "partial", label: `部分作者采集成功（${validTimes.length}/${uids.length}），未完成可重试`, checkedAt };
    }
    return { state: "failed", label: "上次采集未完成，请重试", checkedAt: 0 };
  }

  if (!checkedAt || !uids.length) return { state: "unknown", label: "尚未确认采集时间", checkedAt: 0 };
  const age = now - checkedAt;
  return age > STALE_AFTER_MS
    ? { state: "stale", label: "信息已过期，建议刷新", checkedAt }
    : age >= policy.warnAfterMs
    ? { state: "soon", label: "信息即将过期", checkedAt }
    : { state: "fresh", label: "信息在有效期内", checkedAt };
}
