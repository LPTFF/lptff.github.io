<template>
  <div :class="isPCRes ? '' : 'outer-container'">
    <div
      @scroll="handleScroll"
      :class="[
        isPCRes ? 'scroll-home-container' : 'inner-container',
        { 'is-switching': isTabSwitching },
      ]"
      :style="containerStyle"
    >
      <div class="news-aggregator">
        <el-header class="header-el">
          <div class="common-flex">
            <button type="button" class="header-div brand-button" @click="goBack">
              <img :src="logoUrl" alt="作者" class="logo-img" />
              <div class="logo-title">tangff</div>
            </button>
          </div>
          <nav class="navigation" aria-label="主导航">
            <button
              v-for="item in menuConfig"
              :key="item.key"
              type="button"
              class="navigation-item"
              :class="{ 'is-active': selectIndex === item.key }"
              :aria-current="selectIndex === item.key ? 'page' : undefined"
              @mouseenter="preloadTab(item.key)"
              @focus="preloadTab(item.key)"
              @click="handleSelect(item.key)"
            >
              {{ item.label }}
            </button>
          </nav>
        </el-header>
        <el-main class="main-content" :aria-busy="isTabLoading ? 'true' : undefined">
          <div class="component-div">
            <div ref="tabStage" class="tab-stage" :class="{ 'is-switching': isTabSwitching }">
              <div class="tab-progress" aria-hidden="true"></div>
              <div
                v-if="isTabSwitching"
                class="tab-loading tab-loading-overlay"
                role="status"
                aria-live="polite"
              >
                <div class="loading-heading"></div>
                <div v-for="index in loadingCardCount" :key="index" class="loading-card">
                  <div class="loading-date"></div>
                  <div class="loading-copy">
                    <span></span>
                    <span></span>
                  </div>
                </div>
                <span class="sr-only">正在加载{{ currentTabLabel }}</span>
              </div>
              <Suspense @pending="handleTabPending" @resolve="handleTabResolved">
                <div v-show="!isTabSwitching">
                  <Transition
                    name="tab-content"
                    mode="out-in"
                    @after-enter="handleTabResolved"
                  >
                    <component
                      :is="currentComponent"
                      :key="selectIndex"
                      v-bind="currentComponentProps"
                    />
                  </Transition>
                </div>
                <template #fallback>
                  <div class="tab-placeholder" aria-hidden="true"></div>
                </template>
              </Suspense>
            </div>
          </div>
        </el-main>
        <el-footer class="footer">
          <div class="footer-text">
            评论功能暂不支持，如有问题请
            <a
              class="issue-link"
              :href="issueUrl"
              target="_blank"
              rel="noopener noreferrer"
              title="在新窗口打开 Issue 页面"
            >提 issue</a>
            © {{ currentYear }}
          </div>
        </el-footer>
        <el-backtop
          class="backtop-button"
          :target="backtopTarget"
          :right="backtopRight"
          :bottom="88"
          role="button"
          tabindex="0"
          aria-label="回到顶部"
          @keydown.enter.prevent="handleBacktopKeydown"
          @keydown.space.prevent="handleBacktopKeydown"
        />
        <FeatureObservationModal v-model="showObservationModal" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  shallowRef,
  onMounted,
  onUnmounted,
  watch,
  computed,
  defineAsyncComponent,
  nextTick,
  type Component,
} from "vue";
import { isPC, initEruda } from "../../utils/utils";
import { useRoute, useRouter } from "vue-router";
import logoUrl from "../../assets/logo.jpg";
import TabLoadError from "./TabLoadError.vue";
import FeatureObservationModal from "../../components/FeatureObservationModal.vue";
import { recordFeatureView, initSessionManager } from "../../utils/observation";
import {
  ElMenu,
  ElMenuItem,
  ElHeader,
  ElFooter,
  ElMain,
  ElBacktop,
  ElMessage,
} from "element-plus";

type TabKey = "guide" | "pojie" | "tools" | "entertainment" | "welfare";
type TabModule = { default: Component };

const tabLoaders: Record<TabKey, () => Promise<TabModule>> = {
  guide: () => import("./guide/index.vue"),
  pojie: () => import("./52pojie/index.vue"),
  tools: () => import("./tools/index.vue"),
  entertainment: () => import("./entertainment/index.vue"),
  welfare: () => import("./welfare/index.vue"),
};

const pendingTabs = new Map<TabKey, Promise<TabModule>>();

