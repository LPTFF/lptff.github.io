<template>
  <section class="entertainment-section">
    <section class="entertainment-panel" aria-labelledby="entertainment-title">
      <header class="entertainment-overview">
        <div class="overview-copy">
          <h1 id="entertainment-title" class="page-title">{{ pageTitle }}</h1>
        </div>
        <div class="overview-stats" aria-label="内容来源概览">
          <span><strong>{{ featuredItems.length }}</strong> 条去重内容</span>
          <span><strong>{{ platformCount }}</strong> 个来源</span>
        </div>
        <p v-if="rawPlatformTotal > featuredItems.length" class="dedupe-note">
          分来源合计 {{ rawPlatformTotal }} 条，已合并 {{ rawPlatformTotal - featuredItems.length }} 条跨来源重复
        </p>
      </header>

      <!-- DataFreshnessBanner.vue is supplied by wave 1A and uses the standard freshness props. -->
      <DataFreshnessBanner
        :updated-at="freshnessBannerProps.updatedAt"
        :status="freshnessBannerProps.status"
        :is-fallback="freshnessBannerProps.isFallback"
        :note="freshnessBannerProps.note"
        :source-label="freshnessBannerProps.sourceLabel"
        :freshness="freshnessBannerProps.freshness"
      />

      <section class="entertainment-filters" aria-label="筛选娱乐内容">
        <div class="filter-row">
          <span class="filter-label">内容来源</span>
          <div class="platform-tabs" role="group" aria-label="选择内容来源">
            <button
              v-for="tab in platformTabs"
              :key="tab.key"
              class="platform-tab"
              :class="{ active: activePlatform === tab.key }"
              type="button"
              :aria-pressed="activePlatform === tab.key"
              @click="activePlatform = tab.key"
            >
              {{ tab.label }}
              <span>{{ tab.count }}</span>
            </button>
          </div>
          <span class="filter-result" role="status" aria-live="polite" aria-atomic="true">
            {{ filteredItems.length }} 条当前结果
          </span>
        </div>
        <p class="my-media-note">“我的影音”是个人精选影音列表，区别于导航专区的影音站书签。</p>
      </section>

      <details class="source-details">
        <summary>更新范围与来源说明</summary>
        <div class="health-meta-badge details-health-meta" v-if="activePlatformHealth" aria-label="当前采集与发布状态">
          <span class="health-chip" :class="activePlatformHealth.mode.tagType">{{ activePlatformHealth.mode.label }}</span>
          <span class="health-chip" :class="activePlatformHealth.freshness.tagType">{{ activePlatformHealth.freshness.label }}</span>
        </div>
        <p>追踪豆瓣动画、抖音作者作品与哔哩视频更新。</p>
        <p>豆瓣动画与哔哩视频展示服务器发布快照；抖音在服务器快照基础上合并当前浏览器最近一次插件采集结果。已配置家庭服务器桥接时，插件结果还会同步等待统一校验与发布；本机已更新不等于服务器已经发布。采集失败时保留上一份有效内容。</p>
        <AuthorizedCollection />
      </details>
    </section>

    <div v-if="visibleItems.length" class="content-grid">
      <EntertainmentCard v-for="item in visibleItems" :key="item.key" :item="item" />
    </div>

    <p v-if="visibleItems.length < filteredItems.length" class="loading-hint">
      继续向下滚动，查看更多内容
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { recordFeatureView, startTask } from "../../../utils/observation";
import { isPC } from "../../../utils/utils";
import { getHealthStatus, getSourceHealth, formatCollectionMode, formatFreshness } from "../../../utils/sourceHealth";
import DataFreshnessBanner from "../../../components/DataFreshnessBanner.vue";
import movieData from "@published/movie.json";
import douyinSnapshot from "@published/tiktok.json";
import { bilibiliItemsFor } from "../../../utils/bilibiliSources";
import { authorizedCollectionMeta, mergeAuthorizedItems, onAuthorizedContentUpdated } from "../../../utils/authorizedContent";
import { isUsablePoster } from "../../../utils/douban-posters";
import EntertainmentCard, { type EntertainmentItem, type EntertainmentPlatform } from "./component/EntertainmentCard.vue";
import AuthorizedCollection from "./component/AuthorizedCollection.vue";

