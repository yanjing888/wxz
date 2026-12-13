<template>
  <div class="overview custom-scroll">
    <div class="overview-inner">
      <h1 class="sr-only">我的实验</h1>
      <div v-if="tasks.error" class="notice" role="alert">{{ tasks.error }} <button type="button" @click="load">重新加载</button></div>
      <p v-if="!tasks.loaded && tasks.loading" class="empty" role="status">正在加载已分配的实验…</p>
      <template v-else-if="tasks.loaded">
        <div class="toolbar">
          <div class="filters" role="group" aria-label="按实验状态筛选">
            <button v-for="filter in EXPERIMENT_FILTERS" :key="filter.key" type="button" :aria-pressed="selected === filter.key" :class="{ selected: selected === filter.key }" @click="selected = filter.key">{{ filter.label }} <span>{{ counts[filter.key] }}</span></button>
          </div>
          <div class="toolbar-actions">
            <select v-model="subject" aria-label="实验分类">
              <option value="">全部分类</option>
              <option v-for="group in subjects" :key="group.key" :value="group.key">{{ group.label }}（{{ group.items.length }}）</option>
            </select>
            <label class="search"><span class="sr-only">搜索实验名称或分类</span><input v-model="search" type="search" placeholder="搜索实验名称或分类" /></label>
            <button class="refresh" type="button" :disabled="tasks.loading" @click="load">{{ tasks.loading ? '刷新中…' : '刷新' }}</button>
          </div>
        </div>
        <p v-if="!tasks.items.length" class="empty">暂无已分配的实验，请联系任课教师分配。</p>
        <p v-else-if="!visible.length" class="empty">没有符合条件的实验。<button type="button" @click="selected = 'all'; search = ''; subject = ''">查看全部实验</button></p>
        <section v-for="group in visibleGroups" :key="group.key" class="subject-section">
          <h2 v-if="!subject && group.key !== 'uncategorized'" class="subject-title">{{ group.label }} <span>{{ group.items.length }} 项</span></h2>
          <ul class="experiment-list">
            <li v-for="item in group.items" :key="item.experimentCode" class="experiment-row">
              <div class="experiment-info">
                <h3>{{ item.experimentName }}</h3>
                <div class="metadata">
                  <span class="state" :class="`state-${experimentState(item)}`" :title="experimentState(item) === 'queued' ? '完成前序实验后开放' : undefined">{{ stateLabel(item) }}</span>
                  <span v-if="item.className">{{ item.className }}</span>
                  <span v-if="!item.simulationOnly && item.reportDueAt">报告截止 {{ dateText(item.reportDueAt) }}</span>
                  <span v-if="item.latestSimulation">第 {{ item.latestSimulation.attemptNo }} 次 · 必做项 {{ item.latestSimulation.completedSteps }}/{{ item.latestSimulation.totalSteps }}</span>
                  <span v-else-if="item.simulationOnly">独立仿真</span>
                  <span v-if="!item.simulationOnly && item.gradingCompleted">报告成绩 <strong>{{ item.teacherScore ?? '—' }}</strong></span>
                </div>
                <details v-if="item.instructions" class="instructions">
                  <summary>教师要求</summary><p>{{ item.instructions }}</p>
                </details>
              </div>
              <div v-if="item.simulationOnly" class="simulation-score">
                仿真成绩 <strong>{{ item.simulationScore ?? '—' }}</strong><span v-if="item.simulationScore != null"> 分</span>
              </div>
              <ol v-else class="milestones" aria-label="实验进度">
                <li :class="{ complete: item.preLabCompleted || item.simulationCompleted, active: experimentAction(item)?.to.name === 'prep-simulation' }">预习</li>
                <li :class="{ complete: item.labCompleted, active: item.currentTask && experimentAction(item)?.to.name === 'lab' }">实操</li>
                <li :class="{ complete: item.reportCompleted }">报告</li>
                <li :class="{ complete: item.gradingCompleted }">评价</li>
              </ol>
              <div class="course-links">
                <button v-if="!item.simulationOnly" type="button" @click="guideItem = item">内容与步骤</button>
                <template v-if="!item.simulationOnly && experimentAction(item)?.to.name !== 'prep-simulation'">
                  <router-link v-if="item.currentTask || item.labCompleted" :to="{ name: 'prep-simulation', params: { code: item.experimentCode } }">{{ item.simulationUrl ? '仿真预习' : '仿真未开放' }}</router-link>
                  <span v-else>{{ item.simulationUrl ? '仿真待开始' : '仿真未开放' }}</span>
                </template>
                <router-link v-if="experimentAction(item)" :to="experimentAction(item).to" class="action" :class="{ primary: item.currentTask }">{{ experimentAction(item).label }}</router-link>
              </div>
            </li>
          </ul>
        </section>
        <CourseGuide v-if="guideItem" :item="guideItem" @close="guideItem = null" />
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useTaskStore } from '../../stores/tasks'
import CourseGuide from '../../components/experiment/CourseGuide.vue'
import { groupExperiments, matchesExperiment, subjectKey } from '../../utils/experimentCategories'
import { EXPERIMENT_FILTERS, experimentState, experimentAction, orderedExperiments } from '../../utils/experimentOverview'
const tasks = useTaskStore()
const selected = ref('all'), search = ref('')
const subject = ref(''), guideItem = ref(null)
const subjects = computed(() => groupExperiments(tasks.items))
const matching = computed(() => tasks.items.filter(item =>
  (!subject.value || subjectKey(item.category) === subject.value) && matchesExperiment(item, search.value)))
