<template>
  <div>
    <DataFreshnessBanner
      :updated-at="dataUpdateAt"
      :status="sourceHealth?.state"
      :note="sourceHealth?.reason || undefined"
      source-label="论坛数据"
      :show-when-fresh="false"
    />
    <ForumTagCloud v-model="selectedCloudTag" :items="radarFilteredNews" />
    <section class="ecosystem-panel">
      <div class="ecosystem-radar">
        <div>
          <div class="radar-title">{{ radarTitle }}</div>
          <div class="data-update-status">{{ dataUpdateLabel }}</div>
        </div>
        <div class="radar-stats">
          <span>{{ newsGuide.length }} 条公开主题</span>
          <span>{{ analyzedCount }} 条服务器已标注</span>
          <span>{{ categoryCount }} 个生态主题</span>
          <span title="统计当前筛选资讯的细分标签，本机和定时采集共同计入">{{ tagCounts.size }} 个细分标签</span>
        </div>
      </div>
      <details class="radar-filter-details">
        <summary>
          <span>筛选条件</span>
          <span class="filter-summary-count">{{ filteredNews.length }} 条当前结果</span>
        </summary>
        <div class="radar-filters">
          <TagCategoryPicker domain="pojie" :options="categoryOptions" :total="newsGuide.length" v-model="selectedCategory" />
          <div class="filter-row" v-if="analyzedCount">
            <span class="filter-label">观察视角</span>
            <button
              v-for="focus in focusOptions"
              :key="focus.key"
              type="button"
              class="filter-tag focus-tag"
              :class="{ active: selectedFocus === focus.key }"
              :aria-pressed="selectedFocus === focus.key"
              @click="selectedFocus = focus.key"
            >
              {{ focus.label }}
            </button>
          </div>
          <div class="filter-row" role="group" aria-label="按观察源筛选">
            <span class="filter-label">观察源</span>
            <button
              v-for="source in sourceOptions"
              :key="source.id"
              type="button"
              class="filter-tag"
              :class="{ active: selectedSource === source.id }"
              :aria-pressed="selectedSource === source.id"
              :disabled="source.id !== 'all' && source.count === 0"
              :title="source.id !== 'all' && source.count === 0 ? '当前没有可用的公开快照' : undefined"
              @click="selectedSource = source.id"
            >
              {{ source.label }} {{ source.count }}
            </button>
            <span class="filter-result">{{ filteredNews.length }} 条当前结果</span>
          </div>
        </div>
      </details>
      <details class="collector-details">
        <summary>数据来源、分析逻辑与更新规则</summary>
        <p>深度与趋势标签为基于规则估算的参考档位。</p>
        <div class="health-meta-badge details-health-meta" v-if="sourceHealth" aria-label="当前采集与发布状态">
          <el-tag size="small" :type="collectionModeInfo.tagType">{{ collectionModeInfo.label }}</el-tag>
          <el-tag size="small" :type="analysisModeInfo.tagType">{{ analysisModeInfo.label }}</el-tag>
          <el-tag size="small" :type="freshnessInfo.tagType">{{ freshnessInfo.label }}</el-tag>
        </div>
        <p>青龙统一汇总吾爱破解、看雪、NodeSeek、LINUX DO 和 V2EX 的公开主题。优先使用官方公开 API 或 RSS，全程只保留标题、原帖链接、版块和来源发布时间，不采集 Cookie、正文、评论或账号资料。无法在青龙中稳定无人值守更新的来源不纳入页面。</p>
        <p>社区价值衡量话题对理解真实需求、技术采用、商业供需、平台变化、群体情绪或风险动向的观察价值；内容深度与趋势新颖度独立评分，均为 0–100。安全攻防只是其中一个主题，不再作为整页默认分类口径。</p>
        <p>观察视角按服务端结果筛选：高社区信号＝社区价值 ≥85；内容深入＝内容深度 ≥75；新趋势＝趋势新颖度 ≥75；主题演化＝存在相近主题分组；风险生态＝模型判为灰色滥用；轻量讨论＝内容深度 ≤50。主题、视角和观察源可组合筛选，风险与标签仅用于观察，不用于删帖或事实定性。</p>
        <p>全部来源按原始发帖时间从新到旧展示，看雪另保留本周热榜名次与热度。来源异常时保留上一份有效快照，并且不会把挑战页或登录页当作数据。</p>
        <p>服务端优先使用 Gemini 分批分析并校验条目完整性、主题、评分与来源 URL。Gemini 不可用时保留已有分析或采用确定性规则降级；无分析结果的条目标为“社区信号待分析”。自动标签表达模型判断，不代表人工核实或站点立场。</p>
      </details>
    </section>
    <div class="filter-empty" v-if="filteredNews.length === 0">
      当前标签组合暂无资讯，可切换观察源，或将生态主题与观察视角设为全部。
    </div>
    <el-row>
      <el-col
        :span="24"
        :md="24"
        :lg="24"
        v-for="item in guideNewsLimited"
        :key="item.url"
      >
        <el-card shadow="hover" class="welfare-card">
          <div class="welfare-date">
            <div class="day-week-welfare">
              <div class="welfare-month" :style="`color:${handleYearColor(item)}`">
                <div class="welfare-icon-hour">
                  <el-icon :size="15"><Calendar /></el-icon>
                </div>
                {{ handleMonth(item) }}
              </div>
              <div class="welfare-day" :style="`color:${handleYearColor(item)}`">
                {{ handleDay(item) }}
              </div>
            </div>
            <div>
              <el-divider
                direction="vertical"
                color="#cccccc"
                class="el-welfare-divider"
              />
            </div>
            <div class="welfare-hour">
              <div class="welfare-icon-hour">
                <el-icon :size="16"><Timer /></el-icon>
              </div>
              <div>{{ handleHour(item) }}</div>
            </div>
            <div>
              <a
                class="welfare-link-title"
                :href="handleLinkUrl(item)"
                @click.prevent="gotoWelfareWebsite(item)"
              >
                {{ item.title }}
              </a>
              <div class="ecosystem-tags" v-if="item.website === 'kanxue'">
                <el-tag size="small">本周热榜 #{{ item.rank }}</el-tag>
                <el-tag size="small" type="warning">热度 {{ item.heat }}</el-tag>
              </div>
              <div class="ecosystem-tags" v-if="item.ecosystem">
                <el-tag size="small">{{ item.ecosystem.category }}</el-tag>
                <el-tag size="small" type="success" title="参考档位，源自规则估算">
                  社区价值 {{ valueTier(item.ecosystem.ecosystemValue) }}
                </el-tag>
                <el-tag size="small" type="info">
                  深度 {{ depthTier(item.ecosystem.technicalDepth) }}
                </el-tag>
                <el-tag size="small" type="primary">
                  趋势 {{ trendTier(item.ecosystem.trendNovelty) }}
                </el-tag>
                <el-tag size="small" type="warning" v-if="item.ecosystem.duplicateGroup">
                  主题演化
                </el-tag>
                <el-tag v-for="sig in contentTags(item)" :key="sig" size="small" type="info" :title="`全部资讯中有 ${tagCounts.get(sig) || 0} 条包含此标签（含本机分析）`">{{ sig }} · {{ tagCounts.get(sig) || 0 }} 条</el-tag>
              </div>
              <div class="ecosystem-tags" v-else>
                <el-tag size="small" type="info">社区信号待分析</el-tag>
              </div>
              <div class="ecosystem-summary" v-if="item.ecosystem">
                {{ item.ecosystem.summary }}
              </div>
              <div
                class="ecosystem-evolution"
                v-if="item.ecosystem?.duplicateGroup && item.ecosystem.evolutionNote"
              >
                演化：{{ item.ecosystem.evolutionNote }}
              </div>
              <div class="welfare-div-link">
                <div
                  v-if="item.website == 'weibo'"
                  class="weibo-img-link"
                  :style="`background:${handleWeiboIconColor(item)}`"
                >
                  {{ handleWeiboIconDesc(item) }}
                </div>
                <SourceIcon v-else-if="item.website === 'kanxue'" :size="30" :src="handleWebsiteImg(item)" fit="contain" alt="看雪社区" class="welfare-img-link source-icon kanxue-source-icon">
                  <span class="icon-fallback" :style="{ backgroundColor: fallbackColor('看雪社区') }">看</span>
                </SourceIcon>
                <img
                  :src="handleAuthorImg(item)"
                  alt="作者"
                  class="welfare-img-link"
                  @error="handleImageError"
                  referrerPolicy="no-referrer"
                  v-else
                />
              </div>
            </div>
          </div>
          <div class="welfare-div-website">
            <SourceIcon :size="30" :src="handleWebsiteImg(item)" fit="contain" :alt="handleWebsiteName(item)" class="welfare-img-link source-icon" :class="{ 'kanxue-source-icon': item.website === 'kanxue' }">
              <span class="icon-fallback" :style="{ backgroundColor: fallbackColor(handleWebsiteName(item)) }">{{ handleWebsiteName(item).charAt(0) }}</span>
            </SourceIcon>
            <div class="welfare-name-link">
              {{ handleWebsiteName(item) }}
            </div>
          </div>
          <div class="mobile-div">
            <div class="mobile-div-news">
              <div class="mobile-link-title">
                <div @click="gotoMobileWebsite(item)">
                  {{ handleMobileTitle(item) }}
                </div>
                <div class="mobile-ecosystem-signal">
                  <span v-if="item.website === 'kanxue'">本周 #{{ item.rank }} · 热度 {{ item.heat }}</span>
                  <span>{{ item.ecosystem?.category || "社区信号待分析" }}</span>
                  <span v-if="item.ecosystem">社区价值 {{ item.ecosystem.ecosystemValue }}</span>
                </div>
              </div>
              <div
                v-if="item.website == 'weibo'"
                class="weibo-img-link mobile-weibo-img"
                :style="`background:${handleWeiboIconColor(item)}`"
              >
                {{ handleWeiboIconDesc(item) }}
              </div>
              <SourceIcon v-else-if="item.website === 'kanxue'" :size="30" :src="handleWebsiteImg(item)" fit="contain" alt="看雪社区" class="welfare-img-link mobile-img-link source-icon kanxue-source-icon">
                <span class="icon-fallback" :style="{ backgroundColor: fallbackColor('看雪社区') }">看</span>
              </SourceIcon>
              <img
                :src="handleAuthorImg(item)"
                alt="作者"
                class="welfare-img-link mobile-img-link"
                @error="handleImageError"
                referrerPolicy="no-referrer"
                v-else
              />
            </div>
            <div class="mobile-click-show">
              <div>
                <div class="welfare-day" :style="`color:${handleYearColor(item)}`">
                  {{ handleDay(item) }}
                </div>
                <div class="welfare-month">
                  <div class="welfare-icon-hour">
                    <el-icon :size="15"><Calendar /></el-icon>
                  </div>
                  {{ handleMonth(item) }}
                </div>
              </div>

              <div class="welfare-hour welfare-mobile-hour">
                <div class="welfare-icon-hour">
                  <el-icon :size="16"><Timer /></el-icon>
                </div>
                <div>{{ handleHour(item) }}</div>
              </div>
              <div class="mobile-bt-detail">
                <SourceIcon
                  :size="30"
                  fit="contain"
                  :src="handleWebsiteImg(item)"
                  :alt="handleWebsiteName(item)"
                  class="welfare-img-link mobile-welfare-img source-icon"
                  :class="{ 'kanxue-source-icon': item.website === 'kanxue' }"
                >
                  <span class="icon-fallback" :style="{ backgroundColor: fallbackColor(handleWebsiteName(item)) }">{{ handleWebsiteName(item).charAt(0) }}</span>
                </SourceIcon>
                <div>{{ handleWebsiteName(item) }}</div>
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
    <el-dialog
      v-model="dialogGuideVisible"
      :title="dialogTitle"
      center
      :style="`margin-top:${dialogMarginTop}px`"
      id="dialogEl"
    >
      <div class="dialog-content">{{ handleDialogContent(dialogContent) }}</div>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="handleDialogCancel">不感兴趣</el-button>
          <el-button type="primary" @click="handleDialogConfirm"> 前去看看 </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="ts">
