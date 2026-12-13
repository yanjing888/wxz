<template>
  <div class="hub-page flex-1 min-h-0 overflow-y-auto custom-scroll">
    <div class="hub-inner">
      <header class="hub-header">
        <div class="min-w-0">
          <h1 class="hub-title">AI 工具箱</h1>
        </div>
        <div class="exp-picker">
          <label class="exp-label">当前实验</label>
          <select v-model="experimentCode" class="exp-select" @change="onExperimentChange">
            <option value="">未选择</option>
            <ExperimentOptions :items="experiments" />
          </select>
        </div>
      </header>


      <section v-for="group in groups" :key="group.key" class="group-block">
        <div class="group-head">
          <h2 class="group-title">{{ group.label }}</h2>
        </div>
        <div class="card-grid">
          <router-link
            v-for="agent in groupAgents(group.key)"
            :key="agent.code"
            :to="agentRoute(agent)"
            class="agent-card"
            :class="{ 'agent-card--dim': isUnavailable(agent) }"
          >
            <h3 class="card-name">{{ agent.name }}</h3>
            <p v-if="statusText(agent)" class="card-status">{{ statusText(agent) }}</p>
          </router-link>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import ExperimentOptions from '../../components/layout/ExperimentOptions.vue'
import { onMounted, ref } from 'vue'
import { aiToolApi, experimentApi } from '../../api'
import {
  AGENT_GROUPS,
  agentsByGroup,
  readAgentExperiment,
  saveAgentExperiment
} from '../../utils/agentCatalog'

const groups = AGENT_GROUPS

const experiments = ref([])
const experimentCode = ref(readAgentExperiment())
const backendTools = ref([])
const finishedSessionCount = ref(0)

onMounted(async () => {
  const [expRes, toolRes, sessionRes] = await Promise.allSettled([
    experimentApi.list(),
    aiToolApi.tools(),
    aiToolApi.recapSessions()
  ])
  if (expRes.status === 'fulfilled') experiments.value = expRes.value.data || []
  if (toolRes.status === 'fulfilled') backendTools.value = toolRes.value.data || []
  if (sessionRes.status === 'fulfilled') finishedSessionCount.value = (sessionRes.value.data || []).length

  if (experimentCode.value && !experiments.value.some((e) => e.code === experimentCode.value)) {
    experimentCode.value = ''
    saveAgentExperiment('')
  }
})

function groupAgents(key) {
  return agentsByGroup(key)
}

function agentRoute(agent) {
  const query = experimentCode.value ? { exp: experimentCode.value } : {}
  return { name: 'ai-tool', params: { code: agent.code }, query }
}

function onExperimentChange() {
  saveAgentExperiment(experimentCode.value)
}

function isUnavailable(agent) {
  const hit = backendTools.value.find((t) => t.code === agent.code)
  return backendTools.value.length > 0 && !hit
}

function statusText(agent) {
  if (isUnavailable(agent)) return '尚未启用'
  if (agent.needsSession && finishedSessionCount.value === 0) return '需先完成一次实验'
  return ''
}
</script>

<style scoped>
.hub-page { background: white; font-size: 14px; color: #1b2a40; }
.hub-inner { max-width: 1080px; padding: 12px 16px; margin: auto; }
.hub-header, .exp-picker { display: flex; align-items: center; gap: 10px; min-width: 0; }
.hub-header { justify-content: space-between; flex-wrap: wrap; }
.hub-title { font-size: 18px; font-weight: 600; }
.exp-label { color: #53647b; flex: none; }
.exp-select { @apply rounded-md border border-[#e4e9f1] bg-white h-9 px-2; min-width: 0; }
.group-block { border-top: 1px solid #e4e9f1; padding-top: 12px; margin-top: 12px; }
.group-title { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
.card-grid { @apply grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2; }
.agent-card { @apply flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e4e9f1] bg-white px-3 py-2 hover:border-brand-300 hover:bg-brand-50; }
.agent-card--dim { color: #53647b; }
.card-status { color: #92400e; font-size: 13px; }
</style>