const douyinData = ref(mergeAuthorizedItems("douyin", douyinSnapshot || []));
const bilibiliData = ref(bilibiliItemsFor("entertainment"));
let stopAuthorizedContentListener: (() => void) | undefined;

onMounted(() => {
  void recordFeatureView("entertainment");
  stopAuthorizedContentListener = onAuthorizedContentUpdated(() => {
    douyinData.value = mergeAuthorizedItems("douyin", douyinSnapshot || []);
  });
});

onUnmounted(() => stopAuthorizedContentListener?.());

type PlatformFilter = "all" | EntertainmentPlatform;

const props = defineProps<{
  entertainmentLocation?: string | number;
}>();

const route = useRoute();
const router = useRouter();
const normalizePlatform = (value: unknown): PlatformFilter | undefined => {
  const platform = Array.isArray(value) ? value[0] : value;
  return platform === "all" || platform === "movie" || platform === "douyin" || platform === "bilibili"
    ? platform
    : undefined;
};
const activePlatform = ref<PlatformFilter>(normalizePlatform(route.query.platform) || "all");
const doubanHealth = getSourceHealth("douban");

const syncPlatformQuery = (platform: PlatformFilter) => {
  const currentPlatform = route.query.platform;
  const expectedPlatform = platform === "all" ? undefined : platform;
  if (expectedPlatform === undefined ? currentPlatform === undefined : currentPlatform === expectedPlatform) {
    return;
  }
  const query = { ...route.query };
  if (expectedPlatform === undefined) {
    delete query.platform;
  } else {
    query.platform = expectedPlatform;
  }
  void router.replace({ query });
};

let hasInitPlatformWatch = false;
watch(activePlatform, (platform) => {
  if (!hasInitPlatformWatch) {
    hasInitPlatformWatch = true;
  } else {
    const task = startTask("entertainment", "filter_platform");
    task.finish("success");
  }
  syncPlatformQuery(platform);
});

watch(() => route.query.platform, (platform) => {
  const normalizedPlatform = normalizePlatform(platform) || "all";
  if (activePlatform.value !== normalizedPlatform) {
    activePlatform.value = normalizedPlatform;
    return;
  }
  syncPlatformQuery(normalizedPlatform);
}, { immediate: true });

const toNumber = (value: unknown) => {
  const text = String(value ?? "").trim();
  const numeric = Number.parseFloat(text.replace(/[^\d.]/g, "")) || 0;
  return /万/.test(text) ? numeric * 10_000 : numeric;
};

const timestampOf = (value: unknown) => {
  const timestamp = toNumber(value);
  return timestamp > 10_000_000_000 ? timestamp : timestamp * 1000;
};

const movieItems: EntertainmentItem[] = (movieData as Array<Record<string, unknown>>)
  .map((movie) => {
    let pubTime = 0;
    if (movie.collectedAt) {
      pubTime = new Date(String(movie.collectedAt)).getTime();
    } else if (movie.timestamp) {
      pubTime = timestampOf(movie.timestamp);
    } else if (doubanHealth?.collectedAt) {
      pubTime = new Date(doubanHealth.collectedAt).getTime();
    }
    return {
      key: `movie-${movie.id}`,
      id: String(movie.id),
      platform: "movie" as const,
      title: String(movie.title || ""),
      coverUrl: String(movie.cover || ""),
      url: String(movie.url || ""),
      actionLabel: "查看动画",
      primaryMetric: toNumber(movie.rate) ? `豆瓣 ${movie.rate}` : "暂无评分",
      secondaryMetric: (movie.episodes_info as string) || (movie.is_new ? "新上榜" : "动画热度"),
      qualityScore: toNumber(movie.rate),
      publishedAt: pubTime,
      footerLabel: pubTime ? "豆瓣近期热门动画" : "采集时间未知",
      isNew: Boolean(movie.is_new),
    };
  });

