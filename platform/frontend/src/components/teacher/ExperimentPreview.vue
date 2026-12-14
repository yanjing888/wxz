<template>
  <article class="preview" aria-label="实验预览">
    <header class="heading">
      <button type="button" class="return" @click="$emit('back')">‹ 目录</button>
      <span class="subject">{{ categoryLabel(item.category) }}</span>
      <span v-if="simulation" class="simulation">{{ simulation }}</span>
      <div class="actions">
        <button type="button" :disabled="loading" @click="$emit('open', false)">查看详情</button>
        <template v-if="item.simulation?.standalone">
          <button type="button" :disabled="loading" @click="$emit('simulation', 'report')">查看成绩</button>
          <button type="button" :disabled="loading" @click="$emit('simulation', 'students')">分配实验</button>
        </template>
        <template v-else>
          <button type="button" :disabled="loading" @click="$emit('open', true)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L21 6a1.4 1.4 0 0 0 0-2l-1-1a1.4 1.4 0 0 0-2 0L5 16z"/></svg>编辑实验
          </button>
        </template>
      </div>
    </header>
    <div class="body">
      <section class="intro">
        <div>
          <h2>{{ item.name }}</h2>
          <span v-if="simulation" class="simulation compact">{{ simulation }}</span>
          <p v-if="item.description">{{ item.description }}</p>
        </div>
        <img v-if="preview" :src="preview" :alt="item.name + '仿真场景'" />
      </section>
      <template v-if="item.simulation?.standalone">
        <section v-if="guide.length" class="guide">
          <h3>实验流程</h3>
          <ol>
            <li v-for="(stage, index) in guide" :key="stage.title">
              <button type="button" :disabled="loading" @click="$emit('open', false, String(index + 1))">
                <span class="number">{{ index + 1 }}</span>
                <span>{{ stage.title }}</span>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
              </button>
            </li>
          </ol>
        </section>
        <section v-if="rubric.length" class="rubric">
          <header>
            <h3>仿真评分</h3>
            <span>{{ rubric.length }} 项必做 · 满分 {{ rubricTotal }} 分</span>
          </header>
          <ol>
            <li v-for="(rule, index) in rubric" :key="rule.label">
              <span class="number">{{ index + 1 }}</span>
              <div>{{ rule.label }}
                <p v-if="rule.qualityLabel">其中 {{ rule.qualityPoints }} 分要求{{ rule.qualityLabel }}</p>
              </div>
              <span class="score">
                <span class="bar"><i :style="{width: rule.maxPoints / maxRubric * 100 + '%'}" /></span>
                {{ rule.maxPoints }} 分
              </span>
            </li>
          </ol>
          <p>学生完成所有必做项并提交后才能通过。仿真成绩单独记录，无需提交实验报告。</p>
        </section>
        <section v-else>
          <h3>仿真任务</h3>
          <p v-for="[id, step] in steps" :key="id">{{ step.desc }}</p>
        </section>
      </template>
      <template v-else>
        <dl class="summary">
          <div><dt>实验步骤</dt><dd>{{ steps.length }} <small>步</small></dd></div>
          <div><dt>采集读数</dt><dd>{{ readingCount }} <small>步</small></dd></div>
          <div><dt>必交图片</dt><dd>{{ photoCount }} <small>步</small></dd></div>
          <div><dt>教师评分</dt><dd>{{ reviewed.length }} <small>步</small></dd></div>
        </dl>
        <section class="flow">
          <header><h3>实验流程</h3><span>采集与提交</span><span>过程分值</span></header>
          <details v-for="[id, step] in steps" :key="id">
            <summary>
              <span class="step"><span class="number">{{ id }}</span>{{ step.title }}</span>
              <span class="requirements">{{ requirements(step) }}</span>
              <span class="score" v-if="step.assessmentRequired !== false">
                <span class="bar"><i :style="{width: score(step) / maxScore * 100 + '%'}" /></span>{{ score(step) }} 分
              </span>
              <span v-else class="score">不计分</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </summary>
            <div class="instructions">
              <p v-if="step.desc">{{ step.desc }}</p>
              <p v-if="step.dataFields?.length"><strong>读数字段</strong>{{ step.dataFields.map(fieldLabel).join('、') }}</p>
              <p v-if="step.assessmentCriteria?.length"><strong>评分要点</strong>{{ step.assessmentCriteria.join('、') }}</p>
              <p v-if="step.assessmentBlocking">本步需教师通过后才能继续。</p>
              <button type="button" :disabled="loading" @click="$emit('open', false, id)">查看步骤指引 →</button>
            </div>
          </details>
        </section>
      </template>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { categoryLabel } from '../../utils/experimentCategories'

