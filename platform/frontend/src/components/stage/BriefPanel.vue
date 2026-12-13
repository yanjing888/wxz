<template>
  <StagePanel layout="single" title="预习要点">
    <template #actions>
      <button
        type="button"
        class="btn-brand px-4 py-1.5 rounded-md text-[14px] font-semibold"
        :disabled="loading || !experimentCode"
        @click="generate"
      >
        {{ loading ? '生成中…' : brief ? '重新生成' : '生成要点' }}
      </button>
    </template>

    <p v-if="error" class="err-text">{{ error }}</p>

    <div v-if="!brief && !loading" class="empty-card">
      预习要点待生成
    </div>

    <template v-if="brief">
      <div class="brief-grid">
        <article v-for="card in cards" :key="card.key" class="brief-card">
          <div class="brief-head">
            <span class="brief-icon" :class="`brief-icon--${card.tone}`">{{ card.mark }}</span>
            <h3 class="brief-title">{{ card.title }}</h3>
          </div>
          <ul v-if="card.items.length" class="bullet-list">
            <li v-for="(item, i) in card.items" :key="i">{{ item }}</li>
          </ul>
          <p v-else class="brief-empty">{{ card.empty }}</p>
        </article>
      </div>

      <details v-if="rawText" class="raw-box">
        <summary>查看 AI 原始输出</summary>
        <div class="chat-md mt-3" v-html="renderMd(rawText)" />
      </details>

      <section class="next-card">
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-ghost px-4 py-2 rounded-md text-[14px]" :disabled="marked" @click="markDone">
            {{ marked ? '预习已完成' : '标记预习完成' }}
          </button>
          <button type="button" class="btn-brand px-5 py-2 rounded-md text-[14px] font-semibold" @click="$emit('next', 'quiz')">
            开始自测
          </button>
        </div>
      </section>
    </template>
  </StagePanel>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import StagePanel from './StagePanel.vue'
import { useAgentTool } from '../../composables/useAgentTool'
import { studentExperimentApi } from '../../api'
import { extractBriefSections, parseStructuredData } from '../../utils/aiTool'
import { renderChatMarkdown } from '../../utils/markdown'

const props = defineProps({
  experimentCode: { type: String, default: '' },
  experimentName: { type: String, default: '' },
  knowledge: { type: Array, default: () => [] }
})
defineEmits(['next'])

const { loading, error, invoke } = useAgentTool('pre-lab', () => props.experimentCode)

const brief = ref(null)
const rawText = ref('')
const marked = ref(false)

const cards = computed(() => {
  const b = brief.value || {}
  return [
    { key: 'objective', title: '这次要做什么', mark: '目', tone: 'sky', items: b.objective || [], empty: '未提取到实验目标。' },
    { key: 'checklist', title: '进实验室前检查', mark: '备', tone: 'emerald', items: b.checklist || [], empty: '未提取到准备清单。' },
    { key: 'formula', title: '核心公式与原理', mark: '式', tone: 'violet', items: b.formula || [], empty: '未提取到核心公式。' },
    { key: 'pitfalls', title: '最容易踩的坑', mark: '坑', tone: 'amber', items: b.pitfalls || [], empty: '未提取到易错点。' }
  ]
})

watch(() => props.experimentCode, () => {
  brief.value = null
  rawText.value = ''
  marked.value = false
})

async function generate() {
  brief.value = null
  rawText.value = ''
  try {
    const data = await invoke('brief', {
      experimentName: props.experimentName,
      knowledge: props.knowledge.join('\n')
    })
    rawText.value = data.text || ''
    brief.value = extractBriefSections(parseStructuredData(data), rawText.value)
  } catch {
    // error 已由 composable 记录
  }
}

async function markDone() {
  if (!props.experimentCode) return
  try {
    await studentExperimentApi.completePreLab(props.experimentCode)
    marked.value = true
  } catch {
    marked.value = false
  }
}

function renderMd(text) {
  return renderChatMarkdown(text, { normalize: true })
}
</script>

<style scoped>
.err-text { @apply text-[13px] text-rose-600; }
.empty-card { padding:24px 12px; text-align:center; color:#53647b; font-size:14px }

.brief-grid { @apply grid grid-cols-1 md:grid-cols-2 gap-3; }
.brief-card { @apply border-t border-line-soft bg-white py-3; }
.brief-head { @apply flex items-center gap-2 mb-3; }
.brief-icon { @apply w-7 h-7 rounded-lg flex items-center justify-center text-[12px] font-bold text-white; }
.brief-icon--sky { @apply bg-sky-500; }
.brief-icon--emerald { @apply bg-emerald-500; }
.brief-icon--violet { @apply bg-violet-500; }
.brief-icon--amber { @apply bg-amber-500; }
.brief-title { @apply text-[14px] font-bold text-ink-strong; }
.bullet-list { @apply space-y-1.5 text-[14px] text-ink-base leading-relaxed list-disc pl-5; }
.brief-empty { @apply text-[13px] text-ink-faint; }

.raw-box { @apply border-t border-line-soft bg-white py-3 text-[13px] text-ink-muted; }
.raw-box summary { @apply cursor-pointer font-medium; }

.next-card { display:flex; justify-content:flex-end; padding-top:12px; border-top:1px solid #e4e9f1 }
</style>
