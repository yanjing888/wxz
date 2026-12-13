<template>
  <div ref="rootRef" class="exp-select relative shrink-0">
    <button
      type="button"
      class="exp-select-trigger"
      :disabled="switching || !experiments.length"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span class="exp-select-name truncate">{{ currentName }}</span>
      <span v-if="switching" class="exp-select-chevron shrink-0">
        <span class="inline-block w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
      </span>
      <svg
        v-else
        class="exp-select-chevron w-4 h-4 shrink-0 text-ink-faint transition-transform duration-200"
        :class="{ 'rotate-180': open }"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 24 24"
      >
        <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </button>

    <Transition name="exp-menu">
      <div
        v-if="open && experiments.length"
        class="exp-select-menu"
        :style="position"
      >
        <div class="menu-tools">
          <input ref="searchInput" v-model="query" type="search" aria-label="搜索实验名称或分类" placeholder="搜索实验名称或分类" />
          <select v-model="subject" aria-label="实验分类">
            <option value="">全部分类</option>
            <option v-for="group in groups" :key="group.key" :value="group.key">{{ group.label }}（{{ group.items.length }}）</option>
          </select>
        </div>
        <p v-if="!visible.length" class="subject-heading">没有符合条件的实验</p>
        <ul role="listbox" aria-label="选择实验">
          <li v-for="group in visible" :key="group.key" role="group" :aria-label="group.label">
            <p v-if="!subject" class="subject-heading">{{ group.label }}</p>
            <ul role="presentation">
              <li
                v-for="exp in group.items"
                :id="`exp-opt-${exp.code}`"
                :key="exp.code"
                role="option"
                :aria-selected="exp.code === experimentCode"
              >
                <button
                  type="button"
                  class="exp-select-option"
                  :class="{ 'is-active': exp.code === experimentCode }"
                  @click="pick(exp.code)"
                >
                  <span class="min-w-0 flex-1 text-left text-[13px] text-ink-strong">{{ exp.name }}</span>
                  <svg
                    v-if="exp.code === experimentCode"
                    class="w-4 h-4 shrink-0 text-brand-600"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </button>
              </li>
            </ul>
          </li>
        </ul>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { groupExperiments, matchesExperiment } from '../../utils/experimentCategories'

const props = defineProps({
  experiments: { type: Array, default: () => [] },
  experimentCode: { type: String, default: '' },
  switching: { type: Boolean, default: false }
})

const emit = defineEmits(['experiment-change'])

const position = ref({})
function placeMenu() {
  if (!open.value || !rootRef.value) return
  const { left, bottom } = rootRef.value.getBoundingClientRect()
  position.value = {
    left: Math.max(14, Math.min(left, window.innerWidth - 354)) + 'px',
    top: bottom + 6 + 'px',
    maxHeight: Math.min(490, window.innerHeight - bottom - 20) + 'px'
  }
}
const open = ref(false)
const rootRef = ref(null)
const query = ref(''), subject = ref(''), searchInput = ref(null)
const groups = computed(() => groupExperiments(props.experiments))
const visible = computed(() => groups.value.filter(group => !subject.value || group.key === subject.value)
  .map(group => ({ ...group, items: group.items.filter(item => matchesExperiment(item, query.value)) }))
  .filter(group => group.items.length))

const currentName = computed(() => {
  const hit = props.experiments.find((e) => e.code === props.experimentCode)
  return hit?.name || '选择实验'
})

function toggle() {
  if (props.switching) return
  open.value = !open.value
  if (open.value) {
    query.value = ''; subject.value = ''
    placeMenu()
    nextTick(() => searchInput.value?.focus({ preventScroll: true }))
  }
}

function pick(code) {
  open.value = false
  if (code && code !== props.experimentCode) {
    emit('experiment-change', code)
  }
}

function onDocClick(e) {
  if (!open.value || !rootRef.value) return
  if (!rootRef.value.contains(e.target)) {
    open.value = false
  }
}

function onKeydown(e) {
  if (e.key === 'Escape') open.value = false
}

onMounted(() => {
  window.addEventListener('resize', placeMenu)
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('resize', placeMenu)
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.exp-select-menu { width:min(340px,calc(100vw - 28px)); max-width:none; max-height:min(490px,64dvh); background:white; border-radius:10px; }
.menu-tools { position:sticky; top:-6px; display:grid; gap:6px; background:white; padding:8px 6px; border-bottom:1px solid #e2e8f0; }
.menu-tools input,.menu-tools select { padding:7px 9px; font-size:13px; border:1px solid #d2d9e2; border-radius:6px; width:100%; background:white; }
.subject-heading { padding:10px 10px 5px; font-size:12px; font-weight:600; color:#5a6679; }
.exp-select-option { min-height:36px; border-radius:6px; }
@media(max-width:640px){.exp-select-menu{left:14px}.exp-select-option{min-height:44px}}
</style>
