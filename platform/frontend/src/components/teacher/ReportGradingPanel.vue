<template>
  <aside class="grade-panel" aria-label="报告批改">
    <section class="ai-review-card">
      <header class="card-heading"><h2>AI 预评</h2><div class="ai-score" :class="{ 'is-empty': aiScore == null }"><strong>{{ reviewing ? '…' : aiScore ?? '—' }}</strong><span>/ {{ maxScore }}</span></div><button type="button" class="btn-review" :disabled="busy || !sessionId" @click="$emit('ai-review')">{{ reviewing ? '预评中…' : aiScore == null ? '开始预评' : '重新预评' }}</button></header>
      <p v-if="reviewing" class="ai-comment" role="status">正在预评，已用 {{ elapsedSeconds }} 秒</p>
      <p v-else-if="aiComment" class="ai-comment custom-scroll" aria-label="AI 评语">{{ aiComment }}</p>
      <p v-if="!reviewing && aiScore != null && !reviewError" class="review-state">预评结果待教师确认</p>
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
        <button type="button" class="btn-submit" :disabled="busy || !canFinish || !sessionId" @click="$emit('finish')">{{ saving ? '正在提交…' : gradingCompleted ? '保存修改' : '提交批改结果' }}</button>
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
.grade-panel { display:flex; flex-direction:column; background:white; min-width:0; min-height:0; color:#1b2a40; border-left:1px solid #e4e9f1; font-size:14px; overflow:auto }
.ai-review-card { padding:12px 16px; border-bottom:1px solid #e4e9f1 }
.teacher-grade-card { display:flex; flex:1; min-height:300px; flex-direction:column }
.teacher-grade-card>.card-heading { padding:12px 16px 0 }
.card-heading,.ai-score,.teacher-score-row { display:flex; gap:8px; align-items:center; flex-wrap:wrap }
.card-heading h2 { font-size:15px; font-weight:600 }
.ai-score { gap:4px; color:#53647b }
.ai-score strong { font-size:18px; color:#4f46e5 }
button { min-height:36px; border:1px solid #d7dfea; border-radius:6px; color:#4f46e5; padding:0 10px; margin-left:auto }
button:hover:not(:disabled) { background:#eef2ff }
button:disabled { opacity:.5; cursor:not-allowed }
:is(input,textarea,button):focus-visible { outline:2px solid #818cf8 }
.ai-comment { max-height:21vh; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; margin-top:10px; line-height:1.7 }
.review-state,.grade-status { font-size:13px; color:#53647b; margin-top:6px }
.review-error { color:#b42318; margin-top:8px; overflow-wrap:anywhere }
.grade-editor { flex:1; min-height:0; overflow:auto; padding:12px 16px }
.teacher-score-row { margin-block:14px }
.teacher-score-row input,.comment-input { border:1px solid #d7dfea; border-radius:6px; padding:7px 10px; font-size:14px }
.teacher-score-row input { width:102px; font-size:16px; font-weight:600 }
.comment-input { width:100%; min-height:120px; resize:vertical; margin-top:6px; line-height:1.7 }
.grade-footer { padding:8px 16px 12px; border-top:1px solid #e4e9f1; background:white }
.grade-status { margin:0 0 6px }
.completed { color:#087458 }
.btn-submit { background:#4f46e5; color:white; border-color:transparent; width:100% }
.btn-submit:hover:not(:disabled) { background:#4338ca }
@media(max-width:1080px){
  .grade-panel { min-height:0 }
  .grade-editor { overflow:visible }
  .grade-footer { position:sticky; bottom:0 }
}
@media(max-width:768px) { .grade-panel { width:100%; flex:none; border-left:0; overflow:visible } }
</style>
