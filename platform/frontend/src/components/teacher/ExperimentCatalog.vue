<template>
  <div class="catalog" :class="{ inspecting }" :aria-busy="loading">
    <header class="toolbar">
      <nav class="subjects" aria-label="实验分类">
        <button v-for="group in tabs" :key="group.key" type="button"
          :aria-pressed="group.key === category" @click="chooseGroup(group.key)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icons[group.key] || icons.all" /></svg>
          {{ group.label }} <span>{{ group.count }}</span>
        </button>
      </nav>
      <label class="category-picker">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icons[category] || icons.all" /></svg>
        <select aria-label="选择实验分类" :value="category" @change="chooseGroup($event.target.value)">
          <option v-for="group in tabs" :key="group.key" :value="group.key">
            {{ group.key ? group.label : '全部分类' }}（{{ group.count }}）
          </option>
        </select>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </label>
      <button class="refresh" type="button" title="刷新" aria-label="刷新" :disabled="loading" @click="$emit('refresh')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg>
      </button>
      <button class="create" type="button" :disabled="loading" @click="$emit('create', category)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>新增实验
      </button>
    </header>
    <slot />
    <div class="workspace">
      <aside class="index" aria-label="实验目录">
        <label class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>
          <input v-model.trim="search" type="search" placeholder="搜索实验名称、编号或分类" aria-label="搜索实验或分类" @keydown.esc="search = ''" />
        </label>
        <div ref="records" class="records">
          <section v-for="group in visible" :key="group.key">
            <h2>{{ group.label }} <span>{{ group.items.length }}</span></h2>
            <button v-for="item in group.items" :key="item.code" type="button"
              :aria-current="current?.code === item.code ? 'true' : undefined" @click="select(item.code)">
              <span>{{ item.name }}</span>
              <svg v-if="item.simulation?.url" class="lab" aria-label="含仿真" viewBox="0 0 24 24">
                <path d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5m-9 5v10"/>
              </svg>
              <svg class="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
            </button>
          </section>
          <div v-if="!current" class="empty" role="status">
            {{ loading ? '正在加载实验…' : '未找到实验' }}
            <button v-if="!loading && (search || category)" @click="chooseGroup('')">清除筛选</button>
          </div>
        </div>
      </aside>
      <ExperimentPreview v-if="current" :key="current.code" :item="current" :loading="loading"
        @back="inspecting = false" @open="(edit, stepId) => $emit('open', current.code, edit, stepId)"
        @simulation="target => $emit('simulation', current.code, target)" />
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { matchesExperiment } from '../../utils/experimentCategories'
import ExperimentPreview from './ExperimentPreview.vue'

const props = defineProps({ groups: { type: Array, required: true }, loading: Boolean })
defineEmits(['create', 'refresh', 'open', 'simulation'])
const icons = {
  all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  optics: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM14.3 8H2.84M16.62 12l-5.74-9.94M14.3 16l5.74-9.94M9.7 16h11.46M7.38 12l5.74 9.94M9.7 8l-5.74 9.94',
  electromagnetism: 'M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4zM4 9h5m6 0h5',
  thermal: 'M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0ZM12 9v9m6-12h3m-3 4h2',
  modern_physics: 'M12 11a1 1 0 1 1-.01 2A1 1 0 0 1 12 11ZM3 12a9 3.8 0 1 0 18 0 9 3.8 0 1 0-18 0M7 4c-6 4 5 19 10 16S12 1 7 4ZM17 4C12 1 1 17 7 20S23 7 17 4Z',
  electronics: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3'
}
const tabs = computed(() => [
  { key: '', label: '全部实验', count: props.groups.reduce((sum, group) => sum + group.items.length, 0) },
  ...props.groups.map(({ key, label, items }) => ({ key, label, count: items.length }))
])
const category = ref(''), search = ref(''), selected = ref(''), inspecting = ref(false)
const records = ref(null)
const visible = computed(() => props.groups
  .filter(group => !category.value || category.value === group.key)
  .map(group => ({ ...group, items: group.items.filter(item => matchesExperiment(item, search.value)) }))
  .filter(group => group.items.length))
const current = computed(() => {
  const results = visible.value.flatMap(group => group.items)
  return results.find(item => item.code === selected.value) || results[0]
})
function chooseGroup(key) {
  category.value = key
  search.value = ''
  selected.value = ''
  records.value.scrollTop = 0
  inspecting.value = false
}
function select(code) {
  selected.value = code
  inspecting.value = true
}
watch(search, () => {
  selected.value = ''
  records.value.scrollTop = 0
  inspecting.value = false
})
watch(() => props.groups, groups => {
  if (category.value && !groups.some(group => group.key === category.value)) chooseGroup('')
  if (!current.value) inspecting.value = false
})
</script>

