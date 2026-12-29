<template>
  <Teleport :to="anchor.closest?.('dialog[open]') || 'body'">
    <div ref="popup" class="expert-popup" :class="{ below }" :style="position" role="dialog" :aria-label="label">
      <div class="popup-body"><slot /></div>
    </div>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  anchor: { type: Object, required: true },
  label: { type: String, required: true },
  alignEnd: Boolean,
  width: { type: Number, default: 284 }
})
const emit = defineEmits(['close'])
const popup = ref(null)
const position = ref({ visibility: 'hidden' })
const below = ref(false)
let observer

// A workbench can be clipped by its side panel or resized while the menu is open.
function align() {
  const rect = props.anchor.getBoundingClientRect()
  if (!rect.width || !rect.height) return emit('close')
  const view = window.visualViewport
  const top = (view?.offsetTop || 0) + 10
  const bottom = top + (view?.height || window.innerHeight) - 20
  const x = (view?.offsetLeft || 0) + 10
  const available = (view?.width || document.documentElement.clientWidth) - 20
  const width = Math.min(available, props.width)
  const center = rect.left + rect.width / 2
  const left = Math.max(x, Math.min(center - (props.alignEnd ? width - 22 : 22), x + available - width))
  const aboveSpace = rect.top - top - 12
  const belowSpace = bottom - rect.bottom - 12
  below.value = aboveSpace < 220 && belowSpace > aboveSpace
  position.value = {
    left: left + 'px',
    width: width + 'px',
    top: (below.value ? rect.bottom + 12 : rect.top - 12) + 'px',
    '--arrow': Math.max(15, Math.min(width - 15, center - left)) + 'px',
    '--room': Math.max(80, below.value ? belowSpace : aboveSpace) + 'px'
  }
}

function outside(event) {
  if (!popup.value?.contains(event.target) && !props.anchor.contains(event.target)) emit('close')
}

function onKey(event) {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  props.anchor.focus({ preventScroll: true })
  emit('close')
}

onMounted(() => {
  align()
  observer = new ResizeObserver(align)
  observer.observe(props.anchor)
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('focusin', outside, true)
  document.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', align)
  window.addEventListener('scroll', align, true)
  window.visualViewport?.addEventListener('resize', align)
  window.visualViewport?.addEventListener('scroll', align)
  popup.value.querySelector('button:enabled, input:enabled, select:enabled')?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('focusin', outside, true)
  document.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', align)
  window.removeEventListener('scroll', align, true)
  window.visualViewport?.removeEventListener('resize', align)
  window.visualViewport?.removeEventListener('scroll', align)
})
</script>

<style scoped>
.expert-popup {
  position: fixed;
  z-index: 120;
  transform: translateY(-100%);
  border-radius: 16px;
  background: white;
  box-shadow: 0 9px 32px #0813291c, 0 2px 7px #0813290d;
  font-size: 13px;
  color: #172033;
}
.expert-popup.below { transform: none; }
.expert-popup::after {
  content: '';
  position: absolute;
  left: var(--arrow);
  bottom: -5px;
  width: 11px;
  height: 11px;
  transform: translateX(-50%) rotate(45deg);
  background: white;
  border-radius: 2px;
}
.expert-popup.below::after { bottom: auto; top: -5px; }
.popup-body { padding: 10px; border-radius: inherit; max-height: min(430px, var(--room)); overflow-y: auto; overscroll-behavior: contain; }
</style>