import { ref, nextTick, watch, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { gotoOutPage, isPC } from "../../../utils/utils";
import { Calendar, Timer } from "@element-plus/icons-vue";
import pojieNews from "@published/52pojie.json";
import nodeseekNews from "@published/nodeseek.json";
import linuxdoNews from "@published/linuxdo.json";
import v2exNews from "@published/v2ex.json";
import SourceIcon from "./SourceIcon.vue";
import ForumTagCloud from "./ForumTagCloud.vue";
import kanxueNews from "@published/kanxue.json";
import ecosystemRadar from "@published/52pojie-ecosystem.json";
import TagCategoryPicker from "../../../components/TagCategoryPicker.vue";
import { contentTags, countContentTags, allContentCategories, normalizedTag } from "../../../utils/contentTagCounts";
import DataFreshnessBanner from "../../../components/DataFreshnessBanner.vue";
import { buildFreshnessState, getDegradedTitle } from "../../../utils/collectionFreshness";
import {
  getSourceHealth,
  formatCollectionMode,
  formatAnalysisMode,
  formatFreshness,
} from "../../../utils/sourceHealth";
import { reactive } from "vue";
import logoImageUrl from "../../../assets/logo.jpg";
import {
  ElCol,
  ElRow,
  ElDialog,
  ElCard,
  ElButton,
  ElIcon,
  ElDivider,
  ElTag,
} from "element-plus";
export default {
  props: {
    pojieLocation: [String, Number],
  },
  components: {
    TagCategoryPicker,
    DataFreshnessBanner,
    ForumTagCloud,
    SourceIcon,
    ElCol,
    ElRow,
    ElDialog,
    ElCard,
    ElButton,
    ElIcon,
    ElDivider,
    ElTag,
    Calendar,
    Timer,
  },
  setup(props: any) {
    const logoUrl = logoImageUrl;
    const route = useRoute();
    const router = useRouter();
    let dialogGuideVisible = ref(false);
    let dialogTitle = ref("");
    let dialogContent = ref("");
    let dialogParam = ref("");
    const ecosystemByStableId = new Map(
      ((ecosystemRadar as any).items || [])
        .filter((item: any) => item.stableId)
        .map((item: any) => [item.stableId, item])
    );
    const ecosystemByUrl = new Map(
      (ecosystemRadar.items || []).map((item: any) => [item.url, item])
    );
    const pojieItems = [...pojieNews]
      .map((item: any) => ({
        ...item,
        ecosystem: (item.stableId && ecosystemByStableId.get(item.stableId)) || ecosystemByUrl.get(item.url),
      }))
      .sort((a: any, b: any) => b.timestamp - a.timestamp);
    const kanxueItems = [...kanxueNews]
      .map((item: any) => ({
        ...item,
        ecosystem: (item.stableId && ecosystemByStableId.get(item.stableId)) || ecosystemByUrl.get(item.url),
      }))
      .sort((a, b) => a.rank - b.rank);
    const communityItems = [
      ...nodeseekNews,
      ...linuxdoNews,
      ...v2exNews,
    ]
      .map((item: any) => ({
        ...item,
        url: item.url || item.link,
        ecosystem: (item.stableId && ecosystemByStableId.get(item.stableId)) || ecosystemByUrl.get(item.url || item.link),
      }))
      .filter((item: any) => item.url && item.title && Number.isFinite(Number(item.timestamp)));
    const newsGuide: any[] = reactive([...pojieItems, ...kanxueItems, ...communityItems]
      .sort((a, b) => b.timestamp - a.timestamp || a.url.localeCompare(b.url)));

    const analyzedCount = computed(
      () => newsGuide.filter((item: any) => Boolean(item.ecosystem?.category)).length
    );
    const categoryCount = computed(
      () => new Set(newsGuide.map((item: any) => normalizedTag(item.ecosystem?.category)).filter(Boolean)).size
    );
    const selectedCategory = ref("all");
    const selectedFocus = ref("all");
    const selectedSource = ref("all");
    const selectedCloudTag = ref<any>(null);
    const sourceOptions = [
      { id: "all", label: "全部", count: newsGuide.length },
      { id: "52pojie", label: "吾爱破解", count: pojieItems.length },
      { id: "kanxue", label: "看雪本周热榜", count: kanxueItems.length },
      ...[
        ["nodeseek", "NodeSeek"],
        ["linuxdo", "LINUX DO"],
        ["v2ex", "V2EX"],
      ].map(([id, label]) => ({ id, label, count: communityItems.filter((item: any) => item.website === id).length })),
    ];
    const placeholderTags = new Set(["其他社区话题", "社区讨论", "其他", "未分类"]);
    const categoryOptions = computed(() => [...countContentTags(newsGuide, true).entries()]
      .filter(([name]) => !placeholderTags.has(name))
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN")));

    const focusOptions = [
      { key: "all", label: "全部视角" },
      { key: "high", label: "高社区信号" },
      { key: "technical", label: "内容深入" },
      { key: "trend", label: "新趋势" },
      { key: "evolution", label: "主题演化" },
      { key: "gray", label: "风险生态" },
      { key: "beginner", label: "轻量讨论" },
    ];
    const radarFilteredNews = computed(() =>
      newsGuide.filter((item: any) => {
        if (selectedSource.value !== "all" && item.website !== selectedSource.value) return false;
        const ecosystem = item.ecosystem;
        if (!ecosystem) return selectedCategory.value === "all" && selectedFocus.value === "all";
        if (
          selectedCategory.value !== "all" &&
          !allContentCategories(item).includes(selectedCategory.value)
        ) {
          return false;
        }
        switch (selectedFocus.value) {
          case "high":
            return ecosystem.ecosystemValue >= 85;
          case "technical":
            return ecosystem.technicalDepth >= 75;
          case "trend":
            return ecosystem.trendNovelty >= 75;
          case "evolution":
            return Boolean(ecosystem.duplicateGroup);
          case "gray":
            return ecosystem.riskType === "gray_abuse";
          case "beginner":
            return ecosystem.technicalDepth <= 50;
          default:
            return true;
        }
      })
    );
    const tagCounts = computed(() => countContentTags(radarFilteredNews.value));
    const filteredNews = computed(() => {
      if (!selectedCloudTag.value) return radarFilteredNews.value;
      const matchingKeys = new Set(
        (selectedCloudTag.value.items || []).map((item: any) => String(item.stableId || item.url || item.link || ""))
      );
      return radarFilteredNews.value.filter((item: any) =>
        matchingKeys.has(String(item.stableId || item.url || item.link || ""))
      );
    });
    const queryValue = (value: unknown) => (typeof value === "string" ? value : "");
    const cloudTagFromName = (name: string) => {
      const tags = new Map<string, { name: string; kind: string; items: any[] }>();
      const kindPriority: Record<string, number> = { topic: 0, tool: 1, signal: 2 };
      const addTag = (tagName: string, kind: string, item: any) => {
        if (!tagName || placeholderTags.has(tagName)) return;
        const tag = tags.get(tagName) || { name: tagName, kind, items: [] };
        if (kindPriority[kind] < kindPriority[tag.kind]) tag.kind = kind;
        if (!tag.items.includes(item)) tag.items.push(item);
        tags.set(tagName, tag);
      };
      radarFilteredNews.value.forEach((item: any) => {
        addTag(normalizedTag(item.ecosystem?.category), "topic", item);
        for (const tool of Array.isArray(item.ecosystem?.tools) ? item.ecosystem.tools : []) {
          addTag(normalizedTag(tool), "tool", item);
        }
        for (const signal of contentTags(item)) {
          addTag(signal, "signal", item);
        }
      });
      return tags.get(name) || null;
    };
    const queriesEqual = (left: Record<string, any>, right: Record<string, any>) => {
      const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
      return keys.every((key) => JSON.stringify(left[key]) === JSON.stringify(right[key]));
    };
    const syncPojieQuery = () => {
      if (route.query.tab !== "pojie") return;
      const nextQuery: Record<string, any> = { ...route.query };
      if (selectedCloudTag.value?.name) nextQuery.tag = selectedCloudTag.value.name;
      else delete nextQuery.tag;
      if (selectedCategory.value !== "all") nextQuery.category = selectedCategory.value;
      else delete nextQuery.category;
      if (selectedFocus.value !== "all") nextQuery.focus = selectedFocus.value;
      else delete nextQuery.focus;
      if (!queriesEqual(nextQuery, route.query)) void router.replace({ query: nextQuery });
    };
    let hasInitializedUrlState = false;
    let isRestoringUrlState = false;
    watch([selectedCloudTag, selectedCategory, selectedFocus], () => {
      if (hasInitializedUrlState && !isRestoringUrlState) syncPojieQuery();
    }, { flush: "sync" });
    watch(
      () => [route.query.tag, route.query.category, route.query.focus],
      () => {
        if (route.query.tab !== "pojie") return;
        isRestoringUrlState = true;
        const category = queryValue(route.query.category);
        const nextCategory = categoryOptions.value.some((item) => item.name === category) ? category : "all";
        if (selectedCategory.value !== nextCategory) selectedCategory.value = nextCategory;
        const focus = queryValue(route.query.focus);
        const nextFocus = focusOptions.some((item) => item.key === focus) ? focus : "all";
        if (selectedFocus.value !== nextFocus) selectedFocus.value = nextFocus;
        const tag = queryValue(route.query.tag);
        const nextTag = tag ? cloudTagFromName(tag) : null;
        if (selectedCloudTag.value?.name !== nextTag?.name || selectedCloudTag.value?.kind !== nextTag?.kind) {
          selectedCloudTag.value = nextTag;
        }
        isRestoringUrlState = false;
        if (hasInitializedUrlState) syncPojieQuery();
      },
      { immediate: true, flush: "sync" }
    );
    onMounted(() => {
      hasInitializedUrlState = true;
      syncPojieQuery();
    });
    watch([selectedCategory, selectedFocus, selectedSource], () => {
      if (isRestoringUrlState) return;
      selectedCloudTag.value = null;
    });
    const handleDay = (item: any) => {
      const date = new Date(item.timestamp);
      const day = date.getDate();
      const formattedDay = day < 10 ? "0" + day : day.toString();
      return formattedDay;
    };
    const handleHour = (item: any) => {
      const date = new Date(item.timestamp);
      const hours = date.getHours();
      const minutes = date.getMinutes();
      const formattedHours = hours < 10 ? "0" + hours : hours.toString();
      const formattedMinutes = minutes < 10 ? "0" + minutes : minutes.toString();
      const timeString = `${formattedHours}:${formattedMinutes}`;
      return timeString;
    };
    const handleAuthorImg = (item: any) => {
      let websiteLogo = "";
      switch (String(item.website)) {
        case "juejin":
        case "infzm":
        case "v2ex":
        case "githubTrending":
          websiteLogo = item.image ? item.image : logoUrl;
          break;
        case "hxm5":
        case "mutouxb":
          websiteLogo = item.img_src ? item.img_src : logoUrl;
          break;
        default:
          websiteLogo = logoUrl;
      }
      return websiteLogo;
    };
    const handleLinkUrl = (item: any) => {
      let websiteUrl = "";
      switch (String(item.website)) {
        case "52pojie":
        case "kanxue":
        case "bilibili":
        case "nodeseek":
        case "linuxdo":
        case "v2ex":
          websiteUrl = item.url;
          break;
      }
      return websiteUrl;
    };
    const gotoWelfareWebsite = (item: any) => {
      let websiteUrl = handleLinkUrl(item);
      if (websiteUrl) {
        gotoOutPage(websiteUrl);
      }
    };
    const handleWebsiteName = (item: any) => {
      if (item.website === "bilibili") return `bilibili · ${item.authorName || "UP主"}`;
      if (item.website === "nodeseek") return "NodeSeek";
      if (item.website === "linuxdo") return "LINUX DO";
      if (item.website === "v2ex") return "V2EX";
      let websiteName = "";
      switch (String(item.website)) {
        case "52pojie":
          websiteName = "吾爱破解";
          break;
        case "kanxue":
          websiteName = "看雪社区";
          break;
        default:
          websiteName = "随风而逝";
      }
      return websiteName;
    };
    const handleWebsiteImg = (item: any) => {
      if (item.website === "bilibili") return "https://www.bilibili.com/favicon.ico";
      if (item.website === "v2ex") return "https://www.v2ex.com/static/icon-192.png";
      if (item.website === "linuxdo") return "https://cdn3.ldstatic.com/optimized/4X/6/a/6/6a6affc7b1ce8140279e959d32671304db06d5ab_2_180x180.png";
      if (item.website === "nodeseek") return "https://icons.duckduckgo.com/ip3/nodeseek.com.ico";
      // The post page declares this snowflake favicon; version avoids stale cached artwork.
      if (item.website === "kanxue") return "https://bbs.kanxue.com/view/img/favicon.ico?v=20260908-noreferrer";
      let websiteImg = "";
      switch (String(item.website)) {
        case "52pojie":
          websiteImg =
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAAAkFBMVEX////87OzsYmL5zc3509P+9/fzoaH62tr1r6/3vLzylZXwgYHmMzPudHT99PTqUlL85+f1qqrtamr74uLznp7fAADhBwflJyfgAADpRETjFxfiDw/iCwvhAADkHBzmLi7rWVniEBDpSEjqT0/oPz/4xsbdAADyl5fvfHz3wsLjERHxjIzkICD2tbXtbW3wh4dkMKV5AAACuUlEQVR4ATWNBwKrKBRFr11jiUbBGwEV0zFl/7sbZub/A683IAijOEmzvDiUWVXnzbHtTuUxiOq+H8oWgJAjKenlPCltfCBmsQhvlCKBVSotJyW1nCGordbVdj5vl8vluPkSUBs9btfzNo8ndOmiLW/woG/blooRMLFOEKDxEgYFJz3rpT3d73dBZRkjphVpKsSjERCo5OwvjrhlCPy2yaR4Tj6+C9G9iLuUTjk2QPF4Rjm15Y6Con21OKfpESikmo3glNzFvXvotzIPBOIU4Fq2XdysFVapOwT4C82AfbmeIMYmugoxYZN6rJb3tFRhNY/LxAHPt7kmIoz7d384gcpppm0LTzBJRaClmvDAmswENjr1FujOM0kMRk3+IJW8flbiXcDvk7oSmIUhJXZa7uhpnTRmwfdlxVbzrPnBoS47JFbrLUdEO1n1nmtJraR0Wlle0lsxHKmtZYivVNZpX1PKqVE5j5okOemLdhPx3wn9fvuOiaT1daulJKmp/IYChVbaIBXc9u5VG+usdFX4LFpg1I4vnKQTPbrP8dXgi6d03IEcpV4LYZUABr6bOA+z5p797sONTmsJpuEVp8Wo+YSQaqeoIUfwHqVGuZq3Vwb0PX5yKtEuzHyI52ffAKctgSDCKIXwDaYEJPtleC64rtWF0jmz3+5FetfjikWbBwrLbI+xJs8uf82zsnJPf2gAJK1v6AHJ+BVHFwQJgFI6+vqhOtZ7SKkMEJF9npcjRvFL77TOcUKAtng0DzPJDbkRUdJjSNZv0WYdnRXxfn19hUq+0vKFWi5ZeKjXYEij6OiUkxWk2ACUYlZmwEUzewzlIRKiy4VyljgsAeL6hZ+ZmMMvNcZQamUNrXNWh24ONclldUrcAKklPcaLR9J4JbwlBUUHz+viJX90fRx8fnVWdN2KwykuGvQR8A+lNlPn0UGdyAAAAABJRU5ErkJggg==";
          break;
        default:
          websiteImg = "羊毛";
      }
      return websiteImg;
    };
    const handleMonth = (item: any) => {
      const date = new Date(item.timestamp);
      const month = date.getMonth() + 1;
      return month + "月";
    };
    const handleImageError = (event: any) => {
      event.target.onerror = null;
      if (event.target.src === logoUrl) return;
      event.target.src = logoUrl;
    };
    const fallbackColor = (name: string) => {
      const palette = ["#5b8ff9", "#5ad8a6", "#f6bd16", "#e8684a", "#6dc8ec", "#9270ca"];
      let hash = 0;
      for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 997;
      return palette[hash % palette.length];
    };
    const handleYearColor = (item: any) => {
      const date = new Date(item.timestamp);
      // 获取对应的年份
      const year = date.getFullYear();
      // 获取当前系统时间的年份
      const currentYear = new Date().getFullYear();
      return year < currentYear ? `#e96a43` : "";
    };
    const handleMobileTitle = (item: any) => {
      const lengthControl = 40;
      return item.title.length < lengthControl
        ? item.title
        : item.title.slice(0, lengthControl) + "...";
    };
    const gotoMobileWebsite = (item: any) => {
      let websiteUrl = handleLinkUrl(item);
      if (websiteUrl) {
        gotoOutPage(websiteUrl);
      }
    };
    const handleDialogContent = (item: any) => {
      const lengthControl = 400;
      return item.length < lengthControl ? item : item.slice(0, lengthControl) + "...";
    };
    const dialogMarginTop = ref();
    watch(dialogGuideVisible, async (newValue) => {
      if (newValue) {
        await nextTick(); // 等待元素渲染完成
        const dialogData = document.getElementById("dialogEl");
        if (dialogData) {
          let dialogHeight = dialogData.clientHeight;
          let windowHeight = window.innerHeight;
          dialogMarginTop.value = (Number(windowHeight) - dialogHeight) / 2 + 58;
        }
      }
    });
    const handleDialogCancel = () => {
      dialogGuideVisible.value = false;
    };
    const handleDialogConfirm = () => {
      dialogGuideVisible.value = false;
      let websiteUrl = handleLinkUrl(dialogParam.value);
      if (websiteUrl) {
        gotoOutPage(websiteUrl);
      }
    };
    const handleWeiboIconColor = (item: any) => {
      return (item.image as any)?.small_icon_desc_color ?? "";
    };
    const handleWeiboIconDesc = (item: any) => {
      return (item.image as any)?.small_icon_desc ?? "";
    };
    const isPCRes = computed(() => isPC());
    let maxLength = 0;
    const guideNewsLimited = computed(() => {
      const length: number = Number(props.pojieLocation); // 切割长度
      let initData = isPCRes.value ? 9 : 5;
      let guideTmpAll;
      maxLength < length ? (maxLength = length) : maxLength;
      let rate = isPCRes.value ? 2 : 1;
      guideTmpAll = filteredNews.value.slice(
        0,
        maxLength * rate + initData < filteredNews.value.length
          ? maxLength * rate + initData
          : filteredNews.value.length
      );
      return guideTmpAll;
    });

    const sourceHealth = computed(() => getSourceHealth("52pojie-ecosystem") || getSourceHealth("52pojie") || getSourceHealth("kanxue"));
    const collectionModeInfo = computed(() => formatCollectionMode(sourceHealth.value?.collectionMode || "server-https"));
    const analysisModeInfo = computed(() => formatAnalysisMode(sourceHealth.value?.analysisMode, sourceHealth.value?.model));
    const freshnessInfo = computed(() => formatFreshness(sourceHealth.value?.collectedAt || sourceHealth.value?.analyzedAt));
    const dataUpdateAt = computed(() => {
      const timestamps = [sourceHealth.value?.collectedAt, sourceHealth.value?.analyzedAt]
        .map((value) => (value ? new Date(value).getTime() : NaN))
        .filter(Number.isFinite);
      return timestamps.length ? Math.max(...timestamps) : null;
    });
    const freshnessState = computed(() =>
      buildFreshnessState({
        updatedAt: dataUpdateAt.value,
        status: sourceHealth.value?.state,
        note: sourceHealth.value?.reason,
        sourceLabel: "论坛数据",
      })
    );
    const radarTitle = computed(() =>
      getDegradedTitle(
        "论坛社区生态雷达",
        `论坛社区生态概览（截至 ${freshnessState.value.asOf}）`,
        freshnessState.value.isDegraded
      )
    );
    const valueTier = (value: unknown) => {
      const score = Number(value);
      if (!Number.isFinite(score)) return "常规";
      if (score >= 70) return "高参考";
      if (score >= 65) return "推荐";
      return "常规";
    };
    const depthTier = (value: unknown) => {
      const score = Number(value);
      if (!Number.isFinite(score)) return "入门";
      if (score >= 80) return "深研";
      if (score >= 65) return "进阶";
      return "入门";
    };
    const trendTier = (value: unknown) => {
      const score = Number(value);
      if (!Number.isFinite(score)) return "常规";
      if (score >= 80) return "前沿";
      if (score >= 65) return "活跃";
      return "常规";
    };
    const dataUpdateLabel = computed(() => {
      if (!dataUpdateAt.value) return "数据更新：暂无";
      const date = new Date(dataUpdateAt.value);
      const pad = (value: number) => String(value).padStart(2, "0");
      return `数据更新：${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    });
    return {
      contentTags,
      tagCounts,
      sourceOptions,
      focusOptions,
      categoryOptions,
      selectedSource,
      selectedFocus,
      selectedCategory,
      selectedCloudTag,
      handleDay,
      handleHour,
      gotoWelfareWebsite,
      handleWebsiteName,
      handleWebsiteImg,
      handleAuthorImg,
      handleLinkUrl,
      handleMonth,
      handleYearColor,
      handleImageError,
      fallbackColor,
      handleMobileTitle,
      gotoMobileWebsite,
      dialogGuideVisible,
      dialogTitle,
      dialogContent,
      handleDialogContent,
      dialogMarginTop,
      handleDialogCancel,
      handleDialogConfirm,
      guideNewsLimited,
      handleWeiboIconColor,
      handleWeiboIconDesc,
      newsGuide,
      analyzedCount,
      categoryCount,
      filteredNews,
      radarFilteredNews,
      sourceHealth,
      collectionModeInfo,
      analysisModeInfo,
      freshnessInfo,
      dataUpdateAt,
      dataUpdateLabel,
      radarTitle,
      valueTier,
      depthTier,
      trendTier,
    };
  },
};
</script>

<style scoped>
.ecosystem-panel {
  margin-bottom: 14px;
  padding: 16px 18px;
  overflow: hidden;
  border: 1px solid #d8e5f5;
  border-radius: 12px;
  background: linear-gradient(135deg, #f8fbff 0%, #f3f8ff 100%);
}
.ecosystem-radar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.ecosystem-radar > div:first-child {
  min-width: 0;
  flex: 1;
}
.radar-title {
  color: #30486f;
  font-size: 19px;
  font-weight: 700;
}
.data-update-status {
  margin-top: 5px;
  color: #52647d;
  font-size: 12px;
}
.collector-details {
  margin-top: 12px;
  color: #65738a;
  font-size: 12px;
  line-height: 1.6;
}
.collector-details summary {
  cursor: pointer;
  color: #4a74ad;
}
.collector-details p {
  margin: 8px 0 0;
}
.radar-stats {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 10px 14px;
  color: #4a74ad;
  font-size: 13px;
  font-weight: 500;
  flex-wrap: wrap;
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
.radar-filter-details {
  margin-top: 10px;
  border: 1px solid #dce6f2;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.78);
  color: #4a74ad;
}
.radar-filter-details > summary {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 0 12px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
  list-style-position: inside;
}
.filter-tag:disabled {
  cursor: not-allowed;
  opacity: 0.48;
}
.radar-filter-details > summary::marker {
  color: #409eff;
}
.filter-summary-count {
  margin-left: auto;
  color: #52647d;
  font-size: 12px;
  font-weight: 500;
}
.radar-filters {
  padding: 4px 12px 10px;
  border-top: 1px solid #e6edf6;
}
.filter-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.filter-row + .filter-row {
  margin-top: 8px;
}
.filter-label {
  min-width: 60px;
  color: #52647d;
  font-size: 12px;
  font-weight: 700;
}
.filter-tag {
  padding: 4px 9px;
  border: 1px solid #d8e0ec;
  border-radius: 999px;
  background: #f8fafc;
  color: #52647d;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
  transition: 0.16s ease;
}
.filter-tag:hover {
  border-color: #8eb8ee;
  color: #337ecc;
}
.filter-tag:focus-visible,
.radar-filter-details > summary:focus-visible,
.collector-details > summary:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}
.filter-tag.active {
  border-color: #409eff;
  background: #409eff;
  color: #fff;
}
.focus-tag.active {
  border-color: #7c65c1;
  background: #7c65c1;
}
.filter-result {
  margin-left: auto;
  color: #4a74ad;
  font-size: 12px;
  font-weight: 500;
}
.filter-empty {
  margin-bottom: 14px;
  padding: 28px;
  border: 1px dashed #c9d5e6;
  border-radius: 8px;
  color: #52647d;
  text-align: center;
}
.ecosystem-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 2px 0 7px;
}
.ecosystem-summary {
  max-width: 680px;
  margin-bottom: 9px;
  color: #52647d;
  font-size: 13px;
  line-height: 1.45;
}
.ecosystem-evolution {
  max-width: 680px;
  margin: -3px 0 9px;
  color: #a06a28;
  font-size: 12px;
  line-height: 1.4;
}
.mobile-ecosystem-signal {
  display: flex;
  gap: 8px;
  margin-top: 7px;
  color: #4a74ad;
  font-size: 12px;
}
.dialog-content {
  padding: 0;
}
.dialog-footer {
  display: flex;
  justify-content: space-evenly;
}
.welfare-month {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #797979;
  font-weight: 600;
  font-size: 16px;
}
.welfare-div-website {
  display: flex;
  margin: auto 0;
}
.welfare-name-link {
  margin-top: 4px;
  color: #797979;
  font-weight: 600;
  font-size: 14px;
}
.welfare-img-link {
  height: 30px;
  width: 30px;
  border-radius: 50%;
  margin-right: 10px;
}
.kanxue-source-icon {
  border-radius: 0;
}
.source-icon {
  flex-shrink: 0;
  background: transparent;
}
.source-icon :deep(img) {
  object-fit: contain;
}
.icon-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
}
.weibo-img-link {
  color: rgb(255, 255, 255);
  height: 20px;
  width: 20px;
  border-radius: 4px;
  padding-left: 3px;
  padding-bottom: 3px;
}
.mobile-weibo-img {
  margin: 27px 18px 0px 0px;
}
.welfare-link-title {
  display: block;
  color: #797979;
  min-height: 30px;
  font-size: 18px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap; /* 防止内容换行 */
  overflow: hidden; /* 隐藏超出容器宽度的内容 */
  text-overflow: ellipsis; /* 使用省略号表示被截断的文本 */
  max-width: 600px;
}
.day-week-welfare {
  margin: 0px 20px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  flex-shrink: 0;
}
.welfare-day {
  color: #737373;
  font-weight: 600;
  font-size: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.welfare-icon-hour {
  margin-right: 8px;
  margin-top: 2px;
}
.welfare-hour {
  margin: 0px 40px 0px 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #797979;
  font-weight: 600;
  font-size: 14px;
}
.welfare-div-link {
  display: flex;
  /* margin-top: 27px; */
}
.el-welfare-divider {
  height: 100%;
}
.welfare-date {
  margin-right: 20px;
  display: flex;
}

.welfare-card {
  margin: 0px 0px 10px 0px;
}

:deep(.el-card__body) {
  justify-content: space-between;
  display: flex;
}
.mobile-div {
  display: none;
}

.el-card.is-hover-shadow:focus,
.el-card.is-hover-shadow:hover {
  background: linear-gradient(45deg, #f1f1f1, #f1f1f1 50%, #e8e8e8 50%, #e8e8e8),
    linear-gradient(45deg, #d9d9d9, #d9d9d9 50%, #ffffff 50%, #ffffff),
    linear-gradient(45deg, #cccccc, #cccccc 50%, #f1f1f1 50%, #f1f1f1);
  background-size: 100% 100px;
  background-repeat: repeat-y;
}
/* 响应式布局 */
@media screen and (max-width: 768px) {
  .ecosystem-panel {
    padding: 13px;
  }
  .ecosystem-radar {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }
  .radar-stats {
    flex-wrap: wrap;
    gap: 8px 14px;
  }
  .radar-filter-details {
    margin-top: 10px;
  }
  .radar-filter-details > summary {
    min-height: 42px;
    padding: 0 10px;
  }
  .radar-filters {
    padding: 9px 10px 10px;
  }
  .radar-filters .filter-row {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 1px;
    scrollbar-width: none;
  }
  .radar-filters .filter-row::-webkit-scrollbar {
    display: none;
  }
  .radar-filters .filter-label,
  .radar-filters .filter-tag,
  .radar-filters .filter-result {
    flex: 0 0 auto;
  }
  .filter-label {
    min-width: 60px;
  }
  .filter-tag {
    min-height: 32px;
  }
  .filter-result {
    margin-left: 6px;
  }
  .ecosystem-tags,
  .ecosystem-summary,
  .ecosystem-evolution {
    display: none;
  }
  .welfare-div-website {
    display: none;
  }
  .welfare-date {
    display: none;
  }
  .welfare-card {
    margin: 0px 0px 10px 0px;
  }
  .mobile-div {
    display: block;
    width: 100%;
    background: linear-gradient(45deg, #f1f1f1, #f1f1f1 50%, #e8e8e8 50%, #e8e8e8),
      linear-gradient(45deg, #d9d9d9, #d9d9d9 50%, #ffffff 50%, #ffffff),
      linear-gradient(45deg, #cccccc, #cccccc 50%, #f1f1f1 50%, #f1f1f1);
    background-size: 100% 100px;
    background-repeat: repeat-y;
  }
  .mobile-div:focus,
  .mobile-div:hover {
    background: #ffffff;
  }

  .mobile-div-news {
    display: flex;
    justify-content: space-between;
  }
  :deep(.el-card__body) {
    padding: 0;
  }
  .mobile-link-title {
    color: #797979;
    min-height: 80px;
    font-size: 18px;
    font-weight: 600;
    max-width: 250px;
    margin: 27px 0px 0px 18px;
  }
  .mobile-img-link {
    margin: 27px 18px 0px 0px;
  }
  .mobile-click-show {
    display: flex;
    justify-content: space-between;
    margin: 30px 18px 23px 18px;
  }
  .welfare-mobile-hour {
    margin: 0;
  }
  .mobile-bt-detail {
    margin: auto 0;
    display: flex;
  }
  .mobile-welfare-img {
    height: 20px !important;
    width: 20px !important;
  }

  :deep(.el-dialog) {
    --el-dialog-width: 86%;
    margin: auto;
  }
}
</style>
