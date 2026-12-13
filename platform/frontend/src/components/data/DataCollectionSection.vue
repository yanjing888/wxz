<template>
  <section class="data-section">
    <button type="button" class="section-toggle" :aria-expanded="open" @click="$emit('toggle')">
      <strong>{{ mode === 'device' ? '仪器读数' : '手动录入' }}</strong>
      <span v-if="submissionCount" class="saved" role="status">已保存 {{ submissionCount }} 组</span>
      <span class="toggle-text">{{ open ? '收起' : '展开' }}</span>
    </button>
    <slot v-if="open" />
  </section>
</template>

<script setup>
defineProps({
  open: { type: Boolean, default: true },
  mode: { type: String, default: 'manual' },
  submissionCount: { type: Number, default: 0 }
})
defineEmits(['toggle'])
</script>

<style scoped>
.data-section { padding: 6px 16px; border-top: 1px solid #e4e9f1; }
.section-toggle { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; width: 100%; min-height: 36px; color: #1b2a40; font-size: 14px; }
.section-toggle strong { font-weight: 600; font-size: 15px; }
.saved { color: #047857; font-size: 13px; }
.toggle-text { @apply text-brand-700 ml-auto; padding-inline: 6px; }
</style>
