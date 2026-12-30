import { createRouter, createWebHistory } from "vue-router";
import { isInvestmentTab } from "./investment-tabs";
import { routes } from "./routes";

const BRAND_NAME = "tangff";
const homeTabTitles = {
  guide: "热门资讯",
  pojie: "论坛社区",
  tools: "导航专区",
  entertainment: "娱乐专区",
  welfare: "薅羊毛",
  douban: "娱乐专区",
};
const tabScrollPositions = new Map();
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash) {
      const findPosition = () => {
        try {
          const element = document.getElementById(decodeURIComponent(to.hash.slice(1)));
          return element ? { el: element, behavior: "smooth" } : null;
        } catch {
          return null;
        }
      };
      const position = findPosition();
      if (position) return position;

      return new Promise((resolve) => {
        const deadline = Date.now() + 1000;
        const timer = setInterval(() => {
          if (router.currentRoute.value !== to) {
            clearInterval(timer);
            resolve(false);
            return;
          }
          const target = findPosition();
          if (!target && Date.now() < deadline) return;
          clearInterval(timer);
          resolve(target ?? false);
        }, 50);
      });
    }
    if (isInvestmentTab(to) && isInvestmentTab(from)) {
      if (to.name === from.name) return false;
      return tabScrollPositions.get(to.name) ?? { top: 0 };
    }
    return { top: 0 };
  },
});

router.beforeEach((to, from) => {
  if (isInvestmentTab(to) && isInvestmentTab(from)) {
    tabScrollPositions.set(from.name, { left: window.scrollX, top: window.scrollY });
  } else {
    // 离开投资产品时，页面缓存与滚动位置一起释放。
    tabScrollPositions.clear();
  }
});

router.afterEach((to) => {
  if (to.path === "/") {
    const tab = typeof to.query.tab === "string" ? to.query.tab : "tools";
    document.title = `${homeTabTitles[tab] ?? homeTabTitles.tools} - ${BRAND_NAME}`;
    return;
  }
  document.title = to.meta?.title
    ? `${to.meta.title} - ${BRAND_NAME}`
    : BRAND_NAME;
});

export default router;
