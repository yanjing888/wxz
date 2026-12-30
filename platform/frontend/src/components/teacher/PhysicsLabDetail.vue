<template>
  <dialog ref="dialog" aria-labelledby="physics-detail-title" @close="emit('close')">
    <header>
      <div>
        <h2 id="physics-detail-title">{{ row.studentName }} · {{ experimentName }}</h2>
        <p>{{ row.username }} · {{ row.studentClass }}</p>
      </div>
      <select v-model="id" aria-label="选择仿真记录">
        <option v-for="attempt in row.attempts" :key="attempt.id" :value="attempt.id">
          第 {{ attempt.attemptNo }} 次 · {{ statusLabels[statusOf(attempt)] }}{{ attempt.score == null ? '' : ' · ' + attempt.score + ' 分' }}{{ attempt.id === row.best?.id ? '（预习计分）' : '' }}
        </option>
      </select>
      <button class="close" autofocus type="button" @click="dialog.close()">关闭</button>
    </header>
    <div v-if="error" class="notice" role="alert">{{ error }} <button @click="load">重试</button></div>
    <div v-else-if="!detail" class="notice" role="status">正在读取仿真记录…</div>
    <template v-else>
      <dl>
        <div><dt>开始时间</dt><dd>{{ dateTime(detail.startedAt) || '—' }}</dd></div>
        <div><dt>{{ detail.submittedAt ? '提交时间' : '更新时间' }}</dt><dd>{{ dateTime(detail.submittedAt || detail.updatedAt) || '—' }}</dd></div>
        <div><dt>用时</dt><dd>{{ duration(detail.durationSeconds) }}</dd></div>
        <div><dt>完成步骤</dt><dd>{{ detail.completedSteps }} / {{ detail.totalSteps }}</dd></div>
        <div><dt>得分</dt><dd>{{ detail.score ?? '—' }}</dd></div>
      </dl>
      <nav aria-label="仿真详情">
        <button v-for="item in tabs" :key="item.key" type="button" :aria-pressed="tab === item.key" @click="tab = item.key">
          {{ item.label }}<span v-if="item.count != null"> {{ item.count }}</span>
        </button>
      </nav>
      <section :key="tab" class="custom-scroll">
        <template v-if="tab === 'steps'">
          <table v-if="detail.rubric?.length">
            <thead><tr><th>步骤</th><th>完成情况</th><th class="number">得分 / 满分</th></tr></thead>
            <tbody><tr v-for="(step, index) in rubricRows(detail.rubric)" :key="index">
              <td>{{ step.label }}</td>
              <td :class="{ done: step.done }">{{ step.status }}</td>
              <td class="number">{{ detail.score == null ? '—' : step.points }} / {{ step.maxPoints }}</td>
            </tr></tbody>
          </table>
          <p v-else class="notice">暂无步骤记录</p>
          <template v-if="[1, 2].includes(state.doseWorkflow)">
            <h3>{{ detail.experimentCode === 'gamma' ? '防护、监测与取源' : '防护、取源与剂量登记' }}（仿真）</h3>
            <template v-if="state.doseWorkflow === 2">
              <p>{{ ppeStatus }}</p>
              <p>虚拟 ¹³⁷Cs 源{{ state.csTaken === true ? '已领出' : '未领出' }} · 柜门{{ formatDoor(state.cabinetOpen) }}</p>
              <p v-if="state.sourceWorkflow === 1">
                仪器源位{{ state.sourceOpen ? '已装入 ' + formatValue(state.source) : '为空' }} ·
                装入 {{ placementCounts.placed }} 次 · 取出 {{ placementCounts.removed }} 次
              </p>
            </template>
            <p v-else>{{ admission ? protection(admission) : '尚未确认入室防护' }}</p>
            <dl v-if="dose" class="dose-log">
              <div><dt>剂量仪电源</dt><dd>{{ dose.powered === false ? '已关机' : '已开机' }}</dd></div>
              <div><dt>首次开机时间</dt><dd>{{ dateTime(dose.startedAt) || '—' }}</dd></div>
              <div><dt>仿真监测时长</dt><dd>{{ duration(dose.elapsedSeconds) }}</dd></div>
              <div><dt>开机累计剂量</dt><dd>{{ doseValue(dose.startUSv) }}</dd></div>
              <div><dt>结束读数时间</dt><dd>{{ dateTime(dose.endedAt) || '未读数' }}</dd></div>
              <div><dt>结束累计剂量</dt><dd>{{ doseValue(dose.endUSv) }}</dd></div>
              <div><dt>学生登记值</dt><dd>{{ doseValue(dose.recordedUSv, '未登记') }}</dd></div>
            </dl>
            <p v-else>尚未开启剂量仪</p>
          </template>
          <template v-if="detail.experimentCode === 'gamma' || state.discussion?.trim()">
            <h3>误差分析与讨论</h3>
            <p class="discussion">{{ state.discussion?.trim() || '尚未填写' }}</p>
          </template>
        </template>
        <template v-else-if="tab === 'records'">
          <table v-if="records.length" class="measurements">
            <thead><tr><th>序号</th><th v-for="[field, label] in columns" :key="field">{{ label }}</th></tr></thead>
            <tbody><tr v-for="(record, index) in records" :key="index">
              <td>{{ index + 1 }}</td>
              <td v-for="[field] in columns" :key="field">{{ formatValue(record[field]) }}</td>
            </tr></tbody>
          </table>
          <p v-else class="notice">暂无测量数据</p>
        </template>
        <template v-else>
          <table v-if="events.length">
            <thead><tr><th>操作时间</th><th>操作</th><th>记录</th></tr></thead>
            <tbody><tr v-for="(event, index) in events.slice(0, limit)" :key="index" :class="{ incident: event.action === 'safety-violation' }">
              <td>{{ dateTime(event.time) || '—' }}</td>
              <td>{{ Object.hasOwn(actionNames, event.action) ? actionNames[event.action] : event.action }}</td>
              <td>{{ eventValue(event) }}</td>
            </tr></tbody>
          </table>
          <p v-else class="notice">{{ tab === 'incidents' ? '无违规记录' : '暂无操作记录' }}</p>
          <button v-if="events.length > limit" class="more" @click="limit += 100">查看更多</button>
        </template>
      </section>
    </template>
  </dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import http from '../../api/http'
