<template>
  <section :aria-label="title || undefined" class="stage-panel flex flex-col flex-1 min-h-0">
    <header v-if="$slots.actions || unavailable" class="panel-head shrink-0">
      <div class="panel-actions">
        <span v-if="unavailable" class="panel-warn">未接入 AI 服务</span>
        <slot name="actions" />
      </div>
    </header>

    <div v-if="layout === 'split'" class="panel-body panel-body--split flex-1 min-h-0">
      <aside class="input-pane custom-scroll">
        <slot name="input" />
      </aside>
      <div class="result-pane custom-scroll">
        <slot name="result">
          <div class="result-empty">
            <p class="font-semibold text-ink-strong">{{ emptyTitle }}</p>
            <p v-if="emptyHint" class="text-sm text-ink-muted mt-1 max-w-xs">{{ emptyHint }}</p>
          </div>
        </slot>
      </div>
    </div>

    <div v-else-if="layout === 'chat'" class="panel-body flex-1 min-h-0 flex flex-col overflow-hidden">
      <slot />
    </div>

    <div v-else class="panel-body panel-body--single flex-1 min-h-0 overflow-y-auto custom-scroll">
      <div class="single-inner">
        <slot />
      </div>
    </div>
  </section>
</template>

<script setup>
defineProps({
  title: { type: String, default: '' },
  layout: { type: String, default: 'split' },
  unavailable: { type: Boolean, default: false },
  emptyTitle: { type: String, default: '结果将显示在这里' },
  emptyHint: { type: String, default: '在左侧填写内容后开始。' }
})
</script>

<style scoped>
.stage-panel { background:#fff; color:#1b2a40; font-size:14px }
.panel-head { padding:6px 16px; border-bottom:1px solid #e4e9f1 }
.panel-actions { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px }
.panel-actions :slotted(button),.panel-body :deep(.btn-brand),.panel-body :deep(.btn-ghost) { min-height:36px; font-size:14px; border-radius:6px }
.panel-warn { font-size:13px; color:#92400e; background:#fffbeb; padding:4px 8px }
.panel-body--split { display:grid; grid-template-columns:minmax(280px,360px) minmax(0,1fr); gap:1px; background:#e4e9f1 }
.input-pane,.result-pane { background:#fff; padding:16px; min-height:0; overflow:auto }
.input-pane { @apply space-y-4 }
.result-empty { padding:32px 12px; text-align:center }
.result-empty p { margin-inline:auto }
.single-inner { @apply max-w-[900px] mx-auto w-full p-4 space-y-4 }
@media(max-width:800px) {
  .panel-body--split { display:block; overflow:auto; background:white }
  .input-pane,.result-pane { overflow:visible; padding:12px }
  .input-pane { border-bottom:1px solid #e4e9f1 }
}
@media(max-width:640px) {
  .panel-head { padding:4px 12px }
  .panel-actions :slotted(button),.panel-body :deep(.btn-brand),.panel-body :deep(.btn-ghost) { min-height:44px }
  .single-inner { padding:12px }
}
</style>
