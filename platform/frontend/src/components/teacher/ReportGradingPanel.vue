<template>
  <aside class="grade-panel" aria-label="报告批改">
    <section class="ai-review-card">
      <header class="card-heading"><h2>AI 预评</h2><div class="ai-score" :class="{ 'is-empty': aiScore == null }"><strong>{{ reviewing ? '…' : aiScore ?? '—' }}</strong><span>/ {{ maxScore }}</span></div><button type="button" class="btn-review" :disabled="busy || !sessionId" @click="$emit('ai-review')">{{ reviewing ? '预评中…' : aiScore == null ? '开始预评' : '重新预评' }}</button></header>
      <div class="ai-content">
      <div class="ai-analysis" :class="{ 'is-placeholder': !reviewing }" :aria-hidden="!reviewing" :role="reviewing ? 'status' : undefined" :aria-live="reviewing ? 'polite' : 'off'">
        <div class="analysis-heading"><span class="analysis-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><strong>正在生成报告预评…</strong><span class="elapsed" aria-hidden="true">{{ elapsedSeconds }}s</span></div>
        <div class="analysis-body">
          <div class="report-scan" aria-hidden="true"><svg viewBox="0 0 56 68" fill="none"><path d="M10 3h25l11 11v49H10zM35 3v12h11M18 24h20M18 31h16M18 38h20M18 45h12M18 54l6-5 6 3 8-9"/></svg><span></span></div>
          <div class="analysis-copy"><p>结合实验报告生成评分与评语</p><div>实验内容 · 数据与结论 · 评语建议</div></div>
        </div>
        <div class="analysis-track" aria-hidden="true"><span></span></div>
        <p class="analysis-note">{{ elapsedSeconds >= 30 ? '本次分析耗时较长，请继续等待结果返回。' : '预评生成中，结果将自动显示。' }}<br>AI 建议需由教师审核确认。</p>
      </div>
      <div v-if="!reviewing" class="ai-result" :key="`${sessionId}-${aiScore}-${aiComment}`">
        <p v-if="aiScore != null && !reviewError" class="result-ready"><span aria-hidden="true">✓</span> 预评已生成<span>待教师确认</span></p>
        <div class="ai-comment custom-scroll" aria-label="AI 评语">{{ aiComment || '暂无预评结果，可先阅读报告并手动批改。' }}</div>
      </div>
      </div>
      <p v-if="reviewError" class="review-error" role="alert">{{ reviewError }}</p>
    </section>
    <section class="teacher-grade-card">
      <header class="card-heading"><h2>教师批改</h2><button type="button" class="btn-adopt" :disabled="busy || aiScore == null" @click="adoptReview">采用 AI 结果</button></header>
      <div class="grade-editor custom-scroll">
      <ProcessScoreSummary :assessment="processAssessment" :report-score="gradingCompleted ? publishedReportScore : null" :overall-score="overallScore" :process-weight="processWeight" />
      <div class="teacher-score-row"><label for="teacher-score">报告得分</label><input id="teacher-score" v-model.number="scoreModel" type="number" min="0" :max="maxScore" step="0.1" placeholder="待评分" :disabled="busy" :aria-invalid="score != null && !canFinish" /><span>/ {{ maxScore }}</span></div>
      <p v-if="score != null && !canFinish" class="review-error">请输入 0–{{ maxScore }} 之间的分数。</p>
      <label class="field-label" for="teacher-comment">批改意见</label>
      <textarea id="teacher-comment" v-model="commentModel" class="comment-input" placeholder="填写批改意见" :disabled="busy" />
      </div>
      <footer class="grade-footer">
        <p class="grade-status" :class="{ completed: gradingCompleted && !draftPending }" aria-live="polite">{{ draftPending ? '有修改待提交 · 切换报告时暂存' : gradingCompleted ? '批改已完成' : '尚未提交批改结果' }}</p>
        <button type="button" class="btn-submit" :disabled="busy || !canFinish || !sessionId" @click="$emit('finish')">{{ saving ? '正在提交…' : gradingCompleted ? '保存批改修改' : '提交批改结果' }}</button>
      </footer>
    </section>
  </aside>