import { dateTime, duration, rubricRows, statusLabels, statusOf } from '../../utils/physicsLabResults.js'

const props = defineProps({
  row: { type: Object, required: true },
  experimentName: { type: String, required: true }
})
const emit = defineEmits(['close'])
const dialog = ref(null), id = ref(props.row.current.id), tab = ref('steps')
const detail = shallowRef(null), error = ref(''), limit = ref(100)
const state = computed(() => detail.value?.result?.state || {})
const dose = computed(() => state.value.dose)
const admission = computed(() => state.value.events?.findLast(e => e.action === 'entry-rules-acknowledged'))
const records = computed(() => state.value.records || [])
const ppeStatus = computed(() => {
  const actions = new Set(state.value.events?.map(event => event.action))
  return [['suit', '防护服'], ['visor', '防护帽'], ['gloves', '防护手套']].map(([key, name]) => {
    if (state.value.ppe?.[key]) return name + '已穿戴'
    return name + (actions.has('wear-' + key) ? '已脱下' : '未穿戴')
  }).join(' · ')
})
const placementCounts = computed(() => {
  const log = state.value.events || []
  return {
    placed: log.filter(event => event.action === 'place-source').length,
    removed: log.filter(event => event.action === 'remove-source').length
  }
})
const events = computed(() => {
  const all = state.value.events || []
  return tab.value === 'incidents' ? all.filter(e => e.action === 'safety-violation') : all
})
const tabs = computed(() => [
  { key: 'steps', label: '步骤与得分' },
  { key: 'records', label: '测量数据', count: detail.value.recordCount },
  { key: 'events', label: '操作记录', count: state.value.events?.length || 0 },
  { key: 'incidents', label: '安全违规', count: detail.value.violationCount }
])
const columns = computed(() => detail.value.experimentCode === 'gamma' ? [
  ['material', '材料'], ['plateCount', '片数'], ['thickness', '总厚度 (mm)'], ['time', '采集 (s)'],
  ['peakCount', '峰顶计数'], ['net', '净峰面积'], ['rate', '计数率 (s⁻¹)']
] : [
  ['method', '方法'], ['x', '位置 (cm)'], ['ch', '峰位 (道)'], ['pc', 'pc (MeV)'],
  ['ek', 'Ek (MeV)'], ['em', 'Em (MeV)'], ['es', 'Es (MeV)'], ['time', '采集 (s)']
])

