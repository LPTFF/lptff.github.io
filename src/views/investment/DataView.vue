<template>
  <div class="data-view">
    <!-- 第一性结论 -->
    <el-card shadow="never" class="section verdict-card" :class="`verdict-${verdictLevel}`">
      <div class="verdict-kicker">数据状态</div>
      <div class="data-freshness">
        <span>数据更新时间：{{ investmentDataUpdatedAt }}</span>
        <el-alert
          v-if="investmentDataStale"
          title="数据已过期或缺少更新时间"
          description="数据时间超过 7 天或无法确定，请重新采集或导入。"
          type="warning"
          :closable="false"
          show-icon
        />
      </div>
      <h2>{{ verdictTitle }}</h2>
      <p>{{ verdictDesc }}</p>
      <div class="verdict-actions">
        <el-button type="primary" size="small" :loading="state.collecting" :disabled="state.syncing" @click="collect">重新采集</el-button>
        <el-button size="small" :loading="state.syncing" :disabled="state.collecting" @click="sync">读取待导入</el-button>
        <el-button size="small" @click="downloadPlugin">下载插件</el-button>
        <el-button size="small" text type="primary" @click="installActive = ['install']">查看安装步骤</el-button>
      </div>
      <el-alert v-if="pluginHint" :type="pluginHint.type" :title="pluginHint.title" :description="pluginHint.desc" show-icon :closable="false" class="guide-hint" />
    </el-card>

    <el-card shadow="never" class="section source-archive-card">
      <template #header>
        <div class="archive-header">
          <span>原始采集事实档案</span>
          <el-tag v-if="state.latestSourceCapture" type="success" size="small" effect="plain">本地已留存 {{ state.sourceCaptureArchiveCount }} 批</el-tag>
          <el-tag v-else type="warning" size="small" effect="plain">当前数据无对应原档</el-tag>
        </div>
      </template>
      <template v-if="state.latestSourceCapture">
        <p class="archive-summary">最新采集 {{ formatCapturedAt(state.latestSourceCapture.capturedAt) }} · {{ state.latestSourceCapture.protocol }}</p>
        <p class="archive-boundary">完整原始对象只保存在本浏览器 IndexedDB，作为来源核查事实；标准化账本负责指标和规则计算；深度分析只附带与问题相关且已脱敏的原字段，不作为核心数据源，也不会覆盖原档。</p>
      </template>
      <p v-else class="archive-boundary">当前账本可能来自旧版本，尚不能反查完整采集字段。下次重新采集或导入采集 JSON 时，会先保留完整原始对象，再用于标准化和深度分析附件。{{ state.sourceCaptureArchiveCount ? `本地另有 ${state.sourceCaptureArchiveCount} 批历史原档，但不会错配给当前账本。` : "" }}</p>
    </el-card>

    <!-- 需关注：数据缺口（只列 partial/unknown）-->
    <el-card v-if="gaps.length" shadow="never" class="section gap-card">
      <template #header><span>数据缺口（{{ gaps.length }} 个）</span></template>
      <div class="gap-list">
        <div v-for="g in gaps" :key="g.dataset" class="gap-item">
          <div class="gap-card-head">
            <span class="gap-name">{{ datasetLabel(g.dataset) }}</span>
            <el-tag size="small" :type="completenessTag(g.completeness)" effect="plain">{{ completenessLabel(g.completeness) }}</el-tag>
          </div>
          <div class="gap-grid">
            <div class="gap-cell">
              <div class="gap-cell-title">缺什么</div>
              <div class="gap-cell-body">{{ g.missingRanges.join("；") }}</div>
            </div>
            <div class="gap-cell gap-cell-danger">
              <div class="gap-cell-title">不能回答</div>
              <div class="gap-cell-body">{{ g.impact }}</div>
            </div>
            <div class="gap-cell gap-cell-safe">
              <div class="gap-cell-title">仍能回答</div>
              <div class="gap-cell-body">{{ g.notAffected }}</div>
            </div>
          </div>
          <div class="gap-recover-row">
            <span class="gap-recover-text"><strong>如何补救：</strong>{{ g.recover }}</span>
            <el-button size="small" type="primary" :loading="state.collecting" :disabled="state.syncing" @click="collect">去重新采集</el-button>
          </div>
        </div>
      </div>
    </el-card>

    <!-- 折叠：同步任务状态；与实际观测覆盖分开，避免“完成”被读成连续历史齐全。 -->
    <el-collapse v-model="healthActive">
      <el-collapse-item :title="`同步任务状态（${state.coverage.length} 个数据集）`" name="health">
        <el-empty v-if="!state.coverage.length" description="尚无数据覆盖记录，请先同步" />
        <div v-else class="health-list">
          <div v-for="c in state.coverage" :key="c.dataset" class="health-row">
            <span class="dataset-label">{{ datasetLabel(c.dataset) }}</span>
            <el-progress :percentage="completenessPct(c.latestSyncStatus ?? c.completeness)" :status="progressStatus(c.latestSyncStatus ?? c.completeness)" :stroke-width="14" class="health-bar" />
            <el-tag :type="completenessTag(c.latestSyncStatus ?? c.completeness)" size="small" effect="plain">{{ completenessLabel(c.latestSyncStatus ?? c.completeness) }}</el-tag>
            <span class="sync-count">{{ syncCountText(c) }}</span>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>

    <!-- 折叠：实际观测覆盖 -->
    <el-collapse v-model="coverageActive">
      <el-collapse-item title="实际观测覆盖（记录数与时间区间）" name="coverage">
        <el-empty v-if="!state.coverage.length" description="无覆盖数据" />
        <div v-else class="range-list">
          <div v-for="c in state.coverage" :key="c.dataset" class="range-row">
            <span class="dataset-label">{{ datasetLabel(c.dataset) }}</span>
            <span class="range-count">{{ observedCountText(c) }}</span>
            <span v-if="c.knownRanges.length" class="range-text">{{ c.knownRanges.map((r) => `${r.start} ~ ${r.end}`).join("，") }}</span>
            <span v-else class="range-text empty">无已知范围</span>
            <span v-if="c.observationNote" class="range-note">{{ c.observationNote }}</span>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>

    <!-- 折叠：采集与安装步骤 -->
    <el-collapse v-model="installActive">
      <el-collapse-item title="采集与安装步骤" name="install">
        <p class="guide-copy">插件采集完成后会生成一次性待导入数据；导入成功后待导入数据自动清除，本地账本数据仍保留。</p>
        <ol class="install-steps">
          <li>解压下载的 zip，在 <code>chrome://extensions</code> 开启开发者模式并加载插件。</li>
          <li>登录天天基金，回到本页点击"重新采集"，等待持仓、基金详情和全部交易分页采集完成。</li>
          <li>进度显示"新批次等待导入"后，点击"读取待导入"。导入后插件待导入数据会清除，本地账本数据仍保留。</li>
        </ol>
      </el-collapse-item>
    </el-collapse>

    <!-- 折叠：从采集 JSON 导入（内置脱敏快照 / 插件导出文件，均不依赖插件运行时） -->
    <el-collapse v-model="snapshotActive">
      <el-collapse-item title="从采集 JSON 导入（内置脱敏快照 / 插件导出文件）" name="snapshot">
        <p class="guide-copy">选择任一入口即采用该来源；导入成功后会清除同时存在但未采用的插件待导入批次。</p>
        <div class="import-entry">
          <p class="guide-copy">入口一：内置脱敏采集快照，交易分页为 72/72 页、共 1427 笔，用于结构审查。导入会覆盖当前模拟器或旧数据，并保留你定义的规则。</p>
          <div class="guide-actions">
            <el-button type="primary" plain :loading="state.syncing" @click="importSnapshot">导入内置脱敏快照（2026-08-20，交易完整）</el-button>
          </div>
        </div>
        <div class="import-entry">
          <p class="guide-copy">入口二：插件 popup「下载完整本地备份」或「下载脱敏快照」导出的 JSON 文件（协议 eastmoney-source-capture/1.0）。换浏览器或换电脑时无需重新采集，选择文件即可导入。</p>
          <div class="guide-actions">
            <input ref="captureFileInput" type="file" accept=".json,application/json" hidden @change="onCaptureFileChange" />
            <el-button type="primary" plain :loading="state.syncing" @click="captureFileInput?.click()">选择插件导出的 JSON 文件导入</el-button>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>

    <el-divider content-position="left" class="danger-divider">危险操作（不可恢复，与上方数据源 / 采集入口分开）</el-divider>

    <!-- 折叠：重新录入与本地删除 -->
    <el-collapse v-model="clearActive">
      <el-collapse-item title="清空本地数据（危险）" name="clear">
        <p class="guide-copy">一键删除所有账户、持仓、交易、盈亏、覆盖范围、规则及分析结果，回到空态；清空后可重新采集或导入快照。不可恢复。</p>
        <div class="guide-actions">
          <el-button type="danger" plain :loading="state.syncing" @click="confirmClearEverything">清空所有本地数据</el-button>
        </div>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useInvestmentOS } from "../../investment/composables/use-investment-os";