function normalizeEntertainmentTitle(title: string) {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/第\s*\d+\s*季|第\s*[一二三四五六七八九十]+\s*季|season\s*\d+|s\d{1,2}/gi, "")
    .replace(/^[\s\W_]+|[\s\W_]+$/gu, "")
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function preferEntertainmentItem(current: EntertainmentItem, candidate: EntertainmentItem) {
  const currentHasCover = isUsablePoster(current.coverUrl);
  const candidateHasCover = isUsablePoster(candidate.coverUrl);
  if (candidateHasCover !== currentHasCover) return candidateHasCover;
  if (candidate.qualityScore !== current.qualityScore) return candidate.qualityScore > current.qualityScore;
  return candidate.title.length > current.title.length;
}

function mergeEntertainmentItems(groups: EntertainmentItem[][]) {
  const merged = new Map<string, EntertainmentItem>();
  for (const item of groups.flat()) {
    const titleKey = normalizeEntertainmentTitle(item.title);
    if (!titleKey) {
      merged.set(item.key, { ...item, sources: [item.platform] });
      continue;
    }
    const current = merged.get(titleKey);
    if (!current) {
      merged.set(titleKey, { ...item, sources: [item.platform] });
      continue;
    }
    const primary = preferEntertainmentItem(current, item) ? item : current;
    const secondary = primary === item ? current : item;
    merged.set(titleKey, {
      ...primary,
      coverUrl: primary.coverUrl || secondary.coverUrl,
      url: primary.url || secondary.url,
      primaryMetric: primary.primaryMetric || secondary.primaryMetric,
      secondaryMetric: primary.secondaryMetric || secondary.secondaryMetric,
      publishedAt: Math.max(primary.publishedAt, secondary.publishedAt),
      sources: [...new Set([...(current.sources || [current.platform]), item.platform])],
    });
  }
  return [...merged.values()].sort((left, right) => right.publishedAt - left.publishedAt);
}

const douyinItems = computed<EntertainmentItem[]>(() => (douyinData.value as Array<Record<string, unknown>>)
  .map((video, index) => {
    const likeCount = toNumber("likeCount" in video ? video.likeCount : 0);
    const authorName = "authorName" in video ? String(video.authorName || "") : "关注作者";
    const detailUrl = "detailUrl" in video ? String(video.detailUrl || "") : "";
    return {
      key: `douyin-${video.timestamp}-${index}`,
      platform: "douyin" as const,
      title: (video.desc as string) || "抖音作者更新",
      coverUrl: (video.captionUrl as string) || "",
      url: detailUrl || ("authorPage" in video ? String(video.authorPage || "") : "https://www.douyin.com/"),
      actionLabel: detailUrl ? "查看更新" : "前往作者主页",
      primaryMetric: authorName,
      secondaryMetric: likeCount ? `${formatCompactNumber(likeCount)} 喜欢` : "作者更新",
      qualityScore: douyinData.value.length - index,
      publishedAt: timestampOf(video.timestamp),
      footerLabel: "浏览器插件桥接采集",
    };
  })
  .sort((left, right) => right.publishedAt - left.publishedAt));

const bilibiliItems = computed<EntertainmentItem[]>(() => (bilibiliData.value as Array<Record<string, unknown>>)
  .map((video, index) => {
    const likeCount = toNumber(video.likeCount);
    const authorName = String(video.authorName || "UP主");
    const playCount = String(video.playCount || "");
    const detailUrl = String(video.detailUrl || video.videoUrl || "");
    return {
      key: `bilibili-${video.bvid || video.timestamp}-${index}`,
      platform: "bilibili" as const,
      title: String(video.desc || "哔哩视频"),
      coverUrl: String(video.captionUrl || ""),
      url: detailUrl || "https://www.bilibili.com/",
      actionLabel: "查看视频",
      primaryMetric: authorName,
      secondaryMetric: playCount ? `${playCount} 播放${likeCount ? ` · ${formatCompactNumber(likeCount)} 点赞` : ""}` : "UP主更新",
      qualityScore: bilibiliData.value.length - index,
      publishedAt: timestampOf(video.timestamp),
      footerLabel: "服务器 HTTPS 采集",
    };
  })
  .sort((left, right) => right.publishedAt - left.publishedAt));

