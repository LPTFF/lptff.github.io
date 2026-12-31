<template>
  <article class="entertainment-card">
    <a class="cover-link" :href="item.url" target="_blank" rel="noopener noreferrer" @click="handleCardClick">
      <img
        v-if="resolvedCover"
        :src="resolvedCover"
        :alt="`${platformLabel}：${item.title}`"
        class="cover-image"
        loading="lazy"
        referrerpolicy="no-referrer"
        @error="handleImageError"
      />
      <div v-else class="cover-placeholder" role="img" :aria-label="`${platformLabel}：${item.title}`">
        <strong>{{ titleMark }}</strong>
        <span>{{ item.title }}</span>
      </div>
      <span class="platform-badge" :class="`badge-${item.platform}`">{{ sourceLabel }}</span>
      <span v-if="item.isNew" class="new-badge">新</span>
    </a>

    <div class="card-content">
      <a class="item-title" :title="item.title" :href="item.url" target="_blank" rel="noopener noreferrer" @click="handleCardClick">
        {{ item.title }}
      </a>
      <div class="metrics">
        <strong :title="item.primaryMetric">{{ item.primaryMetric }}</strong>
        <span :title="item.secondaryMetric">{{ item.secondaryMetric }}</span>
      </div>
      <div class="card-footer">
        <time v-if="item.publishedAt" :datetime="isoDate">{{ displayDate }}</time>
        <span v-else>{{ item.footerLabel || "内容更新" }}</span>
        <a :href="item.url" target="_blank" rel="noopener noreferrer" @click="handleCardClick">{{ item.actionLabel }} →</a>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { getDoubanPoster, isBlockedHotlinkCoverUrl, isUsablePoster } from "../../../../utils/douban-posters";
import { recordOutboundOpen } from "../../../../utils/observation";

function handleCardClick() {
  void recordOutboundOpen("entertainment", "open_media", "other");
}

export type EntertainmentPlatform = "movie" | "douyin" | "bilibili";

export interface EntertainmentItem {
  key: string;
  id?: string;
  platform: EntertainmentPlatform;
  title: string;
  coverUrl: string;
  url: string;
  actionLabel: string;
  primaryMetric: string;
  secondaryMetric: string;
  qualityScore: number;
  publishedAt: number;
  footerLabel?: string;
  isNew?: boolean;
  sources?: EntertainmentPlatform[];
}

const props = defineProps<{ item: EntertainmentItem }>();
const platformLabels: Record<EntertainmentPlatform, string> = {
  movie: "豆瓣",
  douyin: "抖音",
  bilibili: "B站",
};

const imageFailed = ref(false);
const resolveCover = (coverUrl?: string | null) => (
  isUsablePoster(coverUrl) && !isBlockedHotlinkCoverUrl(coverUrl) ? coverUrl.trim() : ""
);
const resolvedCover = ref(resolveCover(props.item.coverUrl));
let latestRequestId = 0;
let isUnmounted = false;

const loadDoubanPoster = () => {
  const requestId = ++latestRequestId;
  if (props.item.platform !== "movie" || !props.item.id) return;

  const hasValidInitialCover = !imageFailed.value && Boolean(resolveCover(props.item.coverUrl));
  void getDoubanPoster(props.item.id)
    .then((poster) => {
      if (requestId !== latestRequestId || isUnmounted) return;
      const nextCover = resolveCover(poster);
      if (nextCover) resolvedCover.value = nextCover;
    })
    .catch(() => {
      if (requestId !== latestRequestId || isUnmounted) return;
      if (!hasValidInitialCover) resolvedCover.value = "";
    });
};

watch(
  [() => props.item.id, () => props.item.platform, () => props.item.coverUrl],
  () => {
    latestRequestId += 1;
    imageFailed.value = false;
    resolvedCover.value = resolveCover(props.item.coverUrl);
    loadDoubanPoster();
  },
);

const platformLabel = computed(() => platformLabels[props.item.platform]);
const sourceLabel = computed(() => (props.item.sources || [props.item.platform]).map((source) => platformLabels[source]).join(" · "));
const titleMark = computed(() => props.item.title.trim().replace(/\s+/g, "").slice(0, 2) || "影");

const date = computed(() => new Date(props.item.publishedAt));
const displayDate = computed(() => props.item.publishedAt
  ? `${date.value.getFullYear()}.${String(date.value.getMonth() + 1).padStart(2, "0")}.${String(date.value.getDate()).padStart(2, "0")}`
  : "");
const isoDate = computed(() => props.item.publishedAt ? date.value.toISOString() : "");

onMounted(loadDoubanPoster);
onBeforeUnmount(() => {
  isUnmounted = true;
  latestRequestId += 1;
});

const handleImageError = () => {
  imageFailed.value = true;
  resolvedCover.value = "";
};
</script>

<style scoped>
.entertainment-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid #e7e5e1;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(34, 31, 27, 0.04);
  transition: transform 180ms ease, box-shadow 180ms ease;
}

.entertainment-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 14px 32px rgba(34, 31, 27, 0.1);
}

.cover-link {
  position: relative;
  display: block;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  flex-shrink: 0;
  background: #f2f0ec;
}

.cover-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 300ms ease;
}

.cover-link:hover .cover-image { transform: scale(1.025); }

.cover-placeholder {
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  color: #fff;
  text-align: center;
  background-color: #1e293b;
  background:
    radial-gradient(circle at 20% 20%, rgba(255, 255, 255, 0.22), transparent 34%),
    linear-gradient(135deg, #475569, #1e293b);
}

.cover-placeholder strong {
  display: grid;
  width: 58px;
  height: 58px;
  place-items: center;
  border: 2px solid rgba(255, 255, 255, 0.72);
  border-radius: 50%;
  font-size: 24px;
  letter-spacing: 2px;
}

.cover-placeholder span {
  display: -webkit-box;
  max-width: 100%;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.45;
  text-overflow: ellipsis;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.platform-badge,
.new-badge {
  position: absolute;
  top: 10px;
  padding: 5px 8px;
  border-radius: 7px;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  backdrop-filter: blur(8px);
}

.platform-badge { left: 10px; }
.new-badge { right: 10px; background: rgba(20, 128, 76, 0.9); }
.badge-movie { background: rgba(24, 115, 73, 0.9); }
.badge-douyin { background: rgba(28, 29, 34, 0.9); }
.badge-bilibili { background: #be185d; }

.card-content { display: flex; flex-direction: column; padding: 13px 14px 14px; }

.item-title {
  display: -webkit-box;
  height: 44px;
  flex-shrink: 0;
  overflow: hidden;
  color: #25272d;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.45;
  text-decoration: none;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.item-title:hover { color: #e65036; }

.metrics {
  display: flex;
  align-items: baseline;
  height: 20px;
  line-height: 20px;
  gap: 8px;
  margin-top: 10px;
}

.metrics strong, .metrics span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.metrics strong { color: #e45a36; font-size: 14px; }
.metrics span { color: #4b5563; font-size: 12px; }

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
  padding-top: 11px;
  border-top: 1px solid #f0efec;
  color: #475569;
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}

.card-footer a { color: #555960; font-weight: 600; text-decoration: none; }

@media (max-width: 768px) {
  .card-content { padding: 11px; }
  .item-title { height: 42px; font-size: 14px; }
  .metrics { height: 42px; align-items: stretch; flex-direction: column; gap: 2px; }
  .metrics strong, .metrics span { flex-shrink: 0; }
  .card-footer a { max-width: 70px; text-align: right; }
}
</style>
