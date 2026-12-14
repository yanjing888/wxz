<template>
  <div class="ai-analysis" role="status">
    <div class="analysis-heading">
      <strong>{{ elapsedSeconds >= 30 ? '报告仍在分析，请稍候' : '正在生成报告预评' }}</strong>
      <span class="elapsed" aria-hidden="true">已用 {{ elapsedSeconds }} 秒</span>
    </div>
    <div class="report-scan" aria-hidden="true">
      <div v-for="(topic, i) in topics" :key="topic" class="report-row" :class="{ active: i === focus }">
        <span>{{ topic }}</span>
        <div class="report-lines"><i /><i /></div>
      </div>
      <div class="scan-band" :style="{ transform: 'translateY(' + focus * 100 + '%)' }">
        <span :key="focus" />
      </div>
    </div>
    <div class="analysis-track" aria-hidden="true"><span /></div>
    <p class="analysis-note">预评结果需由教师审核确认。</p>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue'

// Cycle the visual focus only. The review API returns a single final result.
const topics = ['实验内容', '数据处理', '分析与结论']
const startedAt = Date.now()
const elapsed = ref(0)
const elapsedSeconds = computed(() => Math.floor(elapsed.value / 1000))
const focus = computed(() => Math.floor(elapsed.value / 1400) % topics.length)
const timer = setInterval(() => { elapsed.value = Date.now() - startedAt }, 200)
onUnmounted(() => clearInterval(timer))
</script>

<style scoped>
.ai-analysis { margin-top: 12px; padding: 10px 12px; border-radius: 6px; background: #f5f6ff; color: #334155; }
.analysis-heading { display: flex; align-items: center; justify-content: space-between; line-height: 20px; }
.analysis-heading strong { font-size: 14px; color: #3730a3; }
.elapsed { color: #475569; font-size: 12px; font-variant-numeric: tabular-nums; }
.report-scan { position: relative; isolation: isolate; margin: 8px 0; overflow: hidden; border-radius: 5px; background: #fff; }
.report-row { height: 32px; display: flex; align-items: center; gap: 12px; padding: 0 12px; color: #526077; font-size: 12px; }
.report-row span { width: 5em; flex: none; }
.report-row.active { color: #3730a3; font-weight: 600; }
.report-lines { flex: 1; display: grid; gap: 5px; }
.report-lines i { height: 4px; background: #e2e8f0; border-radius: 3px; }
.report-lines i:last-child { width: 72%; }
.report-row:nth-child(2) i:first-child { width: 82%; }
.report-row:nth-child(2) i:last-child { width: 95%; }
.report-row:nth-child(3) i:last-child { width: 54%; }
.active i { background: #818cf8; transform-origin: left; animation: write-line .55s ease-out both; }
.active i:last-child { animation-delay: .52s; }
.scan-band { position: absolute; inset: 0 0 auto; height: 32px; overflow: hidden; z-index: -1; background: #e0e7ff; border-left: 3px solid #4f46e5; transition: transform .25s ease-out; }
.scan-band span { display: block; width: 100%; height: 100%; background: #c7d2fe; border-right: 2px solid #6366f1; animation: scan 1.4s linear both; }
.analysis-track { height: 3px; overflow: hidden; background: #e0e7ff; border-radius: 3px; }
.analysis-track span { display: block; width: 35%; height: 100%; background: #6366f1; animation: travel 1.4s ease-in-out infinite alternate; }
.analysis-note { margin: 7px 0 0; font-size: 12px; line-height: 20px; color: #475569; }
@keyframes write-line { from { transform: scaleX(.02); } to { transform: scaleX(1); } }
@keyframes scan { from { transform: translateX(-100%); } to { transform: translateX(0); } }
@keyframes travel { from { transform: translateX(0); } to { transform: translateX(186%); } }
@media (prefers-reduced-motion: reduce) {
  .scan-band { transition: none; }
  .scan-band span, .active i, .analysis-track span { animation: none; }
  .analysis-track span { margin: auto; }
}
</style>
