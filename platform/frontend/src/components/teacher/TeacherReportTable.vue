<template>
  <section class="report-table-page" aria-label="实验评价" :aria-busy="loading">
    <header class="table-toolbar">
      <div class="status-tabs" role="group" aria-label="报告状态">
        <button v-for="item in statuses" :key="item.key" :aria-pressed="status === item.key" @click="status = item.key">
          {{ item.label }} <span>{{ item.count }}</span>
        </button>
      </div>
      <div class="filters">
        <label class="search-field">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
          <input v-model.trim="search" type="search" placeholder="搜索姓名或学号" aria-label="搜索报告名单" />
        </label>
        <select v-model="className" aria-label="报告列表班级" :title="className || '全部班级'">
          <option value="">全部班级</option>
          <option v-for="name in classes" :key="name">{{ name }}</option>
        </select>
        <button class="refresh" aria-label="刷新" title="刷新" :disabled="loading" @click="emit('refresh')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M4 15a7 7 0 0 0 12 3l2-3"/></svg>
        </button>
      </div>
      <div class="batch-actions">
        <button class="export-grades" :disabled="loading || !!exporting || !rows.length || (standalone && (!!loadError || !!simulationError || !visibleRows.length))" @click="exportGrades">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/></svg>
          {{ exporting === 'grades' ? '导出中…' : '导出成绩' }}
        </button>
        <button class="export-reports" title="导出全部实验报告" :disabled="loading || !!exporting || !submittedCount" @click="emit('export-reports')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 15v6h16v-6"/></svg>
          {{ exporting === 'reports' ? '打包中…' : '导出全部报告' }}
        </button>
        <button class="primary" :disabled="loading || !submittedCount" @click="emit('review-all')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z"/></svg>
          批量批改
        </button>
      </div>
      <div class="mobile-sort">
        <select v-model="sortField" aria-label="排序依据">
          <option v-for="field in columns.filter(item => item.sort)" :key="field.key" :value="field.sort">{{ field.sortLabel || field.label }}</option>
        </select>
        <button :aria-label="descending ? '改为升序' : '改为降序'" @click="descending = !descending">{{ descending ? '↓' : '↑' }}</button>
      </div>
    </header>
    <p v-if="exportError" class="export-error" role="alert">{{ exportError }}</p>
    <p v-if="simulationError" class="export-error" role="status">{{ simulationError }}</p>
    <div class="table-scroll">
      <table aria-label="学生实验评价">
        <colgroup v-for="group in groups" :key="group.key">
          <col v-for="column in group.columns" :key="column.key" :class="column.key" :style="{ '--column-width': (column.width * 100 / tableWidth) + '%' }" />
        </colgroup>
        <thead>
          <tr class="groups">
            <th v-for="group in groups" :key="group.key" :class="group.key" scope="colgroup" :colspan="group.columns.length">
              <span class="group-label">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="group.icon" /></svg>
                {{ group.label }}
              </span>
            </th>
          </tr>
          <tr class="fields">
            <template v-for="group in groups" :key="group.key">
              <th v-for="(column, index) in group.columns" :key="column.key" scope="col"
                :class="[column.key, { 'group-start': index === 0 }]"
                :aria-sort="column.sort === sortField ? (descending ? 'descending' : 'ascending') : undefined">
                <button v-if="column.sort" :title="column.title || column.label"
                  :aria-label="(column.sortLabel || column.label) + (column.sort === sortField && descending ? '，点击升序排列' : '，点击降序排列')" @click="sort(column.sort)">
                  {{ column.label }}
                  <svg viewBox="0 0 12 16" aria-hidden="true" class="sort-icon">
                    <path d="m3 6 3-3 3 3" :class="{ chosen: sortField === column.sort && !descending }" />
                    <path d="m3 10 3 3 3-3" :class="{ chosen: sortField === column.sort && descending }" />
                  </svg>
                </button>
                <template v-else>{{ column.label }}</template>
              </th>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr v-for="({ row, simulationStart, simulationDuration, labStart, reportSubmission }, index) in displayRows" :key="row.userId + '|' + row.studentClass">
            <td class="student">
              <div class="student-info">
                <span class="row-index">{{ String(reportOffset + index + 1).padStart(2, '0') }}</span>
                <div>
                  <strong :title="row.studentName">{{ row.studentName }}</strong>
                  <span class="student-id" :title="row.username">{{ row.username || '—' }}</span>
                </div>
              </div>
            </td>
            <td class="class-name"><span :title="row.studentClass">{{ row.studentClass || '未分班' }}</span></td>
            <td class="date-cell group-start simulationStart" data-label="仿真开始 / 用时" data-group="仿真记录">
              <time v-if="simulationStart" :datetime="simulationStart.iso">
                <span>{{ simulationStart.day }}</span>
                <strong>{{ simulationStart.clock }}</strong>
              </time>
              <span v-else class="missing">—</span>
              <span v-if="simulationDuration != null" class="elapsed" title="仿真用时">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                {{ duration(simulationDuration) }}
              </span>
            </td>
            <td class="simulation-progress" data-label="仿真进度">
              <button v-if="row.latest" class="lab-attempt" :aria-label="row.studentName + '的最近仿真进度'" @click="emit('lab-detail', row, row.latest)">
                <span :class="row.latestStatus">{{ statusLabels[row.latestStatus] }}</span>
                <PhysicsLabProgress :attempt="row.latest" />
              </button>
              <template v-else>
                <span :class="progressClass(row.simulation)">{{ progressLabel(row.simulation) }}</span>
                <PhysicsLabProgress v-if="row.simulation?.totalSteps > 0 && row.simulation.completedSteps != null" :attempt="row.simulation" />
              </template>
            </td>
            <td class="simulation-score" :data-label="scoreLabel">
              <button v-if="row.best" class="lab-score" :title="row.best.passed ? '已通过 · 查看计分记录' : '未通过 · 查看计分记录'" :aria-label="row.studentName + '的计分记录，' + row.best.score + ' 分'" @click="emit('lab-detail', row, row.best)">
                {{ row.simulation.totalScore }}
              </button>
              <button v-else-if="row.simulation?.hasResult && row.simulation.totalScore != null" class="lab-score" title="查看仿真详情"
                :aria-label="row.studentName + '的最近预习报告，' + row.simulation.totalScore + ' 分'" @click="emit('simulation', row)">{{ row.simulation.totalScore }}</button>
              <span v-else :class="{ missing: row.simulation?.totalScore == null }">{{ row.simulation?.totalScore ?? '—' }}</span>
            </td>
            <td class="prep-analysis" data-label="仿真详情">
              <button v-if="standalone ? row.latest : row.simulation?.hasResult" class="prep-state" :aria-label="row.studentName + '的仿真详情'"
                aria-haspopup="dialog" @click="historyRow = row">查看详情</button>
              <span v-else class="missing" :title="simulationError || undefined">—</span>
            </td>
            <td class="date-cell group-start labStart" data-label="实验开始 / 用时" data-group="实验过程">
              <time v-if="labStart" :datetime="labStart.iso">
                <span>{{ labStart.day }}</span>
                <strong>{{ labStart.clock }}</strong>
              </time>
              <span v-else class="missing">—</span>
              <span v-if="row.sessionId && row.minutesOnSession != null" class="elapsed" title="实验用时">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                {{ sessionDuration(row.minutesOnSession) }}
              </span>
            </td>
            <td class="process" data-label="过程考核">
              <button v-if="sessionId(row)" class="process-score" title="过程考核详情"
                :class="{ ungraded: (row.report?.processScore ?? row.processScore) == null }" @click="emit('process', row)">
                {{ row.report?.processScore ?? row.processScore ?? '待评价' }}
              </button>
              <span v-else class="missing">—</span>
            </td>
            <td class="actions process-actions" data-label="过程操作">
              <div class="action-pair">
                <button :disabled="!sessionId(row)" @click="emit('process', row)">过程详情</button>
                <ProcessRecordDownload :disabled="row.report?.status !== 'FINISHED' && row.status !== 'FINISHED'" :session-id="sessionId(row)" teacher compact />
              </div>
            </td>
            <td class="date-cell group-start reportSubmission" data-label="提交时间" data-group="实验报告">
              <time v-if="reportSubmission" :datetime="reportSubmission.iso">
                <span>{{ reportSubmission.day }}</span>
                <strong>{{ reportSubmission.clock }}</strong>
              </time>
              <span v-else class="missing">—</span>
            </td>
            <td class="report-state" data-label="批改状态">
              <span class="state" :class="resultStatus(row)">{{ row.report?.gradingCompleted ? '已批改' : row.submitted ? '待批改' : '未提交' }}</span>
            </td>
            <td class="teacher" data-label="教师评分" :class="{ missing: row.report?.teacherScore == null }">{{ row.report?.teacherScore ?? '—' }}</td>
            <td class="ai" data-label="AI 评分" :class="{ missing: row.report?.aiReviewScore == null }">{{ row.report?.aiReviewScore ?? '—' }}</td>
            <td class="actions report-actions" data-label="报告操作">
              <div class="action-pair">
                <button class="row-review" :class="{ pending: row.submitted && !row.report?.gradingCompleted }" :disabled="!row.submitted" @click="emit('review', row)">{{ row.report?.gradingCompleted ? '查看报告' : '去批改' }}</button>
                <button class="download" :disabled="!row.submitted" @click="emit('download', row)">下载报告</button>
              </div>
            </td>
          </tr>
          <tr v-if="!visibleRows.length">
            <td :colspan="columns.length" class="empty">
              <template v-if="loading">加载中…</template>
              <template v-else-if="standalone && (loadError || simulationError)"><button @click="emit('refresh')">重新加载</button></template>
              <template v-else-if="standalone && !rows.length">暂无已分配学生 <button @click="emit('assign')">分配实验</button></template>
              <template v-else>暂无符合条件的记录</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AiContentNotice v-if="reportItems.some(row => row.report?.aiReviewScore != null)"
      text="报告预评由 AI 生成，仅供参考，最终评分由教师确认。" />
    <div class="table-footer">
      <span class="class-count">{{ visibleClassCount }} 个教学班</span>
      <ListPagination v-model:page="reportPage" v-model:page-size="reportSize" :total="reportTotal" />
    </div>
    <SimulationHistoryDialog v-if="historyRow" :row="historyRow" :standalone="standalone" :experiment-name="experimentName"
      @close="historyRow = null" @select="openAttempt" />
  </section>
