<template>
  <div class="hub flex-1 min-h-0 flex flex-col">
    <header class="hub-head">
      <div class="hub-inner">
        <h1>实验助手</h1>
        <label class="exp-wrap">
          <span>当前实验</span>
          <select v-model="experimentCode" :disabled="loading || !options.length" @change="persistExp">
            <option v-if="!options.length" value="">{{ loading ? '加载中…' : '暂无已分配实验' }}</option>
            <ExperimentOptions :items="options" />
          </select>
        </label>
      </div>
    </header>
    <main class="hub-inner hub-content flex-1 min-h-0 overflow-y-auto custom-scroll">
      <p v-if="loading" class="state" role="status">加载中…</p>
      <p v-else-if="loadError" class="state" role="alert">实验列表加载失败。<button type="button" @click="load">重试</button></p>
      <p v-else-if="!experimentCode" class="state">请先联系教师分配实验。</p>
      <template v-else>
        <section v-for="group in STUDENT_AGENT_GROUPS" :key="group.key" class="agent-group">
          <h2>{{ group.label }}</h2>
          <div class="agent-grid">
            <button
              v-for="agent in agentsByGroup(group.key)"
              :key="agent.code"
              type="button"
              class="agent-link"
              @click="openAgent(agent)"
            >
              <span>{{ agent.name }}</span>
              <span v-if="availability[agent.code]?.available === false" class="status">未配置专用工作流</span>
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m7 4 6 6-6 6"/></svg>
            </button>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ExperimentOptions from '../components/layout/ExperimentOptions.vue'
import { aiToolApi, studentExperimentApi } from '../api'
import { lastExperiment, rememberVisit } from '../utils/experimentFlow'
import { STUDENT_AGENT_GROUPS, agentsByGroup } from '../utils/studentAgents'

const router = useRouter()
const loading = ref(true)
const options = ref([])
const experimentCode = ref('')
const availability = ref({})

const loadError = ref(false)
onMounted(load)

async function load() {
  loading.value = true
  loadError.value = false
  try {
    const [progRes, toolsRes] = await Promise.allSettled([
      studentExperimentApi.listProgress(),
      aiToolApi.tools()
    ])
    if (progRes.status === 'rejected') {
      loadError.value = true
      return
    }
    const rows = progRes.value.data || []
    options.value = rows.map((r) => ({
      code: r.experimentCode,
      category: r.category,
      name: r.experimentName || r.experimentCode
    }))
    const remembered = lastExperiment()
    experimentCode.value = options.value.some((o) => o.code === remembered)
      ? remembered
      : (options.value[0]?.code || '')

    const tools = toolsRes.status === 'fulfilled' ? toolsRes.value.data || [] : []
    const map = {}
    tools.forEach((t) => {
      map[t.code] = t
    })
    // lab-assist 映射 session assist，不在 tools 列表时视为可用
    map['lab-assist'] = map['lab-assist'] || { available: true }
    availability.value = map
  } finally {
    loading.value = false
  }
}

function persistExp() {
  if (experimentCode.value) rememberVisit(experimentCode.value, 'task')
}

function openAgent(agent) {
  if (!experimentCode.value) return
  rememberVisit(experimentCode.value, 'task')

  if (agent.kind === 'lab') {
    const query = { exp: experimentCode.value, tab: agent.labTab || 'guide' }
    if (agent.labAction) query.agent = agent.labAction
    router.push({ name: 'lab', query })
    return
  }
  if (agent.kind === 'route') {
    router.push({ name: agent.routeName, params: { code: experimentCode.value } })
    return
  }
  router.push({
    name: 'agent-workspace',
    params: { code: experimentCode.value, agent: agent.code }
  })
}
</script>

<style scoped>
.hub { background: white; color: #1b2a40; font-size: 14px; }
.hub-inner { width: min(100%, 1120px); margin-inline: auto; padding-inline: clamp(14px, 3vw, 32px); }
.hub-head { border-bottom: 1px solid #e4e9f1; }
.hub-head .hub-inner, .exp-wrap { display: flex; align-items: center; gap: 12px; }
.hub-head .hub-inner { justify-content: space-between; padding-block: 12px; flex-wrap: wrap; }
.hub-head h1 { font-size: 18px; font-weight: 600; }
.exp-wrap { color: #53647b; min-width: 0; }
.exp-wrap span { flex: none; }
.exp-wrap select { min-width: 0; width: min(310px, 50vw); padding-inline: 10px; height: 36px; color: #1b2a40; background: white; border: 1px solid #e4e9f1; border-radius: 6px; }
.agent-group { padding-block: 16px; }
.agent-group + .agent-group { border-top: 1px solid #e4e9f1; }
.agent-group h2 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
.agent-grid { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr)); }
.agent-link { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-height: 48px; padding: 8px 12px; border-radius: 6px; border: 1px solid #e4e9f1; text-align: left; }
.agent-link svg { color: #53647b; margin-left: auto; }
.agent-link:hover, .agent-link:focus-visible { @apply bg-brand-50 text-brand-700 border-brand-200; }
.status { color: #92400e; font-size: 12px; }
.state { padding: 24px 0; color: #53647b; }
.state button { @apply text-brand-700 h-9; }
@media (max-width: 600px) {
  .exp-wrap { width: 100%; }
  .exp-wrap select { flex: 1; }
  .agent-group { padding-block: 12px; }
  .agent-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .agent-link { padding-inline: 8px; }
  .status { order: 1; width: 100%; }
}
</style>
