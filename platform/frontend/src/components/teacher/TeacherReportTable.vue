<template>
  <section class="report-table-page" aria-label="实验评价" :aria-busy="loading">
    <div class="table-toolbar">
      <div class="status-tabs" role="group" aria-label="报告状态"><button v-for="item in statuses" :key="item.key" :class="{ active: status === item.key }" :aria-pressed="status === item.key" @click="status = item.key">{{ item.label }} <span>{{ item.count }}</span></button></div>
      <div class="filters"><div class="search-field"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input v-model.trim="search" type="search" placeholder="搜索姓名、学号" aria-label="搜索报告名单" /></div><select v-model="className" aria-label="报告列表班级"><option value="">全部班级</option><option v-for="name in classes" :key="name">{{ name }}</option></select></div>
      <div class="batch-actions">
        <button class="primary" :disabled="loading || !submittedCount" @click="emit('review-all')"><svg viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z"/></svg>去批改</button>
        <button :disabled="loading || !!exporting || !rows.length || (standalone && (!!loadError || !!simulationError || !visibleRows.length))" @click="exportGrades"><svg viewBox="0 0 24 24"><path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12l6 6m0-6-6 6"/></svg>{{ exporting === 'grades' ? '导出中…' : '导出成绩' }}</button>
        <button :disabled="loading || !!exporting || !submittedCount" @click="emit('export-reports')"><svg viewBox="0 0 24 24"><path d="M12 3v12m-4-4 4 4 4-4M4 15v6h16v-6"/></svg>{{ exporting === 'reports' ? '打包中…' : '导出全部实验报告' }}</button>
        <button class="refresh" @click="emit('refresh')" :disabled="loading"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1"/></svg>{{ loading ? '刷新中…' : '刷新' }}</button>
      </div>
    </div>
    <p v-if="exportError" class="export-error" role="alert">{{ exportError }}</p>
    <p v-if="simulationError" class="export-error" role="status">{{ simulationError }}</p>
    <div class="table-scroll">
      <table><thead><tr><th>序号</th><th class="name">姓名</th><th>学号</th><th>班级</th><th><button @click="sort('startTime')">开始时间 {{ arrow('startTime') }}</button></th><th><button @click="sort('reportSubmittedAt')">报告提交时间 {{ arrow('reportSubmittedAt') }}</button></th><th>实验用时</th>
        <th>仿真进度</th>
        <th><button @click="sort('totalScore')">仿真总分 / 100 {{ arrow('totalScore') }}</button></th>
        <th><button @click="sort('teacherScore')">实验报告得分 {{ arrow('teacherScore') }}</button></th><th><button @click="sort('aiReviewScore')">AI 得分 {{ arrow('aiReviewScore') }}</button></th><th><button @click="sort('processScore')">过程考核总分 {{ arrow('processScore') }}</button></th><th>实验报告状态</th><th class="actions">操作</th></tr></thead>
        <tbody><tr v-for="(row, index) in reportItems" :key="row.userId + '|' + row.studentClass">
          <td class="row-index">{{ String(reportOffset + index + 1).padStart(2, '0') }}</td><td class="name">{{ row.studentName }}</td><td class="student-id">{{ row.username || '—' }}</td><td><span class="class-tag">{{ row.studentClass || '未分班' }}</span></td>
          <td class="date-cell">{{ time(row.startTime) }}</td><td class="date-cell">{{ row.submitted ? time(row.report?.reportSubmittedAt) : '—' }}</td><td class="duration">{{ row.sessionId ? sessionDuration(row.minutesOnSession) : duration(row.latest?.durationSeconds) }}</td>
          <td class="simulation-progress">
            <button v-if="row.latest" class="lab-attempt" :aria-label="row.studentName + '的最近仿真进度'" @click="emit('lab-detail', row, row.latest)">
              <span>第 {{ row.latest.attemptNo }} 次 · {{ statusLabels[row.latestStatus] }}</span>
              <PhysicsLabProgress :attempt="row.latest" />
            </button>
            <template v-else>
              <span>{{ progressLabel(row.simulation) }}</span>
              <PhysicsLabProgress v-if="row.simulation?.totalSteps > 0 && row.simulation.completedSteps != null" :attempt="row.simulation" />
            </template>
          </td>
          <td class="score-cell">
            <button v-if="row.best" class="lab-score" title="查看计分记录" :aria-label="row.studentName + '的仿真详情'" @click="emit('lab-detail', row, row.best)">
              {{ row.simulation.totalScore }}
              <span>第 {{ row.best.attemptNo }} 次 · {{ row.best.passed ? '已通过' : '未通过' }}</span>
            </button>
            <button v-else-if="row.simulation?.hasResult && row.simulation.totalScore != null" class="lab-score" title="查看仿真详情" :aria-label="row.studentName + '的仿真详情'" @click="emit('simulation', row)">
              {{ row.simulation.totalScore }}
            </button>
            <template v-else>{{ row.simulation?.totalScore ?? '—' }}</template>
          </td>
          <td class="score-cell" :class="{ missing: row.report?.teacherScore == null }">{{ row.report?.teacherScore ?? '—' }}</td><td class="score-cell ai-score" :class="{ missing: row.report?.aiReviewScore == null }">{{ row.report?.aiReviewScore ?? '—' }}</td><td class="score-cell"><button v-if="sessionId(row)" class="process-score" :class="{ ungraded: (row.report?.processScore ?? row.processScore) == null }" @click="emit('process', row)">{{ row.report?.processScore ?? row.processScore ?? '待评价' }}</button><span v-else class="missing">—</span></td>
          <td><span class="state" :class="row.report?.gradingCompleted ? 'graded' : row.submitted ? 'pending' : ''"><i />{{ row.report?.gradingCompleted ? '已批改' : row.submitted ? '待批改' : '未提交' }}</span></td>
          <td class="actions"><div class="action-links"><ProcessRecordDownload :disabled="row.report?.status !== 'FINISHED' && row.status !== 'FINISHED'" :session-id="sessionId(row)" teacher compact /><button class="row-review" :disabled="!row.submitted" @click="emit('review', row)">{{ row.report?.gradingCompleted ? '查看报告' : '去批改' }}</button><button class="text-link" :disabled="!sessionId(row)" @click="emit('process', row)">过程详情</button><button class="text-link download-link" :disabled="!row.submitted" @click="emit('download', row)">下载报告</button></div></td>
        </tr><tr v-if="!visibleRows.length"><td colspan="14" class="empty">
          <template v-if="loading">加载中…</template>
          <template v-else-if="standalone && (loadError || simulationError)"><button class="text-link" @click="emit('refresh')">重新加载</button></template>
          <template v-else-if="standalone && !rows.length">暂无已分配学生 <button class="text-link" @click="emit('assign')">分配实验</button></template>
          <template v-else>暂无符合条件的记录</template>
        </td></tr></tbody>
      </table>
    </div>
    <ListPagination v-model:page="reportPage" v-model:page-size="reportSize" :total="reportTotal" />
  </section>