</template>
<script setup>
import AiContentNotice from '../ai/AiContentNotice.vue'
import ProcessRecordDownload from '../experiment/ProcessRecordDownload.vue'
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
import { computed, ref, shallowRef } from 'vue'
import PhysicsLabProgress from './PhysicsLabProgress.vue'
import SimulationHistoryDialog from './SimulationHistoryDialog.vue'
import { duration, statusLabels } from '../../utils/physicsLabResults.js'
const props = defineProps({ rows: { type: Array, default: () => [] }, experimentName: String, standalone: Boolean, hasSimulation: Boolean, simulationPending: Boolean, loading: Boolean, exporting: String, exportError: String, simulationError: String, loadError: String })
const emit = defineEmits(['review', 'review-all', 'export-grades', 'export-reports', 'process', 'download', 'refresh', 'simulation', 'lab-detail', 'assign'])
const scoreLabel = computed(() => props.standalone ? '计入成绩' : '最近得分')
const historyRow = shallowRef(null)
function openAttempt(attempt) {
  if (props.standalone) emit('lab-detail', historyRow.value, attempt)
  else emit('simulation', { ...historyRow.value, initialRevision: attempt.revision })
}

const groups = computed(() => [
  { key: 'student', label: '学生信息', icon: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1', columns: [
    { key: 'identity', label: '姓名 / 学号', width: 123 },
    { key: 'class-name', label: '教学班', width: 97 }
  ] },
  { key: 'simulation', label: '仿真记录', icon: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M8 21h8 M12 18v3 M10 8l5 3-5 3Z', columns: [
    { key: 'simulation-time', label: '开始 / 用时', sort: 'simulationStartedAt', sortLabel: '仿真开始', title: '按最近一次仿真开始时间排序', width: 98 },
    { key: 'progress', label: '仿真进度', width: 108 },
    { key: 'simulation-score', label: scoreLabel.value, sort: 'totalScore', title: props.standalone ? '通过优先，同类取最高分，同分取首次' : '最近一次提交的仿真得分', width: 82 },
    { key: 'analysis', label: '仿真详情', width: 84 }
  ] },
  { key: 'lab', label: '实验过程', icon: 'M8 3h8 M9 3v7L4 18a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-5-8V3 M7 14h10', columns: [
    { key: 'start', label: '开始 / 用时', sort: 'startTime', sortLabel: '实验开始', title: '按实验开始时间排序', width: 98 },
    { key: 'process', label: '过程考核', sort: 'processScore', title: '过程考核总分', width: 82 },
    { key: 'process-actions', label: '过程操作', width: 88 }
  ] },
  { key: 'report', label: '实验报告', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z M14 2v6h6 M8 12h8 M8 16h6', columns: [
    { key: 'submit', label: '提交时间', sort: 'reportSubmittedAt', title: '报告提交时间', width: 98 },
    { key: 'status', label: '批改状态', width: 84 },
    { key: 'teacher', label: '教师评分', sort: 'teacherScore', title: '实验报告得分', width: 82 },
    { key: 'ai', label: 'AI 评分', sort: 'aiReviewScore', width: 72 },
    { key: 'report-actions', label: '报告操作', width: 88 }
  ] }
])
const columns = computed(() => groups.value.flatMap(group => group.columns))

