<template>
  <div class="ws flex-1 min-h-0 flex flex-col">
    <header class="ws-head shrink-0">
      <div class="ws-inner">
        <button type="button" @click="goHub">← 助手列表</button>
        <h1>{{ agent?.name || '实验助手' }}</h1>
        <router-link :to="{ name: 'lab', query: { exp: code } }">去实验台</router-link>
      </div>
    </header>

    <div class="ws-body flex-1 min-h-0 overflow-hidden bg-white">
      <div v-if="!agent" class="state">未找到该智能体</div>
      <BriefPanel
        v-else-if="agent.panel === 'brief'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
        @next="goAgent('practice-quiz')"
      />
      <QuizPanel
        v-else-if="agent.panel === 'quiz'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
      />
      <EquipmentPanel
        v-else-if="agent.panel === 'equipment'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
      />
      <ErrorTracePanel
        v-else-if="agent.panel === 'trace'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
        :session-id="sessionId"
      />
      <ThinkQuestionsPanel
        v-else-if="agent.panel === 'think'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
        :session-id="sessionId"
      />
      <AskPanel
        v-else-if="agent.panel === 'ask'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
      />
      <div v-else class="state">该智能体请从实验台或课后页面进入。</div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { experimentApi, studentExperimentApi } from '../api'
import BriefPanel from '../components/stage/BriefPanel.vue'
import QuizPanel from '../components/stage/QuizPanel.vue'
import EquipmentPanel from '../components/stage/EquipmentPanel.vue'
import ErrorTracePanel from '../components/stage/ErrorTracePanel.vue'
import ThinkQuestionsPanel from '../components/stage/ThinkQuestionsPanel.vue'
import AskPanel from '../components/stage/AskPanel.vue'
import { findStudentAgent } from '../utils/studentAgents'
import { rememberVisit } from '../utils/experimentFlow'

const route = useRoute()
const router = useRouter()

const code = computed(() => String(route.params.code || '').trim())
const agentCode = computed(() => String(route.params.agent || '').trim())
const agent = computed(() => findStudentAgent(agentCode.value))
const experimentName = ref('')
const sessionId = ref(null)

onMounted(load)
watch([code, agentCode], load)

async function load() {
  if (!code.value) return
  rememberVisit(code.value, 'task')
  try {
    const [cfgRes, progRes] = await Promise.allSettled([
      experimentApi.get(code.value),
      studentExperimentApi.getProgress(code.value)
    ])
    experimentName.value =
      (cfgRes.status === 'fulfilled' ? cfgRes.value.data?.name : '') || code.value
    const prog = progRes.status === 'fulfilled' ? progRes.value.data : null
    sessionId.value = prog?.finishedSessionId || prog?.activeSessionId || null
  } catch {
    experimentName.value = code.value
  }
}

function goHub() {
  router.push({ name: 'agents' })
}

function goAgent(nextCode) {
  router.push({ name: 'agent-workspace', params: { code: code.value, agent: nextCode } })
}
</script>

<style scoped>
.ws { background: white; color: #1b2a40; font-size: 14px; }
.ws-head { border-bottom: 1px solid #e4e9f1; }
.ws-inner, .ws-body { width: min(100%, 1152px); margin-inline: auto; }
.ws-inner { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 6px; padding: 4px 14px; }
.ws-inner button, .ws-inner a { display: inline-flex; min-height: 36px; align-items: center; color: #53647b; }
.ws-inner h1 { font-weight: 600; font-size: 16px; }
.ws-inner a { justify-self: end; }
.ws-inner a, .ws-inner button:hover { @apply text-brand-700; }
.ws-body { display: flex; flex-direction: column; }
.state { color: #53647b; padding: 20px 16px; }
</style>