const counts = computed(() => {
  const result = Object.fromEntries(EXPERIMENT_FILTERS.map(f => [f.key, 0]))
  result.all = matching.value.length
  for (const item of matching.value) result[experimentState(item)]++
  return result
})
const visible = computed(() => orderedExperiments(matching.value).filter(item =>
  selected.value === 'all' || selected.value === experimentState(item)))
const visibleGroups = computed(() => groupExperiments(visible.value, true))
function stateLabel(item) {
  const state = experimentState(item)
  if (item.latestSimulation?.status === 'ENDED') return '待提交'
  if (item.latestSimulation?.status === 'ACTIVE') return item.simulationPassed ? '重做中' : '进行中'
  if (item.simulationOnly && state !== 'queued') return item.simulationPassed ? '已通过' : item.simulationScore != null ? '未通过' : '当前实验'
  if (state === 'current') return item.activeSessionId ? '正在进行' : '当前待开始'
  return EXPERIMENT_FILTERS.find(f => f.key === state).label
}
function dateText(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}
async function load() { try { await tasks.load() } catch { /* Store exposes retryable errors. */ } }
onMounted(load)
</script>

<style scoped>
.overview { overflow:auto; background:#fff; color:#1b2a40; font-size:14px }
.overview-inner { width:100%; max-width:1320px; margin:0 auto; padding:16px 24px 32px }
.toolbar,.filters,.toolbar-actions,.course-links,.metadata,.subject-title { display:flex; align-items:center }
.toolbar { justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:16px }
.filters { gap:4px; overflow-x:auto; white-space:nowrap }
.filters button { min-height:36px; padding:0 10px; border-radius:6px; color:#53647b }
.filters .selected { background:#eef2ff; color:#4338ca; font-weight:600 }
.filters span,.subject-title span { font-size:13px; font-variant-numeric:tabular-nums }
.filters span { margin-left:3px }
.toolbar-actions { gap:8px; min-width:0 }
.toolbar-actions :is(select,input,button) { height:36px; background:white; border:1px solid #d5dce8; border-radius:6px; padding:0 10px; min-width:0 }
.toolbar-actions select { max-width:182px }
.search input { width:188px }
.refresh { white-space:nowrap }
.refresh:disabled { opacity:.6 }
button,input,select,a { outline-offset:2px }
.filters button:not(.selected):hover,.refresh:hover,.experiment-row:hover { background:#f8faff }
.subject-section + .subject-section { margin-top:16px }
.subject-title { gap:10px; padding:8px 12px; font-size:16px; font-weight:600; background:#f5f7fb; border-bottom:1px solid #e4e9f1 }
.subject-title span { color:#53647b; font-weight:400 }
.experiment-row { display:grid; grid-template-columns:minmax(0,1fr) minmax(160px,18%) 332px; align-items:center; gap:20px; padding:14px 12px; border-bottom:1px solid #e4e9f1 }
.experiment-info { overflow-wrap:anywhere }
h3 { font-size:15px; font-weight:600; line-height:1.5 }
.metadata { flex-wrap:wrap; gap:4px 14px; margin-top:5px; color:#53647b; font-size:13px }
.state { font-weight:500 }
.state-current,.instructions summary,.course-links :is(a,button) { color:#4338ca }
.state-report { color:#925514 }
.state-done { color:#16714d }
.instructions summary { cursor:pointer; width:fit-content; line-height:36px }
.instructions p { white-space:pre-wrap; line-height:1.7 }
.simulation-score { color:#53647b; text-align:center; font-variant-numeric:tabular-nums }
.simulation-score strong { font-size:18px; color:#1b2a40; margin-left:4px }
.milestones { display:flex; gap:4px; text-align:center; font-size:13px; color:#53647b }
.milestones li { flex:1; border-top:3px solid #e4e9f1; padding-top:5px }
.milestones .complete { border-color:#3e967b; color:#16714d }
.milestones .active { border-color:#6366f1; color:#4338ca }
.course-links { justify-content:flex-end; gap:16px; white-space:nowrap; color:#53647b }
.course-links :is(button,a) { display:inline-flex; align-items:center; justify-content:center; min-height:36px }
.course-links :is(button,a):not(.action):hover { text-decoration:underline; text-underline-offset:4px }
.action { min-width:112px; text-align:center }
.action { font-weight:500; border:1px solid #c7d2fe; border-radius:6px; padding:0 10px }
.action:hover { background:#eef2ff }
.course-links .primary { color:#fff; background:#4f46e5; border-color:#4f46e5 }
.course-links .primary:hover { background:#4338ca }
.course-links:empty { display:none }
.empty { padding:40px 12px; text-align:center; color:#53647b }
.empty button,.notice button { color:#4338ca; text-decoration:underline; margin-left:8px; min-height:36px }
.notice { padding:6px 12px; background:#fff1ee; color:#a54731; border-radius:6px; margin-bottom:12px }
@media (max-width:1000px) {
  .experiment-row { grid-template-columns:minmax(0,1fr) 320px; gap:12px }
  .simulation-score { grid-row:2; text-align:left }
  .milestones { grid-row:2; width:min(100%,220px) }
  .course-links { grid-column:2; grid-row:1/3 }
}
@media (max-width:700px) {
  .overview-inner { padding:10px 12px 24px }
  .filters,.toolbar-actions { width:100% }
  .toolbar-actions { display:grid; grid-template-columns:minmax(106px,2fr) minmax(0,3fr) auto }
  .toolbar-actions select,.search input { width:100% }
  .toolbar-actions :is(select,input,button),.course-links :is(button,a),.filters button { min-height:44px }
  .toolbar-actions :is(select,input) { padding:0 6px }
  .subject-title { padding:8px }
  .experiment-row { grid-template-columns:minmax(0,1fr); gap:10px; padding:14px 6px }
  .milestones { width:100% }
  .course-links { grid-area:auto; justify-content:space-between; gap:8px; flex-wrap:wrap }
  .action { min-width:0; max-width:110px }
}
</style>