const loadTab = (key: TabKey): Promise<TabModule> => {
  const existing = pendingTabs.get(key);
  if (existing) return existing;
  // Suspense 下 defineAsyncComponent 的 timeout 不生效，因此在请求层限时。
  const request = new Promise<TabModule>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("栏目加载超时")), 30_000);
    tabLoaders[key]().then(resolve, reject).finally(() => window.clearTimeout(timer));
  }).catch((error: unknown) => {
    pendingTabs.delete(key);
    throw error;
  });
  pendingTabs.set(key, request);
  return request;
};

const createAsyncTab = (key: TabKey) =>
  defineAsyncComponent({
    // 将分包请求失败收敛为可操作的页面，Suspense 正常结束，避免永久骨架屏。
    loader: () => loadTab(key).catch(() => TabLoadError),
    suspensible: true,
  });

// 子组件继续按需分包；用户指向标签时提前请求目标分包。
const menuConfig = [
  {
    key: "guide",
    label: "热门资讯",
    component: createAsyncTab("guide"),
    propName: "guideLocation",
  },
  {
    key: "pojie",
    label: "论坛社区",
    component: createAsyncTab("pojie"),
    propName: "pojieLocation",
  },
  {
    key: "tools",
    label: "导航专区",
    component: createAsyncTab("tools"),
  },
  {
    key: "entertainment",
    label: "娱乐专区",
    component: createAsyncTab("entertainment"),
    propName: "entertainmentLocation",
  },
  {
    key: "welfare",
    label: "薅羊毛",
    component: createAsyncTab("welfare"),
    propName: "welfareLocation",
  },
];

const showObservationModal = ref(false);
const OBSERVATION_OPEN_EVENT = "lptff-open-observation";
const previousRoute = ref("");
const isPCRes = ref(isPC());
const windowHeight = ref(typeof window !== "undefined" ? window.innerHeight : 900);
const backtopTarget = computed(() =>
  isPCRes.value ? ".scroll-home-container" : ".inner-container"
);
const backtopRight = ref(16);
let backtopResizeObserver: ResizeObserver | null = null;

const updateWindowDimensions = () => {
  if (typeof window !== "undefined") {
    windowHeight.value = window.innerHeight;
    isPCRes.value = isPC();
  }
  updateBacktopPosition();
};

const updateBacktopPosition = () => {
  const content = document.querySelector<HTMLElement>(".news-aggregator");
  if (!content) return;
  const contentRight = content.getBoundingClientRect().right;
  const outsideSpace = window.innerWidth - contentRight;
  const buttonWidth = 40;
  const contentGap = 12;
  const viewportInset = 4;
  if (outsideSpace >= buttonWidth + viewportInset) {
    const adaptiveGap = Math.min(
      contentGap,
      outsideSpace - buttonWidth - viewportInset
    );
    backtopRight.value = Math.round(outsideSpace - buttonWidth - adaptiveGap);
    return;
  }
  backtopRight.value = 16;
};
const route = useRoute();
const router = useRouter();

const handleOpenObservationModal = () => {
  showObservationModal.value = true;
};

watch(
  () => route.query.observation,
  (val) => {
    if (val === "1") {
      showObservationModal.value = true;
    }
  }
);
const requestedTab = route.query.tab ? String(route.query.tab) : "";
const queryTab = requestedTab === "douban" ? "entertainment" : requestedTab;
const defaultTab = menuConfig.some((item) => item.key === queryTab)
  ? queryTab
  : "tools";
const selectIndex = ref(defaultTab);
const isTabSwitching = ref(true);
const isTabLoading = computed(() => isTabSwitching.value);
const tabStage = shallowRef<HTMLElement | null>(null);
const loadingCardCount = ref(4);
let loadingResizeObserver: ResizeObserver | null = null;
const currentTabLabel = computed(
  () => menuConfig.find((item) => item.key === selectIndex.value)?.label || "栏目"
);

const preloadTab = (key: string) => {
  if (Object.prototype.hasOwnProperty.call(tabLoaders, key)) {
    // 悬停预加载是尽力而为；只有实际进入栏目时才展示失败提示。
    void loadTab(key as TabKey).catch(() => undefined);
  }
};

const handleTabPending = () => {
  isTabSwitching.value = true;
};

const handleTabResolved = () => {
  window.requestAnimationFrame(() => {
    isTabSwitching.value = false;
    const tabFeatureMap: Record<string, "navigation" | "welfare" | "entertainment"> = {
      tools: "navigation",
      welfare: "welfare",
      entertainment: "entertainment",
    };
    const mapped = tabFeatureMap[selectIndex.value];
    if (mapped) {
      void recordFeatureView(mapped);
    }
  });
};