const actionNames = {
  'entry-rules-acknowledged': '确认注意事项', 'gloves-worn': '佩戴手套', 'check-safety': '检查接线',
  'preparation-upgraded': '旧版草稿恢复，需补充实验准备',
  'source-workflow-upgraded': '旧版草稿恢复，仪器源位已清空',
  'wear-suit': '穿上防护服', 'wear-visor': '戴上透明防护帽', 'wear-gloves': '戴上防护手套',
  'remove-suit': '脱下防护服', 'remove-visor': '摘下防护帽', 'remove-gloves': '摘下防护手套',
  'place-source': '将虚拟源装入仪器', 'remove-source': '从仪器取出虚拟源',
  'cabinet-open': '打开柜门', 'take-cs': '取出虚拟 ¹³⁷Cs 源', 'cabinet-close': '关闭柜门',
  'safety-violation': '安全违规', 'view-analysis': '查看分析', 'import-field-data': '导入磁场数据',
  'session-ended': '结束实验', 'acquisition-completed': '采集完成', 'locate-feature': '定位谱特征',
  'dose-start': '开启剂量仪', 'dose-off': '关闭剂量仪', 'dose-on': '重新开启剂量仪',
  'dose-resume': '恢复剂量监测', 'dose-read': '读取结束累计剂量', 'dose-record': '登记累计剂量',
  set: '调整参数', power: '切换电源', computer: '切换电脑电源', cover: '透明罩', pump: '切换真空泵',
  vacuum: '确认真空条件', source: '旧版虚拟源切换', link: '连接调整', add: '放入吸收片', remove: '取回吸收片',
  thickness: '登记片厚', start: '开始采集', stop: '停止采集', clear: '清除能谱', roi: '选择道址范围',
  calpoint: '添加定标点', calfit: '拟合定标曲线', background: '记录本底', record: '记录测量',
  feature: '读取谱特征', resolution: '测量分辨率', finish: '完成必做步骤'
}
const parameters = {
  hv: '高压', coarse: '粗调', fine: '细调', duration: '采集时长', speed: '时间倍率', x: '位置',
  source: '选源', method: '计算方法', correction: '修正方式', gloves: '手套', material: '材料',
  tweezers: '镊子', smooth: '平滑显示', independentPlotConfirmed: '确认独立绘图', slit: '狭缝宽度'
}
const labels = {
  CS: '¹³⁷Cs', CO: '⁶⁰Co', BETA: 'β 源', BG: '本底', NA: '²²Na',
  average: '平均场', equivalent: '等效场', trajectory: '径迹插值', formula: '公式', table: '查表',
  photopeak: '全能峰', compton: '康普顿边缘', xray: 'X 射线峰', backscatter: '反散射峰'
}
function formatValue(value) {
  if (value == null) return '—'
  if (typeof value === 'number') return Number(value.toFixed(4))
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (Array.isArray(value)) return value.filter(Number.isFinite).join(' – ')
  if (typeof value !== 'string') return '—'
  return Object.hasOwn(labels, value) ? labels[value] : value
}
function doseValue(value, fallback = '—') {
  return Number.isFinite(value) ? value.toFixed(2) + ' μSv' : fallback
}
function protection(ppe) {
  return (ppe?.suit === true ? '已穿防护服' : '防护服未确认') + ' · ' +
    (ppe?.visor === true ? '已戴透明防护帽' : '透明防护帽未确认')
}
function formatDoor(open) {
  return typeof open === 'boolean' ? (open ? '已打开' : '已关闭') : '状态未知'
}
function eventValue(event) {
  if (['place-source', 'remove-source', 'start'].includes(event.action) && event.source) return formatValue(event.source)
  if (event.action === 'entry-rules-acknowledged' && (event.suit != null || event.visor != null)) return protection(event)
  if (event.action === 'dose-start') return doseValue(event.startUSv)
  if (event.action === 'dose-read') return doseValue(event.endUSv)
  if (event.action === 'dose-record') return doseValue(event.recordedUSv)
  if (event.action === 'cover' && typeof event.closed === 'boolean') return event.closed ? '已合上' : '已打开'
  if (event.action === 'set' && typeof event.key === 'string') {
    if (event.key === 'discussion') return '更新讨论'
    const label = Object.hasOwn(parameters, event.key) ? parameters[event.key] : event.key
    return label + ' · ' + formatValue(event.value)
  }
  if (event.action === 'thickness' && Number.isInteger(event.arg?.index)) {
    return formatValue(event.arg.material) + ' 第 ' + (event.arg.index + 1) + ' 片 · ' + formatValue(event.arg.value) + ' mm'
  }
  if (event.action === 'acquisition-completed') return formatValue(event.seconds) + ' s'
  return event.message || event.source || formatValue(event.arg)
}

