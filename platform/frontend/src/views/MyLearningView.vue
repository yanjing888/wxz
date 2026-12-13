<template>
  <div class="my-learning">
    <h1 class="sr-only">我的学习</h1>
    <div class="learning-toolbar">
      <dl v-if="dashboard" class="learning-stats">
        <div><dt>已完成实验</dt><dd>{{ summary.finishedCount }}<small>/ {{ summary.assignedCount }}</small></dd></div>
        <div><dt>报告均分</dt><dd>{{ summary.averageScore ?? '—' }}</dd></div>
        <div><dt>学习积分</dt><dd class="brand-value">{{ summary.totalPoints }}</dd></div>
        <div><dt>班级排名</dt><dd>{{ dashboard.selfRank || '—' }}</dd></div>
      </dl>
      <div class="tools">
        <button type="button" @click="rulesOpen = true">统计规则</button>
        <button type="button" :disabled="loading || saving" @click="load">{{ loading ? '刷新中…' : '刷新' }}</button>
      </div>
    </div>
    <p v-if="error" class="learning-error" role="alert">{{ error }}</p>
    <div v-if="loading && !dashboard" class="learning-empty" role="status">加载中…</div>
    <template v-if="dashboard">
      <div class="learning-columns">
        <section class="learning-panel records-panel">
          <nav class="learning-tabs" aria-label="学习记录分类"><button v-for="tab in tabs" :key="tab.key" type="button" :class="{ active: selectedTab === tab.key }" :aria-pressed="selectedTab === tab.key" @click="selectedTab = tab.key">{{ tab.label }}<span v-if="tab.count != null">{{ tab.count }}</span></button></nav>
          <div v-if="!visibleRecords.length" class="learning-empty">{{ selectedTab === 'pending' ? '暂无待办' : selectedTab === 'feedback' ? '暂无教师反馈' : '暂无记录' }}</div>
          <div v-else-if="selectedTab === 'feedback'" class="feedback-list"><article v-for="record in recordItems" :key="record.code"><header><strong>{{ record.name }}</strong><span class="score-tag">{{ record.score == null ? '已批阅' : record.score + ' 分' }}</span></header><p class="teacher-comment">{{ record.comment || '暂无评语' }}</p><div v-if="record.reflection" class="reflection-content"><strong>我的订正</strong><p>{{ record.reflection }}</p><span class="record-status" :class="{ done: record.reflectionCurrent }">{{ record.reflectionCurrent ? '已订正' : '反馈已更新' }}</span></div><footer><span>{{ learningDate(record.gradedAt) }}</span><div><button type="button" @click="openRecord(record)">查看报告</button><button type="button" class="primary" @click="editReflection(record)">{{ record.reflectionCurrent ? '修改订正' : '填写订正' }}</button></div></footer></article></div>
          <div v-else-if="selectedTab === 'points'" class="point-list"><article v-for="record in recordItems" :key="record.code"><header><strong>{{ record.name }}</strong><b>+{{ record.points }}</b></header><div class="point-items"><span v-for="item in record.pointItems" :key="item.label">{{ item.label }}<b>+{{ item.points }}</b></span></div></article></div>
          <div v-else class="record-table-wrap"><table class="record-table"><thead><tr><th>实验</th><th>状态</th><th>{{ selectedTab === 'pending' ? '截止时间' : '完成时间' }}</th><th>积分</th><th></th></tr></thead>
            <tbody><tr v-for="record in recordItems" :key="record.code">
              <td><strong>{{ record.name }}</strong><span class="record-class">{{ record.className }}</span></td>
              <td><span class="record-status" :class="{ done: record.graded || record.state === 'SIMULATION_PASSED', pending: record.currentTask || record.state === 'REPORT_PENDING' }">
                {{ selectedTab === 'pending' && record.graded && !record.simulationOnly ? '待订正' : learningState(record.state) }}
                <template v-if="record.simulationOnly && record.simulationScore != null"> · {{ record.simulationScore }} 分</template>
              </span></td>
              <td :class="{ overdue: overdue(record) }"><span class="mobile-label">{{ selectedTab === 'pending' ? '截止' : '完成' }}</span>{{ learningDate(selectedTab === 'pending' ? record.dueAt : record.finishedAt) }}</td>
              <td><span class="mobile-label">积分</span>{{ record.points }}</td>
              <td>
                <button v-if="record.simulationOnly" type="button" class="text-action" :disabled="record.state === 'QUEUED'" @click="openRecord(record)">{{ record.state === 'QUEUED' ? '待开始' : record.simulationScore == null ? '进入仿真' : '查看成绩' }}</button>
                <button v-else-if="record.graded && selectedTab === 'pending'" type="button" class="text-action" @click="editReflection(record)">填写订正</button>
                <button v-else type="button" class="text-action" :disabled="record.state === 'QUEUED'" @click="openRecord(record)">{{ record.finished ? '查看报告' : record.currentTask ? '继续学习' : '待开始' }}</button>
              </td>
            </tr></tbody>
          </table></div>
          <ListPagination v-model:page="recordPage" v-model:page-size="recordSize" :total="recordTotal" />
        </section>
        <aside class="learning-sidebar"><section class="learning-panel"><header class="panel-heading"><h2>能力雷达</h2></header><LearningRadar :dimensions="summary.dimensions" /></section><section class="learning-panel ranking-panel"><header class="panel-heading"><h2>班级排行</h2><select v-model="className" :disabled="loading || saving" aria-label="选择排行班级" @change="load"><option v-for="name in dashboard.classes" :key="name" :value="name">{{ name }}</option></select></header><LearningRanking :pagination-key="className" :rows="dashboard.leaderboard" /></section></aside>
      </div>
    </template>
    <LearningRulesDialog v-if="rulesOpen" @close="rulesOpen = false" />
    <div v-if="reflectionRecord" class="learning-mask" @click.self="closeReflection" @keydown.esc="closeReflection"><form class="learning-dialog" role="dialog" aria-modal="true" aria-label="反馈订正" @submit.prevent="saveReflection"><header><h2>反馈订正</h2><button type="button" :disabled="saving" @click="closeReflection">关闭</button></header><h3>{{ reflectionRecord.name }}</h3><label>教师评语</label><p class="dialog-comment">{{ reflectionRecord.comment || '暂无评语' }}</p><label for="learning-reflection">订正内容</label><textarea ref="reflectionInput" id="learning-reflection" v-model.trim="reflectionText" required maxlength="2000" rows="7" :disabled="saving" /><p v-if="reflectionError" class="learning-error" role="alert">{{ reflectionError }}</p><footer><span>{{ reflectionText.length }} / 2000</span><button type="submit" class="primary" :disabled="saving || !reflectionText">{{ saving ? '提交中…' : '提交订正' }}</button></footer></form></div>
  </div>