const props = defineProps({ item: { type: Object, required: true }, loading: Boolean })
defineEmits(['back', 'open', 'simulation'])
const preview = computed(() => ({
  newton_rings: '/physics-lab/optics/preview-rings.jpg',
  air_wedge_thickness: '/physics-lab/optics/preview-wedge.jpg'
})[props.item.code])
const simulation = computed(() => {
  const sim = props.item.simulation
  if (sim?.standalone) return '仿真实验'
  if (sim?.url?.trim()) return sim.required ? '仿真预习必修' : '仿真预习选修'
  return ''
})
const steps = computed(() => Object.entries(props.item.steps || {}))
const guide = computed(() => props.item.simulation?.guideSteps || [])
const rubric = computed(() => props.item.simulation?.rubric || [])
const rubricTotal = computed(() => rubric.value.reduce((sum, rule) => sum + rule.maxPoints, 0))
const maxRubric = computed(() => Math.max(1, ...rubric.value.map(rule => rule.maxPoints)))
const hasData = step => step.dataSource === 'device' || step.dataFields?.length
const readingCount = computed(() => steps.value.filter(([, step]) => hasData(step)).length)
const photoCount = computed(() => steps.value.filter(([, step]) => step.imageRequired !== false).length)
const reviewed = computed(() => steps.value.filter(([, step]) => step.assessmentRequired !== false))
// Mirrors ProcessAssessmentService.maxScore for older configurations.
const score = step => step.assessmentMaxScore > 0 ? step.assessmentMaxScore : 10
const maxScore = computed(() => Math.max(1, ...reviewed.value.map(([, step]) => score(step))))
const fieldLabel = field => field.label + (field.unit ? '（' + field.unit + '）' : '')
function requirements(step) {
  const data = step.dataSource === 'device' ? '仪器采集' : step.dataSource === 'image' ? '图像读数' : '手动记录'
  return [hasData(step) && data, step.imageRequired !== false && '图片', step.tableRequired && '表格']
    .filter(Boolean).join(' · ') || '—'
}
</script>