const itemsByPlatform = computed<Record<EntertainmentPlatform, EntertainmentItem[]>>(() => ({
  movie: movieItems,
  douyin: douyinItems.value,
  bilibili: bilibiliItems.value,
}));

const featuredItems = computed(() => mergeEntertainmentItems([movieItems, douyinItems.value, bilibiliItems.value]));
const rawPlatformTotal = computed(() => Object.values(itemsByPlatform.value).reduce((total, items) => total + items.length, 0));
const platformCount = computed(() => Object.values(itemsByPlatform.value).filter((items) => items.length).length);

const collectionTimestamp = (sourceKey: string, localUpdatedAt?: unknown) => {
  const health = getSourceHealth(sourceKey) as (ReturnType<typeof getSourceHealth> & {
    lastSuccessAt?: unknown;
    checkedAt?: unknown;
    updatedAt?: unknown;
  }) | null;
  return [
    health?.collectedAt,
    health?.lastSuccessAt,
    health?.checkedAt,
    health?.updatedAt,
    localUpdatedAt,
  ]
    .map((value) => typeof value === "number" ? timestampOf(value) : Date.parse(String(value || "")))
    .find((value) => Number.isFinite(value) && value > 0) || null;
};

const collectionTimestampFromHealthStatus = () => {
  const updatedAt = getHealthStatus().updatedAt;
  const timestamp = Date.parse(updatedAt || "");
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
};

const activePlatformHealth = computed(() => {
  if (activePlatform.value === "douyin") {
    const local = authorizedCollectionMeta("douyin");
    return {
      mode: formatCollectionMode("plugin-bridge"),
      freshness: formatFreshness(collectionTimestamp("tiktok", local.updatedAt)),
    };
  }
  if (activePlatform.value === "bilibili") {
    return {
      mode: formatCollectionMode("server-https"),
      freshness: formatFreshness(collectionTimestamp("bilibili")),
    };
  }
  if (activePlatform.value === "movie") {
    return {
      mode: formatCollectionMode("server-https"),
      freshness: formatFreshness(collectionTimestamp("douban")),
    };
  }
  return {
    mode: { label: "多源融合调度", tagType: "info" as const },
    freshness: formatFreshness(collectionTimestamp("tiktok") || collectionTimestamp("welfare")),
  };
});