import { useCollectionControl } from "../../investment/composables/use-collection-control";
import { usePluginGuide } from "../../investment/composables/use-plugin-guide";
import { buildCoverageGaps } from "../../investment/composables/selectors";
import type { CoverageDataset, DataCoverage } from "../../investment/domain";

const { state, clearEverything, loadBundledSnapshot, importCaptureFile } = useInvestmentOS();
const { collect, sync } = useCollectionControl();
const { pluginHint, downloadPlugin } = usePluginGuide();

const gaps = computed(() => buildCoverageGaps([...state.coverage]));
const investmentDataRawTime = computed(() => state.account?.capturedAt || state.latestSourceCapture?.capturedAt || "");
const investmentDataDate = computed(() => parseDateTime(investmentDataRawTime.value));
const investmentDataUpdatedAt = computed(() => formatDateTime(investmentDataDate.value));
const investmentDataStale = computed(() => {
  if (!investmentDataDate.value) return true;
  return Date.now() - investmentDataDate.value.getTime() > 7 * 24 * 60 * 60 * 1000;
});

const hasNoData = computed(() => !state.account || !state.coverage.length);
const verdictLevel = computed<"ok" | "warn" | "blocked">(() => {
  if (hasNoData.value) return "blocked";
  if (state.health?.level === "blocked") return "blocked";
  if (gaps.value.length) return "warn";
  return "ok";
});
const verdictTitle = computed(() => {
  if (verdictLevel.value === "blocked") return hasNoData.value ? "尚无数据" : "账户或持仓数据缺失，无法判断";
  if (verdictLevel.value === "warn") return `${gaps.value.length} 个数据集有缺口`;
  return "同步任务已完成";
});
const verdictDesc = computed(() => {
  if (verdictLevel.value === "blocked") return hasNoData.value ? "账本为空，请重新采集或在下方加载本地采集快照。" : "请点重新采集，补齐账户与持仓。";
  if (verdictLevel.value === "warn") return "下方列出缺口、影响与补救；点重新采集可补齐。";
  return "所有同步任务已完成；实际记录数、日期范围和观测边界请在下方单独核对。";
});

