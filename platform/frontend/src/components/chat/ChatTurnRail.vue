<template>
  <nav ref="rail" class="turn-rail" aria-label="快速定位提问" @mouseleave="hide" @scroll.passive="refreshPreview">
    <button v-for="(turn, index) in turns" :key="turn.index" type="button"
      :aria-label="'定位到第 ' + (index + 1) + ' 次提问，' + preview(turn.question)"
      :aria-current="index === active ? 'true' : undefined" :tabindex="index === active ? 0 : -1"
      @mouseenter="show(index)" @focus="show(index)" @blur="hide"
      @keydown="navigate($event, index)" @click="jump(index)" />
  </nav>
  <aside v-if="current" class="turn-preview" :style="{ '--marker': marker + 'px' }" aria-hidden="true">
    <div class="preview-count">第 {{ hovered + 1 }} 次提问 <span>{{ hovered + 1 }} / {{ turns.length }}</span></div>
    <p class="preview-question">{{ preview(current.question) }}</p>
    <p v-if="current.answer" class="preview-answer">{{ preview(current.answer) }}</p>
  </aside>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({ turns: { type: Array, required: true }, active: Number })
const emit = defineEmits(['jump'])
const rail = ref(null)
const hovered = ref(-1)
const marker = ref(0)
const current = computed(() => props.turns[hovered.value])
let observer

function preview(message) {
  const text = message.text?.slice(0, 180).replace(/^#{1,6}\s+/, '').replace(/\s+/g, ' ').trim()
  if (text) return text
  if (message.attachments?.length) return '附件 · ' + message.attachments[0].name
  if (message.image) return '实验图片'
  if (message.includeReadings) return '实验读数'
  return message.role === 'user' ? '实验提问' : message.streaming ? '正在回复…' : '查看回复'
}

function show(index) {
  const button = rail.value?.children[index]
  if (!button) return
  hovered.value = index
  marker.value = rail.value.offsetTop + button.offsetTop + button.offsetHeight / 2 - rail.value.scrollTop
}
function hide() { hovered.value = -1 }
function refreshPreview() {
  if (hovered.value < 0) return
  const button = rail.value.children[hovered.value]
  if (button?.matches(':focus-visible, :hover')) show(hovered.value)
  else hide()
}
function jump(index) {
  hide()
  emit('jump', index)
}

function reveal(index) {
  const el = rail.value
  const button = el?.children[index]
  if (!button || !el.clientHeight) return
  const top = button.offsetTop
  const bottom = top + button.offsetHeight
  if (top < el.scrollTop) el.scrollTop = top
  else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight
}
function navigate(event, index) {
  if (event.key === 'Escape') return hide()
  const target = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: props.turns.length - 1 }[event.key]
  if (!Number.isInteger(target)) return
  event.preventDefault()
  reveal(target)
  rail.value.children[target]?.focus({ preventScroll: true })
}

watch(() => props.active, index => reveal(index), { flush: 'post' })
onMounted(() => {
  observer = new ResizeObserver(() => reveal(props.active))
  observer.observe(rail.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.turn-rail {
  position: relative;
  flex: 0 0 26px;
  align-self: center;
  max-height: calc(100% - 20px);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}
.turn-rail::-webkit-scrollbar { display: none; }
.turn-rail button {
  display: flex;
  align-items: center;
  width: 100%;
  height: 18px;
  padding-left: 6px;
  border-radius: 5px;
}
.turn-rail button::before {
  content: '';
  width: 13px;
  height: 2px;
  border-radius: 2px;
  background: #d4dae4;
  transition: width .15s, background .15s;
}
.turn-rail button[aria-current]::before { width: 16px; background: #30394e; }
.turn-rail button:is(:hover, :focus-visible)::before { width: 18px; background: #515ad7; }
.turn-rail button:focus-visible { outline: 2px solid #b8bdfb; outline-offset: -2px; }
.turn-preview {
  position: absolute;
  z-index: 12;
  pointer-events: none;
  left: 31px;
  top: clamp(76px, var(--marker), calc(100% - 76px));
  transform: translateY(-50%);
  width: min(288px, calc(100% - 42px));
  padding: 13px 15px;
  background: #fff;
  border: 1px solid #e6eaf1;
  border-radius: 14px;
  box-shadow: 0 8px 30px #15254a1c, 0 2px 5px #15254a09;
  overflow-wrap: anywhere;
  font-size: 13px;
  line-height: 1.5;
}
.preview-count { display: flex; justify-content: space-between; color: #5964bd; font-size: 11px; }
.preview-count span { color: #7c8598; font-variant-numeric: tabular-nums; }
.turn-preview p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; margin-top: 6px; }
.preview-question { color: #1c2943; font-weight: 600; }
.preview-answer { color: #657186; font-size: 12px; }
</style>