</template>

<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import ProcessScoreSummary from '../experiment/ProcessScoreSummary.vue'

const props = defineProps({
  processAssessment: Object,
  overallScore: { type: Number, default: null },
  publishedReportScore: { type: Number, default: null },
  processWeight: { type: Number, default: 40 },
  sessionId: { type: [Number, String], default: null },
  score: { type: Number, default: null },
  comment: { type: String, default: '' },
  maxScore: { type: Number, default: 100 },
  aiScore: { type: Number, default: null },
  aiComment: { type: String, default: '' },
  reviewError: { type: String, default: '' },
  reviewing: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  gradingCompleted: { type: Boolean, default: false },
  draftPending: { type: Boolean, default: false }
})
const emit = defineEmits(['update:score', 'update:comment', 'ai-review', 'finish'])
const elapsedSeconds = ref(0)
let reviewClock = null
function stopReviewClock() {
  if (reviewClock != null) clearInterval(reviewClock)
  reviewClock = null
}
watch(() => [props.reviewing, props.sessionId], ([reviewing]) => {
  stopReviewClock()
  elapsedSeconds.value = 0
  if (!reviewing) return
  const startedAt = Date.now()
  reviewClock = setInterval(() => {
    elapsedSeconds.value = Math.floor((Date.now() - startedAt) / 1000)
  }, 1000)
}, { immediate: true })
onBeforeUnmount(stopReviewClock)
const busy = computed(() => props.reviewing || props.saving || props.loading)
const scoreModel = computed({ get: () => props.score, set: value => emit('update:score', value === '' ? null : value) })
const commentModel = computed({ get: () => props.comment, set: value => emit('update:comment', value) })
const canFinish = computed(() => props.score != null && Number.isFinite(Number(props.score)) && Number(props.score) >= 0 && Number(props.score) <= props.maxScore)
function adoptReview() {
  if (busy.value || props.aiScore == null) return
  emit('update:score', props.aiScore)
  emit('update:comment', props.aiComment)
}
</script>

