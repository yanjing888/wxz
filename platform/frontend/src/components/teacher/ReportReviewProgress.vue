<template>
  <div class="ai-analysis" :class="{ 'is-placeholder': !reviewing }" :aria-hidden="!reviewing" :role="reviewing ? 'status' : undefined" :aria-live="reviewing ? 'polite' : 'off'">
    <div class="analysis-heading"><span class="analysis-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><strong>正在生成报告预评…</strong><span class="elapsed" aria-hidden="true">{{ elapsedSeconds }}s</span></div>
    <div class="analysis-body">
      <div class="report-scan" aria-hidden="true"><svg viewBox="0 0 56 68" fill="none"><path d="M10 3h25l11 11v49H10zM35 3v12h11M18 24h20M18 31h16M18 38h20M18 45h12M18 54l6-5 6 3 8-9"/></svg><span></span></div>
      <div class="analysis-copy"><p>结合实验报告生成评分与评语</p><div>实验内容 · 数据与结论 · 评语建议</div></div>
    </div>
    <div class="analysis-track" aria-hidden="true"><span></span></div>
    <p class="analysis-note">{{ elapsedSeconds >= 30 ? '本次分析耗时较长，请继续等待结果返回。' : '预评生成中，结果将自动显示。' }}<br>AI 建议需由教师审核确认。</p>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'

const props = defineProps({ reviewing: Boolean })
const elapsedSeconds = ref(0)

watch(() => props.reviewing, (reviewing, _, onCleanup) => {
  elapsedSeconds.value = 0
  if (!reviewing) return
  const startedAt = Date.now()
  const timer = setInterval(() => {
    elapsedSeconds.value = Math.floor((Date.now() - startedAt) / 1000)
  }, 1000)
  onCleanup(() => clearInterval(timer))
}, { immediate: true })
</script>

<style scoped>
.ai-analysis { margin-top: 12px; padding: 12px; border-radius: 6px; background: #f5f6ff; color: #334155; }
.analysis-heading { display: flex; align-items: center; gap: 8px; }
.analysis-heading strong { font-size: 13px; font-weight: 600; }
.elapsed { margin-left: auto; color: #64748b; font-size: 12px; font-variant-numeric: tabular-nums; }
.analysis-wave { display: flex; align-items: center; gap: 2px; height: 18px; }
.analysis-wave i { width: 3px; height: 12px; border-radius: 2px; background: #6366f1; animation: analysis-wave 1.1s ease-in-out infinite alternate; }
.analysis-wave i:nth-child(2), .analysis-wave i:nth-child(4) { animation-delay: -.4s; }
.analysis-wave i:nth-child(3) { animation-delay: -.8s; }
.analysis-body { display: flex; align-items: center; gap: 12px; margin: 14px 0; }
.report-scan { position: relative; width: 48px; height: 58px; flex-shrink: 0; overflow: hidden; }
.report-scan svg { width: 100%; height: 100%; stroke: #818cf8; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.report-scan > span { position: absolute; top: 0; left: 6px; right: 5px; height: 2px; background: #4f46e5; animation: report-scan 2.5s ease-in-out infinite; }
.analysis-copy { min-width: 0; font-size: 12px; line-height: 1.7; color: #475569; }
.analysis-copy p { margin: 0 0 6px; font-size: 12px; color: #334155; }
.analysis-track { height: 3px; overflow: hidden; background: #e0e7ff; border-radius: 3px; }
.analysis-track span { display: block; width: 35%; height: 100%; background: #6366f1; animation: analysis-travel 1.8s ease-in-out -.35s infinite; }
.analysis-note { margin: 9px 0 0; font-size: 12px; line-height: 1.7; color: #475569; }
@keyframes analysis-wave { from { transform: scaleY(.35); } to { transform: scaleY(1); } }
@keyframes report-scan { 0%, 100% { transform: translateY(10px); } 50% { transform: translateY(49px); } }
@keyframes analysis-travel { from { transform: translateX(-110%); } to { transform: translateX(390%); } }
@keyframes analysis-pulse { from { opacity: .45; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .analysis-wave i, .report-scan > span, .analysis-track span {
    animation-name: analysis-pulse;
    animation-duration: 1.4s;
    animation-direction: alternate;
  }
  .report-scan > span { top: 28px; }
  .analysis-track span { margin: auto; }
}
/* Preserve the analysis layout's natural height in every review state. */
.ai-analysis.is-placeholder { visibility: hidden; pointer-events: none; }
/* Start each animation on request, never while reserving space. */
.is-placeholder .analysis-wave i,
.is-placeholder .report-scan > span,
.is-placeholder .analysis-track span { animation: none; }
</style>
