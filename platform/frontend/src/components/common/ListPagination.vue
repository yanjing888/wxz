<template>
  <nav class="list-pagination" :class="{ compact }" aria-label="列表分页">
    <span class="range" role="status">{{ total ? (page - 1) * pageSize + 1 + '–' + Math.min(page * pageSize, total) : 0 }} / {{ total }} 条</span>
    <select :value="pageSize" aria-label="每页条数" :disabled="disabled" @change="$emit('update:pageSize', Number($event.target.value))">
      <option v-for="size in [10, 20, 50]" :key="size" :value="size">{{ size }} 条/页</option>
    </select>
    <div v-if="pages > 1" class="controls">
      <button type="button" :disabled="disabled || page <= 1" aria-label="上一页" title="上一页" @click="$emit('update:page', page - 1)">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5"/></svg>
      </button>
      <div v-if="!compact && pages <= 5" class="pages">
        <button v-for="n in pages" :key="n" type="button" :disabled="disabled" :aria-current="page === n ? 'page' : undefined" @click="$emit('update:page', n)">{{ n }}</button>
      </div>
      <label v-else class="page-position">
        <input v-if="!compact" type="number" min="1" :max="pages" :value="page" :disabled="disabled" aria-label="跳转页码" @change="jump" @keydown.enter="$event.target.blur()" />
        <span v-else>{{ page }}</span> / {{ pages }}
      </label>
      <button type="button" :disabled="disabled || page >= pages" aria-label="下一页" title="下一页" @click="$emit('update:page', page + 1)">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5 5 5-5 5"/></svg>
      </button>
    </div>
  </nav>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ page: { type: Number, default: 1 }, pageSize: { type: Number, default: 10 }, total: { type: Number, default: 0 }, disabled: Boolean, compact: Boolean })
const emit = defineEmits(['update:page', 'update:pageSize'])
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
function jump(event) {
  const value = Math.min(pages.value, Math.max(1, Math.trunc(Number(event.target.value)) || 1))
  emit('update:page', value); event.target.value = value
}
</script>
<style scoped>
.list-pagination,.page-position,.pages,.controls { display:flex; align-items:center; gap:6px }
.list-pagination { flex:none; flex-wrap:wrap; justify-content:flex-end; padding:10px 20px; background:#fff; border-top:1px solid #e4e9f1; font-size:13px; color:#53647b; font-variant-numeric:tabular-nums; container:pagination / inline-size }
.range { margin-right:auto; white-space:nowrap }
button,input,select { font:inherit; border:1px solid #dbe2ec; border-radius:6px; background:#fff; height:32px; padding:0 8px; color:#334155 }
button { display:grid; place-items:center; width:32px; padding:0 }
select { margin-right:8px; cursor:pointer }
svg { width:19px; height:19px; fill:none; stroke:currentColor; stroke-linecap:round; stroke-linejoin:round; stroke-width:1.6 }
.pages button { border-color:transparent }
button:not(:disabled):hover,button[aria-current] { color:#4338ca; background:#eef2ff }
button[aria-current] { font-weight:600 }
button:disabled { opacity:.4; cursor:not-allowed }
input { width:58px; text-align:center }
:focus-visible { outline:2px solid #818cf8; outline-offset:1px }
.list-pagination.compact { padding:10px 12px }
.compact .range { flex:1 0 45% }
.compact select { margin-right:0 }
.compact .controls { flex:1 0 100%; justify-content:space-between }
@container pagination (max-width:465px) {
  .range { flex:1 0 45% }
  select { margin:0 }
  .controls { flex:1 0 100%; justify-content:space-between }
  .pages,.page-position { justify-content:center; gap:3px }
  button,select,input { min-height:36px }
}
@media(max-width:640px) { .list-pagination { padding:7px 12px } }
</style>
