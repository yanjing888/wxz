<template>
  <section class="teacher-learning">
    <div class="learning-toolbar"><div class="learning-filters"><label>教学班<select v-model="className" :disabled="loading" aria-label="学习统计教学班" @change="changeClass"><option v-for="name in dashboard?.classes || []" :key="name" :value="name">{{ name }}</option></select></label><input v-model.trim="search" type="search" placeholder="搜索姓名或学号" aria-label="搜索学习统计学生" /></div><div class="toolbar-actions"><button type="button" @click="rulesOpen = true">统计规则</button><button type="button" :disabled="loading" @click="load">刷新</button></div></div>
    <p v-if="error" class="learning-error" role="alert">{{ error }}</p>
    <div v-if="loading && !dashboard" class="learning-empty">加载中…</div>
    <template v-if="dashboard">
      <dl class="learning-stats">
        <div v-for="stat in statCards" :key="stat.key"><dt>{{ stat.label }}</dt><dd>{{ stat.value ?? '—' }}</dd></div>
      </dl>
      <div class="learning-layout">
        <section class="learning-panel radar-panel">
          <header><h2>班级能力雷达</h2></header>
          <LearningRadar :dimensions="dashboard.dimensions" show-bars />
        </section>
        <section class="learning-panel ranking-panel">
          <header><h2>班级排行</h2><span>{{ filtered.length }} 人</span></header>
          <LearningRanking :key="className + search + experimentCode" :rows="filtered" management @select="openDetail" />
        </section>
      </div>
    </template>
    <LearningRulesDialog v-if="rulesOpen" :experiment-scoped="!!experimentCode" @close="rulesOpen = false" />
    <div v-if="detailOpen" class="learning-mask" @click.self="closeDetail" @keydown.esc="closeDetail">
      <section class="learning-dialog student-detail-dialog" role="dialog" aria-modal="true" aria-label="学生学习详情" ref="detailPanel" tabindex="-1">
        <header><div class="student-detail-identity"><span class="student-detail-avatar" aria-hidden="true">{{ (detail?.name || selectedRanking?.name)?.slice(0, 1) || '—' }}</span><div><h2>{{ detail?.name || selectedRanking?.name || '学生详情' }}</h2><p>{{ className }}<span v-if="detail?.username"> · {{ detail.username }}</span></p></div></div><button type="button" @click="closeDetail">关闭</button></header>
        <p v-if="detailError" class="learning-error" role="alert">{{ detailError }}</p>
        <div v-if="detailLoading" class="learning-empty">加载中…</div>
        <template v-else-if="detail">
          <div class="individual-summary">
            <div><span>个人积分</span><strong>{{ detail.totalPoints }}</strong></div>
            <div v-if="simulationRecord"><span>仿真总分 / 100</span><strong>{{ simulationRecord.simulationScore ?? '—' }}</strong></div>
            <div v-else><span>{{ experimentCode ? '报告成绩' : '报告均分' }}</span><strong>{{ detail.averageScore ?? '—' }}</strong></div>
            <div><span>班级排名</span><strong>{{ selectedRanking?.rank || '—' }}</strong></div>
          </div>
          <div class="individual-records">
            <article v-for="record in detailItems" :key="record.code" class="individual-record">
              <header><h3>{{ record.name }}</h3><span class="status-label">{{ recordStatus(record) }}</span></header>
              <ol v-if="!record.simulationOnly" class="record-milestones"><li v-for="step in recordMilestones(record)" :key="step.label" :class="{ completed: step.done }"><span class="milestone-dot"><svg v-if="step.done" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m3 8 3 3 7-7" /></svg></span><strong>{{ step.label }}</strong><span>{{ step.status }}</span></li></ol>
              <dl class="record-dates">
                <div><dt>分配时间</dt><dd>{{ learningDate(record.assignedAt) }}</dd></div>
                <template v-if="record.simulationOnly">
                  <div v-if="experimentCode"><dt>仿真提交</dt><dd>{{ record.simulationScore == null ? '待提交' : '已提交' }}</dd></div>
                  <div v-else><dt>仿真总分 / 100</dt><dd>{{ record.simulationScore ?? '—' }}</dd></div>
                </template>
                <template v-else>
                  <div><dt>实验完成时间</dt><dd>{{ learningDate(record.finishedAt) }}</dd></div>
                  <div><dt>报告截止时间</dt><dd>{{ learningDate(record.dueAt) }}</dd></div>
                  <div><dt>批阅时间</dt><dd>{{ learningDate(record.gradedAt) }}</dd></div>
                </template>
              </dl>
              <section class="individual-points"><h4>积分明细 <span>{{ record.points }} 分</span></h4><div v-if="record.pointItems.length" class="individual-point-list"><div v-for="item in record.pointItems" :key="item.label"><span>{{ item.label }}</span><strong>+{{ item.points }}</strong></div></div><p v-else class="individual-empty">暂无积分记录</p></section>
              <div v-if="!record.simulationOnly && (record.graded || record.reflection)" class="individual-feedback"><section><h4>教师评语</h4><p>{{ record.comment || '暂无评语' }}</p></section><section><h4>学生订正 <span class="status-label" :class="{ complete: record.reflectionCurrent }">{{ record.reflectionCurrent ? '已订正' : record.reflection ? '待更新' : '待订正' }}</span></h4><p>{{ record.reflection || '暂无订正' }}</p><div v-if="record.reflectionAt" class="record-time">{{ learningDate(record.reflectionAt) }}</div></section></div>
            </article>
            <div v-if="!detail.records.length" class="learning-empty">暂无已分配实验</div>
          </div>
          <ListPagination v-model:page="detailPage" v-model:page-size="detailSize" :total="detailTotal" />
          <details class="individual-abilities"><summary>个人能力记录</summary><dl><div v-for="dimension in detailDimensions" :key="dimension.key"><dt>{{ dimension.label }}</dt><dd>{{ dimension.value ?? '—' }}</dd></div></dl></details>
        </template>
      </section>
    </div>
  </section>
