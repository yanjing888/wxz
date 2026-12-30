<template>
  <div class="my-learning">
    <div class="learning-toolbar"><h1>我的学习</h1><div><button type="button" @click="rulesOpen = true">统计规则</button><button type="button" :disabled="loading || saving" @click="load">刷新</button></div></div>
    <p v-if="error" class="learning-error" role="alert">{{ error }}</p>
    <div v-if="loading && !dashboard" class="learning-empty">加载中…</div>
    <template v-if="dashboard">
      <div class="learning-stats"><div><span>已完成实验</span><strong>{{ summary.finishedCount }}<small>/ {{ summary.assignedCount }}</small></strong></div><div><span>报告均分</span><strong>{{ summary.averageScore ?? '—' }}</strong></div><div><span>学习积分</span><strong class="brand-value">{{ summary.totalPoints }}</strong></div><div><span>班级排名</span><strong>{{ dashboard.selfRank || '—' }}</strong></div></div>
      <div class="learning-columns">
        <section class="learning-panel records-panel">
          <nav class="learning-tabs" aria-label="学习记录分类"><button v-for="tab in tabs" :key="tab.key" type="button" :class="{ active: selectedTab === tab.key }" :aria-pressed="selectedTab === tab.key" @click="selectedTab = tab.key">{{ tab.label }}<span v-if="tab.count != null">{{ tab.count }}</span></button></nav>
          <div v-if="!visibleRecords.length" class="learning-empty">{{ selectedTab === 'pending' ? '暂无待办' : selectedTab === 'feedback' ? '暂无教师反馈' : '暂无记录' }}</div>
          <div v-else-if="selectedTab === 'feedback'" class="feedback-list"><article v-for="record in recordItems" :key="record.code"><header><strong>{{ record.name }}</strong><span class="score-tag">{{ record.score == null ? '已批阅' : record.score + ' 分' }}</span></header><p class="teacher-comment">{{ record.comment || '暂无评语' }}</p><div v-if="record.reflection" class="reflection-content"><strong>我的订正</strong><p>{{ record.reflection }}</p><span class="record-status" :class="{ done: record.reflectionCurrent }">{{ record.reflectionCurrent ? '已订正' : '反馈已更新' }}</span></div><footer><span>{{ learningDate(record.gradedAt) }}</span><div><button type="button" @click="openRecord(record)">查看报告</button><button type="button" class="primary" @click="editReflection(record)">{{ record.reflectionCurrent ? '修改订正' : '填写订正' }}</button></div></footer></article></div>
          <div v-else-if="selectedTab === 'points'" class="point-list"><article v-for="record in recordItems" :key="record.code"><header><strong>{{ record.name }}</strong><b>+{{ record.points }}</b></header><div class="point-items"><span v-for="item in record.pointItems" :key="item.label">{{ item.label }}<b>+{{ item.points }}</b></span></div></article></div>
          <div v-else class="record-table-wrap"><table class="record-table"><thead><tr><th>实验</th><th>状态</th><th>{{ selectedTab === 'pending' ? '截止时间' : '完成时间' }}</th><th>积分</th><th></th></tr></thead>
            <tbody><tr v-for="record in recordItems" :key="record.code">
              <td><strong>{{ record.name }}</strong><span class="record-class">{{ record.className }}</span>
                <span v-if="record.simulationScore != null" class="record-class">仿真预习 {{ record.simulationScore }} 分</span>
                <span v-if="record.state === 'SCHEDULED' && record.startAt" class="record-class">计划开放 {{ learningDate(record.startAt) }}</span>
              </td>
              <td><span class="record-status" :class="{ done: record.graded, pending: record.currentTask || record.state === 'REPORT_PENDING' }">
                {{ selectedTab === 'pending' && record.graded ? '待订正' : learningState(record.state) }}
              </span></td>
              <td :class="{ overdue: overdue(record) }">{{ learningDate(selectedTab === 'pending' ? record.dueAt : record.finishedAt) }}</td>
              <td>{{ record.points }}</td>
              <td>
                <button v-if="record.state === 'SCHEDULED'" type="button" class="text-action" disabled>{{ record.startAt ? '未到开放时间' : '待教师开放' }}</button>
                <button v-else-if="record.graded && selectedTab === 'pending'" type="button" class="text-action" @click="editReflection(record)">填写订正</button>
                <button v-else type="button" class="text-action" @click="openRecord(record)">{{ record.finished ? '查看报告' : '进入实验台' }}</button>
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { learningApi, learningError } from '../api/learning'
import { useTaskStore } from '../stores/tasks'
import { feedbackLearning, learningDate, learningState, pendingLearning, recordRoute } from '../utils/learning'
import LearningRadar from '../components/learning/LearningRadar.vue'
import LearningRanking from '../components/learning/LearningRanking.vue'
import LearningRulesDialog from '../components/learning/LearningRulesDialog.vue'
const router = useRouter(), dashboard = ref(null), loading = ref(false), error = ref(''), className = ref(''), selectedTab = ref('pending'), rulesOpen = ref(false)
const reflectionRecord = ref(null), reflectionText = ref(''), reflectionError = ref(''), reflectionInput = ref(null), saving = ref(false)
const summary = computed(() => dashboard.value?.summary)
const records = computed(() => summary.value?.records || [])
const tasks = useTaskStore()
watch(() => tasks.items, () => {
  if (!loading.value && !saving.value && dashboard.value) load()
})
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
.my-learning{overflow:auto!important;display:block!important;background:var(--bg-soft,#f5f7fc);padding:18px 22px;color: #334155;font-size: 13px}.learning-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}.learning-toolbar h1{margin:0;font-size:17px;font-weight:700;color: #0f172a}.learning-toolbar>div{display:flex;gap:8px}button,select,textarea{font:inherit}button{border:1px solid #e4e9f3;border-radius:6px;padding:7px 12px;background:white;color: #64748b;cursor:pointer}button:hover:not(:disabled){border-color:#c7d2fe;color: #4f46e5}button:disabled{opacity:.45;cursor:default}.primary{background:#6366f1;border-color:#6366f1;color:white}.primary:hover:not(:disabled){background:#4f46e5;color:white}.learning-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:18px}.learning-stats>div{padding:17px 20px;background:white;border:1px solid #e4e9f3;border-radius:10px}.learning-stats span{font-size: 12px;color: #64748b}.learning-stats strong{display:block;font-size:27px;color: #0f172a;margin-top:9px;font-weight:700;font-variant-numeric:tabular-nums}.learning-stats small{font-size: 13px;font-weight:400;margin-left:6px;color: #64748b}.learning-stats .brand-value{color: #6366f1}.learning-columns{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:18px;align-items:start}.learning-panel{background:#fff;border:1px solid #e4e9f3;border-radius:10px;min-width:0;overflow:hidden}.learning-sidebar{display:flex;flex-direction:column;gap:18px}.learning-tabs{display:flex;padding:0 18px;gap:22px;border-bottom:1px solid #e4e9f3;overflow:auto}.learning-tabs button{display:flex;gap:6px;align-items:center;white-space:nowrap;border:0;border-radius:0;border-bottom:2px solid transparent;padding:16px 0;background:transparent;font-size: 13px}.learning-tabs button.active{border-color:#6366f1;color: #4f46e5;font-weight:600}.learning-tabs button span{font-size: 10px;padding:1px 5px;border-radius:4px;background:#f1f5f9;color: #64748b}.learning-tabs button.active span{background:#eef2ff;color: #6366f1}.panel-heading{display:flex;align-items:center;justify-content:space-between;padding:15px 18px;border-bottom:1px solid #eef2f7;gap:10px}.panel-heading h2{margin:0;color: #334155;font-size:14px;font-weight:600}.panel-heading select{max-width:180px;min-width:0;border:1px solid #e4e9f3;border-radius:6px;padding:5px 8px;background:white;color: #64748b;font-size: 12px}.ranking-panel :deep(.learning-ranking){max-height:350px}.learning-empty{padding:65px 20px;color: #64748b;text-align:center;font-size: 13px}.record-table-wrap{overflow:auto}.record-table{width:100%;border-collapse:collapse;font-size: 12px}.record-table th{text-align:left;background:#f8fafc;color: #64748b;font-weight:500;padding:13px 18px;white-space:nowrap}.record-table td{padding:17px 18px;border-top:1px solid #eef2f7;vertical-align:middle}.record-table td strong{font-size: 13px;font-weight:600;color: #334155;min-width:150px;display:block}.record-class{display:block;margin-top:6px;font-size: 11px;color: #64748b}.record-status{display:inline-block;padding:4px 8px;border-radius:5px;white-space:nowrap;background:#f1f5f9;color: #64748b;font-size: 11px}.record-status.done{color: #047857;background:#ecfdf5}.record-status.pending{color: #b45309;background:#fffbeb}.record-table .overdue{color: #dc2626}.text-action{border:0;background:transparent;color: #6366f1;padding:4px 0;white-space:nowrap}.feedback-list article,.point-list article{padding:20px;border-bottom:1px solid #eef2f7}.feedback-list article:last-child,.point-list article:last-child{border:0}.feedback-list article>header,.point-list header{display:flex;justify-content:space-between;align-items:center;gap:14px}.feedback-list strong,.point-list strong{font-size: 13px;font-weight:600}.score-tag{white-space:nowrap;background:#eef2ff;border-radius:5px;padding:4px 8px;font-size: 12px;color: #6366f1}.teacher-comment{line-height:1.9;color: #475569;margin:15px 0;white-space:pre-wrap;overflow-wrap:anywhere}.feedback-list footer{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:18px}.feedback-list footer>span{color: #64748b;font-size: 11px}.feedback-list footer>div{display:flex;gap:8px}.reflection-content{background:#f8fafc;border:1px solid #eef2f7;border-radius:8px;padding:14px}.reflection-content>strong{color: #64748b;font-size: 12px}.reflection-content p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8;margin:8px 0 10px}.point-list header b{color: #6366f1;font-size:17px}.point-items{display:flex;flex-wrap:wrap;gap:10px;margin-top:15px}.point-items>span{border:1px solid #e4e9f3;border-radius:6px;padding:7px 10px;color: #64748b;font-size: 12px}.point-items b{margin-left:12px;color: #6366f1;font-weight:500}.learning-error{padding:12px;background:#fef2f2;color: #dc2626;border-radius:7px;margin:0 0 14px}.learning-mask{position:fixed;inset:0;z-index:140;display:flex;align-items:center;justify-content:center;padding:20px;background:#0f172a66}.learning-dialog{width:100%;max-width:600px;max-height:88vh;overflow:auto;background:white;border-radius:12px;padding:24px;box-shadow:0 12px 40px #0f172a26}.learning-dialog header{display:flex;align-items:center;justify-content:space-between}.learning-dialog h2{font-size:17px;font-weight:600;margin:0}.learning-dialog h3{font-size:14px;font-weight:600;margin:20px 0}.learning-dialog label{display:block;font-size: 13px;font-weight:600;margin:16px 0 10px}.dialog-comment{background:#f8fafc;padding:12px;border-radius:7px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}.learning-dialog textarea{width:100%;box-sizing:border-box;border:1px solid #dbe2ec;border-radius:7px;resize:vertical;padding:12px;line-height:1.8}.learning-dialog footer{display:flex;justify-content:space-between;align-items:center;margin-top:18px}.learning-dialog footer span{color: #64748b;font-size: 12px}:is(button,select,textarea):focus-visible{outline:2px solid #a5b4fc;outline-offset:2px}@media(max-width:1100px){.learning-columns{grid-template-columns:minmax(0,1fr) 300px}.learning-tabs{gap:16px}.record-table :is(th,td){padding:13px 12px}}@media(max-width:850px){.my-learning{padding:14px}.learning-columns{grid-template-columns:1fr}.learning-sidebar{display:grid;grid-template-columns:1fr 1fr;align-items:start}.learning-stats{gap:10px}.learning-stats>div{padding:14px}.learning-tabs{gap:20px}}@media(max-width:560px){.learning-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.learning-sidebar{grid-template-columns:1fr}.learning-toolbar h1{font-size:15px}.learning-tabs{gap:16px;padding:0 12px}.learning-tabs button{font-size: 12px}.feedback-list footer{align-items:flex-start;flex-direction:column}.learning-dialog{padding:18px}}
</style>