const freshnessBannerProps = computed(() => {
  const sourceGroups = [
    { key: "douban", items: movieItems, local: null },
    { key: "bilibili", items: bilibiliItems.value, local: null },
    { key: "tiktok", items: douyinItems.value, local: authorizedCollectionMeta("douyin") },
  ];
  const selectedSources = activePlatform.value === "all"
    ? sourceGroups.filter((source) => source.items.length > 0)
    : sourceGroups.filter((source) => (
      (activePlatform.value === "movie" && source.key === "douban") ||
      (activePlatform.value === "bilibili" && source.key === "bilibili") ||
      (activePlatform.value === "douyin" && source.key === "tiktok")
    ));
  const statusSeverity: Record<string, number> = {
    unknown: 0,
    fresh: 1,
    unchanged: 1,
    stale: 2,
    preserved: 2,
    degraded: 3,
    partial: 3,
    error: 4,
    failed: 4,
  };
  const normalizeStatus = (value: unknown) => {
    const status = String(value || "unknown").toLowerCase();
    if (status === "failed") return "error";
    if (status === "preserved") return "stale";
    if (status === "partial") return "degraded";
    return status;
  };
  const healthStates = selectedSources.flatMap((source) => {
    const health = getSourceHealth(source.key);
    return [health?.state, source.local?.state].filter(Boolean).map(normalizeStatus);
  });
  const status = healthStates.reduce(
    (current, candidate) => (statusSeverity[candidate] || 0) > (statusSeverity[current] || 0) ? candidate : current,
    "unknown",
  );
  const timestamps = selectedSources.flatMap((source) => {
    const timestamp = collectionTimestamp(source.key, source.local?.updatedAt);
    return timestamp ? [timestamp] : [];
  });
  const updatedAt = timestamps.length ? Math.min(...timestamps) : collectionTimestampFromHealthStatus();
  const isFallback = selectedSources.some((source) => {
    const health = getSourceHealth(source.key);
    const healthWithFallback = health as (typeof health & { isFallback?: boolean }) | null;
    return Boolean(healthWithFallback?.isFallback) ||
      ["failed", "preserved", "partial", "fallback"].includes(String(health?.state || "").toLowerCase()) ||
      ["failed", "preserved", "partial", "fallback"].includes(String(source.local?.state || "").toLowerCase());
  });
  return {
    updatedAt,
    status,
    isFallback,
    note: isFallback ? "当前显示上一次有效快照。" : "",
    sourceLabel: activePlatform.value === "all" ? "豆瓣 · B站 · 抖音" : activePlatform.value === "movie" ? "豆瓣" : activePlatform.value === "bilibili" ? "B站" : "抖音 / 我的影音",
    freshness: activePlatformHealth.value.freshness,
  };
});

const pageTitle = computed(() => freshnessBannerProps.value.freshness.isExpired || freshnessBannerProps.value.isFallback
  ? "影音聚合（历史快照）"
  : "娱乐专区");

const platformTabs = computed(() => [
  { key: "all" as const, label: "全部", count: featuredItems.value.length },
  { key: "movie" as const, label: "豆瓣动画", count: movieItems.length },
  { key: "douyin" as const, label: "抖音", count: douyinItems.value.length },
  { key: "bilibili" as const, label: "哔哩视频", count: bilibiliItems.value.length },
]);

const filteredItems = computed(() => {
  return activePlatform.value === "all"
    ? featuredItems.value
    : itemsByPlatform.value[activePlatform.value];
});

const visibleItems = computed(() => {
  const scrollStep = Math.max(0, Number(props.entertainmentLocation) || 0);
  const initialCount = isPC() ? 12 : 6;
  const stepSize = isPC() ? 4 : 2;
  return filteredItems.value.slice(0, initialCount + scrollStep * stepSize);
});

