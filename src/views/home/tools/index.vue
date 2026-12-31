<template>
  <main class="tools-page">
    <div class="tools-search-panel">
      <label class="search-label" for="website-search">搜索导航站点</label>
      <div class="search-row">
        <input
          id="website-search"
          v-model="searchQuery"
          class="website-search"
          type="search"
          placeholder="搜索名称、域名、描述或拼音"
          autocomplete="off"
        />
        <button v-if="searchQuery" class="clear-button" type="button" @click="clearSearch">
          清空
        </button>
      </div>
      <p class="result-count">匹配 {{ filteredWebsiteCount }} / {{ totalWebsiteCount }} 个站点</p>
    </div>

    <nav v-if="visibleCategories.length" class="category-nav" aria-label="站点分类">
      <a
        v-for="category in visibleCategories"
        :key="category.id"
        class="category-anchor"
        :href="`#${category.id}`"
        :aria-current="activeCategoryId === category.id ? 'location' : undefined"
        @click="scrollToCategory($event, category.id)"
      >
        {{ category.category }} <span>{{ category.items.length }}</span>
      </a>
    </nav>

    <div v-if="filteredWebsiteCount" class="website-groups">
      <section
        v-for="group in visibleCategories"
        :id="group.id"
        :key="group.id"
        class="website-group"
        :style="{ '--group-accent': getBackgroundColor(group.index) }"
      >
        <h2 class="website-type" :id="`${group.id}-title`">
          <span>{{ group.category }}</span>
          <span v-if="group.category === '最近常用'" class="category-note">
            本地记录，重复展示不计入唯一总数
          </span>
          <span class="category-count">{{ group.items.length }}</span>
        </h2>
        <div class="website-grid" :aria-labelledby="`${group.id}-title`">
          <article v-for="item in group.items" :key="item.url" class="website-card">
            <a
              class="website-link"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              @click.prevent="gotoNewsWebsite(item)"
            >
              <el-avatar :size="38" class="log-website" :src="resolveIcon(item.icon)">
                <span class="icon-fallback" :style="{ backgroundColor: fallbackColor(item.name) }">
                  {{ fallbackChar(item.name) }}
                </span>
              </el-avatar>
              <span class="website-copy">
                <span class="website-name">
                  {{ item.name }}
                  <span v-if="item.selfHosted" class="self-hosted" title="个人自建或需登录服务">自建</span>
                </span>
                <span class="website-domain">{{ domainFor(item.url) }}</span>
                <span v-if="item.desc" class="website-description">{{ item.desc }}</span>
              </span>
            </a>
          </article>
        </div>
      </section>
    </div>

    <div v-else class="empty-state" role="status">
      <p>没有找到匹配的站点</p>
      <button class="empty-clear-button" type="button" @click="clearSearch">清空搜索</button>
    </div>
  </main>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElAvatar } from "element-plus";
import { gotoOutPage } from "../../../utils/utils";
import { recordOutboundOpen } from "../../../utils/observation";
import { extractDomain, matchesQuery } from "../../../utils/pinyinMatch";
import websiteGroups from "./websiteGroups.json";
import logoImageUrl from "../../../assets/logo.jpg";

type Website = {
  name: string;
  url: string;
  icon: string;
  desc?: string;
  selfHosted?: boolean;
  [key: string]: unknown;
};

type WebsiteGroup = {
  category: string;
  list: Website[];
};

