<template>
  <main class="process-detail-page">
    <header class="page-header">
      <button @click="router.push({ name: 'teacher', query: { tab: 'report', exp: detail?.session.experimentCode } })">← 返回报告列表</button>
      <template v-if="detail">
        <h1>{{ detail.session.studentName }}</h1>
        <span>{{ detail.session.studentClass || '未分班' }} · {{ detail.session.experimentName }}</span>
        <div class="total">过程成绩 <strong>{{ detail.assessment.score ?? '待评价' }}</strong><span v-if="detail.assessment.score != null"> / 100</span></div>
      </template>
      <button @click="load" :disabled="loading">刷新</button>
    </header>
    <p v-if="error" class="state" role="alert">{{ error }} <button @click="load">重试</button></p>
    <div v-else-if="loading" class="state">加载中…</div>
    <template v-else-if="detail">
      <div class="detail-body"><nav aria-label="实验步骤"><button v-for="step in detail.assessment.steps" :key="step.stepId" :class="{ active: selectedStep === step.stepId }" :aria-current="selectedStep === step.stepId ? 'step' : undefined" @click="selectedStep = step.stepId"><span>{{ step.stepId }}. {{ step.title }}</span><small>{{ processStatus[step.status] }} · {{ stepScore(step) }} / {{ step.maxScore }}</small></button></nav>
        <section v-if="current" class="step-content"><header><h2>{{ current.title }}</h2><span>{{ processStatus[current.status] }}</span><strong>{{ stepScore(current) }} / {{ current.maxScore }} 分</strong></header>
          <dl><div><dt>提交时间</dt><dd>{{ time(current.record?.submittedAt) }}</dd></div><div><dt>评分教师</dt><dd>{{ current.record?.teacherName || '—' }}</dd></div><div><dt>学生说明</dt><dd>{{ current.record?.studentNote || '—' }}</dd></div><div><dt>教师评语</dt><dd>{{ current.record?.comment || '—' }}</dd></div></dl>
          <h3>提交图片</h3><ProcessEvidenceGallery v-if="images.length" :images="images" /><p v-else class="empty">未提交图片</p>
          <h3>实验数据</h3><ProcessEvidenceTable v-if="table.length" :model-value="table" /><table v-for="record in evidence.data || []" :key="record.id" class="record-table"><caption>{{ record.officialData === false ? '检查记录' : '原始数据' }} · {{ time(record.createdAt) }}</caption><tbody><tr v-for="(value, label) in parseProcessJson(record.valuesJson, {})" :key="label"><th scope="row">{{ fieldLabel(label) }}</th><td>{{ value }}</td></tr></tbody></table><p v-if="!table.length && !evidence.data?.length" class="empty">未提交实验数据</p>
        </section>
      </div>
    </template>
  </main>
</template>
<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { teacherApi } from '../api'
import { parseProcessJson, processImages, processStatus } from '../utils/processAssessment'
import ProcessEvidenceGallery from '../components/experiment/ProcessEvidenceGallery.vue'
import ProcessEvidenceTable from '../components/experiment/ProcessEvidenceTable.vue'
const route = useRoute(), router = useRouter(), detail = ref(null), loading = ref(false), error = ref(''), selectedStep = ref(null)
let generation = 0
const current = computed(() => detail.value?.assessment.steps.find(step => step.stepId === selectedStep.value))
const evidence = computed(() => parseProcessJson(current.value?.record?.evidenceJson, {}))
const images = computed(() => processImages(evidence.value.images))
const table = computed(() => Array.isArray(evidence.value.table) ? evidence.value.table : [])
function fieldLabel(key) {
  const field = current.value?.dataFields?.find(item => item.key === key)
  return field ? field.label + (field.unit ? '（' + field.unit + '）' : '') : key
}
function time(value) { return value ? String(value).replace('T', ' ').slice(0, 19) : '—' }
function stepScore(step) { return ['PASSED', 'REVISION'].includes(step.status) ? step.record?.score ?? '—' : '—' }
async function load() {
  const run = ++generation; loading.value = true; error.value = ''; detail.value = null
  try { const { data } = await teacherApi.processDetail(route.params.sessionId); if (run !== generation) return; detail.value = data; if (!data.assessment.steps.some(step => step.stepId === selectedStep.value)) selectedStep.value = data.assessment.steps[0]?.stepId }
  catch (e) { if (run === generation) error.value = e.response?.data?.message || '过程记录加载失败' }
  finally { if (run === generation) loading.value = false }
}
watch(() => route.params.sessionId, load, { immediate: true })
onUnmounted(() => generation++)
</script>
<style scoped>
.process-detail-page { height:100dvh; display:flex; flex-direction:column; overflow:auto; font-size:14px; color:#1b2a40; background:white }
.page-header,.step-content>header { display:flex; align-items:center; flex-wrap:wrap; gap:10px 16px; padding:10px 18px; border-bottom:1px solid #e4e9f1 }
.page-header h1,.step-content h2 { font-weight:600; font-size:16px; overflow-wrap:anywhere }
.page-header span,.empty,dt,.step-content>header span { color:#53647b }
.total { margin-left:auto }
button { min-height:36px; color:#4f46e5; padding-inline:10px; border:1px solid #d7dfea; border-radius:6px }
button:not(:disabled):hover { background:#f6f8fb }
button:focus-visible { outline:2px solid #818cf8; outline-offset:-2px }
.state { padding:30px; text-align:center }
.detail-body { display:flex; flex:1; min-height:260px }
nav { width:clamp(220px,25vw,340px); border-right:1px solid #e4e9f1; overflow:auto; flex:none }
nav button { display:block; width:100%; text-align:left; padding:12px 16px; color:#1b2a40; border:0; border-bottom:1px solid #e4e9f1; border-radius:0 }
nav button.active { background:#eef2ff; color:#4338ca; box-shadow:inset 3px 0 #4f46e5 }
nav small { display:block; margin-top:4px; font-size:13px; color:#53647b }
.step-content { flex:1; min-width:0; overflow:auto; padding:0 20px 20px; overflow-wrap:anywhere }
.step-content>header { padding:14px 0 }
.step-content>header strong { margin-left:auto }
dl { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); padding:14px 0; border-bottom:1px solid #e4e9f1; gap:14px }
dd { margin-top:5px; white-space:pre-wrap }
h3 { font-weight:600; margin:18px 0 10px }
.record-table { width:100%; margin-bottom:16px }
.record-table caption { color:#53647b; text-align:left; padding:6px 0 }
.record-table th,.record-table td { border:1px solid #e4e9f1; padding:8px 10px; text-align:left }
.record-table th { font-weight:500; width:45%; background:#f6f8fb }
@media(max-width:740px){
  .detail-body { flex-direction:column }
  .page-header { padding:8px 12px; gap:8px }
  .step-content { padding-inline:14px }
  nav { width:100%; display:flex; border-right:0 }
  nav button { width:auto; white-space:nowrap; padding:8px 12px }
  nav button.active { box-shadow:inset 0 -2px #4f46e5 }
  dl { grid-template-columns:1fr }
}
</style>
