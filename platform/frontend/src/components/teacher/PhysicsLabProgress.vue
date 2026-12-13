<template>
  <span v-if="attempt" class="lab-progress">
    <progress :value="attempt.completedSteps" :max="attempt.totalSteps || 1" aria-label="仿真步骤进度" />
    <span>{{ attempt.completedSteps }} / {{ attempt.totalSteps }} 步</span>
  </span>
  <span v-else>—</span>
</template>

<script setup>
defineProps({ attempt: Object })
</script>

<style scoped>
.lab-progress {
  display:flex; align-items:center; gap:10px; white-space:nowrap;
  font-size:13px; color:#334155; font-variant-numeric:tabular-nums;
}
progress { flex:1; min-width:48px; width:74px; height:6px; appearance:none; border:0; border-radius:4px; background:#e2e8f0 }
progress::-webkit-progress-bar { background:#e2e8f0; border-radius:4px }
progress::-webkit-progress-value { background:#0f766e; border-radius:4px }
progress::-moz-progress-bar { background:#0f766e; border-radius:4px }
</style>
