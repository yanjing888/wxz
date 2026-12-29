<template>
  <StagePanel layout="chat" :title="title" :desc="usingOctop ? '' : desc" :actions-target="actionsTarget">
    <template #actions>
      <AssistantPicker v-if="explore" v-model="provider" class="ask-picker" :expert-available="octopAvailable"
        :expert-unavailable-reason="octopUnavailableReason" :disabled="historyBusy || octopSending" />
      <button v-if="!usingOctop" :disabled="historyBusy" type="button" class="btn-ghost shrink-0 px-3 py-1.5 rounded-lg text-[13px] font-semibold" @click="startNewConversation">
        新对话
      </button>
    </template>

    <OctopTutorPanel v-show="usingOctop" v-if="explore && octopAvailable" :student-name="auth.displayName || auth.username"
      :key="experimentCode" :experiment-code="experimentCode" :experiment-name="experimentName"
      @busy="octopSending = $event" />
    <div v-if="!usingOctop && bootError" class="flex-1 flex items-center justify-center px-6">
      <p class="text-sm text-rose-600">{{ bootError }} <button type="button" class="underline" @click="bootstrap">重试</button></p>
    </div>
    <div v-else v-show="!usingOctop" class="flex-1 min-h-0 flex flex-col bg-white max-w-[960px] mx-auto w-full">
      <div v-if="explore && hasHistory" class="history-row">
        <select
          aria-label="实验助教历史对话" class="assistant-history" :value="conversationId"
          :disabled="historyBusy" @change="selectConversation($event.target.value)"
        >
          <optgroup v-if="recent.length" label="最近对话">
            <option v-for="item in recent" :key="item.id" :value="item.id">{{ conversationLabel(item) }}</option>
          </optgroup>
          <optgroup v-if="archived.length" label="已归档">
            <option v-for="item in archived" :key="item.id" :value="item.id">{{ conversationLabel(item) }}</option>
          </optgroup>
        </select>
        <button v-if="canArchive" class="archive-action" type="button" :disabled="historyBusy" @click="setArchived(true)">归档</button>
      </div>
      <p v-if="historyError" role="alert" class="px-3 py-2 text-xs text-rose-600">{{ historyError }}</p>
      <p v-if="explore && (booting || !conversationId)" role="status" class="m-auto text-sm text-ink-muted">正在加载对话…</p>
      <AssistantWelcome v-else-if="showAssistantWelcome" :experiment-code="experimentCode"
        @choose="assistantComposer?.insertQuestion($event)" />
      <p v-else-if="isArchived && !messages.length" class="m-auto text-sm text-ink-muted">暂无对话记录</p>
      <ChatBox
        v-else
        :key="'messages-' + conversationId"
        :messages="messages"
        :loading="false"
        :student-name="auth.displayName || auth.username"
        :welcome-subtitle="welcomeSubtitle"
        :enable-feedback="false"
      />
      <div v-if="isArchived" class="archive-note" role="status">
        <span>对话已归档，当前仅可查看</span>
        <button type="button" :disabled="historyBusy" class="archive-action" @click="setArchived(false)">恢复对话</button>
      </div>
      <Composer
        v-else-if="conversationId"
        ref="assistantComposer"
        :key="conversationId"
        v-model:draft="drafts[conversationId]"
        :hide-image-actions="explore"
        :suggestions="explore ? [] : suggestions"
        :read-only="historyBusy"
        :placeholder="historyBusy ? (sending ? '正在回复…' : '正在更新对话…') : ''"
        :submit-message="explore ? sendMessage : undefined"
        :loading-assist="sending"
        @send="sendMessage"
        @stop="stopGeneration"
      />
    </div>
    <AiContentNotice />
  </StagePanel>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import StagePanel from './StagePanel.vue'
import AiContentNotice from '../ai/AiContentNotice.vue'
import AssistantPicker from '../chat/AssistantPicker.vue'
import OctopTutorPanel from './OctopTutorPanel.vue'
import AssistantWelcome from '../chat/AssistantWelcome.vue'
import ChatBox from '../chat/ChatBox.vue'
import Composer from '../chat/Composer.vue'
import { aiToolApi } from '../../api'
import http from '../../api/http'
import { useAssistantChoice } from '../../composables/useAssistantChoice'
import { postSse } from '../../api/sse'
import { useAuthStore } from '../../stores/auth'