const healthActive = ref<string[]>([]);
const coverageActive = ref<string[]>([]);
const installActive = ref<string[]>([]);
const clearActive = ref<string[]>([]);
const snapshotActive = ref<string[]>(["snapshot"]);

async function importSnapshot(): Promise<void> {
  const ok = await loadBundledSnapshot();
  if (ok) ElMessage.success("已加载脱敏采集快照（交易 72/72 页）");
  else ElMessage.error(state.error || "加载真实快照失败");
}

const captureFileInput = ref<HTMLInputElement>();
/** 文件导入后清空 input value，保证同一文件可重复选择（change 不重复触发的经典坑）。 */
async function onCaptureFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  const ok = await importCaptureFile(file);
  if (ok) ElMessage.success(`已导入 ${file.name}`);
  else ElMessage.error(state.error || "导入采集文件失败");
}

async function confirmClearEverything(): Promise<void> {
  try {
    await ElMessageBox.confirm(
      "将永久删除本地账本的所有投资数据（账户、持仓、交易、盈亏、覆盖范围、分析结果）和规则，回到空态。清空后可重新采集或导入快照。不可恢复。",
      "清空所有本地数据",
      { type: "warning", confirmButtonText: "确认清空", cancelButtonText: "取消" },
    );
    await clearEverything();
    ElMessage.success("已清空所有本地数据");
  } catch (error) {
    if (error !== "cancel" && error !== "close") ElMessage.error(error instanceof Error ? error.message : "清空失败");
  }
}

function datasetLabel(dataset: CoverageDataset): string {
  return { account: "账户", holdings: "持仓", dailyPnl: "每日盈亏", transactions: "交易历史", fundDetail: "基金详情" }[dataset];
}

