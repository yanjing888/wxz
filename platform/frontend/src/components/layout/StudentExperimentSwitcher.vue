<template>
  <ExperimentSelect
    :experiments="availableExperiments"
    :experiment-code="currentCode"
    :switching="switching || lab.switchingExperiment"
    @experiment-change="onSwitch"
  />
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useLabStore } from '../../stores/lab'
import ExperimentSelect from './ExperimentSelect.vue'
import { useTaskStore } from '../../stores/tasks'

const router = useRouter()
const route = useRoute()
const lab = useLabStore()
const tasks = useTaskStore()
const availableExperiments = computed(() => tasks.items
  .filter(item => item.currentTask || item.labCompleted)
  .map(item => ({ code: item.experimentCode, name: item.experimentName })))
const switching = ref(false)

const currentCode = computed(() =>
  String(route.params.code || route.query.exp || tasks.current?.experimentCode || lab.experiment?.code || '').trim()
)

async function onSwitch(code) {
  if (!code || code === currentCode.value) return
  switching.value = true
  try {
    // 路由先核对开放状态，再由实验台一起切换实验配置和会话。
    await router.replace({ name: 'lab', query: { exp: code } })
  } catch {
    // ExperimentSelect 会回退显示
  } finally {
    switching.value = false
  }
}
</script>