const props = defineProps({
  actionsTarget: Object,
  toolCode: { type: String, default: 'explore' },
  title: { type: String, default: '原理答疑' },
  desc: { type: String, default: '围绕实验原理、公式推导与仪器结构提问，回答会结合本实验讲义。' },
  experimentCode: { type: String, default: '' },
  experimentName: { type: String, default: '' },
  sessionId: { type: [Number, String], default: null },
  reportContextProvider: { type: Function, default: null },
  suggestions: { type: Array, default: () => [] }
})

const auth = useAuthStore()

const conversationId = ref(null)
const assistantComposer = ref(null)
const messages = ref([])
const sending = ref(false)
const bootError = ref('')
const assistAbort = ref(null)
const octopAvailable = ref(false)
const octopUnavailableReason = ref('')
const provider = useAssistantChoice()
const octopSending = ref(false)
const explore = computed(() => props.toolCode === 'explore')
const usingOctop = computed(() => explore.value && octopAvailable.value && provider.value === 'octop')
const drafts = ref({})
const conversations = ref([])
const booting = ref(false)
const historyError = ref('')
const historyBusy = computed(() => booting.value || sending.value)
const recent = computed(() => conversations.value.filter(item => !item.archived &&
  (item.id === conversationId.value || item.title?.trim() || drafts.value[item.id]?.trim())))
const archived = computed(() => conversations.value.filter(item => item.archived))
const hasHistory = computed(() => conversations.value.some(item => item.title?.trim() ||
  (item.id !== conversationId.value && drafts.value[item.id]?.trim())))
const currentItem = computed(() => conversations.value.find(item => item.id === conversationId.value))
const isArchived = computed(() => explore.value && !!currentItem.value?.archived)
const hasQuestion = computed(() => messages.value.some(message => message.role === 'user' && message.text?.trim()))
const canArchive = computed(() => explore.value && !!currentItem.value?.title?.trim() && !isArchived.value && hasQuestion.value)
const showAssistantWelcome = computed(() => explore.value && !isArchived.value && !sending.value && !hasQuestion.value)

function conversationLabel(item) {
  if (item.title?.trim()) return item.title
  return drafts.value[item.id]?.trim() ? '草稿 · ' + drafts.value[item.id].trim().slice(0, 20) : '新对话'
}

const welcomeSubtitle = computed(() =>
  props.experimentName ? `围绕「${props.experimentName}」提问，回答会结合本实验讲义。` : props.desc
)

onMounted(async () => {
  if (props.toolCode !== 'explore') return bootstrap()
  if (provider.value !== 'octop') bootstrap()
  try {
    const { data } = await http.get('/api/ai/octop-preview')
    octopAvailable.value = data?.enabled === true
    octopUnavailableReason.value = data?.message || ''
  } catch { /* The assistant still works without a configured expert. */ }
  if (!octopAvailable.value && provider.value === 'octop') provider.value = 'dify'
})
// Opening a remembered expert chat should not create a Dify conversation.
watch(provider, value => {
  if (value === 'dify' && !conversationId.value && !booting.value) bootstrap()
})
watch(() => props.toolCode, () => {
  stopGeneration()
  drafts.value = {}
  bootstrap()
})

let requestVersion = 0
onBeforeUnmount(() => {
  requestVersion++
  assistAbort.value?.abort()
})

async function withHistory(operation) {
  const version = ++requestVersion
  booting.value = true
  historyError.value = ''
  try {
    await operation(version)
  } catch (e) {
    if (version !== requestVersion) return
    const message = e.response?.data?.message || e.message || '对话加载失败，请重试。'
    if (conversationId.value) historyError.value = message
    else bootError.value = message
  } finally {
    if (version === requestVersion) booting.value = false
  }
}

function bootstrap() {
  bootError.value = ''
  messages.value = []
  conversationId.value = null
  conversations.value = []
  return withHistory(async version => {
    const { data } = await aiToolApi.conversations(props.toolCode, explore.value)
    if (version !== requestVersion) return
    conversations.value = data || []
    const first = conversations.value.find(item => !item.archived)
    if (first) await loadConversation(first.id, version)
    else await createConversation(version)
  })
}

async function createConversation(version) {
  const { data } = await aiToolApi.createConversation(props.toolCode)
  if (version !== requestVersion) return
  conversations.value.unshift(data)
  conversationId.value = data.id
  messages.value = []
  bootError.value = ''
}

function startNewConversation() {
  if (historyBusy.value) return
  if (explore.value) {
    const empty = conversations.value.find(item => !item.archived && !item.title?.trim() && !drafts.value[item.id]?.trim())
    if (empty) {
      if (empty.id === conversationId.value) return
      return withHistory(version => loadConversation(empty.id, version))
    }
  }
  return withHistory(createConversation)
}

