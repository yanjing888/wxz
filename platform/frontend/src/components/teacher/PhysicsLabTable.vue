<template>
  <section class="physics-table" :aria-label="grades ? '仿真成绩' : '仿真进度'" :aria-busy="busy">
    <header>
      <div class="filters">
        <select v-model="className" aria-label="仿真教学班">
          <option value="">全部教学班</option>
          <option v-for="name in classes" :key="name">{{ name }}</option>
        </select>
        <input v-model.trim="search" type="search" placeholder="搜索姓名、学号" aria-label="搜索仿真学生" />
      </div>
      <div class="actions">
        <button type="button" :disabled="busy" @click="emit('refresh')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6v6h-6M4 18v-6h6M5 8a8 8 0 0 1 13-1l2 4M4 13l2 4a8 8 0 0 0 13-1"/></svg>
          刷新
        </button>
        <button v-if="grades" type="button" class="primary" :disabled="busy || !!error || !total || exporting" @click="download">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
          {{ exporting ? '正在导出…' : '导出成绩' }}{{ !busy && !error && total ? '（' + total + ' 人）' : '' }}
        </button>
      </div>
    </header>
    <div v-if="busy" class="notice" role="status">加载中…</div>
    <div v-else-if="error" class="notice" role="alert">{{ error }} <button @click="load">重试</button></div>
    <div v-else-if="!rows.length" class="notice">暂无已分配学生 <button @click="emit('assign')">分配实验</button></div>
    <template v-else>
      <nav aria-label="仿真状态">
        <button v-for="option in filters" :key="option.key" type="button" :aria-pressed="status === option.key" @click="status = option.key">
          {{ option.label }} <span>{{ option.count }}</span>
        </button>
      </nav>
      <div v-if="exportError" role="alert">{{ exportError }}</div>
      <div class="table-scroll custom-scroll">
        <table>
          <thead><tr>
            <th>姓名</th><th>学号</th><th>教学班</th>
            <th>{{ grades ? '考核结果' : '最近一次' }}</th>
            <th v-if="grades" class="number"><button @click="sort('score')">仿真成绩 / 100 {{ arrow('score') }}</button></th>
            <th>{{ grades ? '计分记录' : '尝试次数' }}</th>
            <th>完成步骤</th>
            <th v-if="!grades" class="number">测量次数</th>
            <th v-if="!grades" class="number">违规次数</th>
            <th>用时</th>
            <th><button @click="sort('time')">{{ grades ? '提交时间' : '更新时间' }} {{ arrow('time') }}</button></th>
            <th>操作</th>
          </tr></thead>
          <tbody>
            <tr v-for="row in items" :key="row.key">
              <td class="name">{{ row.name }}</td>
              <td>{{ row.username }}</td>
              <td>{{ row.studentClass }}</td>
              <td><span class="status" :class="row.status">{{ statusLabels[row.status] }}</span></td>
              <td v-if="grades" class="number score">{{ row.best?.score ?? '—' }}</td>
              <td>{{ grades ? (row.best ? '第 ' + row.best.attemptNo + ' 次' : '—') : row.attempts.length }}</td>
              <td>
                <div v-if="row.current" class="progress">
                  <progress :value="row.current.completedSteps" :max="row.current.totalSteps || 1" aria-label="仿真步骤进度" />
                  {{ row.current.completedSteps }} / {{ row.current.totalSteps }}
                </div>
                <span v-else>—</span>
              </td>
              <td v-if="!grades" class="number">{{ row.current?.recordCount ?? '—' }}</td>
              <td v-if="!grades" class="number" :class="{ warning: row.current?.violationCount }">{{ row.current?.violationCount ?? '—' }}</td>
              <td>{{ duration(row.current?.durationSeconds) }}</td>
              <td>{{ dateTime(row.time) || '—' }}</td>
              <td>
                <button v-if="row.latest" type="button" class="link" :aria-label="row.name + '的仿真详情'" @click="selected = row">查看详情</button>
                <span v-else>—</span>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!total" class="notice">没有符合条件的学生</div>
      </div>
      <ListPagination v-model:page="page" v-model:page-size="pageSize" :total="total" />
    </template>
    <PhysicsLabDetail v-if="selected" :row="selected" :experiment-name="experimentName" @close="selected = null" />
  </section>
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import http from '../../api/http'
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
import PhysicsLabDetail from './PhysicsLabDetail.vue'
import { dateTime, duration, statusLabels, statusOf, studentResults } from '../../utils/physicsLabResults.js'

