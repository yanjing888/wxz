<template>
  <section class="step-controls" aria-label="步骤导航">
    <div class="step-heading">
      <span class="progress">{{ activeStep }} / {{ menuLabels.length }}</span>
      <h2>{{ step?.title || menuLabels[activeStep - 1] || '实验步骤' }}</h2>
      <button class="collapse-step" type="button" title="收起步骤引导" aria-label="收起步骤引导" @click="$emit('collapse')">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg>
      </button>
    </div>
    <div class="step-actions">
      <button type="button" :disabled="activeStep <= 1" @click="$emit('select', activeStep - 1)">上一步</button>
      <button
        type="button"
        :disabled="activeStep >= menuLabels.length || !canAdvance"
        :title="canAdvance ? '进入下一步' : '提交本步检查材料后继续，关键检查点需教师确认'"
        @click="$emit('select', activeStep + 1)"
      >下一步</button>
      <button type="button" @click="$emit('instrument-guide')">仪器速查</button>
      <button type="button" @click="$emit('tutorial')">步骤教程</button>
    </div>
  </section>
</template>

<script setup>
defineProps({
  menuLabels: { type: Array, default: () => [] },
  activeStep: { type: Number, default: 1 },
  step: { type: Object, default: null },
  canAdvance: { type: Boolean, default: false },
  collapsed: { type: Boolean, default: false }
})

defineEmits(['select', 'tutorial', 'instrument-guide', 'collapse'])
</script>

<style scoped>
.step-controls { padding: 12px 16px 0; color: #1b2a40; }
.step-heading { display: flex; align-items: center; gap: 10px; }
.progress { @apply text-brand-700 tabular-nums text-sm font-semibold shrink-0; }
.step-heading h2 { flex: 1; font-size: 16px; line-height: 1.4; font-weight: 600; overflow-wrap: anywhere; }
.step-actions { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; margin-top: 4px; }
.step-controls button { @apply text-brand-700 text-sm rounded-md disabled:opacity-40 disabled:cursor-not-allowed; min-height: 36px; padding-inline: 4px; }
.step-controls button:not(:disabled):hover { @apply bg-brand-50; }
.step-controls .collapse-step { display: grid; place-items: center; width: 36px; color: #53647b; margin-right: -8px; }
@media (max-width: 820px) { .step-controls .collapse-step { display: none; } }
</style>