<style scoped>
.preview { display:flex; flex-direction:column; min-height:0; min-width:0; background:white; border:1px solid var(--rule); border-radius:12px; container:preview / inline-size; overflow:hidden }
.heading,.actions,.actions button,.intro,.step,.score { display:flex; align-items:center }
.heading { padding:18px 28px 0; gap:14px; flex-wrap:wrap }
.subject { font-size:15px; font-weight:600; color:var(--accent) }
.simulation { font-size:13px; color:#086e61; font-weight:500; background:#e6f7f3; padding:3px 8px; border-radius:5px }
.compact { display:none }
.actions { gap:10px; margin-left:auto }
.actions button,.return { gap:6px; font-weight:500; min-height:36px; border-radius:7px; padding:0 13px; border:1px solid #d6deeb }
.actions button:last-child { color:var(--accent); border-color:#c4d1f8; background:#f1f5ff }
.actions button:hover,.return:hover { background:#e7edfb }
button:disabled { opacity:.55 }
button:focus-visible,summary:focus-visible { outline:2px solid var(--accent); outline-offset:-2px }
.return { display:none }
svg { width:17px; height:17px; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; fill:none }
.body { overflow:auto; padding:0 28px 24px; scrollbar-width:thin; scrollbar-color:#c4cfdd transparent }
.intro { gap:26px; justify-content:space-between; padding:20px 0 24px }
.intro img { width:27%; max-width:246px; aspect-ratio:1.82; object-fit:cover; border-radius:8px }
h2 { font-size:clamp(20px,2.6cqw,26px); font-weight:650; line-height:1.45; overflow-wrap:anywhere }
p { line-height:1.85; color:var(--muted); overflow-wrap:anywhere; margin-top:10px }
.summary { display:grid; grid-template-columns:repeat(4,1fr); padding:16px 0; background:#f2f6fb; border-radius:9px }
.summary div { padding:0 12%; border-left:1px solid #dce4ef }
.summary div:first-child { border:none }
dt,.flow header span { font-size:13px; color:var(--muted) }
dd { font-size:24px; line-height:1.25; font-weight:550; margin-top:5px }
small { font-weight:400; font-size:13px; color:var(--muted) }
.flow { margin-top:26px }
.guide { margin-bottom:22px }
.guide ol { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0 24px; margin-top:6px }
.guide button { display:flex; align-items:center; width:100%; height:100%; gap:12px; text-align:left; padding:11px 4px; border-bottom:1px solid var(--rule) }
.guide button:hover { color:var(--accent); background:#f7faff }
.guide svg { margin-left:auto; color:var(--muted); flex:none }
.rubric header { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:14px 18px; background:#f2f6fb; border-radius:8px }
.rubric header span { color:var(--muted); font-size:13px }
.rubric li { display:grid; grid-template-columns:20px minmax(0,1fr) minmax(90px,20%); gap:12px; align-items:center; padding:14px 18px; border-bottom:1px solid var(--rule); font-size:15px; font-weight:550 }
.rubric p { font-size:13px; font-weight:400; margin-top:14px }
.rubric li p { margin-top:3px }
h3 { font-size:17px; font-weight:650 }
.flow header,summary { display:grid; grid-template-columns:minmax(0,1.5fr) minmax(135px,1fr) minmax(100px, .65fr) 18px; align-items:center; column-gap:14px }
.flow header { padding:0 4px 14px; border-bottom:1px solid var(--rule) }
.flow header span:last-child { text-align:right }
details { border-bottom:1px solid #e7ecf3 }
summary { min-height:60px; padding:12px 4px; cursor:pointer; list-style:none }
summary::-webkit-details-marker { display:none }
summary:hover,details[open] { background:#f7faff }
.step { font-size:15px; font-weight:550; gap:16px; overflow-wrap:anywhere }
.number { font-size:13px; color:var(--accent); font-weight:600; flex:none; width:16px; text-align:center }
.requirements { font-size:13px; color:var(--muted) }
.score { gap:10px; justify-content:flex-end; font-size:13px; white-space:nowrap }
.bar { flex:1; max-width:92px; background:#e8eef8; height:6px; border-radius:3px; margin-right:auto }
.bar i { display:block; height:100%; background:#5274d9; border-radius:inherit }
summary svg { color:var(--muted) }
details[open] summary svg { transform:rotate(180deg) }
.instructions { padding:0 24px 18px 38px }
.instructions p { margin:0 0 7px }
.instructions strong { color:var(--ink); margin-right:12px }
.instructions button { color:var(--accent); min-height:32px }
@container preview (max-width:655px) {
  .guide ol { grid-template-columns:1fr }
  .heading { padding:14px 16px 0; gap:8px }
  .actions { gap:6px }
  .actions button,.return { padding:0 9px }
  .body { padding:0 16px 16px }
  .intro { gap:12px; padding:16px 0 }
  .intro img { display:none }
  .flow header { display:block; padding-bottom:10px }
  .flow header span { display:none }
  .rubric li { padding:12px 0; gap:7px; font-size:14px; grid-template-columns:18px minmax(0,1fr) 62px }
  .rubric header { padding:12px 8px }
  summary { grid-template-columns:minmax(0,1fr) 65px 16px; gap:5px 8px }
  .step { gap:10px }
  .requirements { grid-row:2; grid-column:1; padding-left:26px }
  summary .score { grid-column:2; grid-row:1/3 }
  summary svg { grid-column:3; grid-row:1/3 }
  .instructions { padding:0 12px 12px 30px }
  .summary div { padding:0; text-align:center }
  .summary dt { font-size:12px }
  dd { font-size:21px }
}
@container catalog (max-width:780px) {
  .preview { flex:1 }
  .return { display:inline-block }
  .subject { display:none }
}
@container preview (max-width:385px) {
  .actions button,.return { padding-inline:6px; font-size:13px }
  .simulation { display:none }
  .compact { display:inline-block; margin-top:8px }
  .actions button,.return { min-height:40px }
}
</style>
