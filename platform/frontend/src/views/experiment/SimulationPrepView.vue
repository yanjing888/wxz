<template>
  <div class="sim-page flex flex-col flex-1 min-h-0 bg-white">
    <div v-if="syncMessage" class="sync-status" :class="{ failed: syncError }" role="status">
      {{ syncMessage }}
      <button v-if="syncError" type="button" :disabled="saving" @click="syncResult">重试同步</button>
    </div>
    <div v-if="loadError" class="sim-placeholder flex-1 flex items-center justify-center px-6">
      <div class="placeholder-box">
        <p class="placeholder-title">加载失败</p>
        <p class="placeholder-text" role="alert">{{ loadError }}</p>
        <button type="button" class="btn-enter mt-4" @click="load">重新加载</button>
      </div>
    </div>

    <div v-else-if="viewMode === 'unavailable'" class="sim-placeholder flex-1 flex items-center justify-center px-6">
      <div class="placeholder-box">
        <p class="placeholder-title">{{ experimentName }} 仿真尚未开放</p>
        <button type="button" class="btn-enter mt-4" @click="enterLab">进入实验台</button>
      </div>
    </div>

    <p v-else-if="viewMode === 'loading'" role="status" class="m-auto text-ink-muted">正在读取仿真配置…</p>
    <iframe
      v-else
      ref="frameRef"
      class="sim-frame flex-1 min-h-0 w-full border-0"
      :src="simulationUrl"
      :title="simulationTitle"
      allow="fullscreen"
      @load="requestResult"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { experimentApi, studentExperimentApi } from '../../api'
import { rememberVisit } from '../../utils/experimentFlow'
const route = useRoute()
const router = useRouter()
const code = computed(() => String(route.params.code || '').trim())
const experimentName = ref('')
const simulationUrl = ref('')
const simulationTitle = ref('')
const simulationCompleted = ref(false)
const viewMode = ref('loading')
const saving = ref(false)
const loadError = ref('')
const frameRef = ref(null)
const syncMessage = ref(''), syncError = ref(false)
let pendingResult = null
let retryTimer = null, disposed = false

function requestResult() {
  frameRef.value?.contentWindow?.postMessage({ type: 'wxz-request-simulation-result' }, window.location.origin)
}

async function syncResult() {
  clearTimeout(retryTimer)
  if (disposed) return
  if (saving.value || !pendingResult) return
  const submission = pendingResult, experiment = code.value
  saving.value = true; syncError.value = false; syncMessage.value = '正在同步预习结果…'
  try {
    const { data } = await studentExperimentApi.saveSimulationResult(experiment, submission)
    if (disposed || experiment !== code.value) return
    if (data.passed) simulationCompleted.value = true
    if (pendingResult === submission) pendingResult = null
    syncMessage.value = ''
    window.dispatchEvent(new CustomEvent('wxz-simulation-updated', { detail: { code: experiment } }))
  } catch (e) {
    if (disposed || experiment !== code.value) return
    syncError.value = true
    syncMessage.value = `预习结果尚未同步：${e.response?.data?.message || '网络异常，请重试'}。本机记录已保留。`
    if (!e.response || e.response.status >= 500 || [404, 408, 429].includes(e.response.status)) {
      syncMessage.value += ' 将自动重试。'
      retryTimer = setTimeout(syncResult, 10000)
    }
  } finally {
    saving.value = false
    if (pendingResult && pendingResult !== submission) syncResult()
  }
}

onMounted(() => {
  window.addEventListener('message', onFrameMessage)
  window.addEventListener('online', syncResult)
  load()
})
onUnmounted(() => {
  disposed = true
  clearTimeout(retryTimer)
  window.removeEventListener('message', onFrameMessage)
  window.removeEventListener('online', syncResult)
})
watch(code, load)

async function load() {
  if (!code.value) return
  const target = code.value
  loadError.value = ''
  pendingResult = null; syncMessage.value = ''; syncError.value = false
  viewMode.value = 'loading'
  rememberVisit(code.value, 'task')
  try {
    const [cfgRes, progRes] = await Promise.all([
      experimentApi.get(code.value),
      studentExperimentApi.getProgress(code.value)
    ])
    if (target !== code.value) return
    experimentName.value = cfgRes.data?.name || code.value
    simulationTitle.value = cfgRes.data?.simulation?.title || experimentName.value
    simulationCompleted.value = !!progRes.data?.simulationCompleted

    const sim = cfgRes.data?.simulation
    if (!sim?.url?.trim()) {
      viewMode.value = 'unavailable'
      return
    }
    simulationUrl.value = sim.url.trim()
    viewMode.value = 'active'
  } catch (e) {
    if (target !== code.value) return
    loadError.value = e.response?.data?.message || e.message || '加载失败'
    viewMode.value = 'error'
  }
}

function onFrameMessage(event) {
  if (event.origin !== window.location.origin || event.source !== frameRef.value?.contentWindow) return
  const data = event.data
  if (data?.type === 'wxz-simulation-result' && data.experiment === code.value && data.result?.version === 3) {
    pendingResult = data.result
    syncResult()
    return
  }
  if (data?.type === 'wxz-enter-lab' && data.experiment === code.value) {
    if (simulationCompleted.value && !saving.value && !pendingResult) enterLab()
    else if (pendingResult) { syncResult() }
    return
  }
  if (!data || data.type !== 'wxz-simulation-complete') return
  if (data.experiment !== code.value) return
  if (code.value === 'newton_rings') { requestResult(); return }
  markSimulationComplete()
}

async function markSimulationComplete() {
  if (simulationCompleted.value || saving.value) return
  saving.value = true
  try {
    const { data } = await studentExperimentApi.completeSimulation(code.value)
    simulationCompleted.value = !!data?.simulationCompleted
    window.dispatchEvent(new CustomEvent('wxz-simulation-updated', { detail: { code: code.value } }))
  } catch (e) {
    loadError.value = e.response?.data?.message || '保存预习进度失败'
  } finally {
    saving.value = false
  }
}

function enterLab() {
  router.push({ name: 'lab', query: { exp: code.value } })
}
</script>

<style scoped>
.sync-status { padding:6px 16px; background:#eef2ff; color:#4338ca; font-size:14px }
.sync-status.failed { background:#fff7ed; color:#92400e }
.sync-status button { margin-left:12px; text-decoration:underline; min-height:36px }
.btn-enter { @apply bg-brand-600 hover:bg-brand-700 text-white; min-height:36px; padding:0 16px; border-radius:6px; font-weight:500 }
.sim-frame { background:#0a0e17 }
.placeholder-box { max-width:480px; text-align:center; color:#1b2a40; font-size:14px; overflow-wrap:anywhere }
.placeholder-title { font-size:17px; font-weight:600 }
.placeholder-text { margin-top:8px; color:#53647b }
@media(max-width:640px) { .btn-enter,.sync-status button { min-height:44px } }
</style>