</template>
<script setup>
import ProcessRecordDownload from '../experiment/ProcessRecordDownload.vue'
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
import { computed, ref } from 'vue'
import PhysicsLabProgress from './PhysicsLabProgress.vue'
import { duration, statusLabels } from '../../utils/physicsLabResults.js'
const props = defineProps({ rows: { type: Array, default: () => [] }, standalone: Boolean, hasSimulation: Boolean, loading: Boolean, exporting: String, exportError: String, simulationError: String, loadError: String })
const emit = defineEmits(['review', 'review-all', 'export-grades', 'export-reports', 'process', 'download', 'refresh', 'simulation', 'lab-detail', 'assign'])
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
function exportGrades() {
  if (!props.standalone) return emit('export-grades')
  if (props.loading || props.loadError || props.simulationError || !visibleRows.value.length) return
  emit('export-grades', { rows: visibleRows.value, scope: className.value || '全部教学班' })
}
const sessionId = row => row.report?.sessionId || row.sessionId
function sort(field) { descending.value = sortField.value === field ? !descending.value : true; sortField.value = field }
function arrow(field) { return sortField.value === field ? (descending.value ? '↓' : '↑') : '↕' }
function time(value) { return value ? String(value).replace('T', ' ').slice(0, 19) : '—' }
function sessionDuration(minutes) { if (minutes == null) return '—'; return minutes < 60 ? `${minutes} 分钟` : `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分` }
const { page: reportPage, pageSize: reportSize, total: reportTotal, offset: reportOffset, items: reportItems } = usePagination(visibleRows, [search, className, status, sortField, descending])
</script>
<style scoped>
.report-table-page { display:flex; flex-direction:column; min-height:0; height:100%; background:white; color:#1b2a40; font-size:14px }
.table-toolbar,.status-tabs,.filters,.batch-actions,.search-field { display:flex; align-items:center; flex-wrap:wrap; gap:8px }
.table-toolbar { flex:none; padding:10px 16px; border-bottom:1px solid #e4e9f1; gap:10px 18px }
button { display:inline-flex; align-items:center; justify-content:center; gap:5px; min-height:36px; white-space:nowrap; color:#4f46e5 }
button:disabled { color:#8996a9; cursor:not-allowed }
button:not(:disabled):hover { text-decoration:underline; text-underline-offset:4px }
:is(button,select,input):focus-visible { outline:2px solid #818cf8; outline-offset:-2px }
.status-tabs { gap:14px; flex-wrap:nowrap; overflow:auto }
.status-tabs button { color:#53647b; border-bottom:2px solid transparent }
.status-tabs .active { color:#4f46e5; font-weight:600; border-color:currentColor }
.filters { flex:1 1 300px }
.batch-actions { margin-left:auto }
.batch-actions button,.search-field,select { border:1px solid #d7dfea; border-radius:6px; padding:0 10px; height:36px; color:#1b2a40; background:white }
.batch-actions button.primary { color:white; background:#4f46e5; border-color:#4f46e5 }
.batch-actions button:disabled,.refresh:disabled { opacity:.55 }
input { width:150px; min-width:0; color:#1b2a40 }
select { max-width:160px }
svg { width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round }
.table-scroll { min-height:0; flex:1; overflow:auto }
table { width:100%; border-spacing:0; border-collapse:separate; text-align:left; font-variant-numeric:tabular-nums }
th,td { padding:9px 12px; border-bottom:1px solid #e4e9f1; white-space:nowrap; background:white }
th { padding-block:5px; position:sticky; top:0; z-index:2; background:#f6f8fb; font-weight:600 }
th button { color:inherit }
tbody tr:hover td { background:#f7f9ff }
.name { position:sticky; left:0; z-index:1; max-width:185px; white-space:normal; overflow-wrap:anywhere; min-width:108px }
.student-id,.missing,.date-cell,.duration,.row-index { color:#53647b }
.student-id { font-size:13px }
th.name { z-index:3 }
td.name { font-weight:600 }
.lab-attempt { display:grid; min-width:128px; font-size:13px; text-align:left; justify-content:stretch }
.lab-score { display:grid; gap:2px; min-width:36px }
.lab-score span { color:#53647b; font-size:13px; font-weight:400 }
.date-cell { white-space:normal; min-width:108px; max-width:124px; font-size:13px }
.score-cell { font-weight:600; text-align:center }
.state.graded,.passed { color:#087458 }
.state.pending,.failed { color:#985200 }
.state { white-space:nowrap }
.actions { position:sticky; right:0; border-left:1px solid #e4e9f1 }
th.actions { z-index:3 }
.action-links { display:grid; grid-template-columns:repeat(2,auto); column-gap:14px; justify-content:start }
.action-links :deep(button) { font-size:14px; min-height:36px; padding:0 }
td.actions { padding-block:2px }
.empty { text-align:center; padding:40px; color:#53647b }
.export-error { padding:8px 16px; color:#b42318; background:#fff5f5 }
@media(max-width:860px) {
  .table-toolbar { padding:8px 12px; gap:6px }
  .filters { flex:1 1 100%; min-width:0; flex-wrap:nowrap }
  .search-field { flex:1; min-width:0 }
  input { width:100% }
  select { max-width:32vw }
  .batch-actions { margin-left:0; gap:6px }
  .batch-actions button { padding:0 6px }
  .batch-actions svg,.refresh svg { display:none }
}
@media(max-width:620px) {
  .actions { position:static }
  th.actions { position:sticky; right:auto }
  .table-scroll { min-height:230px }
  .report-table-page { overflow:auto }
  th,td { padding-inline:9px }
  .status-tabs { gap:10px }
}
</style>