const lastClickTime = ref(0);
let clickTimer: ReturnType<typeof setTimeout>;
let erudaInitialized = false;

const goBack = () => {
  const nowTime = Date.now();
  if (nowTime - lastClickTime.value < 300) {
    lastClickTime.value = 0;
    clearTimeout(clickTimer);
    if (!erudaInitialized) {
      initEruda();
      erudaInitialized = true;
    }
  } else {
    lastClickTime.value = nowTime;
    clickTimer = setTimeout(() => {
      previousRoute.value ? router.back() : router.push("/");
    }, 400);
  }
};

const handleSelect = (key: string) => {
  if (key === selectIndex.value) return;
  ElMessage.closeAll();
  preloadTab(key);
  isTabSwitching.value = true;
  selectIndex.value = key;
  void router.replace({
    path: "/",
    query: { tab: key },
  });
  const locationInfo = sessionStorage.getItem(`scrollInfoLocation-${key}`);
  const container = document.querySelector(
    isPCRes.value ? ".scroll-home-container" : ".inner-container"
  );
  if (container) {
    container.scrollTo({
      top: locationInfo ? Number(JSON.parse(locationInfo)) : 0,
      behavior: "auto",
    });
  }
  void scrollActiveMenuIntoView();
};

const scrollActiveMenuIntoView = async () => {
  await nextTick();
  const navigation = document.querySelector<HTMLElement>(".navigation");
  const activeItem = navigation?.querySelector<HTMLElement>(".is-active");
  if (!navigation || !activeItem) return;
  navigation.scrollTo({
    behavior: "smooth",
    left: Math.max(0, activeItem.offsetLeft - (navigation.clientWidth - activeItem.clientWidth) / 2),
  });
};

const issueUrl = typeof window !== "undefined" && window.location.hostname.includes("gitee.io")
    ? "https://gitee.com/love-tff/love-tff/issues"
    : "https://github.com/LPTFF/lptff.github.io/issues";

onMounted(() => {
  initSessionManager();
  if (route.query.observation === "1" || route.query.tab === "observation") {
    showObservationModal.value = true;
  }
  loadingResizeObserver = new ResizeObserver(([entry]) => {
    if (!entry || !isTabSwitching.value) return;
    const rowHeight = window.matchMedia("(max-width: 768px)").matches ? 92 : 106;
    // 标题与间距占 48px；其余空间均分给完整卡片，避免半张卡片被裁掉。
    loadingCardCount.value = Math.max(1, Math.floor((entry.contentRect.height - 48) / rowHeight));
  });
  if (tabStage.value) loadingResizeObserver.observe(tabStage.value);
  const requestedTab = route.query.tab ? String(route.query.tab) : "";
  const currentTab = requestedTab === "douban" ? "entertainment" : requestedTab;
  if (currentTab && menuConfig.some((item) => item.key === currentTab)) {
    selectIndex.value = currentTab;
  }
  if (
    requestedTab &&
    requestedTab !== "observation" &&
    requestedTab !== "douban" &&
    !menuConfig.some((item) => item.key === requestedTab)
  ) {
    void router.replace({
      path: "/",
      query: { ...route.query, tab: "tools" },
    }).then(() => {
      ElMessage({
        message: "未找到该页签，已为你切换至导航专区",
        type: "info",
        showClose: true,
        duration: 4000,
      });
    });
  }
  previousRoute.value = window.history.state?.back ?? "";
  void scrollActiveMenuIntoView();
  void nextTick(() => {
    updateWindowDimensions();
    const content = document.querySelector<HTMLElement>(".news-aggregator");
    if (content) {
      backtopResizeObserver = new ResizeObserver(updateBacktopPosition);
      backtopResizeObserver.observe(content);
    }
    window.addEventListener("resize", updateWindowDimensions);
  });
  window.addEventListener("open-observation-modal", handleOpenObservationModal);
  window.addEventListener(OBSERVATION_OPEN_EVENT, handleOpenObservationModal);
});

onUnmounted(() => {
  window.removeEventListener("open-observation-modal", handleOpenObservationModal);
  window.removeEventListener(OBSERVATION_OPEN_EVENT, handleOpenObservationModal);
  loadingResizeObserver?.disconnect();
  clearTimeout(clickTimer);
  backtopResizeObserver?.disconnect();
  window.removeEventListener("resize", updateWindowDimensions);
});

const contentLocation = ref(0);
let previousScroll = 0;

