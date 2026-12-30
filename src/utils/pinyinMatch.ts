const PINYIN_PAIRS = `
银 yin 行 xing 福 fu 利 li 优 you 惠 hui 云 yun 影 ying 音 yin 视 shi 频 pin
工 gong 具 ju 设 she 计 ji 开 kai 发 fa 金 jin 融 rong 职 zhi 场 chang 学 xue 术 shu
阅 yue 读 du 常 chang 用 yong 推 tui 荐 jian 生 sheng 活 huo 新 xin 闻 wen 游 you 戏 xi
电 dian 影 ying 书 shu 籍 ji 购 gou 物 wu 搜 sou 索 suo 模 mo 型 xing 智 zhi 能 neng
免 mian 费 fei 资 zi 源 yuan 话 hua 费 fei 流 liu 量 liang 外 wai 卖 mai 快 kuai 递 di
招 zhao 聘 pin 直 zhi 闲 xian 鱼 yu 豆 dou 瓣 ban 虎 hu 牙 ya 哔 bi 哩 li 京 jing 东 dong
淘 tao 宝 bao 百 bai 度 du 腾 teng 讯 xun 阿 a 里 li 小 xiao 米 mi 华 hua 为 wei 微 wei
信 xin 支 zhi 付 fu 宝 bao 高 gao 德 de 地 di 图 tu 网 wang 易 yi 知 zhi 乎 hu 博 bo
抖 dou 音 yin 快 kuai 手 shou 红 hong 私 si 人 ren 群 qun 聊 liao 趋 qu qu 势 shi 持 chi
仓 cang 分 fen 析 xi 商 shang 业 ye 体 ti 育 yu 政 zheng 务 wu 科 ke 技 ji 教 jiao 育 yu
旅 lv 美 mei 食 shi 医 yi 疗 liao 房 fang 产 chan 汽 qi 车 che 软 ruan 件 jian 系 xi
统 tong 数 shu 据 ju 代 dai 码 ma 文 wen 档 dang 翻 fan 译 yi 图 tu 片 pian 乐 yue 播 bo
客 ke 论 lun 坛 tan 社 she 区 qu 导 dao 航 hang 热 re 门 men 娱 yu 薅 hao 羊 yang 毛 mao
待 dai 分 fen 类 lei 券 quan 卡 ka 会 hui 员 yuan 充 chong 值 zhi 返 fan 现 xian 金 jin
包 bao 抽 chou 奖 jiang 签 qian 到 dao 程 cheng 插 cha 件 jian 扩 kuo 展 zhan 脚 jiao 本 ben
列 lie 动 dong 漫 man 剧 ju 集 ji 综 zong 艺 yi 记 ji 录 lu 片 cai 经 jing 股 gu 票 piao
基 ji 金 jin 证 zheng 券 quan 银 yin 期 qi 货 huo 信 xin 借 jie 贷 dai 保 bao 险 xian
税 shui 法 fa 律 lv 健 jian 康 kang 运 yun 动 dong 身 shen 摄 she 影 ying 创 chuang 意 yi
灵 ling 感 gan 素 su 材 cai 配 pei 色 se 字 zi 体 ti 框 kuang 架 jia 库 ku 服 fu 务 wu
器 qi 域 yu 名 ming 主 zhu 机 ji 安 an 全 quan 隐 yin 私 si 络 luo 代 dai 理 li 下 xia
载 zai 上 shang 传 chuan 备 bei 份 fen 同 tong 步 bu 笔 bi 记 ji 办 ban 日 ri 历 li 邮 you
箱 xiang 天 tian 会 hui 议 yi 协 xie 作 zuo 项 xiang 目 mu 管 guan 理 li 产 chan 品 pin
营 ying 销 xiao 增 zeng 长 chang 电 dian 跨 kua 境 jing 出 chu 海 hai 综 zong 合 he
搜 sou 索 suo 站 zhan 点 dian 个 ge 匹 pi 配 pei 站 zhan 自 zi 建 jian 或 huo 需 xu 登 deng
录 lu 服 fu 务 wu 介 jie 绍 shao 名 ming 称 cheng 常 chang 见 jian 标 biao 题 ti 页 ye
面 mian 链 lian 接 jie
`.trim().split(/\s+/);

const PINYIN_MAP: Record<string, string> = {};
for (let index = 0; index < PINYIN_PAIRS.length; index += 2) {
  PINYIN_MAP[PINYIN_PAIRS[index]] = PINYIN_PAIRS[index + 1];
}

const PINYIN_ALTERNATIVES: Record<string, string[]> = {
  行: ["xing", "hang"],
  长: ["chang", "zhang"],
  重: ["zhong", "chong"],
  乐: ["yue", "le"],
  数: ["shu", "shuo"],
  发: ["fa"],
};

const normalize = (value: string) => value.normalize("NFKC").toLocaleLowerCase();

const getPinyinVariants = (text: string): string[] => {
  let variants = [""];

  for (const character of Array.from(text || "")) {
    const pronunciations = PINYIN_ALTERNATIVES[character] || [PINYIN_MAP[character] || character];
    variants = variants.flatMap((variant) =>
      pronunciations.map((pronunciation) => `${variant}${pronunciation}`)
    );
  }

  return variants;
};

const getPinyinInitialVariants = (text: string): string[] => {
  let variants = [""];

  for (const character of Array.from(text || "")) {
    const pronunciations = PINYIN_ALTERNATIVES[character] || [PINYIN_MAP[character] || character];
    variants = variants.flatMap((variant) =>
      pronunciations.map((pronunciation) => `${variant}${pronunciation.charAt(0)}`)
    );
  }

  return variants;
};

export const toPinyinLite = (text: string): string =>
  Array.from(text || "")
    .map((character) => PINYIN_MAP[character] || character)
    .join("");

export const getPinyinInitials = (text: string): string =>
  Array.from(text || "")
    .map((character) => PINYIN_MAP[character]?.charAt(0) || character)
    .join("");

export const extractDomain = (url: string): string => {
  if (!url) return "";
  try {
    const origin = typeof window === "undefined" ? "https://localhost/" : window.location.origin;
    return new URL(url, origin).hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0];
  }
};

export const matchesQuery = (text: string, query: string): boolean => {
  const normalizedQuery = normalize(query || "").trim();
  if (!normalizedQuery) return true;

  const normalizedText = normalize(text || "");
  const pinyinVariants = getPinyinVariants(text || "").map(normalize);
  const initialVariants = getPinyinInitialVariants(text || "").map(normalize);
  return (
    normalizedText.includes(normalizedQuery) ||
    pinyinVariants.some((pinyin) => pinyin.includes(normalizedQuery)) ||
    initialVariants.some((initials) => initials.includes(normalizedQuery))
  );
};
