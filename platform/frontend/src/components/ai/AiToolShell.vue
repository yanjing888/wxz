<template>
  <div class="flex flex-col flex-1 min-h-0 bg-white" :class="fill ? 'overflow-hidden' : ''">
    <div v-if="$slots.actions" class="flex items-center justify-end border-b border-line-soft px-4 py-1 gap-2"><slot name="actions" /></div>
    <div
      class="flex-1 min-h-0"
      :class="fill ? 'overflow-hidden flex flex-col' : 'overflow-y-auto custom-scroll'"
    >
      <slot />
    </div>
  </div>
</template>

<script setup>
defineProps({
  tool: { type: Object, default: null },
  fill: { type: Boolean, default: false }
})
</script>