const props = defineProps({
  students: { type: Array, required: true },
  experimentCode: { type: String, required: true },
  experimentName: { type: String, required: true },
  grades: Boolean,
  loading: Boolean
})
const emit = defineEmits(['refresh', 'assign'])
const attempts = shallowRef([]), selected = shallowRef(null)
const pending = ref(false), error = ref(''), exportError = ref(''), exporting = ref(false)
const busy = computed(() => props.loading || pending.value)
const className = ref(''), status = ref('all'), search = ref('')
const sortBy = ref(''), descending = ref(true)
const rows = computed(() => studentResults(props.students, attempts.value, props.experimentCode))
const classes = computed(() => [...new Set(rows.value.map(row => row.studentClass))].sort())
const matches = computed(() => rows.value.filter(row =>
  (!className.value || row.studentClass === className.value) &&
  (!search.value || [row.name, row.username].some(value => value?.toLowerCase().includes(search.value.toLowerCase())))
).map(row => {
  const current = (props.grades && row.best) || row.latest
  return { ...row, current, status: statusOf(current), time: props.grades ? row.best?.submittedAt : current?.updatedAt }
}))
const filters = computed(() => {
  const order = props.grades ? ['passed', 'failed', 'active', 'ended', 'missing'] : ['active', 'ended', 'passed', 'failed', 'missing']
  return [{ key: 'all', label: '全部', count: matches.value.length }, ...order.map(key => ({
    key, label: statusLabels[key], count: matches.value.filter(row => row.status === key).length
  }))]
})
const visible = computed(() => {
  const list = matches.value.filter(row => status.value === 'all' || row.status === status.value)
  if (!sortBy.value) return list
  const value = row => sortBy.value === 'time' ? (row.time ? new Date(row.time).getTime() : null) : row.best?.score
  return list.sort((left, right) => {
    const a = value(left), b = value(right)
    if (a == null || b == null) return Number(a == null) - Number(b == null)
    return descending.value ? b - a : a - b
  })
})
const { page, pageSize, total, items } = usePagination(visible, [search, className, status, sortBy, descending])
function sort(field) {
  descending.value = sortBy.value === field ? !descending.value : true
  sortBy.value = field
}
function arrow(field) {
  return sortBy.value === field ? (descending.value ? '↓' : '↑') : '↕'
}

let sequence = 0
async function load() {
  const current = ++sequence
  selected.value = null
  error.value = exportError.value = ''
  if (props.loading) return
  pending.value = true
  try {
    const { data } = await http.get('/api/teacher/physics-lab', { params: { experimentCode: props.experimentCode } })
    if (current !== sequence) return
    if (!Array.isArray(data)) throw new Error()
    attempts.value = data
    if (!classes.value.includes(className.value)) className.value = ''
  } catch (e) {
    if (current === sequence) error.value = e.response?.data?.message || '仿真记录加载失败'
  } finally {
    if (current === sequence) pending.value = false
  }
}
watch(() => props.grades, () => { status.value = 'all'; sortBy.value = ''; page.value = 1 })
watch([() => props.loading, () => props.grades, () => props.experimentCode], load, { immediate: true })

