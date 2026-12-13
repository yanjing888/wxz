<template>
  <div class="agent-ws flex flex-col flex-1 min-h-0">
    <header class="ws-header shrink-0">
      <router-link to="/ai" class="back-btn" title="返回 AI 工具箱">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        工具箱
      </router-link>

      <div class="ws-title-block min-w-0">
        <div class="flex items-center gap-2 min-w-0">
          <h2 class="ws-title">{{ agent?.name || tool?.name || '智能体' }}</h2>
          <span v-if="tool && tool.available === false" class="ws-warn">未接入 AI 服务</span>
        </div>
      </div>

      <div class="ws-actions">
        <select
          v-if="!hideExperiment"
          :value="experiment"
          class="exp-select"
          title="当前实验"
          @change="onExperimentChange"
        >
          <option value="">未选实验</option>
          <ExperimentOptions :items="experiments" />
        </select>
        <slot name="actions" />
      </div>
    </header>

    <div v-if="layout === 'split'" class="ws-body ws-body--split flex-1 min-h-0">
      <aside class="input-pane custom-scroll">
        <slot name="input" />
      </aside>
      <section class="result-pane custom-scroll">
        <slot name="result">
          <div class="result-empty">
            <p class="font-semibold text-ink-strong">{{ emptyTitle }}</p>
            <p v-if="emptyHint" class="text-sm text-ink-muted mt-1 max-w-xs">{{ emptyHint }}</p>
          </div>
        </slot>
      </section>
    </div>

    <div v-else-if="layout === 'chat'" class="ws-body flex-1 min-h-0 flex flex-col overflow-hidden">
      <slot />
    </div>

    <div v-else class="ws-body ws-body--single flex-1 min-h-0 overflow-y-auto custom-scroll">
      <div class="single-inner">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { experimentApi } from '../../api'
import ExperimentOptions from '../layout/ExperimentOptions.vue'
import { saveAgentExperiment } from '../../utils/agentCatalog'

const props = defineProps({
  agent: { type: Object, default: null },
  tool: { type: Object, default: null },
  experiment: { type: String, default: '' },
  layout: { type: String, default: 'split' },
  hideExperiment: { type: Boolean, default: false },
  emptyTitle: { type: String, default: '结果将显示在这里' },
  emptyHint: { type: String, default: '' }
})

const emit = defineEmits(['update:experiment', 'experiment-change'])

const experiments = ref([])

onMounted(async () => {
  if (props.hideExperiment) return
  try {
    const { data } = await experimentApi.list()
    experiments.value = data || []
  } catch {
    experiments.value = []
  }
})

function onExperimentChange(event) {
  const code = event.target.value
  saveAgentExperiment(code)
  emit('update:experiment', code)
  emit('experiment-change', code)
}
</script>

<style scoped>
.agent-ws { background: white; color: #1b2a40; font-size: 14px; }
.ws-header { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 8px 16px; border-bottom: 1px solid #e4e9f1; }
.back-btn { @apply flex items-center gap-1 min-h-9 text-[#53647b] hover:text-brand-700; }
.ws-title-block { flex: 1; min-width: min(200px, 100%); }
.ws-title { font-size: 16px; font-weight: 600; }
.ws-warn { color: #92400e; font-size: 13px; }
.ws-actions { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; align-items: center; }
.exp-select { @apply rounded-md border border-[#e4e9f1] px-2 h-9 bg-white; max-width: min(300px, 100%); min-width: 0; }
.ws-body--split { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); }
.input-pane, .result-pane { overflow-y: auto; min-height: 0; padding: 16px; }
.input-pane { @apply space-y-4; border-right: 1px solid #e4e9f1; }
.result-empty { color: #53647b; }
.single-inner { max-width: 860px; margin: auto; padding: 16px; }
.single-inner > * + * { margin-top: 16px; }
@media (max-width: 820px) {
  .ws-body--split { display: block; overflow-y: auto; }
  .input-pane { border-right: none; border-bottom: 1px solid #e4e9f1; }
}
</style>
