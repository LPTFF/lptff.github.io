<script setup lang="ts">
import { computed } from "vue";
import {
  humanizeFreshnessNote,
  resolveFreshnessBannerView,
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

const view = computed(() => resolveFreshnessBannerView(props));
const state = computed(() => view.value.state);
const bannerText = computed(() => {
  const source = state.value.sourceLabel ? `${state.value.sourceLabel}：` : "";
  if (view.value.isWarning) {
    const details = [];
    if (view.value.formattedAsOf) details.push(view.value.formattedAsOf);
    if (state.value.ageHours !== null && state.value.ageHours > 48) {
      details.push(`已过期 ${Math.floor(state.value.ageHours)} 小时`);
    }
    details.push(view.value.humanizedNote || state.value.message);
    return `${source}${details.join("，")}`;
  }
  if (view.value.isUnknownTime) {
    return `${source}${humanizeFreshnessNote(props.note) || "更新时间未知，无法确认数据是否为最新"}`;
  }
  return `${source}数据截至 ${state.value.asOf} 已更新`;
});
</script>

<template>
  <div
    v-if="view.isVisible"
    class="data-freshness-banner"
    :class="{ 'data-freshness-banner--warning': view.isWarning }"
    role="status"
    aria-live="polite"
  >
    <strong>{{ view.bannerTitle }}</strong>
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