export default defineComponent({
  name: "ToolsIndex",
  components: { ElAvatar },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const querySearchValue = (value: unknown) => {
      if (typeof value === "string") return value;
      if (Array.isArray(value)) return value.find((item) => typeof item === "string") || "";
      return "";
    };
    const searchQuery = ref(querySearchValue(route.query.q));
    const activeCategoryId = ref("");
    let categoryObserver: IntersectionObserver | undefined;
    const canonicalWebsiteByUrl = new Map(
      (websiteGroups as WebsiteGroup[]).flatMap((group) =>
        group.list.map((website) => [website.url, website] as const),
      ),
    );
    const countUniqueWebsites = (lists: Website[][]) =>
      new Set(lists.flatMap((list) => list.map((website) => website.url))).size;

    const loadFrequentWebsites = (): WebsiteGroup[] => {
      let clickData: Record<string, Website & { count?: number }> = {};
      try {
        clickData = JSON.parse(localStorage.getItem("frequentWebsites") || "{}");
      } catch {
        clickData = {};
      }
      let clickDataChanged = false;
      const oldXiaohongshuUrl = "https://www.xiaohongshu.com/ai_chat";
      const newXiaohongshuUrl = "https://www.xiaohongshu.com/explore";
      if (clickData[oldXiaohongshuUrl]) {
        const oldEntry = clickData[oldXiaohongshuUrl];
        const newEntry = clickData[newXiaohongshuUrl];
        clickData[newXiaohongshuUrl] = {
          ...oldEntry,
          ...newEntry,
          url: newXiaohongshuUrl,
          count: (oldEntry.count || 0) + (newEntry?.count || 0),
        };
        delete clickData[oldXiaohongshuUrl];
        clickDataChanged = true;
      }
      for (const group of websiteGroups as WebsiteGroup[]) {
        for (const website of group.list) {
          if (clickData[website.url] && clickData[website.url].icon !== website.icon) {
            clickData[website.url].icon = website.icon;
            clickDataChanged = true;
          }
        }
      }
      if (clickDataChanged) localStorage.setItem("frequentWebsites", JSON.stringify(clickData));
      const list = Object.values(clickData)
        .filter((website) => website.name && website.url)
        .map((website) => {
          const canonicalWebsite = canonicalWebsiteByUrl.get(website.url);
          return canonicalWebsite
            ? {
                ...website,
                desc: canonicalWebsite.desc ?? website.desc,
                selfHosted: canonicalWebsite.selfHosted ?? website.selfHosted,
              }
            : website;
        })
        .sort((left, right) => (right.count || 0) - (left.count || 0))
        .slice(0, 12);
      return list.length ? [{ category: "最近常用", list }] : [];
    };

    const websiteSource = ref<WebsiteGroup[]>([
      ...loadFrequentWebsites(),
      ...(websiteGroups as WebsiteGroup[]),
    ]);

    const totalWebsiteCount = computed(() =>
      countUniqueWebsites(websiteSource.value.map((group) => group.list)),
    );

    const categoryId = (category: string, index: number) =>
      `website-category-${index}-${category.toLocaleLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")}`;

    const visibleCategories = computed(() =>
      websiteSource.value
        .map((group, index) => ({
          ...group,
          index,
          id: categoryId(group.category, index),
          items: group.list.filter((item) =>
            [item.name, extractDomain(item.url), item.desc || ""].some((value) =>
              matchesQuery(value, searchQuery.value),
            ),
          ),
        }))
        .filter((group) => group.items.length > 0),
    );

    const filteredWebsiteCount = computed(() =>
      countUniqueWebsites(visibleCategories.value.map((group) => group.items)),
    );

    const clearSearch = () => {
      searchQuery.value = "";
    };

    watch(searchQuery, (value) => {
      const currentValue = querySearchValue(route.query.q);
      if (currentValue === value) return;
      const query = { ...route.query };
      if (value) {
        query.q = value;
      } else {
        delete query.q;
      }
      void router.replace({ query });
    });

    watch(
      () => route.query.q,
      (value) => {
        const nextValue = querySearchValue(value);
        if (searchQuery.value !== nextValue) searchQuery.value = nextValue;
      },
    );

    const scrollToCategory = (event: Event, id: string) => {
      event.preventDefault();
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      activeCategoryId.value = id;
    };

    const setupCategoryObserver = () => {
      categoryObserver?.disconnect();
      if (!("IntersectionObserver" in window)) return;
      categoryObserver = new IntersectionObserver(
        (entries) => {
          const visibleEntry = entries
            .filter((entry) => entry.isIntersecting)
            .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
          if (visibleEntry) activeCategoryId.value = visibleEntry.target.id;
        },
        { rootMargin: "-96px 0px -65% 0px", threshold: [0, 0.25, 0.6] },
      );
      document.querySelectorAll<HTMLElement>(".website-group").forEach((element) => {
        categoryObserver?.observe(element);
      });
    };

    watch(visibleCategories, async () => {
      await nextTick();
      setupCategoryObserver();
      if (!visibleCategories.value.some((group) => group.id === activeCategoryId.value)) {
        activeCategoryId.value = visibleCategories.value[0]?.id || "";
      }
    });

    const gotoNewsWebsite = (website: Website) => {
      if (!website.url) return;
      let clickData: Record<string, Website & { count: number }> = {};
      try {
        clickData = JSON.parse(localStorage.getItem("frequentWebsites") || "{}");
      } catch {
        clickData = {};
      }
      clickData[website.url] = clickData[website.url]
        ? { ...clickData[website.url], count: (clickData[website.url].count || 0) + 1 }
        : { ...website, count: 1 };
      localStorage.setItem("frequentWebsites", JSON.stringify(clickData));
      if (website.url === "/observation") {
        window.dispatchEvent(new CustomEvent("open-observation-modal"));
        return;
      }
      recordOutboundOpen("navigation", "open_site", "general_link");
      gotoOutPage(website.url);
    };

    const resolveIcon = (icon: string) => (icon === "InternalWebsite" ? logoImageUrl : icon);
    const fallbackPalette = ["#5b8ff9", "#5ad8a6", "#f6bd16", "#e8684a", "#6dc8ec", "#9270ca"];
    const fallbackChar = (name: string) => (name || "?").trim().charAt(0);
    const fallbackColor = (name: string) => {
      let hash = 0;
      for (const character of name || "") hash = (hash * 31 + character.charCodeAt(0)) % 997;
      return fallbackPalette[hash % fallbackPalette.length];
    };
    const domainFor = (url: string) => (url.startsWith("/") ? "站内页面" : extractDomain(url));
    const getBackgroundColor = (index: number) =>
      ["#d9ecff", "#e1f3d8", "#e9e9eb", "#faecd8", "#fde2e2"][index % 5];

    onMounted(async () => {
      await nextTick();
      setupCategoryObserver();
      activeCategoryId.value = visibleCategories.value[0]?.id || "";
    });
    onBeforeUnmount(() => categoryObserver?.disconnect());

    return {
      searchQuery,
      activeCategoryId,
      visibleCategories,
      totalWebsiteCount,
      filteredWebsiteCount,
      clearSearch,
      scrollToCategory,
      gotoNewsWebsite,
      resolveIcon,
      fallbackChar,
      fallbackColor,
      domainFor,
      getBackgroundColor,
    };
  },
});
</script>

