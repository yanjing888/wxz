<template>
  <div class="results custom-scroll">
    <div class="sheet">
      <header>
        <h2>{{ reviewing ? '预习历史成绩' : '仿真预习成绩' }}</h2>
        <button v-if="reviewing" class="action" type="button" @click="$emit('close')">继续仿真</button>
        <button v-else class="action" type="button" :disabled="busy" @click="$emit('start')">{{ busy ? '启动中…' : '重新预习' }}</button>
      </header>
      <section ref="breakdown" aria-label="成绩明细" aria-live="polite">
        <div class="summary">
          <div class="score-line">
            <span>第 {{ selected.attemptNo }} 次</span>
            <strong>{{ selected.score ?? empty }}<small> 分</small></strong>
            <span :class="selected.passed ? 'passed' : 'failed'">{{ selected.passed ? '已通过' : '未通过' }}</span>
          </div>
          <span v-if="best && best.id !== selected.id">预习成绩　{{ best.score }} 分（第 {{ best.attemptNo }} 次）</span>
        </div>
        <dl>
          <div><dt>完成步骤</dt><dd>{{ selected.completedSteps }}/{{ selected.totalSteps }}</dd></div>
          <div><dt>实验用时</dt><dd>{{ duration(selected.durationSeconds) }}</dd></div>
          <div><dt>测量记录</dt><dd>{{ selected.recordCount ?? empty }} 次</dd></div>
          <div><dt>违规操作</dt><dd>{{ selected.violationCount ?? empty }} 次</dd></div>
        </dl>
        <p class="feedback">{{ selected.passed ? '仿真预习已通过。可在预习报告中核对得分，实操记录和实验报告单独提交。' : '本次预习未通过。可查看预习报告并重新练习，也可以进入已开放的实验台。' }}</p>
        <button type="button" class="action" :aria-expanded="preview" @click="preview = !preview">{{ preview ? '收起报告' : '预习报告' }}</button>
        <table v-show="preview">
          <thead><tr><th>评分项</th><th>完成情况</th><th>得分 / 满分</th></tr></thead>
          <tbody>
            <tr v-for="step in rubricRows(selected.rubric)" :key="step.label">
              <td>{{ step.label }}</td>
              <td :class="{ failed: !step.done }">{{ step.status }}</td>
              <td>{{ step.points ?? empty }} / {{ step.maxPoints ?? empty }}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <aside aria-label="提交记录">
        <h3>提交记录</h3>
        <button v-for="row in attempts" :key="row.id" class="record" type="button" :aria-pressed="selected.id === row.id" @click="select(row)">
          <span>第 {{ row.attemptNo }} 次</span>
          <span :class="row.passed ? 'passed' : 'failed'">{{ row.passed ? '已通过' : '未通过' }}</span>
          <strong>{{ row.score ?? empty }} 分</strong>
          <time>{{ dateTime(row.submittedAt) || empty }}</time>
        </button>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { bestAttempt, dateTime, duration, rubricRows } from '../../utils/physicsLabResults'

const props = defineProps({
  attempts: { type: Array, required: true },
  busy: Boolean,
  reviewing: Boolean
})
defineEmits(['start', 'close'])
const empty = '—'
const breakdown = ref(null)
const selectedId = ref(null)
const preview = ref(false)
const selected = computed(() => props.attempts.find(row => row.id === selectedId.value) || props.attempts[0])
const best = computed(() => bestAttempt(props.attempts))
function select(row) {
  selectedId.value = row.id
  breakdown.value?.scrollIntoView({ block: 'nearest' })
}
</script>

<style scoped>
.results { overflow:auto; padding:24px; color:var(--text-base); }
/* 1088px = 2 × 24px inset + 728px details + 32px gap + 280px history. */
.sheet { margin:0 auto; max-width:1088px; padding:24px; display:grid; grid-template-columns:minmax(0,1fr) 280px; gap:24px 32px; background:white; border-radius:8px; }
header,.summary,.score-line { display:flex; align-items:center; gap:12px; }
header,.summary { justify-content:space-between; }
header { grid-column:1/-1; }
h2,h3,.score-line strong { color:var(--text-strong); font-weight:600; }
h2 { font-size:22px; }
h3 { font-size:16px; margin-bottom:12px; }
.action { min-height:36px; padding:0 16px; background:var(--brand-600); color:white; border-radius:6px; }
.action:disabled { opacity:.65; }
.action:hover:not(:disabled) { background:var(--brand-700); }
button:focus-visible { outline:2px solid var(--brand-600); outline-offset:2px; }
.summary { flex-wrap:wrap; color:var(--text-muted); }
.score-line strong { font-size:32px; line-height:1.2; }
.score-line small { font-size:14px; font-weight:400; }
.passed { color:#146b4b; }
.failed { color:#964113; }
dl { display:grid; grid-template-columns:repeat(4,1fr); margin:20px 0 12px; gap:12px; }
dt,time,th { color:var(--text-muted); font-size:13px; font-weight:400; }
dd { font-size:16px; margin-top:4px; }
table { width:100%; border-collapse:collapse; }
th,td { padding:12px 0; text-align:right; border-bottom:1px solid var(--border-soft); }
th:first-child,td:first-child { text-align:left; }
th:not(:first-child),td:not(:first-child) { white-space:nowrap; padding-left:12px; }
.record { display:grid; width:100%; grid-template-columns:auto 1fr auto; align-items:center; gap:4px 14px; text-align:left; padding:10px 12px; border-radius:6px; }
.record:hover { outline:1px solid var(--border-strong); }
.record[aria-pressed=true] { background:var(--bg-muted); }
.record strong { font-weight:600; text-align:right; }
time { grid-column:1/-1; }
@media(max-width:880px) {
  .sheet { grid-template-columns:minmax(0,1fr); padding:16px; gap:20px; }
  .results { padding:12px; }
  .action { min-height:44px; }
}
@media(max-width:540px) {
  .results { padding:0; }
  .sheet { border-radius:0; }
  dl { grid-template-columns:repeat(2,1fr); }
  h2 { font-size:18px; }
  td,th { font-size:13px; }
  th:not(:first-child),td:not(:first-child) { padding-left:8px; }
}
.feedback{font-size:14px;line-height:1.65;color:#475569;margin:12px 0}
</style>
