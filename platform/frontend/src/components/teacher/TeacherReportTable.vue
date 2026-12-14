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
          <input v-model.trim="search" type="search" placeholder="姓名或学号" aria-label="搜索报告名单" />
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
        <button :disabled="loading || !!exporting || !rows.length || (standalone && (!!loadError || !!simulationError || !visibleRows.length))" @click="exportGrades">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/></svg>
          {{ exporting === 'grades' ? '导出中…' : '导出成绩' }}
        </button>
        <button title="导出全部实验报告" :disabled="loading || !!exporting || !submittedCount" @click="emit('export-reports')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 15v6h16v-6"/></svg>
          {{ exporting === 'reports' ? '打包中…' : '导出报告' }}
        </button>
        <button class="primary" :disabled="loading || !submittedCount" @click="emit('review-all')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z"/></svg>
          批量批改
        </button>
      </div>
      <div class="mobile-sort">
        <select v-model="sortField" aria-label="排序依据">
          <option v-for="field in columns.filter(item => item.sort)" :key="field.key" :value="field.sort">{{ field.label }}</option>
        </select>
        <button :aria-label="descending ? '改为升序' : '改为降序'" @click="descending = !descending">{{ descending ? '↓' : '↑' }}</button>
      </div>
    </header>
    <p v-if="exportError" class="export-error" role="alert">{{ exportError }}</p>
    <p v-if="simulationError" class="export-error" role="status">{{ simulationError }}</p>
    <div class="table-scroll" @scroll="closeActions">
      <table aria-label="学生实验评价">
        <thead>
          <tr>
            <th v-for="column in columns" :key="column.key" :class="column.key" scope="col"
              :aria-sort="column.sort === sortField ? (descending ? 'descending' : 'ascending') : undefined">
              <button v-if="column.sort" :title="column.title || column.label" @click="sort(column.sort)">
                {{ column.label }}
                <svg viewBox="0 0 12 16" aria-hidden="true" class="sort-icon">
                  <path d="m3 6 3-3 3 3" :class="{ chosen: sortField === column.sort && !descending }" />
                  <path d="m3 10 3 3 3-3" :class="{ chosen: sortField === column.sort && descending }" />
                </svg>
              </button>
              <template v-else>{{ column.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in reportItems" :key="row.userId + '|' + row.studentClass">
            <td class="student">
              <div class="identity">
                <span class="row-index">{{ String(reportOffset + index + 1).padStart(2, '0') }}</span>
                <div>
                  <strong :title="row.studentName">{{ row.studentName }}</strong>
                  <span class="student-id" :title="row.username">{{ row.username || '—' }}</span>
                  <span class="inline-class" :title="row.studentClass">{{ row.studentClass || '未分班' }}</span>
                </div>
              </div>
            </td>
            <td class="class-name"><span :title="row.studentClass">{{ row.studentClass || '未分班' }}</span></td>
            <td class="simulation-progress" data-label="仿真进度">
              <button v-if="row.latest" class="lab-attempt" :aria-label="row.studentName + '的最近仿真进度'" @click="emit('lab-detail', row, row.latest)">
                <span>第 {{ row.latest.attemptNo }} 次 · {{ statusLabels[row.latestStatus] }}</span>
                <PhysicsLabProgress :attempt="row.latest" />
              </button>
              <template v-else>
                <span :class="progressClass(row.simulation)">{{ progressLabel(row.simulation) }}</span>
                <PhysicsLabProgress v-if="row.simulation?.totalSteps > 0 && row.simulation.completedSteps != null" :attempt="row.simulation" />
              </template>
            </td>
            <td class="simulation-score" data-label="仿真总分">
              <button v-if="row.best" class="lab-score" :title="row.best.passed ? '已通过 · 查看计分记录' : '未通过 · 查看计分记录'" :aria-label="row.studentName + '的仿真详情'" @click="emit('lab-detail', row, row.best)">
                {{ row.simulation.totalScore }}
                <span>第 {{ row.best.attemptNo }} 次</span>
              </button>
              <button v-else-if="row.simulation?.hasResult && row.simulation.totalScore != null" class="lab-score" title="查看仿真详情"
                :aria-label="row.studentName + '的仿真详情'" @click="emit('simulation', row)">{{ row.simulation.totalScore }}</button>
              <span v-else :class="{ missing: row.simulation?.totalScore == null }">{{ row.simulation?.totalScore ?? '—' }}</span>
            </td>
            <td class="prep-analysis" data-label="预习分析">
              <button v-if="standalone ? row.latest : row.simulation?.hasResult" class="prep-state" :aria-label="row.studentName + '的预习分析'"
                @click="standalone ? emit('lab-detail', row, row.latest) : emit('simulation', row)">查看详情</button>
              <span v-else class="missing" :title="simulationError || undefined">—</span>
            </td>
            <td class="process" data-label="过程分">
              <button v-if="sessionId(row)" class="process-score" title="过程考核详情"
                :class="{ ungraded: (row.report?.processScore ?? row.processScore) == null }" @click="emit('process', row)">
                {{ row.report?.processScore ?? row.processScore ?? '待评价' }}
              </button>
              <span v-else class="missing">—</span>
            </td>
            <td class="teacher" data-label="报告分" :class="{ missing: row.report?.teacherScore == null }">{{ row.report?.teacherScore ?? '—' }}</td>
            <td class="ai" data-label="AI 评分" :class="{ missing: row.report?.aiReviewScore == null }">{{ row.report?.aiReviewScore ?? '—' }}</td>
            <td v-for="(stamp, key) in timestamps(row)" :key="key" class="date-cell" :data-label="key">
              <time v-if="stamp" :datetime="stamp" :title="time(stamp)">
                {{ time(stamp).slice(11, 16) }}
                <span>{{ time(stamp).slice(0, 10) }}</span>
              </time>
              <span v-else class="missing">—</span>
            </td>
            <td class="duration" data-label="用时">{{ row.sessionId ? sessionDuration(row.minutesOnSession) : duration(row.latest?.durationSeconds) }}</td>
            <td class="report-state">
              <span class="state" :class="resultStatus(row)">{{ row.report?.gradingCompleted ? '已批改' : row.submitted ? '待批改' : '未提交' }}</span>
            </td>
            <td class="actions">
              <div class="action-links">
                <button class="row-review" :disabled="!row.submitted" @click="emit('review', row)">{{ row.report?.gradingCompleted ? '查看报告' : '去批改' }}</button>
                <button class="more" :aria-label="row.studentName + '的更多操作'" title="更多操作"
                  :popovertarget="menuId + index" @click="placeActions">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
                </button>
                <div :id="menuId + index" popover="auto" class="action-panel" @toggle="trackActions">
                  <button :disabled="!sessionId(row)" @click="closeActions(); emit('process', row)">过程详情</button>
                  <ProcessRecordDownload :disabled="row.report?.status !== 'FINISHED' && row.status !== 'FINISHED'" :session-id="sessionId(row)" teacher compact />
                  <button :disabled="!row.submitted" @click="closeActions(); emit('download', row)">下载报告</button>
                </div>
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
    <div class="table-footer">
      <span class="class-count">{{ visibleClassCount }} 个教学班</span>
      <ListPagination v-model:page="reportPage" v-model:page-size="reportSize" :total="reportTotal" />
    </div>
  </section>
</template>
<script setup>
import ProcessRecordDownload from '../experiment/ProcessRecordDownload.vue'
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
import { computed, ref, useId } from 'vue'
import PhysicsLabProgress from './PhysicsLabProgress.vue'
import { duration, statusLabels } from '../../utils/physicsLabResults.js'
const props = defineProps({ rows: { type: Array, default: () => [] }, standalone: Boolean, hasSimulation: Boolean, loading: Boolean, exporting: String, exportError: String, simulationError: String, loadError: String })
const emit = defineEmits(['review', 'review-all', 'export-grades', 'export-reports', 'process', 'download', 'refresh', 'simulation', 'lab-detail', 'assign'])
const columns = [
  { key: 'student', label: '学生' },
  { key: 'class-name', label: '班级' },
  { key: 'simulation-progress', label: '仿真进度' },
  { key: 'simulation-score', label: '仿真总分', sort: 'totalScore', title: '仿真总分（满分 100）' },
  { key: 'prep-analysis', label: '预习分析' },
  { key: 'process', label: '过程分', sort: 'processScore', title: '过程考核总分' },
  { key: 'teacher', label: '报告分', sort: 'teacherScore', title: '实验报告得分' },
  { key: 'ai', label: 'AI 评分', sort: 'aiReviewScore' },
  { key: 'start', label: '开始时间', sort: 'startTime' },
  { key: 'submit', label: '提交时间', sort: 'reportSubmittedAt', title: '报告提交时间' },
  { key: 'duration', label: '用时' },
  { key: 'report-state', label: '报告状态' },
  { key: 'actions', label: '操作' }
]

function timestamps(row) {
  return { 开始时间: row.startTime, 提交时间: row.submitted ? row.report?.reportSubmittedAt : null }
}
function progressClass(result) {
  if (result?.totalScore != null && result.passed != null) return result.passed ? 'passed' : 'failed'
  return result?.quizDone || result?.hasResult ? 'in-progress' : ''
}

// Native popovers escape the scrolling table and support Escape and outside clicks.
const menuId = useId() + '-evaluation-'
let activePanel
function placeActions(event) {
  const trigger = event.currentTarget
  const rect = trigger.getBoundingClientRect()
  const panel = trigger.nextElementSibling
  const above = window.innerHeight - rect.bottom < 150 && rect.top > 150
  panel.style.right = Math.max(8, window.innerWidth - rect.right) + 'px'
  panel.style.top = above ? 'auto' : rect.bottom + 4 + 'px'
  panel.style.bottom = above ? window.innerHeight - rect.top + 4 + 'px' : 'auto'
}
function trackActions(event) {
  if (event.newState === 'open') activePanel = event.target
  else if (activePanel === event.target) activePanel = null
}
function closeActions() {
  activePanel?.hidePopover()
}

const submittedCount = computed(() => props.rows.filter(row => row.submitted).length)
function progressLabel(result) {
  // A previous completion flag can outlive a newer, unsuccessful submission.
  if (result?.totalScore != null) return result.passed == null ? '已提交' : result.passed ? '已通过' : '未通过'
  if (result?.quizDone) return '待提交挑战'
  if (result?.completed) return '已完成'
  if (result?.hasResult || result?.completedSteps != null) return '进行中'
  if (props.loading || props.simulationError || props.loadError) return '—'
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
  const raw = row.report?.[field] ?? row[field]
  return field.endsWith('Time') || field.endsWith('At') ? (raw ? new Date(raw).getTime() : null) : raw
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
function time(value) { return value ? String(value).replace('T', ' ').slice(0, 19) : '—' }
function sessionDuration(minutes) { if (minutes == null) return '—'; return minutes < 60 ? `${minutes} 分钟` : `${Math.floor(minutes / 60)}时${minutes % 60}分` }
const { page: reportPage, pageSize: reportSize, total: reportTotal, offset: reportOffset, items: reportItems } = usePagination(visibleRows, [search, className, status, sortField, descending])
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
.refresh:hover:not(:disabled), .batch-actions button:hover:not(:disabled), .more:hover, .more:focus-visible { background: #f3f5fc; color: var(--accent); }
.batch-actions .primary { background: #5146d7; color: white; border-color: transparent; }
.batch-actions .primary:disabled { opacity: .55; }
.batch-actions .primary:hover:not(:disabled) { background: #4338bb; color: white; }
.export-error { padding: 8px 18px; background: #fff5f5; color: #b42318; }
.table-scroll { overflow: auto; min-height: 0; flex: 1; }
table { text-align: left; width: 100%; border-spacing: 0; border-collapse: separate; table-layout: fixed; min-width: 1110px; }
th,td { padding: 10px 9px; vertical-align: middle; border-bottom: 1px solid #edf0f5; }
th { height: 45px; position: sticky; top: 0; z-index: 2; background: #f7f9fc; color: #52627a; font-weight: 500; white-space: nowrap; }
th button { display: inline-flex; align-items: center; gap: 2px; min-height: 28px; }
.sort-icon { width: 12px; height: 16px; color: #a0adbf; }
.sort-icon .chosen, th button:hover, th[aria-sort] { color: var(--accent); }
td { height: 65px; background: #fff; line-height: 1.5; }
tbody tr:hover td { background: #f8faff; }
.student { width: 13%; padding-left: 18px; }
.class-name { width: 9%; }
.simulation-progress { width: 10.5%; }
.simulation-score, .prep-analysis, .process, .teacher, .ai, .report-state { text-align: center; }
.simulation-score { width: 8%; }
.prep-analysis { width: 7%; }
.process, .teacher, .ai { width: 6%; }
.start, .submit { width: 8%; }
.duration { width: 7%; }
.report-state { width: 7.5%; }
.actions { width: 10%; padding-right: 14px; text-align: right; }
th.actions { padding-right: 28px; }
.identity, .action-links { display: flex; align-items: center; gap: 10px; }
.identity > div { min-width: 0; }
.identity strong, .student-id, .class-name span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.identity strong { color: #172640; font-size: 14px; font-weight: 600; }
.student-id, .date-cell time span, .lab-score span { display: block; color: var(--muted); font-weight: 400; font-size: 12px; margin-top: 2px; }
.row-index { color: #8997ac; font-size: 12px; min-width: 18px; }
.class-name, .duration { color: #46566d; }
.date-cell { white-space: nowrap; }
.date-cell time { font-weight: 500; }
.lab-attempt { display: grid; gap: 4px; text-align: left; max-width: 100%; }
.lab-attempt > span, .simulation-progress { font-size: 13px; }
.simulation-progress :deep(.lab-progress) { gap: 6px; font-size: 12px; }
.simulation-progress :deep(progress) { width: 56px; min-width: 32px; height: 5px; accent-color: #5248d3; }
.simulation-progress .passed { color: #087052; }
.simulation-progress .failed { color: #b53a2e; }
.simulation-progress .in-progress { color: #975a0b; }
.simulation-score, .process, .teacher, .ai { font-size: 14px; font-weight: 600; }
th.simulation-score, th.process, th.teacher, th.ai { font-size: 13px; font-weight: 500; }
.prep-state, .process-score, .lab-score, .row-review, .empty button { color: var(--accent); min-height: 32px; }
.prep-state:hover, .process-score:hover, .lab-score:hover, .row-review:not(:disabled):hover, .lab-attempt:hover { text-decoration: underline; }
.ungraded { font-size: 13px; font-weight: 400; }
.missing { color: #94a3b8; font-weight: 400; }
.state { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); white-space: nowrap; }
.state::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #a8b3c4; }
.state.graded { color: #0c7257; }
.state.graded::before { background: #18a779; }
.state.pending { color: #a45c09; }
.state.pending::before { background: #e89121; }
.action-links { justify-content: flex-end; gap: 6px; }
.row-review { min-width: 54px; text-align: center; }
.more { width: 30px; height: 30px; display: grid; place-items: center; color: #53627a; border-radius: 5px; }
.more svg { width: 18px; stroke: none; fill: currentColor; }
.action-panel {
  margin: 0;
  position: fixed;
  inset: auto;
  width: 152px;
  max-height: min(250px, 80dvh);
  padding: 5px;
  background: #fff;
  border: 1px solid #dfe5ee;
  border-radius: 8px;
  box-shadow: 0 6px 24px #15264a1f;
  color: var(--ink);
}
.action-panel button, .action-panel :deep(.record-actions > button) { display: block; text-align: left; font-size: 13px; color: inherit; width: 100%; padding: 8px 12px; border-radius: 5px; }
.action-panel :deep(.record-actions) { display: flex; }
.action-panel :deep(button:not(:disabled):hover) { background: #f3f5fc; color: var(--accent); text-decoration: none; }
.action-panel :deep(button:disabled) { color: #99a5b7; }
.empty { height: 160px; text-align: center; color: var(--muted); }
.table-footer { border-top: 1px solid var(--rule); padding-left: 18px; justify-content: space-between; }
.class-count { white-space: nowrap; font-size: 12px; color: var(--muted); }
.table-footer :deep(.list-pagination) { border-top: 0; flex-shrink: 1; }
@container evaluation (max-width: 1250px) {
  th, td { padding-inline: 6px; }
  .student { padding-left: 12px; }
  .identity { gap: 6px; }
  .simulation-progress :deep(progress) { width: 42px; }
  .actions { padding-right: 8px; }
  .status-tabs { gap: 14px; }
  .table-toolbar { gap: 12px; padding-inline: 14px; }
  .batch-actions button { padding-inline: 8px; }
}
@container evaluation (max-width: 1110px) {
  .table-toolbar { flex-wrap: wrap; gap: 10px; padding-block: 12px; }
  .filters { order: 3; width: 100%; }
  .search-field { width: 220px; }
  .filters select { width: 160px; }
  .refresh { margin-left: auto; }
  .status-tabs { min-height: 36px; }
  .student { position: sticky; left: 0; box-shadow: 1px 0 #e6ebf2; z-index: 1; }
  th.student { z-index: 3; }
}
.mobile-sort, .inline-class { display: none; }
@container evaluation (min-width: 791px) and (max-width: 1110px) {
  table { min-width: 958px; }
  .row-index, .class-name { display: none; }
  .inline-class { display: block; color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .simulation-progress { width: 12%; }
  .simulation-score { width: 9%; }
  .process, .teacher, .ai { width: 7%; }
  .actions { position: sticky; right: 0; width: 11%; box-shadow: -1px 0 #e6ebf2; }
  .action-links { gap: 2px; }
  .lab-attempt > span, .date-cell time span, th, th.process, th.teacher, th.ai, th.simulation-score { font-size: 12px; }
}
@container evaluation (max-width: 790px) {
  .table-toolbar { padding: 0 12px 12px; }
  .status-tabs { width: 100%; justify-content: space-between; min-height: 44px; gap: 4px; }
  .status-tabs button { height: 44px; gap: 4px; }
  .filters { order: 2; }
  .filters select { width: 36%; }
  .search-field { flex: 1; min-width: 0; }
  .batch-actions { order: 3; flex: 1; justify-content: end; }
  .batch-actions button { min-height: 36px; }
  .batch-actions svg { display: none; }
  .mobile-sort { display: flex; order: 4; gap: 4px; color: var(--muted); align-items: center; }
  .mobile-sort select { min-width: 0; background: #fff; }
  .mobile-sort button { width: 30px; height: 34px; justify-content: center; }
  .table-scroll { background: #f5f7fa; }
  table, tbody { display: block; min-width: 0; }
  thead { display: none; }
  tbody tr { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); padding: 14px; gap: 12px 8px; background: #fff; }
  tbody tr + tr { margin-top: 8px; }
  .report-table-page tbody td, tbody td.student, tbody td.actions { position: static; min-width: 0; width: auto; height: auto; padding: 0; border: none; box-shadow: none; text-align: left; background: transparent; }
  tbody tr:hover td { background: transparent; }
  td.student { grid-column: 1/3; grid-row: 1; }
  td.report-state { grid-area: 1/3; justify-self: end; }
  td.class-name { grid-column: 1/4; grid-row: 2; margin-top: -6px; }
  td.class-name span { white-space: normal; overflow-wrap: anywhere; }
  td[data-label]::before { content: attr(data-label); display: block; color: var(--muted); font-size: 12px; font-weight: 400; margin-bottom: 4px; }
  .lab-attempt > span, .lab-attempt, .duration { white-space: normal; font-size: 12px; }
  .simulation-progress :deep(.lab-progress) { flex-wrap: wrap; gap: 2px; }
  .row-index { display: none; }
  .identity strong, .student-id { overflow-wrap: anywhere; white-space: normal; }
  .prep-state, .process-score, .lab-score { min-height: 0; }
  td.actions, td.empty { grid-column: 1/-1; }
  .action-links { border-top: 1px solid var(--rule); padding-top: 8px; gap: 12px; }
  .more { width: 38px; height: 36px; }
  .class-count { display: none; }
  .table-footer { padding: 0; justify-content: center; }
}
@container evaluation (max-width: 550px) {
  .batch-actions { width: 100%; flex: auto; }
  .batch-actions button { flex: 1; padding-inline: 4px; }
  .mobile-sort { width: 100%; justify-content: end; height: 24px; font-size: 12px; }
  .filters, .batch-actions { gap: 6px; }
}
@media (max-width: 1100px) { .report-table-page { margin: 10px; } }
</style>
