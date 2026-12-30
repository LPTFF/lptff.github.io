<script setup lang="ts">
import { computed } from "vue";
import {
  buildFreshnessState,
  type FreshnessInput,
  type FreshnessTimestamp,
} from "../utils/collectionFreshness";

const props = withDefaults(
  defineProps<{
    freshness?: FreshnessInput["freshness"];
    updatedAt?: FreshnessTimestamp;
    status?: string;
    isFallback?: boolean;
    note?: string;
    sourceLabel?: string;
    showWhenFresh?: boolean;
  }>(),
  {
    showWhenFresh: true,
  }
);

const state = computed(() =>
  buildFreshnessState({
    freshness: props.freshness,
    updatedAt: props.updatedAt,
    status: props.status,
    isFallback: props.isFallback,
    note: props.note,
    sourceLabel: props.sourceLabel,
  })
);

const hasExplicitWarning = computed(() =>
  Boolean(props.isFallback) ||
  ["degraded", "error", "failed", "fallback", "partial", "preserved", "stale"].includes(
    String(props.status || "").toLowerCase()
  ) ||
  props.freshness?.isStale === true ||
  props.freshness?.isExpired === true
);
const isWarning = computed(
  () => hasExplicitWarning.value || state.value.isDegraded || state.value.isStale
);
const isUnknownTime = computed(() => state.value.updatedAt === null && !isWarning.value);
const isVisible = computed(() => isWarning.value || isUnknownTime.value || props.showWhenFresh);
const bannerTitle = computed(() => {
  if (hasExplicitWarning.value) return "数据暂非实时";
  if (isUnknownTime.value) return "更新时间未知";
  return "数据已更新";
});
const ageText = computed(() =>
  state.value.ageHours === null ? "时长未知" : `${Math.floor(state.value.ageHours)} 小时`
);
const bannerText = computed(() => {
  const source = state.value.sourceLabel ? `${state.value.sourceLabel}：` : "";
  if (state.value.isFallback) return `${source}${props.note || "当前沿用最后一次有效快照"}`;
  if (isWarning.value) {
    return `${source}${props.note || `数据已超过 48 小时未更新（${ageText.value}）`}`;
  }
  if (isUnknownTime.value) {
    return `${source}${props.note || "更新时间未知，无法确认数据是否为最新"}`;
  }
  return `${source}数据截至 ${state.value.asOf} 已更新`;
});
</script>

<template>
  <div
    v-if="isVisible"
    class="data-freshness-banner"
    :class="{ 'data-freshness-banner--warning': isWarning }"
    role="status"
    aria-live="polite"
  >
    <strong>{{ bannerTitle }}</strong>
    <span>{{ bannerText }}</span>
  </div>
</template>

<style scoped>
.data-freshness-banner {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.75rem;
  align-items: center;
  padding: 0.55rem 0.8rem;
  color: #17324d;
  background: #eaf4ff;
  border: 1px solid #8ab8e6;
  border-radius: 0.45rem;
  font-size: 0.875rem;
  line-height: 1.4;
}

.data-freshness-banner--warning {
  color: #4a2500;
  background: #fff3d6;
  border-color: #b86b00;
}
</style>
