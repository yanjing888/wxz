<template>
  <div class="catalog" :aria-busy="loading">
    <header class="tools">
      <nav class="subjects" aria-label="实验分类">
        <button type="button" :aria-pressed="!category" @click="category = ''">全部</button>
        <button v-for="group in groups" :key="group.key" type="button"
          :aria-pressed="group.key === category" @click="category = group.key">
          {{ group.label }} <span>{{ group.items.length }}</span>
        </button>
      </nav>
      <div class="controls">
        <label class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>
          <input v-model.trim="search" type="search" placeholder="搜索实验或分类" aria-label="搜索实验或分类" @keydown.esc="search = ''" />
        </label>
        <button class="refresh" type="button" aria-label="刷新" title="刷新" :disabled="loading" @click="$emit('refresh')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg>
        </button>
        <button class="create" type="button" :disabled="loading" @click="$emit('create', category)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>新增实验
        </button>
      </div>
    </header>
    <slot />
    <div ref="scroll" class="records">
      <table aria-label="实验目录">
        <thead>
          <tr>
            <th scope="col">实验名称</th>
            <th v-if="!category" scope="col">分类</th>
            <th scope="col">步骤</th>
            <th scope="col">数据采集</th>
            <th scope="col">必交材料</th>
            <th scope="col">虚拟仿真</th>
            <th scope="col">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.code">
            <th scope="row">{{ row.name }}</th>
            <td v-if="!category" class="subject">
              <span class="dot" :class="row.category" />{{ categoryLabel(row.category) }}
            </td>
            <td>{{ row.standalone ? '—' : row.steps + ' 步' }}</td>
            <td>{{ row.measurements }}</td>
            <td class="materials" :class="{ missing: !row.evidence }">
              <span>{{ row.evidence || '—' }}</span>
            </td>
            <td class="simulation" :class="{ available: row.simulation }">
              <span>{{ row.simulation || '未开放' }}</span>
            </td>
            <td v-if="row.standalone" class="actions">
              <button :disabled="loading" @click="$emit('simulation', row.code, 'students')">分配实验</button>
              <button :disabled="loading" @click="$emit('simulation', row.code, 'report')">查看成绩</button>
            </td>
            <td v-else class="actions">
              <button type="button" :disabled="loading" :aria-label="'查看' + row.name" @click="$emit('open', row.code, false)">详情</button>
              <button type="button" :disabled="loading" :aria-label="'编辑' + row.name" @click="$emit('open', row.code, true)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L21 6a1.4 1.4 0 0 0 0-2l-1-1a1.4 1.4 0 0 0-2 0L5 16z"/></svg>编辑
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!rows.length" role="status" class="no-results">
        {{ loading ? '加载中…' : '未找到实验' }}
        <button v-if="!loading && (search || category)" @click="category = ''; search = ''">清除筛选</button>
      </div>
    </div>
    <ExperimentPagination v-if="total" v-model:page="page" v-model:page-size="pageSize" :total="total" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { categoryLabel, matchesExperiment, subjectKey } from '../../utils/experimentCategories'
import { usePagination } from '../../composables/usePagination'
import ExperimentPagination from './ExperimentPagination.vue'

const props = defineProps({ groups: { type: Array, required: true }, loading: Boolean })
defineEmits(['create', 'refresh', 'open', 'simulation'])
const search = ref(''), category = ref(''), scroll = ref(null)
const filtered = computed(() => props.groups
  .filter(group => !category.value || group.key === category.value)
  .flatMap(group => group.items)
  .filter(item => matchesExperiment(item, search.value)))
const { page, pageSize, total, items } = usePagination(filtered, [search, category])
const rows = computed(() => items.value.map(item => {
  const steps = Object.values(item.steps || {})
  const readings = steps.filter(step => step.dataSource === 'device' || step.dataFields?.length)
  const devices = readings.filter(step => step.dataSource === 'device').length
  const manual = readings.length - devices
  const photos = steps.filter(step => step.imageRequired !== false).length
  const tables = steps.filter(step => step.tableRequired).length
  const base = { code: item.code, name: item.name, category: subjectKey(item.category) }
  if (item.simulation?.standalone) {
    return { ...base, standalone: true, measurements: '操作与测量', evidence: '仿真记录', simulation: '独立仿真' }
  }
  return {
    ...base, steps: steps.length,
    measurements: [manual && '手动 ' + manual + ' 步', devices && '仪器 ' + devices + ' 步'].filter(Boolean).join(' · ') || '—',
    evidence: [photos && '图片 ' + photos + ' 步', tables && '表格 ' + tables + ' 步'].filter(Boolean).join(' · '),
    simulation: item.simulation?.url?.trim() ? (item.simulation.required ? '必修' : '已开放') : ''
  }
}))
watch(() => props.groups, groups => {
  if (!groups.some(group => group.key === category.value)) category.value = ''
})
watch([page, pageSize, category, search], () => { if (scroll.value) scroll.value.scrollTop = 0 })
</script>

