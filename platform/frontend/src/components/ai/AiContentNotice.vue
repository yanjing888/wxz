<template>
  <div class="ai-content-notice" role="note">{{ text }}</div>
</template>

<script setup>
defineProps({
  text: { type: String, default: '内容由 AI 生成，仅供参考，请结合实验实际核实。' }
})
</script>

<style scoped>
.ai-content-notice {
  flex: none;
  margin: 0;
  padding: 6px 12px 8px;
  color: #657186;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
