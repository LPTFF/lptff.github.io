import { investmentTabs } from "./investment-tabs";

const blogRoutes = [
  {
    path: "/blog",
    component: () => import("../views/Blog/BlogLayout.vue"),
    meta: { public: true },
    children: [
      { path: "", name: "blog", component: () => import("../views/Blog/index.vue") },
      { path: "articles/:slug", name: "blog-article", component: () => import("../views/Blog/ArticleDetail.vue") },
      { path: "search", name: "blog-search", component: () => import("../views/Blog/SearchView.vue") },
      { path: "archives", name: "blog-archives", component: () => import("../views/Blog/ArchiveView.vue") },
      { path: "archives/:year", name: "blog-year", component: () => import("../views/Blog/ArchiveView.vue") },
      { path: "categories/:category", name: "blog-category", component: () => import("../views/Blog/ArchiveView.vue") },
      { path: "reading", name: "blog-reading", component: () => import("../views/Blog/ReadingView.vue") },
      { path: "about", name: "blog-about", component: () => import("../views/Blog/AboutView.vue") },
    ],
  },
];

const legacyRoutes = [
  { path: "/foo", redirect: "/" },
  { path: "/Blog", redirect: "/blog" },
  { path: "/archives", redirect: "/blog/archives" },
  { path: "/archives/:year", redirect: (to) => `/blog/archives/${to.params.year}` },
  { path: "/reading", redirect: "/blog/reading" },
  { path: "/about", redirect: "/blog/about" },
  { path: "/study/notebook/:pathMatch(.*)*", component: () => import("../views/Blog/LegacyBlogRedirect.vue") },
  { path: "/:year(2018|2019)/:month/:day/:pathMatch(.*)*", component: () => import("../views/Blog/LegacyBlogRedirect.vue") },
  {
    path: "/message",
    redirect: "/blog/articles/fund-tools-evolution",
  },
  { path: "/newsArticle", redirect: "/blog/articles/information-tools-evolution" },
  {
    path: "/fundPilot",
    redirect: "/blog/articles/fund-tools-evolution",
  },
  {
    path: "/fundPilotPlus",
    redirect: "/blog/articles/fund-tools-evolution",
  },
  {
    path: "/fundPilotV1",
    redirect: "/blog/articles/fund-tools-evolution",
  },
  { path: "/cryptocurrency", redirect: "/blog/articles/crypto-tools-evolution" },
  {
    path: "/welfare",
    redirect: () => ({ path: "/", query: { tab: "welfare" } }),
  },
  {
    path: "/entertainment",
    redirect: () => ({ path: "/", query: { tab: "entertainment" } }),
  },
  {
    path: "/sundown-showdown",
    beforeEnter() {
      window.location.replace("/sundown-showdown/index.html");
    },
  },
  {
    path: "/observation",
    redirect: () => ({ path: "/", query: { observation: "1" } }),
  },
  { path: "/advanced-search", redirect: "/blog/articles/information-tools-evolution" },
  { path: "/tech-forum", redirect: "/blog/articles/career-tools-evolution" },
  { path: "/github-trending", redirect: "/blog/articles/career-tools-evolution" },
  { path: "/leetcode", redirect: "/blog/articles/career-tools-evolution" },
  { path: "/interview", redirect: "/blog/articles/interview-knowledge-archive" },
  { path: "/boss-zhipin", redirect: "/career" },
  { path: "/community", redirect: { path: "/", query: { tab: "pojie" } } },
];

const productRoutes = [
  {
    path: "/contract-review",
    component: () => import("../views/home/StandaloneFeatureLayout.vue"),
    meta: { title: "合约复盘助手", product: "合约复盘助手" },
    children: [{ path: "", name: "contract-review", component: () => import("../views/crypto/ContractReviewView.vue") }],
  },
  {
    path: "/investment",
    component: () => import("../views/home/StandaloneFeatureLayout.vue"),
    meta: { title: "基金复盘助手", product: "基金复盘助手" },
    children: [
      {
        path: "",
        component: () => import("../views/investment/OSLayout.vue"),
        children: investmentTabs.map(({ title, ...tab }) => ({
          ...tab, meta: { title, product: "基金复盘助手" },
        })),
      },
    ],
  },
  {
    path: "/career",
    component: () => import("../views/home/StandaloneFeatureLayout.vue"),
    meta: { title: "求职机会发现", product: "职业决策系统" },
    children: [
      {
        path: "",
        name: "career-discovery",
        component: () => import("../views/career/CareerDiscoveryView.vue"),
      },
    ],
  },
  {
    path: "/pending",
    component: () => import("../views/home/StandaloneFeatureLayout.vue"),
    meta: { title: "功能待完善" },
    children: [
      {
        path: "",
        name: "pending-feature",
        component: () => import("../views/home/pendingFeature/index.vue"),
      },
    ],
  },
  {
    path: "/todo",
    component: () => import("../views/home/StandaloneFeatureLayout.vue"),
    meta: { title: "项目待办", product: "公开待办" },
    children: [
      {
        path: "",
        name: "project-todo",
        component: () => import("../views/todo/index.vue"),
      },
    ],
  },
  {
    path: "/live2d",
    component: () => import("../views/home/StandaloneFeatureLayout.vue"),
    meta: { title: "看板娘" },
    children: [
      {
        path: "",
        name: "live2d",
        component: () => import("../views/home/live2d/index.vue"),
      },
    ],
  },
];

const toolsRoutes = [
  {
    path: "/devtools",
    component: () => import("../views/home/StandaloneFeatureLayout.vue"),
    meta: { title: "开发工具" },
    children: [
      {
        path: "",
        component: () => import("../views/home/devtools/index.vue"),
        children: [
          { path: "", redirect: "/devtools/text-compress" },
          {
            path: "text-compress",
            name: "devtools-text-compress",
            component: () => import("../views/home/devtools/TextCompress.vue"),
            meta: { title: "文本压缩", product: "开发工具" },
          },
          {
            path: "video-download",
            name: "devtools-video-download",
            component: () => import("../views/home/devtools/VideoDownload.vue"),
            meta: { title: "视频下载", product: "开发工具" },
          },
          {
            path: "qr-code-gen",
            name: "devtools-qr-code-gen",
            component: () => import("../views/home/devtools/QrCodeGen.vue"),
            meta: { title: "文本转二维码", product: "开发工具" },
          },
          {
            path: "json-formatter",
            name: "devtools-json-formatter",
            component: () => import("../views/home/devtools/JsonFormatter.vue"),
            meta: { title: "JSON 格式化", product: "开发工具" },
          },
          {
            path: "research-bookmarks",
            name: "devtools-research-bookmarks",
            component: () => import("../views/home/devtools/ResearchBookmarks.vue"),
            meta: { title: "研究资料", product: "开发工具" },
          },
          {
            path: "private-bookmarks",
            name: "devtools-private-bookmarks",
            component: () => import("../views/home/devtools/PrivateBookmarks.vue"),
            meta: { title: "私密书签", product: "开发工具" },
          },
        ],
      },
    ],
  },
];

export const routes = [
  ...blogRoutes,
  ...legacyRoutes,
  ...productRoutes,
  ...toolsRoutes,
  { path: "/", name: "home", component: () => import("../views/home/index.vue") },
  {
    path: "/:pathMatch(.*)*",
    name: "not-found",
    component: () => import("../views/NotFoundView.vue"),
    meta: { title: "404 - 页面未找到" },
  },
];