let sequence = 0
async function load() {
  const request = ++sequence
  detail.value = null
  error.value = ''
  limit.value = 100
  try {
    const { data } = await http.get('/api/teacher/physics-lab/' + encodeURIComponent(id.value))
    if (request !== sequence) return
    const expected = props.row.current
    if (data?.id !== id.value || data.userId !== expected.userId ||
        data.experimentCode !== expected.experimentCode || data.studentClass !== expected.studentClass) throw new Error()
    detail.value = data
  } catch (e) {
    if (request === sequence) error.value = e.response?.data?.message || '仿真详情加载失败'
  }
}
watch(id, load)
watch(tab, () => { limit.value = 100 })
onMounted(() => { dialog.value.showModal(); load() })
onBeforeUnmount(() => { sequence++; dialog.value?.close() })
</script>

<style scoped>
dialog {
  width:min(880px,96vw); height:min(780px,90dvh); max-height:96dvh; margin:auto; padding:0;
  border-radius:12px; background:white; color:#334155; overflow:hidden; font-size:14px;
  font-variant-numeric:tabular-nums; box-shadow:0 18px 60px #0f172a30;
}
dialog[open] {display:flex; flex-direction:column}
dialog::backdrop {background:#0f172a66}
header,nav,dl {display:flex; align-items:center; gap:16px; padding:18px 24px; flex-shrink:0}
header {border-bottom:1px solid #e2e8f0}
header div {margin-right:auto; min-width:0}
h2 {font-size:18px; font-weight:600; color:#0f172a; overflow-wrap:anywhere}
header p,dt {color:#64748b; font-size:13px}
select,.close {border-radius:6px; border:1px solid #cbd5e1; background:white; padding:6px 10px; flex-shrink:0}
select {max-width:100%}
dl {justify-content:space-between; flex-wrap:wrap}
dd {font-size:15px; font-weight:600; margin-top:4px}
dd:last-child {white-space:nowrap}
nav {padding-block:0; overflow-x:auto; white-space:nowrap; border-bottom:1px solid #e2e8f0}
nav button {padding:10px 0; border-bottom:2px solid transparent}
nav button[aria-pressed=true] {color:#4f46e5; border-color:currentColor; font-weight:600}
section {flex:1; overflow:auto; padding:0 24px}
table {width:100%; border-spacing:0; border-collapse:separate}
th,td {padding:11px 12px; border-bottom:1px solid #edf0f5; text-align:left; white-space:nowrap}
td:first-child,td:last-child {white-space:normal; overflow-wrap:anywhere}
th {position:sticky; top:0; background:#f8fafc; color:#475569; font-weight:600}
.number,.measurements td,.measurements th {text-align:right; white-space:nowrap}
.number {width:125px}
.done {color:#047857}
.incident,[role=alert] {color:#b91c1c}
h3 {font-weight:600; margin:20px 0 8px}
.dose-log {display:grid; grid-template-columns:repeat(3,1fr); padding:12px 0 24px}
.discussion {white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.8; padding-bottom:24px}
.notice {text-align:center; padding:48px 20px}
.notice button,.more {color:#4f46e5; padding:6px 12px}
.more {margin:10px auto; display:block}
:focus-visible {outline:2px solid #818cf8; outline-offset:2px}
@media (max-width:650px){
  dialog {width:96vw; height:94dvh}
  header,dl {padding:12px; flex-wrap:wrap; gap:12px}
  header div {flex:1}
  h2 {font-size:16px}
  select {order:3; width:100%}
  dl {display:grid; grid-template-columns:repeat(6,minmax(0,1fr))}
  dd {font-size:13px}
  dl:not(.dose-log) div {grid-column:span 2}
  dl:not(.dose-log) div:nth-child(-n+2) {grid-column:span 3}
  .dose-log {grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}
  nav {padding:0 12px}
  section {padding:0 10px}
  th,td {padding:10px 6px}
}
@media(max-width:370px){dd:last-child{white-space:normal}}
@media(max-height:520px){dialog[open]{overflow:auto}section{flex:none;overflow-x:auto}}
</style>