function formatCompactNumber(value: number) {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1).replace(/\.0$/, "")}亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(1).replace(/\.0$/, "")}万`;
  return String(Math.round(value));
}

function interleave(...groups: EntertainmentItem[][]) {
  const result: EntertainmentItem[] = [];
  const maxLength = Math.max(...groups.map((group) => group.length));
  for (let index = 0; index < maxLength; index += 1) {
    for (const group of groups) {
      if (group[index]) result.push(group[index]);
    }
  }
  return result;
}
</script>

<style scoped>
.entertainment-section {
  --ink: #1f2228;
  --muted: #6e7178;
  --accent: #ef5b3f;
  padding: 0 4px 36px;
  color: var(--ink);
}

.entertainment-panel {
  margin-bottom: 12px;
  padding: 16px 18px;
  overflow: hidden;
  border: 1px solid #d8e5f5;
  border-radius: 12px;
  background: linear-gradient(135deg, #f8fbff 0%, #f3f8ff 100%);
}

.entertainment-overview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 12px;
}

.overview-copy {
  min-width: 0;
  flex: 1;
}

.dedupe-note {
  margin: 0 0 0 auto;
  color: #475569;
  font-size: 12px;
  line-height: 1.5;
  text-align: right;
}

.entertainment-overview h1 {
  margin: 0;
  color: #30486f;
  font-size: 20px;
  line-height: 1.3;
}

.my-media-note {
  margin: 7px 0 0;
  color: #475569;
  font-size: 12px;
  line-height: 1.5;
}

.section-intro {
  max-width: 720px;
  margin: 4px 0 0;
  color: #65738a;
  font-size: 13px;
  line-height: 1.55;
}

.overview-stats {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-shrink: 0;
  color: #607895;
  font-size: 12px;
}

.overview-stats span {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  white-space: nowrap;
}

.overview-stats strong {
  color: #3471c9;
  font-size: 16px;
}

.health-meta-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.details-health-meta {
  margin: 10px 0 2px;
}

.health-chip {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.4;
}

.health-chip.success {
  background: #ecfdf5;
  color: #065f46;
  border: 1px solid #a7f3d0;
}

.health-chip.warning {
  background: #fffbeb;
  color: #92400e;
  border: 1px solid #fde68a;
}

.health-chip.info {
  background: #f0f9ff;
  color: #0369a1;
  border: 1px solid #bae6fd;
}

.entertainment-filters {
  margin-bottom: 7px;
  padding: 9px 12px;
  border: 1px solid #e4e9f2;
  border-radius: 9px;
  background: #fff;
}

.filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-label {
  flex: 0 0 64px;
  color: #52657c;
  font-size: 12px;
  font-weight: 700;
}

.platform-tabs {
  display: flex;
  min-width: 0;
  gap: 6px;
  flex-wrap: wrap;
  scrollbar-width: none;
}

.platform-tabs::-webkit-scrollbar {
  display: none;
}

.platform-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  min-height: 26px;
  padding: 2px 9px;
  border: 1px solid #d8e0ec;
  border-radius: 999px;
  background: #f8fafc;
  color: #52647d;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 0.16s, color 0.16s, background 0.16s;
}

.platform-tab > span:not(.collection-status-badge) {
  color: inherit;
  font-size: 11px;
  opacity: 0.82;
}

.platform-tab:hover {
  border-color: #8eb8ee;
  color: #337ecc;
}

.platform-tab:focus-visible {
  outline: 2px solid #8cb8f4;
  outline-offset: 2px;
}

.platform-tab.active {
  border-color: #1d4ed8;
  background: #1d4ed8;
  color: #fff;
}

.platform-tab.active > span:not(.collection-status-badge) {
  color: inherit;
}

.filter-result {
  margin-left: auto;
  flex-shrink: 0;
  color: #4a74ad;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.source-details {
  margin-bottom: 0;
  color: #60758e;
  font-size: 12px;
}

.source-details summary {
  width: max-content;
  cursor: pointer;
  color: #57708e;
  user-select: none;
}

.source-details[open] summary {
  color: #3471c9;
}

.source-details p {
  margin: 8px 0 0;
  padding: 9px 12px;
  border: 1px solid #e1e9f3;
  border-radius: 8px;
  color: #65738a;
  background: #f8fbff;
  line-height: 1.55;
}

.content-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}

.loading-hint {
  margin: 24px 0 0;
  color: #475569;
  text-align: center;
  font-size: 13px;
}

@media (max-width: 1024px) {
  .content-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (max-width: 768px) {
  .entertainment-panel {
    padding: 13px;
  }
  .entertainment-overview {
    display: block;
  }
  .entertainment-overview h1 { font-size: 19px; }
  .section-intro { font-size: 12px; }
  .overview-stats {
    gap: 7px 12px;
    margin-top: 8px;
    flex-wrap: wrap;
    font-size: 11px;
  }
  .overview-stats strong { font-size: 14px; }
  .entertainment-filters { padding: 8px 9px; }
  .filter-label { flex-basis: 60px; }
  .platform-tabs { flex: 1; }
  .platform-tab {
    min-height: 32px;
    padding: 4px 9px;
  }
  .filter-result { display: none; }
  .content-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
}
</style>