</template>
<script setup>
import ListPagination from '../components/common/ListPagination.vue'
import { usePagination } from '../composables/usePagination'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { learningApi, learningError } from '../api/learning'
import { feedbackLearning, learningDate, learningState, pendingLearning, recordRoute } from '../utils/learning'
import LearningRadar from '../components/learning/LearningRadar.vue'
import LearningRanking from '../components/learning/LearningRanking.vue'
import LearningRulesDialog from '../components/learning/LearningRulesDialog.vue'
const router = useRouter(), dashboard = ref(null), loading = ref(false), error = ref(''), className = ref(''), selectedTab = ref('pending'), rulesOpen = ref(false)
const reflectionRecord = ref(null), reflectionText = ref(''), reflectionError = ref(''), reflectionInput = ref(null), saving = ref(false)
const summary = computed(() => dashboard.value?.summary)
const records = computed(() => summary.value?.records || [])
const tabs = computed(() => [{ key: 'pending', label: '待办任务', count: pendingLearning(records.value).length }, { key: 'feedback', label: '反馈订正', count: feedbackLearning(records.value).length }, { key: 'records', label: '实验记录' }, { key: 'points', label: '积分明细' }])
const visibleRecords = computed(() => selectedTab.value === 'pending' ? pendingLearning(records.value) : selectedTab.value === 'feedback' ? feedbackLearning(records.value).slice().reverse() : selectedTab.value === 'points' ? records.value.filter(r => r.points > 0) : records.value)
let sequence = 0
async function load() {
  const run = ++sequence; loading.value = true; error.value = ''
  try { const { data } = await learningApi.student(className.value || undefined); if (run !== sequence) return; dashboard.value = data; className.value = data.className }
  catch (e) { if (run === sequence) { error.value = learningError(e); if (dashboard.value) className.value = dashboard.value.className } }
  finally { if (run === sequence) loading.value = false }
}
function openRecord(record) { router.push(recordRoute(record)) }
function overdue(record) { return !record.submitted && record.dueAt && new Date(record.dueAt) < new Date() }
async function editReflection(record) { reflectionRecord.value = record; reflectionText.value = record.reflection || ''; reflectionError.value = ''; await nextTick(); reflectionInput.value?.focus() }
function closeReflection() { if (!saving.value) reflectionRecord.value = null }
async function saveReflection() {
  if (saving.value || !reflectionText.value.trim()) return
  saving.value = true; reflectionError.value = ''
  try { await learningApi.reflect(reflectionRecord.value.code, reflectionText.value.trim(), reflectionRecord.value.feedbackRevision); reflectionRecord.value = null; await load() }
  catch (e) { reflectionError.value = learningError(e) }
  finally { saving.value = false }
}
onMounted(load)
onBeforeUnmount(() => { sequence++ })
const { page: recordPage, pageSize: recordSize, total: recordTotal, items: recordItems } = usePagination(visibleRecords, [selectedTab, className])
</script>
<style scoped>
.my-learning { overflow:auto; display:block!important; background:white; padding:16px 24px 32px; color:#1b2a40; font-size:14px }
.learning-toolbar,.learning-columns,.learning-error { max-width:1280px; margin-inline:auto }
.learning-toolbar,.tools,.panel-heading,.learning-tabs,.feedback-list :is(header,footer),.point-list header,.learning-dialog :is(header,footer) { display:flex; align-items:center; gap:10px }
.learning-toolbar,.panel-heading,.feedback-list :is(header,footer),.point-list header,.learning-dialog :is(header,footer) { justify-content:space-between }
.learning-toolbar { padding-bottom:14px; border-bottom:1px solid #e4e9f1; margin-bottom:6px }
.tools { flex-shrink:0; gap:8px }
button,select,textarea { font:inherit }
button,select { min-height:36px; border:1px solid #d5dce8; border-radius:6px; padding:4px 12px; background:white; color:#53647b }
button:hover:not(:disabled) { border-color:#c7d2fe; color:#4338ca }
button:disabled { opacity:.55; cursor:default }
.primary { background:#4f46e5; border-color:#4f46e5; color:white }
.primary:hover:not(:disabled) { background:#4338ca; color:white }
.learning-stats { flex:1; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; font-variant-numeric:tabular-nums }
.learning-stats>div { padding-left:18px; border-left:1px solid #e4e9f1 }
.learning-stats>div:first-child { padding:0; border:none }
.learning-stats dt,.learning-stats small { font-size:13px; font-weight:400; color:#53647b }
.learning-stats dd { font-size:22px; font-weight:600; margin-top:2px }
.learning-stats small { margin-left:6px }
.brand-value,.point-list b { color:#4f46e5 }
.learning-columns { display:grid; grid-template-columns:minmax(0,1fr) 336px; gap:20px; align-items:start }
.learning-panel { min-width:0 }
.learning-sidebar { display:grid; gap:12px; padding-left:18px; border-left:1px solid #e4e9f1 }
.learning-tabs { gap:22px; border-bottom:1px solid #e4e9f1; overflow-x:auto }
.learning-tabs button { display:flex; gap:5px; align-items:baseline; white-space:nowrap; border:0; border-radius:0; border-bottom:2px solid transparent; padding:12px 0 }
.learning-tabs button.active { border-color:#4f46e5; color:#4338ca; font-weight:600 }
.learning-tabs span { font-size:13px; font-variant-numeric:tabular-nums }
.panel-heading { min-height:47px; border-bottom:1px solid #e4e9f1 }
.panel-heading h2 { font-size:15px; font-weight:600 }
.panel-heading select { max-width:70%; padding-inline:8px }
.ranking-panel :deep(.learning-ranking) { max-height:350px }
.learning-empty { padding:40px 12px; color:#53647b; text-align:center }
.record-table-wrap { overflow:auto }
.record-table { width:100%; border-collapse:collapse }
.record-table th { text-align:left; background:#f5f7fb; color:#53647b; font-weight:500; padding:10px 12px; white-space:nowrap }
.record-table td { padding:10px 12px; border-bottom:1px solid #e4e9f1; vertical-align:middle }
.record-table td:first-child { min-width:130px; overflow-wrap:anywhere }
.record-class { display:block; margin-top:3px; font-size:13px; color:#53647b }
.mobile-label { display:none }
.record-status,.score-tag { display:inline-block; padding:3px 7px; border-radius:4px; white-space:nowrap; font-size:13px; background:#f1f5f9; color:#53647b }
.record-status.done { color:#047857; background:#ecfdf5 }
.record-status.pending { color:#92400e; background:#fffbeb }
.overdue { color:#be123c }
.text-action { border:0; color:#4338ca; padding:4px 0; white-space:nowrap }
.feedback-list article,.point-list article { padding:16px 4px; border-bottom:1px solid #e4e9f1; overflow-wrap:anywhere }
.score-tag { color:#4338ca; background:#eef2ff }
.teacher-comment,.reflection-content p,.dialog-comment { line-height:1.75; margin:10px 0; white-space:pre-wrap; overflow-wrap:anywhere }
.feedback-list footer,.learning-dialog footer { margin-top:12px; color:#53647b; flex-wrap:wrap }
.feedback-list footer>div { display:flex; gap:8px }
.reflection-content,.dialog-comment { background:#f8fafc; border-radius:6px; padding:10px 12px }
.reflection-content>strong { font-size:13px; color:#53647b }
.point-list header b { font-size:16px }
.point-items { display:flex; flex-wrap:wrap; gap:8px 18px; margin-top:10px; color:#53647b }
.point-items b { margin-left:6px; font-weight:500 }
.learning-error { padding:12px; background:#fef2f2; color:#be123c; border-radius:6px; margin-bottom:14px }
.learning-mask { position:fixed; inset:0; z-index:140; display:grid; place-items:center; padding:16px; background:#0f172a66 }
.learning-dialog { width:100%; max-width:600px; max-height:88dvh; overflow:auto; background:white; border-radius:10px; padding:20px }
.learning-dialog h2 { font-size:17px; font-weight:600 }
.learning-dialog h3 { font-weight:600; margin:12px 0 }
.learning-dialog label { display:block; color:#53647b; margin:10px 0 6px }
.learning-dialog textarea { width:100%; border:1px solid #d5dce8; border-radius:6px; resize:vertical; padding:10px; line-height:1.7 }
:is(button,select,textarea):focus-visible { outline:2px solid #a5b4fc; outline-offset:2px }
@media(max-width:1050px) {
  .my-learning { padding:14px }
  .learning-columns { grid-template-columns:minmax(0,1fr) 300px; gap:14px }
  .learning-sidebar { padding-left:12px }
  .record-table :is(th,td) { padding:10px 8px }
}
@media(max-width:880px) {
  .learning-columns { grid-template-columns:minmax(0,1fr) }
  .learning-sidebar { grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start; border:0; padding:0 }
}
@media(max-width:640px) {
  .my-learning { padding:12px }
  button,select { min-height:44px }
  .learning-sidebar { grid-template-columns:minmax(0,1fr) }
  .learning-toolbar { flex-wrap:wrap; padding-bottom:8px }
  .learning-stats { flex-basis:100%; gap:6px }
  .learning-stats>div { padding-left:6px }
  .learning-stats dt,.learning-stats small { font-size:12px }
  .learning-stats dd { font-size:18px }
  .learning-stats small { margin-left:3px }
  .tools { margin-left:auto }
  .learning-tabs { gap:14px }
  .record-table,.record-table tbody { display:block }
  .record-table thead { @apply sr-only }
  .record-table tr { display:grid; grid-template-columns:minmax(0,1fr) auto auto; gap:4px 12px; align-items:center; padding:12px 0 6px; border-bottom:1px solid #e4e9f1 }
  .record-table td { border:0; padding:0; font-size:13px }
  .record-table td:first-child { grid-column:1/3; min-width:0; font-size:14px }
  .mobile-label { display:inline; color:#53647b; margin-right:4px }
  .record-table td:last-child { text-align:right }
  .learning-dialog { padding:14px }
}
</style>