<style scoped>
.grade-panel { display: flex; flex-direction: column; overflow: hidden; gap: 10px; min-width: 0; min-height: 0; }
.ai-review-card, .teacher-grade-card { display: flex; flex-direction: column; min-height: 0; min-width: 0; border: 1px solid #e4e9f3; border-radius: 12px; background: #fff; padding: 12px; }
.card-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
.card-heading h2 { white-space: nowrap; font-size: 15px; font-weight: 700; color: #1e293b; margin: 0; }
.card-heading button { border: 1px solid #e4e9f3; border-radius: 6px; background: #fff; padding: 6px 10px; font-size: 12px; color: #4f46e5; white-space: nowrap; }
.card-heading button:hover:not(:disabled) { background: #f5f3ff; border-color: #c4b5fd; }
.ai-score { display: flex; align-items: baseline; gap: 8px; margin: 0 auto 0 4px; color: #4f46e5; }
.ai-score strong { font-size: 24px; line-height: 1.15; font-weight: 700; font-variant-numeric: tabular-nums; }
.ai-score span { color: #64748b; font-size: 12px; }
.ai-score.is-empty { color: #64748b; }
.field-label { font-size: 12px; font-weight: 600; color: #475569; margin-bottom: 6px; }
.ai-comment { max-height: clamp(80px, 14vh, 140px); min-height: 56px; margin-top: 8px; overflow-y: auto; padding: 8px 10px; background: #f8fafc; border-radius: 6px; color: #475569; font-size: 13px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.teacher-score-row { display: flex; align-items: center; gap: 10px; margin: 6px 0; flex-shrink: 0; font-size: 13px; color: #64748b; }
.teacher-score-row label { color: #475569; font-weight: 600; }
.teacher-score-row input { width: 96px; min-width: 0; height: 34px; padding: 4px 10px; border: 1px solid #dbe2ec; border-radius: 6px; font-size: 18px; font-weight: 600; color: #1e293b; }
.comment-input { flex: 1; width: 100%; min-height: 180px; flex-shrink: 0; resize: none; padding: 12px; border: 1px solid #dbe2ec; border-radius: 6px; color: #334155; background: #fff; font-size: 13px; line-height: 1.7; }
.grade-status { flex: 1; margin: 0; color: #64748b; font-size: 11px; line-height: 1.5; }
.grade-status.completed { color: #047857; }
.grade-footer { display: flex; align-items: center; gap: 12px; flex-shrink: 0; padding-top: 8px; margin-top: 8px; border-top: 1px solid #e4e9f3; background: #fff; }
.btn-submit { min-width: 140px; padding: 0 18px; height: 36px; border: 0; border-radius: 7px; background: #6366f1; color: #fff; font-weight: 600; font-size: 13px; }
.btn-submit:hover:not(:disabled) { background: #4f46e5; }
button:disabled { opacity: 0.45; cursor: not-allowed; }
input:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid #a5b4fc; outline-offset: 2px; }
.review-error { color: #dc2626; font-size: 12px; line-height: 1.6; margin: 8px 0; overflow-wrap: anywhere; }
.custom-scroll::-webkit-scrollbar { width: 5px; }
.custom-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
.ai-review-card { flex: 0 0 auto; }
.teacher-grade-card { flex: 1; overflow: hidden; }
.grade-editor { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto; margin-top: 8px; padding: 2px; }
.grade-editor > :not(.comment-input) { flex-shrink: 0; }
.grade-editor :deep(.score-summary) { margin: 0; padding: 5px 8px; gap: 2px 12px; font-size: 11px; line-height: 1.5; border-radius: 6px; }
.grade-editor :deep(.score-summary > span) { white-space: nowrap; }
.grade-editor :deep(.score-summary small) { font-size: 10px; }
.ai-review-card .card-heading { flex-wrap: wrap; }
@media (max-height: 800px) and (min-width: 1101px) { .ai-comment { max-height: 88px; } }
@media (max-width: 1100px) { .grade-panel { height: 640px; min-height: 520px; } }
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
.analysis-track span { display: block; width: 35%; height: 100%; background: #6366f1; animation: analysis-travel 1.8s ease-in-out infinite; }
.analysis-note { margin: 9px 0 0; font-size: 12px; line-height: 1.7; color: #475569; }
.result-ready { display: flex; align-items: center; gap: 5px; margin: 10px 0 0; font-size: 12px; color: #047857; }
.result-ready > span:last-child { margin-left: auto; color: #64748b; font-size: 11px; }
.ai-content { position: relative; flex-shrink: 0; }
/* Preserve the analysis layout's natural height in every review state. */
.ai-analysis.is-placeholder { visibility: hidden; pointer-events: none; }
.ai-result { position: absolute; inset: 0; display: flex; flex-direction: column; min-height: 0; animation: review-result-enter 220ms ease-out; }
.ai-result .ai-comment { flex: 1; min-height: 0; max-height: none; }
@keyframes analysis-wave { from { transform: scaleY(.35); } to { transform: scaleY(1); } }
@keyframes report-scan { 0%, 100% { transform: translateY(10px); } 50% { transform: translateY(49px); } }
@keyframes analysis-travel { from { transform: translateX(-110%); } to { transform: translateX(390%); } }
@keyframes review-result-enter { from { opacity: .5; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) {
  .analysis-wave i, .report-scan > span, .analysis-track span, .ai-result { animation: none; }
  .report-scan > span { top: 28px; }
}
</style>