const PCT: Record<DataCoverage["completeness"], number> = { complete: 100, partial: 55, unknown: 20 };
const STATUS: Record<DataCoverage["completeness"], "success" | "warning" | "exception"> = { complete: "success", partial: "warning", unknown: "exception" };
const TAG: Record<DataCoverage["completeness"], "success" | "warning" | "info"> = { complete: "success", partial: "warning", unknown: "info" };
const LABEL: Record<DataCoverage["completeness"], string> = { complete: "同步完成", partial: "部分完成", unknown: "状态未知" };

function completenessLabel(c: DataCoverage["completeness"]): string { return LABEL[c]; }
function completenessPct(c: DataCoverage["completeness"]): number { return PCT[c]; }
function progressStatus(c: DataCoverage["completeness"]): "success" | "warning" | "exception" { return STATUS[c]; }
function completenessTag(c: DataCoverage["completeness"]): "success" | "warning" | "info" { return TAG[c]; }
function syncCountText(c: DataCoverage): string {
  return c.syncExpectedCount === undefined ? "完成量未知" : `${c.syncObservedCount ?? 0}/${c.syncExpectedCount}`;
}
function observedCountText(c: DataCoverage): string {
  const unit = { snapshot: "个快照", holding: "条持仓", transaction: "笔交易", daily_pnl: "个盈亏日点", fund: "只基金" }[c.observationUnit ?? "snapshot"];
  return c.observedCount === undefined ? "记录数未知" : `${c.observedCount} ${unit}`;
}
function formatCapturedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false });
}
function parseDateTime(value: string): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
function formatDateTime(date: Date | undefined): string {
  if (!date) return "暂无";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
</script>

<style scoped>
.data-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.section {
  width: 100%;
}
.verdict-card {
  border-left: 4px solid var(--el-color-success);
}
.verdict-warn {
  border-left-color: var(--el-color-warning);
}
.verdict-blocked {
  border-left-color: var(--el-color-danger);
}
.verdict-kicker {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.data-freshness {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 6px 0 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.verdict-card h2 {
  margin: 4px 0 6px;
  font-size: 20px;
}
.verdict-card p {
  margin: 0 0 10px;
  color: var(--el-text-color-regular);
  font-size: 13px;
}
.verdict-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.guide-hint {
  margin-top: 12px;
}
.source-archive-card {
  border-left: 3px solid var(--el-color-primary);
}
.archive-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.archive-summary,
.archive-boundary {
  margin: 0;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.7;
}
.archive-boundary {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
}
.gap-card {
  border-left: 3px solid var(--el-color-warning);
}
.gap-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.gap-item {
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  padding: 12px 14px;
  background: var(--el-fill-color-blank);
}
.gap-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.gap-name {
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.gap-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 10px;
}
.gap-cell {
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
}
.gap-cell-danger {
  background: var(--el-color-danger-light-9);
}
.gap-cell-safe {
  background: var(--el-color-success-light-9);
}
.gap-cell-title {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}
.gap-cell-body {
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 1.6;
}
.gap-recover-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.gap-recover-text {
  font-size: 13px;
  color: var(--el-color-success);
}
.health-list,
.range-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.health-row,
.range-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.dataset-label {
  width: 96px;
  flex-shrink: 0;
  color: var(--el-text-color-regular);
}
.health-bar {
  flex: 1;
}
.sync-count,
.range-count {
  min-width: 88px;
  color: var(--el-text-color-regular);
  font-size: 13px;
}
.range-text {
  color: var(--el-text-color-regular);
  font-size: 13px;
}
.range-note {
  flex-basis: 100%;
  padding-left: 108px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.range-text.empty {
  color: var(--el-text-color-secondary);
}
.guide-copy {
  margin: 0 0 14px;
  color: var(--el-text-color-regular);
  line-height: 1.7;
  font-size: 13px;
}
.guide-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
/* 双入口分组：组间距大于组内“说明→按钮”间距，避免入口一按钮与入口二说明文字贴住 */
.import-entry + .import-entry {
  margin-top: 18px;
}
.install-steps {
  margin: 8px 0 0;
  padding-left: 20px;
  color: var(--el-text-color-regular);
  line-height: 1.8;
  font-size: 13px;
}
.install-steps code {
  color: var(--el-color-primary);
}
</style>
