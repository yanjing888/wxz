<template>
  <div class="sim-page flex flex-col flex-1 min-h-0 bg-[#0a0e17]">
    <div v-if="syncMessage" class="sync-status" :class="{ failed: syncError }" role="status">
      {{ syncMessage }}
      <button v-if="syncError" type="button" :disabled="saving" @click="syncResult">重试同步</button>
    </div>
    <div v-if="loadError" class="sim-placeholder flex-1 flex items-center justify-center px-6">
      <div class="placeholder-box">
        <p class="placeholder-title">加载失败</p>
        <p class="placeholder-text">{{ loadError }}</p>
      </div>
    </div>

    <div v-else-if="viewMode === 'unavailable'" class="sim-placeholder flex-1 flex items-center justify-center px-6">
      <div class="placeholder-box">
        <p class="placeholder-kicker">虚拟仿真</p>
        <p class="placeholder-title">{{ experimentName }} 仿真尚未开放</p>
        <p class="placeholder-text">
          该实验的虚拟仿真还在开发中。你可以先切换其他已开放仿真的实验，或直接进入真实实验台进行实操。
        </p>
        <button type="button" class="btn-enter mt-4" @click="enterLab">进入实验台</button>
      </div>
    </div>

    <iframe
      v-else-if="viewMode === 'active'"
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
import { labEntryBlockedRoute, physicsLabRoute } from '../../utils/prepSimulation'
const route = useRoute()
const router = useRouter()
const code = computed(() => String(route.params.code || '').trim())
const experimentName = ref('')
const simulationUrl = ref('')
const simulationTitle = ref('仿真预习')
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
    if (new URL(simulationUrl.value).searchParams.get('student') !== localStorage.getItem('wxz_userId')) {
      pendingResult = null
      syncMessage.value = '账号已切换，原账号的预习草稿未提交，请重新进入。'
      return
    }
    const { data } = await studentExperimentApi.saveSimulationResult(experiment, submission)
    if (disposed || experiment !== code.value) return
    if (data?.version !== 4 || data.experiment !== experiment || data.revision !== submission.revision) {
      syncError.value = true
      syncMessage.value = '平台返回的预习记录与本次提交不一致，请刷新核对。'
      return
    }
    if (data.passed) simulationCompleted.value = true
    frameRef.value?.contentWindow?.postMessage({ type: 'wxz-optics-saved', experiment, result: data }, window.location.origin)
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
  clearTimeout(retryTimer)
  const target = code.value
  if (!code.value) return
  loadError.value = ''
  pendingResult = null; syncMessage.value = ''; syncError.value = false
  viewMode.value = 'loading'
  rememberVisit(code.value, 'task')
  try {
    const [cfgRes, progRes] = await Promise.all([
      experimentApi.get(code.value),
      studentExperimentApi.getProgress(code.value)
    ])
    if (disposed || target !== code.value) return
    const blocked = labEntryBlockedRoute(progRes.data, target)
    if (blocked) return router.replace(blocked)
    experimentName.value = cfgRes.data?.name || code.value
    simulationTitle.value = cfgRes.data?.simulation?.title || experimentName.value
    simulationCompleted.value = !!progRes.data?.simulationCompleted

    const sim = cfgRes.data?.simulation
    // 完整三维预习必须通过轮次同步桥进入，不能被通用 iframe 直接加载。
    if (progRes.data?.physicsLab || sim?.engine === 'physics-lab') return router.replace(physicsLabRoute(target))
    if (!sim?.url) {
      viewMode.value = 'unavailable'
      return
    }
    if (sim.url.startsWith('/physics-lab/optics/')) {
      const url = new URL(sim.url, window.location.origin)
      const student = localStorage.getItem('wxz_userId')
      if (!student) throw new Error('登录信息已失效，请重新登录')
      url.searchParams.set('student', student)
      simulationUrl.value = url.href
    } else simulationUrl.value = sim.url
    viewMode.value = 'active'
  } catch (e) {
    if (disposed || target !== code.value) return
    loadError.value = e.response?.data?.message || e.message || '加载失败'
    viewMode.value = 'error'
  }
}

function onFrameMessage(event) {
  if (event.origin !== window.location.origin || event.source !== frameRef.value?.contentWindow) return
  const data = event.data
  if (data?.type === 'wxz-simulation-result' && data.experiment === code.value && data.result?.version === 4 && data.result.experiment === code.value) {
    pendingResult = data.result
    syncResult()
    return
  }
  if (data?.type === 'wxz-enter-lab' && data.experiment === code.value) {
    enterLab()
    return
  }
  if (!data || data.type !== 'wxz-simulation-complete') return
  if (data.experiment !== code.value) return
  if (['newton_rings', 'air_wedge_thickness'].includes(code.value)) { requestResult(); return }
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
.sync-status { padding: 7px 16px; background: #14243d; color: #c2d2e8; font-size: 12px; }
.sync-status.failed { background: #422b1a; color: #ffe0b5; }
.sync-status button { margin-left: 14px; text-decoration: underline; }
.sim-head {
  background: linear-gradient(180deg, #1a2332, #111827);
  border-bottom: 1px solid #2d3a4f;
}
.sim-head-inner {
  max-width: none;
  padding: 10px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #60a5fa;
}
.title {
  font-size: 16px;
  font-weight: 700;
  color: #e5e7eb;
  margin-top: 2px;
}
.sub {
  font-size: 12px;
  color: #9ca3af;
  margin-top: 2px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ready-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(16, 185, 129, 0.15);
  color: #6ee7b7;
  border: 1px solid rgba(16, 185, 129, 0.35);
}
.head-actions { flex-shrink: 0; }
.btn-enter {
  padding: 8px 18px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  border: 1px solid #3b82f6;
  transition: opacity 0.2s;
}
.btn-enter:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.sim-frame {
  background: #0a0e17;
}
.sim-placeholder {
  background: radial-gradient(ellipse at center, #111827, #0a0e17);
}
.placeholder-box {
  max-width: 420px;
  text-align: center;
  padding: 28px 24px;
  border-radius: 16px;
  border: 1px solid #2d3a4f;
  background: #16202d;
}
.placeholder-kicker {
  font-size: 11px;
  font-weight: 700;
  color: #60a5fa;
  letter-spacing: 0.04em;
}
.placeholder-title {
  margin-top: 6px;
  font-size: 18px;
  font-weight: 700;
  color: #e5e7eb;
}
.placeholder-text {
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.6;
  color: #9ca3af;
}
</style>