const handleScroll = (event: Event) => {
  if (isTabSwitching.value) return;
  const target = event.target as HTMLElement;
  const { scrollTop } = target;
  sessionStorage.setItem(`scrollInfoLocation-${selectIndex.value}`, JSON.stringify(scrollTop));
  if (scrollTop > previousScroll) {
    contentLocation.value = Math.floor(isPCRes.value ? scrollTop / 200 : scrollTop / 100);
  }
  previousScroll = scrollTop;
};

const containerStyle = computed(() => {
  if (!isPCRes.value) {
    return {};
  }
  return {
    height: `${Math.max(200, windowHeight.value - 16)}px`,
  };
});

// 当前激活的懒加载组件
const currentComponent = computed(() =>
  menuConfig.find((item) => item.key === selectIndex.value)?.component
);

// 当前组件需要传入的 props（无 location prop 的组件传空对象）
const currentComponentProps = computed(() => {
  const propName = menuConfig.find((item) => item.key === selectIndex.value)?.propName;
  return propName ? { [propName]: contentLocation.value } : {};
});

const handleBacktopKeydown = (event: KeyboardEvent) => {
  (event.currentTarget as HTMLElement).click();
};

// 北京时间年份，静态值无需响应式
const currentYear = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
}).format(new Date());
</script>

<style scoped>
.news-aggregator :deep(.el-tag) {
  color: #1d4ed8;
}

.news-aggregator :deep(.el-tag--primary) {
  color: #1d4ed8;
}

.news-aggregator :deep(.el-tag--info) {
  color: #475569;
}

.news-aggregator :deep(.el-tag--success) {
  color: #15803d;
}

.news-aggregator :deep(.el-tag--warning) {
  color: #b45309;
}

.news-aggregator :deep(.el-tag--danger) {
  color: #b91c1c;
}

.outer-container {
  width: 100%;
  height: calc(100vh - 16px);
  height: calc(100dvh - 16px);
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
}

.inner-container {
  position: absolute;
  left: 0;
  top: 0;
  right: -17px;
  bottom: 0;
  overflow-x: hidden;
  overflow-y: scroll;
  box-sizing: border-box;
}

.scroll-home-container {
  height: calc(100vh - 16px);
  height: calc(100dvh - 16px);
  max-height: calc(100vh - 16px);
  max-height: calc(100dvh - 16px);
  overflow-y: auto;
  overflow-x: hidden;
  box-sizing: border-box;
}

.scroll-home-container.is-switching,
.inner-container.is-switching {
  overflow-y: hidden;
}

/* 加载态沿滚动容器传递确定高度，不依赖异步组件或旧栏目撑开。 */
.is-switching > .news-aggregator,
.is-switching > .news-aggregator > .main-content,
.is-switching .component-div {
  height: 100%;
}

.is-switching > .news-aggregator > .main-content {
  padding-bottom: var(--el-footer-height, 60px);
}

.is-switching .component-div {
  margin-bottom: 0;
}

.header-el {
  height: fit-content;
  position: fixed;
  z-index: 9;
  background-color: var(--el-menu-bg-color);
  width: 100%;
  max-width: 1200px;
}

.logo-title {
  margin: auto 0;
  color: rgb(44, 62, 80);
  font-weight: 600;
  font-size: 21px;
}

.header-div {
  padding: 11px 0px;
  display: flex;
  border: 0;
  background: transparent;
}

.brand-button {
  color: inherit;
  cursor: pointer;
  text-align: left;
}

.brand-button:focus-visible,
.navigation-item:focus-visible,
.issue-link:focus-visible,
.backtop-button:focus-visible {
  outline: 2px solid #1d4ed8;
  outline-offset: 3px;
}

.common-flex {
  display: flex;
  justify-content: space-between;
}

.logo-img {
  width: 35px;
  height: 35px;
  margin-right: 10px;
  border-radius: 50%;
}

.news-aggregator {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
}

.navigation {
  display: flex;
  overflow-x: auto;
  scrollbar-width: none;
}

.navigation::-webkit-scrollbar {
  display: none;
}

.navigation-item {
  flex-shrink: 0;
  min-height: 40px;
  padding: 0 18px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #334155;
  cursor: pointer;
  font: inherit;
}

.navigation-item:hover,
.navigation-item.is-active {
  color: #1d4ed8;
}

.navigation-item.is-active {
  border-bottom-color: #1d4ed8;
}

.footer {
  padding: 20px;
  text-align: center;
  background-color: rgb(255, 255, 255);
  position: fixed;
  z-index: 8;
  left: 50%;
  bottom: 8px;
  transform: translateX(-50%);
  box-sizing: border-box;
  width: min(calc(100% - 16px), 1200px);
  max-width: 1200px;
  border-top: 1px solid #cbd5e1;
  box-shadow: 0 -6px 18px rgba(0, 0, 0, 0.04);
}

