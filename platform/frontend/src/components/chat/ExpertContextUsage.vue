<template>
  <button ref="trigger" type="button" class="context-ring" aria-haspopup="dialog"
    :aria-label="usage ? '上下文使用，已用 ' + percent + '%' : '上下文使用，' + hint"
    :aria-expanded="open" @mouseenter="show" @mouseleave="leave" @click="toggle">
    <svg viewBox="0 0 32 32" fill="none" stroke-width="3" aria-hidden="true">
      <circle cx="16" cy="16" r="14" stroke="#eef0f4" />
      <circle v-if="usage" cx="16" cy="16" r="14" transform="rotate(-90 16 16)" pathLength="100"
        :stroke="color" :stroke-dasharray="ratio * 100 + ' 100'" stroke-linecap="round" />
    </svg>
    {{ usage ? percent : loading ? '…' : '—' }}
  </button>
  <ExpertPopover v-if="open" :anchor="trigger" align-end :width="306" label="上下文使用" @close="close">
    <section class="usage" @mouseenter="keepOpen" @mouseleave="leave">
      <header>上下文使用</header>
      <template v-if="usage">
        <div class="summary">已用 {{ percent }}%</div>
        <p>按最近一次请求计算。系统提示词、工具和技能也占用上下文，提问次数不直接决定占比。</p>
        <div class="bar" aria-hidden="true">
          <div :style="{ width: ratio * 100 + '%', background: segments.length ? '' : color }">
            <i v-for="item in segments" :key="item.key" :style="{ flex: item.tokens, background: item.color }" />
          </div>
        </div>
        <ul v-if="segments.length">
          <li v-for="item in segments" :key="item.key">
            <i :style="{ background: item.color }" />{{ item.label }}
            <span :title="format(item.tokens) + ' tokens'">~{{ compactTokens(item.tokens) }}</span>
          </li>
        </ul>
        <p v-else>暂未提供分类明细。</p>
      </template>
      <p v-else>{{ hint }}</p>
    </section>
  </ExpertPopover>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import http from '../../api/http'
import ExpertPopover from './ExpertPopover.vue'

const props = defineProps({ conversationId: String, labSessionId: Number, sending: Boolean })
const categories = {
  system_prompt: ['系统提示词', '#9ca3af'],
  tool_definitions: ['工具定义', '#b8a9f8'],
  rules: ['规则', '#f59a76'],
  skills: ['技能', '#f4c14b'],
  mcp: ['连接器（MCP）', '#41bea1'],
  subagent_definitions: ['子智能体定义', '#5083f4'],
  conversation: ['对话', '#61cdeb']
}
const format = new Intl.NumberFormat('zh-CN').format
function compactTokens(tokens) {
  if (tokens >= 1_000_000) return (tokens / 1_000_000).toFixed(1) + 'M'
  if (tokens >= 1_000) return Math.round(tokens / 1_000) + 'k'
  return String(tokens)
}
const usage = ref(null)
const loading = ref(false)
const ratio = computed(() => usage.value ? Math.min(1, usage.value.usedTokens / usage.value.maxTokens) : 0)
const percent = computed(() => Math.max(1, Math.round(ratio.value * 100)))
const color = computed(() => ratio.value >= .8 ? '#e85456' : ratio.value >= .5 ? '#e8a728' : '#43b487')
const segments = computed(() => (usage.value?.segments || [])
  .filter(item => Object.hasOwn(categories, item.key) && Number.isSafeInteger(item.tokens) && item.tokens > 0)
  .map(({ key, tokens }) => ({ key, tokens, label: categories[key][0], color: categories[key][1] })))
const hint = computed(() => {
  if (props.sending) return '回复完成后更新上下文用量。'
  if (!props.conversationId) return '首次回复后，这里会显示对话和工具等占用的上下文空间。'
  return loading.value ? '正在获取上下文用量…' : '暂未获取到上下文用量，可继续提问。'
})

// Load independently of the message stream. Never show another conversation's snapshot.
watch([() => props.conversationId, () => props.labSessionId, () => props.sending],
  async ([id, labSessionId, sending], [previousId, previousLab], onCleanup) => {
    if (id !== previousId || labSessionId !== previousLab) usage.value = null
    loading.value = false
    if (!id || sending) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    loading.value = true
    try {
      const { data } = await http.get('/api/ai/octop-preview/conversations/' + encodeURIComponent(id) + '/context-usage', {
        params: { labSessionId }, signal: controller.signal, timeout: 12000
      })
      if (controller.signal.aborted) return
      usage.value = Number.isSafeInteger(data?.usedTokens) && data.usedTokens > 0
        && Number.isSafeInteger(data.maxTokens) && data.maxTokens > 0 && Array.isArray(data.segments) ? data : null
    } catch {
      if (!controller.signal.aborted) usage.value = null
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, { immediate: true })

const trigger = ref(null)
const open = ref(false)
let pinned = false
let timer
function keepOpen() { clearTimeout(timer) }
function show() { keepOpen(); open.value = true }
function close() { keepOpen(); pinned = false; open.value = false }
function toggle() {
  if (pinned) return close()
  pinned = true
  show()
}
function leave() {
  keepOpen()
  if (!pinned) timer = setTimeout(close, 180)
}
onBeforeUnmount(keepOpen)
</script>

<style scoped>
.context-ring {
  position: relative;
  display: grid;
  place-items: center;
  width: calc(var(--size) - 5px);
  aspect-ratio: 1;
  border-radius: 50%;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #66738a;
}
.context-ring svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.context-ring:hover, .context-ring[aria-expanded=true] { background: #f5f8fa; color: #29364b; }
.usage { margin: -10px; padding: 16px 18px; color: #455267; font-variant-numeric: tabular-nums; }
.usage header { font-weight: 650; font-size: 15px; color: #273349; }
.summary { margin-top: 6px; font-weight: 500; }
.usage li { display: flex; align-items: center; gap: 9px; }
.usage span { margin-left: auto; font-size: 12px; color: #68758a; }
.usage p { margin-top: 7px; font-size: 12px; line-height: 1.6; color: #748096; }
.bar { height: 8px; margin: 13px 0; overflow: hidden; border-radius: 5px; background: #f1f3f6; }
.bar div { display: flex; height: 100%; }
.usage li + li { margin-top: 10px; }
.usage li i { width: 11px; height: 11px; border-radius: 3px; }
@container (max-width: 323px) { .context-ring { font-size: 9px; } }
@container (max-width: 280px) { .context-ring { position: absolute; right: 0; top: -27px; } }
</style>