<style scoped>
.catalog { display:flex; flex-direction:column; flex:1; min-height:0; min-width:0; container:catalog / inline-size; color:#26364c; font-size:14px; font-variant-numeric:tabular-nums }
.tools,.subjects,.controls,.search,.controls button,.actions button { display:flex; align-items:center }
.tools { flex:none; padding:0 22px; gap:16px; justify-content:space-between; border-bottom:1px solid #e4e9f1 }
.subjects { gap:clamp(16px,1.65vw,30px); min-width:0; overflow-x:auto; scrollbar-width:thin }
.subjects button { flex:none; min-height:64px; padding:0 1px; position:relative; color:#53647b; white-space:nowrap }
.subjects span { margin-left:3px; font-size:13px; color:#69788c }
.subjects button[aria-pressed=true],.subjects button[aria-pressed=true] span,.subjects button:hover { color:#4338ca; font-weight:600 }
.subjects button[aria-pressed=true]::after { position:absolute; content:""; height:3px; border-radius:2px 2px 0 0; background:#4f46e5; inset:auto 0 0 }
.controls { gap:10px; flex:none }
.controls button,.search { height:36px; justify-content:center; border:1px solid #d7dfea; border-radius:7px; gap:7px; white-space:nowrap }
svg { width:18px; height:18px; stroke:currentColor; stroke-linecap:round; stroke-linejoin:round; stroke-width:1.8; fill:none; flex:none }
.search { width:clamp(185px,16vw,268px); padding:0 11px; color:#687990 }
.search input { width:100%; min-width:0; height:100%; font:inherit; color:#1b2a40; outline:none; background:transparent }
.search input::placeholder { color:#69788c }
.search:focus-within { border-color:#736bea; box-shadow:0 0 0 3px #eeedff }
.refresh { width:36px; color:#52647b }
.controls .create { background:#4f46e5; color:white; font-weight:500; padding:0 14px; border-color:#4f46e5 }
.create:hover { background:#4338ca }
button:disabled { cursor:wait; opacity:.6 }
button:focus-visible { outline:2px solid #6366f1; outline-offset:-2px }
.records { flex:1; min-height:0; overflow:auto }
table { width:100%; text-align:left; border-collapse:separate; border-spacing:0; white-space:nowrap }
th,td { padding:0 14px; height:56px; vertical-align:middle; border-bottom:1px solid #edf0f5 }
thead th { position:sticky; top:0; z-index:1; height:43px; font-weight:500; color:#53647b; font-size:13px; background:#f7f9fc; border-color:#e4e9f1 }
tr>:first-child { padding-left:24px; width:33%; white-space:normal; overflow-wrap:anywhere; line-height:1.55 }
tr>:last-child { padding-right:22px; text-align:right; width:1% }
tbody th { font-weight:550; color:#1b2a40; padding-block:10px }
tbody tr:hover,tbody tr:focus-within { background:#f8faff }
.subject { color:#53647b }
.dot { display:inline-block; width:7px; height:7px; background:#8594a9; vertical-align:2px; border-radius:50%; margin-right:9px }
.optics { background:#5286df }.thermal { background:#d98a38 }.electromagnetism { background:#8866cb }
.modern_physics { background:#248b92 }.electronics { background:#558d63 }
.simulation { color:#68788f }
.simulation.available span { display:inline-block; padding:2px 9px; border-radius:5px; background:#e9f8f1; color:#126448; font-size:13px; font-weight:500 }
.missing { color:#8490a1 }
.actions button { display:inline-flex; justify-content:center; min-height:34px; padding:0 9px; border-radius:6px; gap:5px; color:#43526a }
.actions button:last-child { color:#4338ca; margin-right:-8px; margin-left:8px }
.actions svg { width:15px; height:15px }
.actions button:hover,.refresh:hover { color:#4338ca; background:#eef2ff }
.no-results { padding:55px 12px; text-align:center; color:#53647b }
.no-results button { margin-left:10px; color:#4338ca }
@container catalog (max-width:1040px) {
  .tools { padding:12px 16px 0; flex-direction:column-reverse; align-items:stretch; gap:3px }
  .subjects button { min-height:44px }
  .controls .search { flex:1; max-width:340px; margin-right:auto }
  th,td { padding-inline:8px; white-space:normal; height:54px }
  tr>:first-child { width:auto; padding-left:16px; min-width:150px }
  .subject { max-width:112px }
  .actions,thead th { white-space:nowrap }
  .actions button { padding:0 6px }
  .actions button:last-child { margin-left:2px }
  .materials span { display:inline-block; max-width:102px }
}
@container catalog (max-width:760px) {
  .tools { padding:10px 14px 0; gap:4px }
  .controls { gap:8px }
  .controls .search { min-width:0; max-width:none }
  .controls .create { padding-inline:10px; gap:4px }
  .controls button,.search { height:40px }
  .refresh { width:40px }
  .subjects { gap:20px }
  .records table,tbody { display:block }
  thead { position:absolute; height:1px; width:1px; overflow:hidden; clip-path:inset(50%) }
  tbody tr { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; padding:13px 16px 9px; border-bottom:1px solid #e4e9f1 }
  tbody tr>*,tbody tr>:first-child,tbody tr>:last-child { display:block; width:auto; height:auto; padding:0; border:none; font-size:13px; color:#53647b }
  tbody tr>:first-child { flex-basis:100%; color:#1b2a40; font-size:15px; font-weight:600 }
  .subject,.materials span { max-width:none }
  .materials:not(.missing)::before { content:'必交' }
  .missing { display:none }
  tbody tr>.simulation { flex:1; white-space:nowrap; border:none }
  .simulation:not(.available)::before { content:'仿真' }
  .simulation.available span::before { content:'仿真' }
  tbody tr>.actions { margin-left:auto }
  .actions button { min-height:40px; padding-inline:10px; font-size:14px }
}
</style>
