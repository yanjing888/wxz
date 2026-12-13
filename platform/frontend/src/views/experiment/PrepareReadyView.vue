<template>
  <div class="prep-page flex-1 min-h-0 flex flex-col bg-white">
    <header class="prep-head shrink-0">
      <div class="prep-head-inner">
        <h1 class="sr-only">{{ experimentName || code }} 预习</h1>
        <nav class="prep-tabs" aria-label="预习">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            class="prep-tab"
            :class="{ 'prep-tab--active': activeTab === tab.key }"
            :aria-pressed="activeTab === tab.key"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </nav>
        <div class="head-actions">
          <span v-if="preLabCompleted" class="ready-pill">已就绪</span>
          <button type="button" class="btn-brand" @click="goLab">进入实验台</button>
        </div>
      </div>
    </header>

    <div class="prep-body flex-1 min-h-0 overflow-hidden bg-white">
      <BriefPanel
        v-show="activeTab === 'brief'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
        @next="activeTab = 'quiz'"
      />
      <QuizPanel
        v-show="activeTab === 'quiz'"
        class="h-full"
        :experiment-code="code"
        :experiment-name="experimentName"
        @ready="onQuizReady"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { experimentApi, studentExperimentApi } from '../../api'
import BriefPanel from '../../components/stage/BriefPanel.vue'
import QuizPanel from '../../components/stage/QuizPanel.vue'
import { rememberVisit } from '../../utils/experimentFlow'

const route = useRoute()
const router = useRouter()
const code = computed(() => String(route.params.code || '').trim())
const experimentName = ref('')
const preLabCompleted = ref(false)
const activeTab = ref('brief')

const tabs = [
  { key: 'brief', label: '预习要点' },
  { key: 'quiz', label: '预习自测' }
]

onMounted(load)
watch(code, load)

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
    preLabCompleted.value = !!prog?.preLabCompleted
  } catch {
    experimentName.value = code.value
  }
}

function onQuizReady() {
  preLabCompleted.value = true
}

function goLab() {
  router.push({ name: 'lab', query: { exp: code.value } })
}
</script>

<style scoped>
.prep-head { border-bottom:1px solid #e4e9f1 }
.prep-head-inner,.prep-body { width:100%; max-width:1024px; margin:auto; font-size:14px }
.prep-head-inner,.head-actions,.prep-tabs { display:flex; align-items:center; gap:10px }
.prep-head-inner { justify-content:space-between; padding:0 18px; flex-wrap:wrap; gap:4px }
.prep-tab { min-height:48px; padding:0 8px; color:#53647b; border-bottom:2px solid transparent }
.prep-tab--active { @apply text-brand-700 border-brand-600 font-semibold }
.ready-pill { color:#047857; font-size:13px }
.head-actions button { min-height:36px; border-radius:6px; padding:0 12px }
@media(max-width:640px) {
  .prep-head-inner { padding:0 10px }
  .prep-tabs,.head-actions { gap:4px }
  .prep-tab { padding:0 4px }
  .head-actions button { min-height:44px; padding:0 8px }
}
</style>