<style scoped>
.tools-page {
  padding-bottom: 24px;
}

.tools-search-panel {
  position: sticky;
  top: 0;
  z-index: 10;
  padding: 16px 0 12px;
  background: #fff;
}

.search-label {
  display: block;
  margin-bottom: 8px;
  color: #1f2937;
  font-size: 15px;
  font-weight: 600;
}

.search-row {
  display: flex;
  gap: 8px;
}

.website-search {
  width: 100%;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  color: #1f2937;
  font-size: 15px;
}

.website-search:focus-visible,
.category-anchor:focus-visible,
.website-link:focus-visible,
.clear-button:focus-visible,
.empty-clear-button:focus-visible {
  outline: 3px solid #2563eb;
  outline-offset: 2px;
}

.clear-button,
.empty-clear-button {
  flex: 0 0 auto;
  padding: 0 14px;
  border: 1px solid #94a3b8;
  border-radius: 8px;
  background: #fff;
  color: #334155;
  cursor: pointer;
  font-weight: 600;
}

.result-count,
.website-domain,
.website-description {
  color: #475569;
}

.result-count {
  margin: 8px 0 0;
  font-size: 13px;
}

.category-nav {
  position: sticky;
  top: 91px;
  z-index: 9;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 0;
  background: rgb(255 255 255 / 95%);
  border-bottom: 1px solid #e2e8f0;
}

.category-anchor {
  padding: 5px 9px;
  border-radius: 6px;
  color: #334155;
  font-size: 13px;
  text-decoration: none;
}

.category-anchor[aria-current="location"] {
  background: #dbeafe;
  color: #1d4ed8;
  font-weight: 700;
}

.category-anchor span,
.category-count {
  color: #475569;
  font-size: 12px;
}

.website-group {
  scroll-margin-top: 142px;
  padding: 20px 0 4px;
}

.website-type {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  padding-left: 10px;
  border-left: 4px solid var(--group-accent);
  color: #1f2937;
  font-size: 19px;
}

.website-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(235px, 1fr));
  gap: 10px;
}

.website-card {
  min-width: 0;
  border: 1px solid #e2e8f0;
  border-radius: 9px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(15 23 42 / 5%);
}

.website-link {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 10px;
  padding: 10px;
  color: #1e293b;
  text-decoration: none;
}

.website-link:hover {
  background: #f8fafc;
}

.log-website {
  flex: 0 0 auto;
}

.icon-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #fff;
  font-size: 16px;
  font-weight: 700;
}

.website-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.website-name,
.website-domain,
.website-description {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.website-name {
  color: #111827;
  font-size: 15px;
  font-weight: 700;
}

.website-domain,
.website-description {
  font-size: 12px;
}

.self-hosted {
  display: inline-block;
  margin-left: 5px;
  padding: 1px 4px;
  border-radius: 4px;
  background: #e2e8f0;
  color: #334155;
  font-size: 11px;
  font-weight: 600;
  vertical-align: 1px;
}

.empty-state {
  padding: 48px 16px;
  color: #475569;
  text-align: center;
}

.empty-clear-button {
  min-height: 38px;
}
</style>
