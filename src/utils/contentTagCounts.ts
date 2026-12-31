const aliases: Record<string, string> = {
  vps: "VPS",
  github: "GitHub",
  bilibili: "Bilibili",
  gemini: "Gemini",
  "amd epyc": "AMD EPYC",
  cn2gia: "CN2 GIA",
  "cn2 gia": "CN2 GIA",
  ai工具: "AI工具",
  免费: "免费资源",
  免费资源: "免费资源",
  经验分享: "社区问答与经验分享",
  社区问答与经验分享: "社区问答与经验分享",
  安全研究: "网络安全与隐私",
  攻防观察: "网络安全与隐私",
  网络安全与隐私: "网络安全与隐私",
};
const compactTag = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, "");

export function normalizeContentTag(tag: string): string {
  const text = tag.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!text) return "";
  const compact = compactTag(text);
  const withoutCjkSpacing = text.replace(/([\u4e00-\u9fff])\s+/g, "$1").replace(/\s+([\u4e00-\u9fff])/g, "$1");
  return aliases[compact] || aliases[text.toLocaleLowerCase()] || withoutCjkSpacing.replace(/[A-Z]/g, (character) => character.toLocaleLowerCase());
}

export function normalizedTag(value: unknown): string {
  return typeof value === "string" ? normalizeContentTag(value) : "";
}
export function contentTags(item: any): string[] {
  const category = normalizedTag(item.ecosystem?.category);
  return [...new Set<string>((Array.isArray(item.ecosystem?.signals) ? item.ecosystem.signals : []).map(normalizedTag).filter((s: string) => s && s !== category))];
}
export function allContentCategories(item: any): string[] {
  return [...new Set([normalizedTag(item.ecosystem?.category), ...contentTags(item)].filter(Boolean))];
}
export function countContentTags(items: any[], includeCategory = false): Map<string, number> {
  const byItem = new Map<string, Set<string>>();
  items.forEach((item, index) => {
    const id = String(item.link || item.url || item.detailUrl || `index:${index}`);
    const tags = byItem.get(id) || new Set<string>();
    (includeCategory ? allContentCategories(item) : contentTags(item)).forEach(tag => tags.add(tag));
    byItem.set(id, tags);
  });
  const counts = new Map<string, number>();
  for (const tags of byItem.values()) for (const tag of tags) counts.set(tag, (counts.get(tag) || 0) + 1);
  return counts;
}