.footer-text {
  margin-bottom: 10px;
  color: #475569;
}

.issue-link {
  color: #1d4ed8;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.backtop-button {
  width: 44px;
  height: 44px;
  border: 2px solid #1d4ed8;
  background: #1d4ed8;
  color: #fff;
  box-shadow: 0 3px 10px rgba(29, 78, 216, 0.35);
}

.backtop-button:hover {
  border-color: #1e3a8a;
  background: #1e3a8a;
}

.component-div {
  margin-bottom: 40px;
}

.tab-stage {
  position: relative;
  min-height: 260px;
}

.tab-stage.is-switching {
  overflow: hidden;
  height: 100%;
  min-height: 0;
}

.tab-progress {
  position: absolute;
  z-index: 2;
  top: -2px;
  left: 0;
  width: 100%;
  height: 2px;
  overflow: hidden;
  border-radius: 999px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s ease;
}

.tab-progress::after {
  position: absolute;
  inset: 0;
  content: "";
  background: linear-gradient(90deg, transparent, #409eff 42%, #79bbff 58%, transparent);
  transform: translateX(-100%);
}

.tab-stage.is-switching .tab-progress {
  opacity: 1;
}

.tab-stage.is-switching .tab-progress::after {
  animation: tab-progress 0.9s ease-in-out infinite;
}

.tab-content-enter-active,
.tab-content-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.tab-content-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.tab-content-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.tab-loading {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 4px 0;
  animation: tab-fade-in 0.18s ease both;
}

.tab-loading-overlay {
  position: absolute;
  z-index: 1;
  inset: 0;
  background: #fff;
  overflow: hidden;
}

.tab-placeholder {
  min-height: 480px;
}

.tab-stage.is-switching .tab-placeholder {
  min-height: unset;
  height: 100%;
}

.loading-heading,
.loading-date,
.loading-copy span {
  position: relative;
  overflow: hidden;
  background: #edf1f5;
}

.loading-heading::after,
.loading-date::after,
.loading-copy span::after {
  position: absolute;
  inset: 0;
  content: "";
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.72), transparent);
  transform: translateX(-100%);
  animation: skeleton-shimmer 1.25s ease-in-out infinite;
}

.loading-heading {
  flex-shrink: 0;
  width: 180px;
  height: 24px;
  margin-bottom: 16px;
  border-radius: 7px;
}

.loading-card {
  flex: 1;
  display: flex;
  box-sizing: border-box;
  min-height: 0;
  margin-bottom: 10px;
  padding: 18px;
  align-items: center;
  gap: 24px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  background: #fff;
}

.loading-card:last-of-type {
  margin-bottom: 0;
}

.loading-date {
  width: 58px;
  height: 58px;
  flex-shrink: 0;
  border-radius: 8px;
}

.loading-copy {
  display: flex;
  width: min(640px, 70%);
  flex-direction: column;
  gap: 12px;
}

.loading-copy span {
  height: 14px;
  border-radius: 999px;
}

.loading-copy span:last-child {
  width: 62%;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@keyframes tab-progress {
  to {
    transform: translateX(100%);
  }
}

@keyframes skeleton-shimmer {
  to {
    transform: translateX(100%);
  }
}

@keyframes tab-fade-in {
  from {
    opacity: 0;
  }
}

.main-content {
  padding-top: 135px;
  padding-bottom: 110px;
  box-sizing: border-box;
  overflow: visible;
}

/* 响应式布局 */
@media screen and (max-width: 768px) {
  .header-el {
    position: fixed;
    z-index: 9999;
    width: 100%;
    background-color: var(--el-menu-bg-color);
    top: 0;
    left: 0;
  }

  .main-content {
    padding-top: 115px;
    padding-bottom: 110px;
  }

  .tab-stage {
    min-height: 220px;
  }

  .tab-loading-overlay,
  .tab-placeholder {
    min-height: 400px;
  }

  .tab-stage.is-switching .tab-loading-overlay,
  .tab-stage.is-switching .tab-placeholder {
    min-height: unset;
  }

  .loading-card {
    box-sizing: border-box;
    padding: 14px;
    gap: 14px;
  }

  .loading-date {
    width: 48px;
    height: 48px;
  }

  .loading-copy {
    width: calc(100% - 62px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tab-progress::after,
  .loading-heading::after,
  .loading-date::after,
  .loading-copy span::after {
    animation: none;
  }

  .tab-content-enter-active,
  .tab-content-leave-active,
  .tab-progress {
    transition-duration: 0.01ms;
  }
}
</style>