</template>
<script setup>
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { learningApi, learningError } from '../../api/learning'
import { learningDate, learningState } from '../../utils/learning'
import LearningRadar from '../learning/LearningRadar.vue'
import LearningRanking from '../learning/LearningRanking.vue'
import LearningRulesDialog from '../learning/LearningRulesDialog.vue'
const props = defineProps({ experimentCode: { type: String, default: '' } })
const dashboard = ref(null), className = ref(''), search = ref(''), loading = ref(false), error = ref(''), rulesOpen = ref(false)
const detailOpen = ref(false), detail = ref(null), detailLoading = ref(false), detailError = ref(''), detailPanel = ref(null)
const selectedRanking = ref(null)
const simulationRecord = computed(() => detail.value?.records.find(record => record.simulationOnly && record.code === props.experimentCode))
const detailDimensions = computed(() => simulationRecord.value
  ? detail.value.dimensions.filter(item => item.key === 'preparation' || item.key === 'execution')
  : detail.value?.dimensions)
const filtered = computed(() => (dashboard.value?.leaderboard || []).filter(row => !search.value || (row.name + ' ' + row.username).toLowerCase().includes(search.value.toLowerCase())))
const statCards = computed(() => dashboard.value ? [
  { key: 'students', label: props.experimentCode ? '已分配人数' : '班级人数', value: dashboard.value.studentCount },
  { key: 'active', label: '已获积分人数', value: dashboard.value.activeCount },
  { key: 'average', label: '平均积分', value: dashboard.value.averagePoints },
  { key: 'highest', label: '最高积分', value: dashboard.value.leaderboard[0]?.points }
] : [])
let sequence = 0, detailSequence = 0
async function load() {
  const run = ++sequence; loading.value = true; error.value = ''
  try { const { data } = await learningApi.teacher(className.value || undefined, props.experimentCode || undefined); if (run !== sequence) return; dashboard.value = data; className.value = data.className }
  catch (e) { if (run === sequence) error.value = learningError(e) }
  finally { if (run === sequence) loading.value = false }
}
function changeClass() { closeDetail(); search.value = ''; dashboard.value = null; load() }
async function openDetail(row) {
  const run = ++detailSequence; const requestedClass = className.value, requestedExperiment = props.experimentCode
  selectedRanking.value = row; detail.value = null; detailError.value = ''; detailLoading.value = true; detailOpen.value = true
  await nextTick(); detailPanel.value?.focus()
  if (run !== detailSequence) return
  try { const { data } = await learningApi.detail(row.userId, requestedClass, requestedExperiment || undefined); if (run === detailSequence) detail.value = data }
  catch (e) { if (run === detailSequence) detailError.value = learningError(e) }
  finally { if (run === detailSequence) detailLoading.value = false }
}
function closeDetail() { detailSequence++; detailOpen.value = false; detail.value = null; selectedRanking.value = null }
function recordStatus(record) {
  if (!record.simulationOnly) return learningState(record.state)
  if (record.finished) return '仿真已通过'
  if (record.simulationScore != null) return '仿真未通过'
  return record.currentTask ? '当前任务' : '待开始'
}
function recordMilestones(record) {
  return [
    { label: '实验准备', done: record.prepared, status: record.prepared ? '已完成' : '未完成' },
    { label: '实物实验', done: record.finished, status: record.finished ? '已完成' : '未完成' },
    { label: '数据记录', done: record.dataRecorded, status: record.dataRecorded ? '已记录' : '未记录' },
    { label: '实验报告', done: record.submitted, status: record.graded ? '已批阅' : record.submitted ? '待批阅' : '未提交' },
    { label: '反馈订正', done: record.reflectionCurrent, status: record.reflectionCurrent ? '已订正' : record.graded ? record.reflection ? '待更新' : '待订正' : '未开始' }
  ]
}
watch(() => props.experimentCode, () => { closeDetail(); dashboard.value = null; load() })
onMounted(load)
onBeforeUnmount(() => { sequence++; detailSequence++ })
const { page: detailPage, pageSize: detailSize, total: detailTotal, items: detailItems } = usePagination(() => detail.value?.records || [], [() => selectedRanking.value?.userId, () => props.experimentCode])
</script>
<style scoped>
.teacher-learning { height:100%; overflow:auto; background:white; font-size:14px; color:#1b2a40 }
.learning-toolbar,.learning-filters,.toolbar-actions,.learning-filters label,.learning-panel>header,.learning-dialog>header { display:flex; gap:10px; align-items:center; flex-wrap:wrap }
.learning-toolbar,.learning-panel>header,.learning-dialog>header { justify-content:space-between; padding:10px 16px; border-bottom:1px solid #e4e9f1 }
button,select,input { max-width:100%; background:white; border:1px solid #d7dfea; border-radius:6px; padding:0 10px; height:36px }
select { max-width:min(260px,64vw) }
button:hover:not(:disabled) { color:#4f46e5; border-color:#a5b4fc }
button:disabled { opacity:.5 }
:is(button,select,input):focus-visible { outline:2px solid #818cf8; outline-offset:2px }
.learning-stats { display:flex; gap:12px 36px; align-items:center; flex-wrap:wrap; padding:12px 16px; border-bottom:1px solid #e4e9f1 }
.learning-stats>div { display:flex; align-items:baseline; gap:10px }
.learning-stats dt,.learning-panel>header span,.record-time,.status-label { color:#53647b }
.learning-stats dd { font-size:18px; font-weight:600 }
.learning-layout { display:grid; grid-template-columns:clamp(295px,30%,420px) minmax(0,1fr) }
.learning-panel { min-width:0 }
.learning-panel h2 { font-size:15px; font-weight:600 }
.radar-panel { border-right:1px solid #e4e9f1 }
.ranking-panel :deep(table),.ranking-panel :deep(th) { font-size:14px }
.learning-mask { position:fixed; inset:0; z-index:140; background:#0f172a66; display:grid; place-items:center; padding:16px }
.learning-dialog { max-height:92dvh; padding:0 18px 18px; overflow:auto; min-width:0; background:white; width:100%; border-radius:10px }
.learning-dialog>header { margin-bottom:12px; padding-inline:0; position:sticky; top:0; z-index:1; background:white }
.learning-error { background:#fff4f4; color:#b42318; padding:10px 16px }
.learning-empty { text-align:center; color:#53647b; padding:40px }
.status-label.complete { color:#087458 }
@media(max-width:880px) {
  .learning-layout { display:flex; flex-direction:column-reverse }
  .radar-panel { border:0; width:min(100%,450px); margin:auto }
  .learning-stats { display:grid; grid-template-columns:1fr 1fr; gap:8px }
  .learning-stats dd { font-size:16px }
}
.student-detail-dialog{max-width:840px}.student-detail-identity{display:flex;align-items:center;gap:12px}.student-detail-avatar{display:grid;place-items:center;width:43px;height:43px;border:1px solid #e0e5f6;border-radius:11px;background:#eef2ff;color: #6366f1;font-size:18px;font-weight:600;flex-shrink:0}.student-detail-identity h2{font-size:17px}.student-detail-identity p{margin:7px 0 0;font-size: 13px;color: #53647b}.individual-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:16px}.individual-summary>div{padding:13px 16px;background:#f8f9fd;border:1px solid #e7ebf4;border-radius:8px}.individual-summary span{font-size: 13px;color: #53647b}.individual-summary strong{display:block;font-size:23px;color: #53647b;font-weight:600;margin-top:7px;font-variant-numeric:tabular-nums}.individual-summary>div:first-child strong{color: #6366f1}.individual-record{border-top:1px solid #e4e9f1;padding:16px 0;margin-bottom:14px}.individual-record>header{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:20px}.individual-record h3{margin:0;font-size:14px;font-weight:600;color: #1b2a40}.record-milestones{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));list-style:none;margin:0 0 18px;padding:0}.record-milestones li{position:relative;display:flex;align-items:center;flex-direction:column;gap:7px;color: #53647b;font-size: 11px}.record-milestones li::before{content:'';position:absolute;left:-50%;right:50%;top:10px;height:1px;background:#e4e9f3;z-index:0}.record-milestones li:first-child::before{display:none}.milestone-dot{display:grid;place-items:center;width:21px;height:21px;border:1px solid #dbe2ed;background:#fff;border-radius:50%;z-index:1}.milestone-dot svg{width:13px;height:13px}.record-milestones strong{font-size: 13px;font-weight:500;color: #53647b}.record-milestones .completed .milestone-dot{color: #6366f1;background:#eef2ff;border-color:#c7d2fe}.record-milestones .completed strong{color: #53647b}.record-dates{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 22px;background:#f8fafc;border-radius:7px;padding:13px 15px;margin:0 0 18px;font-size: 13px}.record-dates>div{display:flex;align-items:center;justify-content:space-between;gap:8px}.record-dates dt{color: #53647b}.record-dates dd{margin:0;color: #53647b;font-variant-numeric:tabular-nums}.individual-record h4{font-size: 13px;color: #53647b;font-weight:600;margin:0 0 12px;display:flex;align-items:center;justify-content:space-between;gap:8px}.individual-points h4>span{color: #6366f1;font-weight:600}.individual-point-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 24px;margin-bottom:4px}.individual-point-list>div{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #f0f2f7;font-size: 13px;color: #53647b}.individual-point-list strong{color: #6366f1;font-weight:500;font-variant-numeric:tabular-nums}.individual-feedback{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:18px}.individual-feedback>section{padding:14px;border:1px solid #e7ebf3;border-radius:8px;background:#fbfcfe}.individual-feedback p{font-size: 13px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere;color: #53647b;margin:0}.individual-empty{font-size: 13px;color: #53647b;padding:12px 0;margin:0}.individual-abilities{padding:13px 15px;border:1px solid #e5e9f2;border-radius:8px;background:#fff}.individual-abilities summary{cursor:pointer;color: #53647b;font-size: 13px}.individual-abilities dl{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin:16px 0 0}.individual-abilities dl>div{display:flex;flex-direction:column;gap:7px;font-size: 13px}.individual-abilities dt{color: #53647b}.individual-abilities dd{margin:0;font-weight:600;color: #6366f1;font-variant-numeric:tabular-nums}@media(max-width:620px){.record-dates,.individual-feedback{grid-template-columns:1fr}.record-dates>div{flex-wrap:wrap}.individual-point-list{gap:0 14px}.individual-record{padding:14px}.record-milestones strong{font-size: 11px}.record-milestones{gap:3px}.individual-summary>div{padding:12px}.individual-summary strong{font-size:21px}.individual-abilities dl{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