const tableWidth = computed(() => columns.value.reduce((sum, column) => sum + column.width, 0))

function eventTime(row, field) {
  if (field === 'simulationStartedAt') return props.standalone ? row.latest?.startedAt : row.simulation?.startedAt
  if (field === 'reportSubmittedAt') return row.submitted ? row.report?.reportSubmittedAt : null
  // Standalone rosters can use the latest simulation as startTime when there is no lab session.
  if (field === 'startTime') {
    if (row.report?.startTime) return row.report.startTime
    return row.sessionId ? row.startTime : null
  }
}
function timestamp(value) {
  if (!value) return null
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) && ms > 0 ? ms : null
}
function displayTime(row, field) {
  const ms = timestamp(eventTime(row, field))
  if (ms == null) return null
  const date = new Date(ms)
  const pad = n => String(n).padStart(2, '0')
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
  const clock = [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join(':')
  return { day, clock, iso: date.toISOString() }
}
function progressClass(result) {
  if (result?.totalScore != null && result.passed != null) return result.passed ? 'passed' : 'failed'
  return result?.quizDone || result?.hasResult ? 'in-progress' : ''
}

const submittedCount = computed(() => props.rows.filter(row => row.submitted).length)
function progressLabel(result) {
  // A previous completion flag can outlive a newer, unsuccessful submission.
  if (result?.totalScore != null) return result.passed == null ? '已提交' : result.passed ? '已通过' : '未通过'
  if (result?.quizDone) return '待提交挑战'
  if (result?.completed) return '已完成'
  if (result?.hasResult || result?.completedSteps != null) return '进行中'
  if (props.loading || props.simulationPending || props.simulationError || props.loadError) return '—'
  if (props.standalone) return '未参加'
  return props.hasSimulation ? '暂无记录' : '—'
}
const search = ref(''), className = ref(''), status = ref('all'), sortField = ref('reportSubmittedAt'), descending = ref(true)
const classes = computed(() => {
  const names = new Set(props.rows.map(row => row.studentClass || '未分班'))
  // An empty refresh must never widen a teacher's export to every class.
  if (className.value) names.add(className.value)
  return [...names].sort()
})
const filtered = computed(() => props.rows.filter(row => (!className.value || (row.studentClass || '未分班') === className.value) && (!search.value || [row.studentName, row.username].some(value => String(value || '').toLowerCase().includes(search.value.toLowerCase())))))
function resultStatus(row) {
  return row.report?.gradingCompleted ? 'graded' : row.submitted ? 'pending' : 'missing'
}
const statuses = computed(() => {
  const labels = [['pending', '待批改'], ['graded', '已批改'], ['missing', '未提交']]
  return [{ key: 'all', label: '全部', count: filtered.value.length }, ...labels.map(([key, label]) => ({
    key, label, count: filtered.value.filter(row => resultStatus(row) === key).length
  }))]
})
function value(row) {
  const field = sortField.value
  if (field === 'totalScore') return row.simulation?.totalScore
  if (field === 'startTime' || field === 'simulationStartedAt' || field === 'reportSubmittedAt') return timestamp(eventTime(row, field))
  return row.report?.[field] ?? row[field]
}
const visibleRows = computed(() => filtered.value.filter(row => status.value === 'all' || resultStatus(row) === status.value).sort((a, b) => {
  const av = value(a), bv = value(b)
  if (av == null) return bv == null ? 0 : 1
  if (bv == null) return -1
  return descending.value ? bv - av : av - bv
}))
const visibleClassCount = computed(() => new Set(visibleRows.value.map(row => row.studentClass || '未分班')).size)
function exportGrades() {
  if (!props.standalone) return emit('export-grades')
  if (props.loading || props.loadError || props.simulationError || !visibleRows.value.length) return
  emit('export-grades', { rows: visibleRows.value, scope: className.value || '全部教学班' })
}
const sessionId = row => row.report?.sessionId || row.sessionId
function sort(field) { descending.value = sortField.value === field ? !descending.value : true; sortField.value = field }
function sessionDuration(minutes) { if (minutes == null) return '—'; return minutes < 60 ? `${minutes} 分钟` : `${Math.floor(minutes / 60)}时${minutes % 60}分` }
const { page: reportPage, pageSize: reportSize, total: reportTotal, offset: reportOffset, items: reportItems } = usePagination(visibleRows, [search, className, status, sortField, descending])
const displayRows = computed(() => reportItems.value.map(row => ({
  row,
  simulationStart: displayTime(row, 'simulationStartedAt'),
  simulationDuration: props.standalone ? row.latest?.durationSeconds : row.simulation?.durationSeconds,
  labStart: displayTime(row, 'startTime'),
  reportSubmission: displayTime(row, 'reportSubmittedAt')
})))
</script>
<style scoped>
.report-table-page {
  --ink: #263650;
  --muted: #60718a;
  --accent: #493fce;
  --rule: #e6ebf2;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  margin: 16px 22px 20px;
  background: #fff;
  border: 1px solid #e1e7f0;
  border-radius: 10px;
  color: var(--ink);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  container: evaluation / inline-size;
}
button, select, input { font: inherit; color: inherit; }
button { cursor: pointer; white-space: nowrap; }
button:disabled { color: #99a5b7; cursor: default; }
:focus-visible { outline: 2px solid #818cf8; outline-offset: 2px; }
svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.8; flex-shrink: 0; }
.table-toolbar, .status-tabs, .filters, .batch-actions, .search-field, .table-toolbar button, .table-footer { display: flex; align-items: center; }
.table-toolbar { gap: 16px; padding: 0 18px; min-height: 65px; flex: none; border-bottom: 1px solid var(--rule); }
.status-tabs { gap: 20px; margin-right: auto; align-self: stretch; }
.status-tabs button { height: 100%; gap: 6px; position: relative; color: #53627a; font-weight: 500; }
.status-tabs span { color: var(--muted); font-size: 12px; }
.status-tabs button[aria-pressed=true], .status-tabs button[aria-pressed=true] span, .status-tabs button:hover { color: var(--accent); font-weight: 600; }
.status-tabs button[aria-pressed=true]::after { content: ''; position: absolute; inset: auto 0 0; height: 2px; background: currentColor; }
.filters, .batch-actions { gap: 8px; }
.filters { flex-shrink: 1; min-width: 0; }
.filters select, .search-field, .refresh, .batch-actions button {
  height: 34px;
  padding: 0 10px;
  border: 1px solid #d8dfeb;
  border-radius: 6px;
  background: #fff;
  gap: 6px;
  justify-content: center;
}
.filters select { width: clamp(114px, 11cqw, 180px); text-overflow: ellipsis; }
.search-field { width: clamp(150px, 14cqw, 230px); color: var(--muted); }
.search-field input { min-width: 0; width: 100%; color: var(--ink); outline: none; }
.search-field:focus-within { border-color: #8584e2; box-shadow: 0 0 0 2px #eef2ff; }
.refresh { width: 34px; padding: 0; }
.refresh:hover:not(:disabled) { background: #f3f5fc; color: var(--accent); }
.batch-actions button { font-weight: 600; }
.batch-actions .export-grades { background: #cef3e9; border-color: #78cbb7; color: #086352; }
.batch-actions .export-grades:hover:enabled { background: #adebd9; border-color: #38aa91; }
.batch-actions .export-reports { background: #dceaff; border-color: #91b8f5; color: #1b50a5; }
.batch-actions .export-reports:hover:enabled { background: #c4dcff; border-color: #6196ec; }
.batch-actions .primary { background: #5146d7; color: white; border-color: transparent; }
.batch-actions .primary:hover:enabled { background: #4338bb; }
.batch-actions button:disabled { background: #f1f4f8; border-color: #dce2eb; color: #758298; cursor: not-allowed; }
.export-error { padding: 8px 18px; background: #fff5f5; color: #b42318; }

.table-scroll { overflow: auto; min-height: 0; flex: 1; scrollbar-width: thin; }
table { width: 100%; border-spacing: 0; border-collapse: separate; table-layout: fixed; text-align: center; }
col { width: var(--column-width); }
thead { position: sticky; top: 0; z-index: 3; box-shadow: 0 2px 4px #26365008; }
th, td { vertical-align: middle; padding: 8px 5px; border-bottom: 1px solid var(--rule); }
.groups .student { --group-ink: #3c526e; --group-bg: #edf2f8; }
.groups .simulation, td.simulationStart { --group-ink: #4442b4; --group-bg: #edeeff; }
.groups .lab, td.labStart { --group-ink: #0b6a66; --group-bg: #e8f6f3; }
.groups .report, td.reportSubmission { --group-ink: #265b9c; --group-bg: #eaf3ff; }
.groups th { height: 40px; padding-block: 0; background: var(--group-bg); color: var(--group-ink); }
.group-label { display: flex; align-items: center; justify-content: center; gap: 7px; font-size: 14px; font-weight: 650; }
.group-label svg { width: 17px; height: 17px; }
.groups th + th, .group-start:not(:first-child) { border-left: 1px solid #dce3ee; }
.fields th { height: 38px; padding: 0; background: #f8fafd; color: #485b74; font-weight: 500; white-space: nowrap; }
.fields button { display: flex; justify-content: center; align-items: center; min-height: 38px; width: 100%; gap: 1px; }
.fields button:focus-visible { outline-offset: -2px; }
.sort-icon { width: 11px; height: 16px; color: #9baac0; }
.fields button:hover, .fields th[aria-sort] { color: var(--accent); background: #f0f2ff; }
.fields th[aria-sort] { box-shadow: inset 0 -2px #7779db; font-weight: 600; }
.sort-icon .chosen { color: var(--accent); stroke-width: 2.5; }
td { height: 72px; background: #fff; line-height: 1.55; }
tbody tr:hover td, tbody tr:focus-within td { background: #f7faff; }
.student-info { display: flex; align-items: center; text-align: left; gap: 9px; padding-left: 7px; }
.student-info > div { min-width: 0; }
.student-info strong, .student-id { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.student-info strong { color: #192942; font-size: 14px; font-weight: 600; }
.student-id, .date-cell time span { display: block; color: var(--muted); font-weight: 400; font-size: 12px; }
.student-id { margin-top: 2px; }
.row-index { color: #8997ac; font-size: 12px; }
.class-name span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.class-name { color: #46566d; }
.date-cell { white-space: nowrap; }
.date-cell time strong { display: block; font-weight: 500; font-size: 13px; }
.elapsed { display: inline-flex; align-items: center; gap: 3px; color: var(--muted); font-size: 12px; }
.elapsed svg { width: 13px; height: 13px; }
.lab-attempt { display: inline-grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 5px; max-width: 100%; font-size: 12px; white-space: normal; }
.simulation-progress :deep(.lab-progress) { max-width: 100%; min-width: 0; justify-content: center; gap: 5px; font-size: 12px; }
.simulation-progress :deep(progress) { flex: 0 1 40px; min-width: 16px; width: 40px; height: 5px; }
.simulation-progress .passed { color: #097457; }
.simulation-progress .failed { color: #b53a2e; }
.simulation-progress .in-progress, .simulation-progress .active, .simulation-progress .ended { color: #965608; }
td.simulation-score, td.process, td.teacher, td.ai { font-size: 15px; font-weight: 600; }
td.ai { color: #57677f; }
.process-score, .lab-score, .empty button { color: var(--accent); min-height: 32px; }
.process-score:hover, .lab-score:hover, .lab-attempt:hover { text-decoration: underline; }
.ungraded { font-size: 13px; font-weight: 400; }
.missing, td.missing { font-size: 13px; color: #94a3b8; font-weight: 400; }
.state { display: inline-flex; align-items: center; justify-content: center; gap: 5px; border-radius: 5px; padding: 3px 7px; font-size: 12px; white-space: nowrap; background: #f1f4f8; color: #586880; }
.state::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.state.graded { color: #0b7258; background: #e9f8f1; }
.state.pending { color: #975607; background: #fff4dc; }
td.actions { padding: 6px 3px; }
.action-pair { display: grid; justify-content: center; gap: 5px; }
.action-pair :deep(.record-actions) { min-width: 0; justify-content: center; }
.prep-state, .action-pair > button, td.actions :deep(.record-actions > button) {
  width: var(--action-width, 68px);
  max-width: 100%;
  min-height: var(--action-height, 28px);
  padding: 0;
  border: 1px solid #c6d1e1;
  border-radius: 6px;
  background: white;
  color: #364969;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  box-shadow: 0 1px 2px #1e365512;
}
.prep-state, .action-pair > button:first-child { color: #384e99; border-color: #c0cdf0; background: #f0f4ff; }
.prep-state:hover, .action-pair > button:hover:enabled, td.actions :deep(.record-actions > button:hover:enabled) { color: #313a9c; border-color: #8799d8; background: #e6ecff; text-decoration: none; }
.action-pair .row-review.pending { color: white; background: var(--accent); border-color: var(--accent); }
.action-pair .row-review.pending:hover { color: white; background: #392fb7; border-color: #392fb7; }
.action-pair > button:disabled, td.actions :deep(.record-actions > button:disabled) { background: #f5f7fa; border-color: #e2e7ef; color: #8794a9; box-shadow: none; cursor: not-allowed; opacity: 1; }
.empty { height: 160px; text-align: center; color: var(--muted); }
.table-footer { border-top: 1px solid var(--rule); padding-left: 18px; justify-content: space-between; }
.class-count { white-space: nowrap; font-size: 12px; color: var(--muted); }
.table-footer :deep(.list-pagination) { border-top: 0; flex-shrink: 1; }
.mobile-sort { display: none; }
@container evaluation (min-width: 1321px) {
  /* Leave both action columns the remaining space for side-by-side buttons. */
  col { width: calc(var(--column-width) * .88); }
  col.process-actions, col.report-actions { width: auto; }
  .action-pair { grid-auto-flow: column; gap: 6px; }
  tbody { --action-height: 32px; }
}
@container evaluation (max-width: 1420px) {
  th, td { padding-inline: 3px; }
  .row-index { display: none; }
  .fields th { font-size: 12px; }
  .student-info { padding-left: 4px; }
  .elapsed { gap: 2px; }
  tbody { --action-width: 62px; }
}
@container evaluation (max-width: 1320px) {
  .table-toolbar { gap: 12px; padding-inline: 14px; }
  .status-tabs { gap: 14px; }
  .batch-actions button { padding-inline: 8px; }
}
@container evaluation (max-width: 1150px) {
  .table-toolbar { flex-wrap: wrap; gap: 10px; padding-block: 12px; }
  .filters { order: 3; width: 100%; }
  .search-field { width: 220px; }
  .filters select { width: 160px; }
  .refresh { margin-left: auto; }
  .status-tabs { min-height: 36px; }
}
@container evaluation (max-width: 1110px) {
  .table-toolbar { padding: 0 12px 12px; }
  .status-tabs { width: 100%; justify-content: space-between; min-height: 44px; gap: 4px; }
  .status-tabs button { height: 44px; gap: 4px; }
  .filters { order: 2; }
  .filters select { width: 36%; }
  .search-field { flex: 1; min-width: 0; }
  .batch-actions { order: 3; flex: 1; justify-content: end; }
  .batch-actions button { min-height: 36px; }
  .batch-actions svg { display: none; }
  .mobile-sort { display: flex; order: 4; color: var(--muted); align-items: center; }
  .mobile-sort select { min-width: 0; background: #fff; }
  .mobile-sort button { width: 30px; height: 34px; justify-content: center; }
  .table-scroll { background: #eef2f7; }
  table, tbody { display: block; min-width: 0; }
  colgroup, thead { display: none; }
  tbody tr { display: grid; grid-template-columns: repeat(12,minmax(0,1fr)); padding: 12px 14px; gap: 10px 4px; background: white; }
  tbody tr + tr { margin-top: 10px; }
  tbody td, tbody td.group-start:not(:first-child) { position: relative; min-width: 0; height: auto; padding: 0; border: none; background: transparent; grid-column: span 4; text-align: left; }
  tbody tr:hover td, tbody tr:focus-within td { background: transparent; }
  td.student, td.class-name { grid-column: span 6; }
  .student-info { padding: 0; }
  .student-id, .student-info strong { overflow-wrap: anywhere; white-space: normal; }
  td.class-name span { display: block; text-align: right; }
  td[data-label]::before { content: attr(data-label); display: block; color: var(--muted); font-size: 12px; font-weight: 400; margin-bottom: 3px; }
  .date-cell time strong { font-size: 13px; }
  tbody td.group-start:not(:first-child), td.group-start + td, td.process-actions { margin-top: 34px; }
  td.group-start::after { content: attr(data-group); position: absolute; left: 0; top: -34px; text-align: left; font-weight: 600; color: var(--group-ink); border-left: 3px solid currentColor; padding: 1px 8px; }
  tbody td.labStart:not(:first-child) { grid-column: span 5; }
  td.process, td.teacher, td.ai { grid-column: span 3; }
  tbody td.simulationStart:not(:first-child), td.simulation-progress, td.simulation-score, td.prep-analysis,
  tbody td.reportSubmission:not(:first-child), td.report-state, td.report-actions { grid-column: span 6; }
  .lab-attempt { justify-items: start; }
  .simulation-progress :deep(.lab-progress) { justify-content: flex-start; }
  .process-score, .lab-score { min-height: 0; }
  tbody { --action-width: 78px; --action-height: 34px; }
  tbody td.actions { padding: 0; }
  td.actions::before { display: none; }
  .action-pair { gap: 5px; justify-content: start; }
  td.empty { grid-column: 1/-1; text-align: center; }
  .class-count { display: none; }
  .table-footer { padding: 0; justify-content: center; }
}
@container evaluation (min-width: 670px) and (max-width: 1110px) {
  .table-toolbar { display: grid; grid-template-columns: 1fr auto; }
  .status-tabs { width: auto; gap: 16px; justify-content: flex-start; }
  .batch-actions { order: 2; }
  .filters { order: 3; }
  .mobile-sort { justify-content: flex-end; }
  tbody tr { grid-template-columns: repeat(24, minmax(0,1fr)); padding: 12px 16px; gap: 6px 0; }
  tbody td.student, tbody td.class-name { grid-column: span 12; }
  .student-info > div { display: flex; align-items: baseline; gap: 12px; }
  .student-id { margin: 0; }
  tbody td[data-label], tbody td.group-start:not(:first-child) {
    grid-column: span 4;
    padding: 6px 2px;
    text-align: center;
    margin: 0;
    background: #f8fafc;
  }
  tbody td.group-start:not(:first-child) { padding-left: 72px; grid-column: span 6; }
  tbody td.group-start::after { left: 0; top: 0; width: 68px; height: 100%; padding: 0; text-align: center; display: grid; place-content: center; background: var(--group-bg); }
  tbody td.simulationStart:not(:first-child) { grid-column: span 8; }
  tbody td.simulation-progress { grid-column: span 6; }
  tbody td.simulation-score, tbody td.prep-analysis { grid-column: span 5; }
  tbody td.labStart:not(:first-child), tbody td.process-actions { grid-column: span 9; }
  tbody td.process, tbody td.report-actions { grid-column: span 6; }
  .lab-attempt { justify-items: center; }
  .simulation-progress :deep(.lab-progress) { justify-content: center; }
  .action-pair { justify-content: center; }
  .process-actions .action-pair { grid-auto-flow: column; }
  td.actions { align-content: center; }
  tbody { --action-height: 30px; }
}
@container evaluation (max-width: 550px) {
  .batch-actions { width: 100%; flex: auto; }
  .batch-actions button { flex: 1; padding-inline: 4px; }
  .mobile-sort { width: 100%; justify-content: end; height: 24px; font-size: 12px; }
  .filters, .batch-actions { gap: 6px; }
}
@media (max-width: 1100px) { .report-table-page { margin: 10px; } }
</style>
