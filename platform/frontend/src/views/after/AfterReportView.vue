<template>
  <div class="after-page flex-1 min-h-0 flex flex-col bg-white">
    <router-link class="back-link" :to="{ name: 'lab', query: { exp: code } }">返回实验台</router-link>
    <div class="after-body flex-1 min-h-0 flex flex-col">
      <ReportEditorPanel
        v-if="ready"
        :experiment-code="code"
        :experiment-name="experimentName"
        :session-id="sessionId"
      />
      <div v-else class="state">正在加载…</div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { experimentApi, studentExperimentApi } from '../../api'
import ReportEditorPanel from '../../components/stage/ReportEditorPanel.vue'
import { syncSubmittedReportDrafts } from '../../utils/reportDraftSync'

const route = useRoute()
const code = computed(() => String(route.params.code || ''))
const experimentName = ref('')
const sessionId = ref(null)
const ready = ref(false)

onMounted(async () => {
  if (!code.value) return
  try {
    const [cfgRes, progRes] = await Promise.allSettled([
      experimentApi.get(code.value),
      studentExperimentApi.getProgress(code.value)
    ])
    experimentName.value =
      (cfgRes.status === 'fulfilled' ? cfgRes.value.data?.name : '') || code.value
    const prog = progRes.status === 'fulfilled' ? progRes.value.data : null
    sessionId.value = prog?.finishedSessionId || prog?.activeSessionId || null
    syncSubmittedReportDrafts()
  } finally {
    ready.value = true
  }
})
</script>

<style scoped>
.back-link { display:flex; align-items:center; width:fit-content; min-height:40px; padding-inline:16px; font-size:14px; color:#4338ca }
.after-body { @apply bg-white; }
.state { @apply flex-1 flex items-center justify-center text-[14px] text-ink-muted; }
</style>