<style scoped>
.catalog { --ink:#172c48; --muted:#566981; --rule:#dfe6ef; --accent:#334dcc; flex:1; min-height:0; display:flex; flex-direction:column; color:var(--ink); font-size:14px; font-variant-numeric:tabular-nums; container:catalog / inline-size }
.toolbar,.subjects,.toolbar button,.search,.records button,.records h2 { display:flex; align-items:center }
.toolbar { padding:0 24px; gap:10px; background:#fff; border-bottom:1px solid var(--rule) }
.subjects { flex:1; min-width:0; gap:clamp(14px,1.65vw,36px); overflow:auto; scrollbar-width:thin }
.toolbar button { flex:none; gap:7px; font-weight:500; min-height:36px; border-radius:7px; white-space:nowrap; justify-content:center }
.subjects button { position:relative; color:var(--muted); min-height:60px; border-radius:0 }
.subjects span { font-size:13px; font-weight:500 }
.subjects button[aria-pressed=true],.subjects button:hover { color:var(--accent); font-weight:650 }
.subjects button[aria-pressed=true]::after { position:absolute; content:""; height:3px; border-radius:2px 2px 0 0; background:currentColor; inset:auto 0 0 }
svg { width:18px; height:18px; stroke:currentColor; stroke-linecap:round; stroke-linejoin:round; stroke-width:1.7; fill:none; flex:none }
.category-picker { position:relative; width:196px; min-width:0; color:var(--muted) }
.category-picker select { appearance:none; width:100%; min-height:36px; padding:0 28px 0 34px; border:1px solid var(--rule); border-radius:7px; background:white; font:inherit; color:var(--ink); cursor:pointer; text-overflow:ellipsis }
.category-picker select:focus-visible { outline:2px solid var(--accent) }
.category-picker svg { position:absolute; top:50%; transform:translateY(-50%); pointer-events:none }
.category-picker svg:first-child { left:10px; color:var(--accent) }
.category-picker svg:last-child { right:8px; width:15px }
.refresh { width:36px; border:1px solid var(--rule); color:var(--muted) }
.refresh:hover { background:#f0f4fa }
.create { background:var(--accent); color:white; padding:0 14px }
.create:hover { background:#243fb5 }
button:disabled { cursor:wait; opacity:.6 }
button:focus-visible { outline:2px solid #506ce8; outline-offset:-2px }
.workspace { flex:1; min-height:0; display:grid; grid-template-columns:clamp(325px,29%,470px) minmax(0,1fr); gap:16px; padding:16px 22px 20px }
.index { min-height:0; background:#fff; border-radius:12px; border:1px solid var(--rule); display:flex; flex-direction:column; overflow:hidden }
.search { gap:9px; border-radius:8px; background:#f3f6fa; padding:0 12px; margin:16px 16px 8px; min-height:40px; color:var(--muted) }
.search input { width:100%; min-width:0; font:inherit; outline:none; background:transparent }
.search input::placeholder { color:#67788f }
.search:focus-within { outline:2px solid var(--accent); background:white }
.records { overflow:auto; padding:0 10px 12px; scrollbar-width:thin; scrollbar-color:#c4cfdd transparent; scroll-padding-top:40px }
.records h2 { position:sticky; top:0; background:white; padding:13px 12px 9px; gap:8px; font-size:13px; font-weight:600; color:var(--muted) }
.records h2::after { content:""; height:1px; flex:1; background:#e7ebf2 }
.records h2 span { font-weight:400 }
.records button { gap:8px; width:100%; padding:11px 10px 11px 12px; min-height:46px; border-radius:7px; text-align:left; line-height:1.55; overflow-wrap:anywhere }
.records button span { flex:1 }
.records button:hover { background:#f4f7fb }
.records button[aria-current] { font-weight:600; color:#2644be; background:#eaf0ff }
.lab { color:#147970; width:17px }
.arrow { width:15px; opacity:0 }
button:hover .arrow,button[aria-current] .arrow,button:focus-visible .arrow { opacity:1 }
.empty { padding:50px 12px; text-align:center; color:var(--muted) }
.empty button { color:var(--accent); justify-content:center }
@container catalog (max-width:1180px) {
  .toolbar { padding:0 18px; gap:8px }
  .subjects { gap:14px }
  .subjects button { gap:4px }
  .subjects svg { width:16px }
}
@container catalog (max-width:1050px) {
  .workspace { padding:12px; gap:10px; grid-template-columns:300px minmax(0,1fr) }
  .toolbar { padding:10px 16px }
  .subjects { display:none }
  .category-picker { margin-right:auto }
  .category-picker select,.toolbar button { min-height:40px }
}
@container catalog (max-width:780px) {
  .workspace { display:flex; flex-direction:column; padding:10px }
  .index { flex:1 }
  .records button { font-size:15px; min-height:50px }
  .arrow { opacity:1 }
  .catalog:not(.inspecting) .workspace :deep(.preview),.inspecting .index,.inspecting .toolbar { display:none }
}
@container catalog (max-width:420px) {
  .toolbar { padding-inline:10px; gap:6px }
  .category-picker { flex:1 }
  .create { padding:0 9px }
  .refresh { width:40px }
}
</style>
