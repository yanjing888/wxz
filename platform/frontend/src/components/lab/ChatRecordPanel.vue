<template>
  <div class="chat-record-panel flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- 两个列表切换 -->
    <div v-if="!selectedPair" class="record-tabs shrink-0">
      <button
        type="button"
        class="record-tab"
        :class="{ active: activeList === 'helpful' }"
        @click="activeList = 'helpful'"
      >有帮助 ({{ helpfulPairs.length }})</button>
      <button
        type="button"
        class="record-tab"
        :class="{ active: activeList === 'notHelpful' }"
        @click="activeList = 'notHelpful'"
      >无帮助 ({{ notHelpfulPairs.length }})</button>
    </div>

    <!-- 加载/空 -->
    <template v-if="!selectedPair">
      <div v-if="loading" class="record-empty">加载中…</div>
      <div v-else-if="loadError" class="record-empty" role="alert">
        问答记录加载失败 <button type="button" class="h-9 ml-2 text-brand-700" @click="loadMessages">重试</button>
      </div>
      <div v-else-if="!currentList.length" class="record-empty">
        暂无{{ activeList === 'helpful' ? '有帮助' : '无帮助' }}记录。
      </div>
      <div v-else class="record-list custom-scroll flex-1 min-h-0 overflow-y-auto">
        <button
          v-for="(pair, i) in currentList"
          :key="i"
          type="button"
          class="record-row"
          @click="selectedPair = pair"
        >
          <div class="row-left">
            <span class="row-step">步骤 {{ pair.stepId || '—' }}</span>
            <span class="row-time">{{ formatTime(pair.createdAt) }}</span>
          </div>
          <p class="row-question">{{ pair.question || '（无提问文本）' }}</p>
          <p class="row-answer">{{ pair.answer || '（无 AI 回复）' }}</p>
        </button>
      </div>
    </template>

    <!-- 详情 -->
    <div v-else class="record-detail flex-1 min-h-0 flex flex-col overflow-hidden">
      <div class="detail-top shrink-0">
        <button type="button" class="back-btn" @click="selectedPair = null">
          <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" class="back-icon">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          返回列表
        </button>
        <span class="detail-time">{{ formatTime(selectedPair.createdAt) }}</span>
      </div>

      <div class="detail-body custom-scroll flex-1 min-h-0 overflow-y-auto">
        <div class="detail-step">步骤 {{ selectedPair.stepId || '—' }}</div>

        <div v-if="selectedPair.question" class="detail-block detail-q">
          <span class="detail-role">学生提问</span>
          <p>{{ selectedPair.question }}</p>
        </div>

        <div v-if="selectedPair.answer" class="detail-block detail-a">
          <span class="detail-role">AI 回答</span>
          <p>{{ selectedPair.answer }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { sessionApi } from '../../api'

const props = defineProps({
  sessionId: { type: Number, default: 0 }
})

const loading = ref(false)
const loadError = ref(false)
const messages = ref([])
const selectedPair = ref(null)
const activeList = ref('helpful')

const qaPairs = computed(() => {
  const pairs = []
  let current = null
  for (const msg of messages.value) {
    if (msg.role === 'user') {
      if (current) pairs.push(current)
      current = {
        stepId: msg.stepId,
        createdAt: msg.createdAt,
        question: msg.text,
        answer: '',
        rating: null
      }
    } else if (msg.role === 'ai') {
      if (!current) {
        current = { stepId: msg.stepId, createdAt: msg.createdAt, question: '', answer: '', rating: null }
      }
      current.answer = msg.text
      current.rating = msg.feedbackRating
      pairs.push(current)
      current = null
    }
  }
  if (current) pairs.push(current)
  return pairs
})

const helpfulPairs = computed(() => qaPairs.value.filter((p) => p.rating === 'HELPFUL'))
const notHelpfulPairs = computed(() => qaPairs.value.filter((p) => p.rating === 'NOT_HELPFUL'))
const currentList = computed(() => activeList.value === 'helpful' ? helpfulPairs.value : notHelpfulPairs.value)

async function loadMessages() {
  loadError.value = false
  if (!props.sessionId) { messages.value = []; return }
  loading.value = true
  try {
    const { data } = await sessionApi.messages(props.sessionId)
    messages.value = data || []
  } catch {
    loadError.value = true
    messages.value = []
  } finally {
    loading.value = false
  }
}

onMounted(loadMessages)
watch(() => props.sessionId, () => { selectedPair.value = null; loadMessages() })

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}
</script>

<style scoped>
.chat-record-panel { background: white; color: #1b2a40; font-size: 14px; }
.record-tabs { display: flex; padding-inline: 12px; gap: 12px; border-bottom: 1px solid #e4e9f1; }
.record-tab { min-height: 36px; color: #53647b; border-bottom: 2px solid transparent; }
.record-tab.active { @apply text-brand-700 border-brand-600 font-semibold; }
.record-empty { padding: 16px; color: #53647b; }
.record-row { @apply w-full text-left hover:bg-brand-50; padding: 12px 16px; border-bottom: 1px solid #e4e9f1; }
.row-left, .detail-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.row-step, .detail-step { @apply text-brand-700; }
.row-time, .detail-time { font-size: 13px; color: #53647b; }
.row-question, .row-answer { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; margin-top: 4px; }
.row-answer { -webkit-line-clamp: 1; color: #53647b; }
.detail-top { padding: 4px 16px; border-bottom: 1px solid #e4e9f1; }
.back-btn { @apply flex items-center gap-1 h-9 text-brand-700; }
.back-icon { width: 16px; height: 16px; }
.detail-body { padding: 12px 16px; }
.detail-block { padding-block: 12px; }
.detail-block + .detail-block { border-top: 1px solid #e4e9f1; }
.detail-role { display: block; color: #53647b; font-weight: 600; margin-bottom: 4px; }
.detail-block p { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.65; }
</style>