async function download() {
  const rows = visible.value, name = props.experimentName, scope = className.value || '全部教学班'
  exporting.value = true
  exportError.value = ''
  try {
    const { exportPhysicsGrades } = await import('./physicsLabWorkbook.js')
    exportPhysicsGrades(name, scope, rows)
  } catch {
    exportError.value = '成绩导出失败，请重试'
  } finally {
    exporting.value = false
  }
}
</script>

<style scoped>
.physics-table {
  display:flex; flex:1; flex-direction:column; min-height:0; overflow:hidden;
  margin:16px 22px 20px; border:1px solid #e2e8f0; border-radius:10px;
  background:white; color:#334155; font-size:14px; font-variant-numeric:tabular-nums;
}
header,.filters,.actions,nav,.actions button,.progress,.status,.notice {display:flex; align-items:center; gap:10px}
header {padding:18px 20px 10px; justify-content:space-between; flex-wrap:wrap}
input,select,.actions button {height:36px; border:1px solid #cbd5e1; border-radius:6px; padding:0 12px; background:#fff}
select {min-width:150px; max-width:280px}
input {width:210px}
.actions button {gap:7px; font-weight:500}
.actions button:hover {background:#f8fafc}
.actions .primary {color:white; background:#4f46e5; border-color:#4f46e5}
.actions .primary:hover {background:#4338ca}
button:disabled {cursor:not-allowed; opacity:.5}
:focus-visible {outline:2px solid #818cf8; outline-offset:2px}
svg {width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linejoin:round; stroke-linecap:round}
nav {overflow-x:auto; flex-shrink:0; padding:0 20px; gap:24px; white-space:nowrap; color:#475569}
nav button {padding:10px 0 12px; border-bottom:2px solid transparent}
nav button[aria-pressed=true] {border-color:currentColor; color:#4f46e5; font-weight:600}
nav span {margin-left:4px}
.table-scroll {flex:1; overflow:auto; border-top:1px solid #e2e8f0}
table {width:100%; white-space:nowrap; border-collapse:separate; border-spacing:0}
th,td {padding:12px; text-align:left; border-bottom:1px solid #edf0f5}
th {position:sticky; top:0; z-index:1; color:#475569; background:#f8fafc; font-size:13px; font-weight:600}
th:first-child,td:first-child {padding-left:20px}
th:last-child,td:last-child {padding-right:20px; text-align:right}
tr:hover td {background:#f8faff}
.name,.score {font-weight:600; color:#0f172a}
.number {text-align:right}
.status {gap:6px; color:#64748b}
.status::before {content:''; width:6px; height:6px; border-radius:50%; background:currentColor}
.active,.notice button,.link {color:#4f46e5}
.passed {color:#047857}
.ended {color:#a16207}
.failed,.warning,[role=alert] {color:#b91c1c}
[role=alert] {padding:8px 20px}
.progress progress {width:60px; height:7px; appearance:none; accent-color:#4f46e5}
progress::-webkit-progress-bar {background:#e2e8f0; border-radius:4px}
progress::-webkit-progress-value {background:#6366f1; border-radius:4px}
.notice {justify-content:center; min-height:140px}
.link:hover,.notice button:hover {text-decoration:underline}
@media(max-width:900px){
  .physics-table {margin:8px}
  header {padding:12px}
  nav {padding:0 12px; gap:18px}
  .filters {flex:1; min-width:min(300px,100%)}
  input,select {min-width:0; width:50%; padding:0 8px}
  .actions {margin-left:auto}
  th,td {padding:12px 9px}
  .table-scroll {min-height:0}
  th:first-child,td:first-child {position:sticky; left:0; padding-left:12px; box-shadow:1px 0 #e2e8f0}
  td:first-child {background:white; max-width:120px; overflow:hidden; text-overflow:ellipsis}
  th:first-child {z-index:2}
  th:last-child,td:last-child {position:sticky; right:0; padding-right:12px; box-shadow:-1px 0 #e2e8f0}
  td:last-child {background:white}
}
</style>