function selectConversation(id) {
  const item = conversations.value.find(entry => String(entry.id) === id)
  if (!item || item.id === conversationId.value || historyBusy.value) return
  return withHistory(version => loadConversation(item.id, version))
}

async function loadConversation(id, version) {
  const { data } = await aiToolApi.messages(id)
  if (version !== requestVersion) return
  messages.value = (data || []).map((msg) => ({
    id: msg.id,
    role: msg.role === 'user' ? 'user' : 'ai',
    text: msg.text || '',
    ts: msg.createdAt ? Date.parse(msg.createdAt) || Date.now() : Date.now()
  }))
  conversationId.value = id
}

function setArchived(value) {
  if (historyBusy.value || !(value ? canArchive.value : isArchived.value)) return
  const id = conversationId.value
  return withHistory(async version => {
    const { data } = await aiToolApi.archiveConversation(id, value)
    if (version !== requestVersion) return
    if (data?.id !== id || data.archived !== value) throw new Error('归档状态未更新，请重试。')
    conversations.value = conversations.value.map(item => item.id === id ? data : item)
  })
}

function stopGeneration() {
  if (assistAbort.value) {
    assistAbort.value.abort()
    assistAbort.value = null
  }
  sending.value = false
  for (let i = messages.value.length - 1; i >= 0; i--) {
    if (messages.value[i].streaming) {
      messages.value[i].streaming = false
      break
    }
  }
}

async function sendMessage(text) {
  const prompt = (text || '').trim()
  if (!prompt || historyBusy.value || isArchived.value || !conversationId.value) return false
  historyError.value = ''

  if (assistAbort.value) assistAbort.value.abort()
  const abortCtrl = new AbortController()
  assistAbort.value = abortCtrl
  sending.value = true

  messages.value.push({ role: 'user', text: prompt, ts: Date.now() })
  messages.value.push({ role: 'ai', text: '', streaming: true, ts: Date.now() })
  // A stopped stream can finish after the student switches to another conversation.
  const answer = messages.value.at(-1)
  const item = currentItem.value
  let doneHandled = false
  let failed = false

  try {
    await postSse(
      `/api/ai/conversations/${conversationId.value}/chat/stream`,
      {
        userMessage: prompt,
        experimentCode: props.experimentCode || null,
        sessionId: props.sessionId ? Number(props.sessionId) : null,
        reportSectionsJson: props.reportContextProvider?.() || null
      },
      {
        onChunk: chunk => { answer.text += chunk },
        onAnswerEnd: () => { answer.streaming = false },
        onDone: data => {
          if (doneHandled) return
          doneHandled = true
          if (data?.feedback && !answer.text.trim()) answer.text = data.feedback
          if (data?.aiMessageId) answer.id = data.aiMessageId
        },
        onError: message => {
          failed = true
          if (!answer.text) answer.text = '**请求失败**：' + message
        }
      },
      abortCtrl.signal
    )
    if (failed || abortCtrl.signal.aborted) return false
    if (item && !item.title) item.title = prompt.replace(/\s+/g, ' ').slice(0, 24)
    return true
  } catch (e) {
    if (!abortCtrl.signal.aborted && !answer.text) answer.text = '**请求失败**：' + (e.message || '网络异常')
    return false
  } finally {
    answer.streaming = false
    if (assistAbort.value === abortCtrl) {
      assistAbort.value = null
      sending.value = false
    }
  }
}
</script>

<style scoped>
.history-row { display: flex; flex-shrink: 0; justify-content: flex-end; align-items: center; gap: 8px; padding: 8px 12px 3px; }
.assistant-history { min-width: 0; max-width: 180px; min-height: 34px; padding: 4px 8px; border: 1px solid #e1e5eb; border-radius: 7px; font-size: 12px; }
.archive-action { flex-shrink: 0; color: #4856b8; font-size: 13px; font-weight: 600; padding: 6px; }
.archive-action:disabled { opacity: .55; }
.archive-action:hover { text-decoration: underline; }
.archive-note {
  display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 10px;
  padding: 8px; border-radius: 12px; color: #55627a; background: #f4f6fb; font-size: 13px;
}
@media (max-width: 480px) {
  .ask-picker { max-width: calc(100vw - 126px); }
  .ask-picker :deep(.assistant-option) { padding: 5px 8px; }
}
</style>
