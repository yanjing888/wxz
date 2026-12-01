<template>
  <StagePanel layout="chat" :title="title" :desc="desc">
    <template #actions>
      <AssistantPicker v-if="toolCode === 'explore'" v-model="provider" :expert-available="octopAvailable" :disabled="sending || octopSending" />
      <button v-if="!usingOctop" :disabled="sending" type="button" class="btn-ghost px-3 py-1.5 rounded-lg text-[13px] font-semibold" @click="startNewConversation">
        新对话
      </button>
    </template>

    <OctopTutorPanel v-show="usingOctop" v-if="octopAvailable" :student-name="auth.displayName || auth.username"
      @busy="octopSending = $event" />
    <div v-if="!usingOctop && bootError" class="flex-1 flex items-center justify-center px-6">
      <p class="text-sm text-rose-600">{{ bootError }}</p>
    </div>
    <div v-else-if="!usingOctop" class="flex-1 min-h-0 flex flex-col bg-white max-w-[960px] mx-auto w-full">
      <ChatBox
        :messages="messages"
        :loading="false"
        :student-name="auth.displayName || auth.username"
        :welcome-subtitle="welcomeSubtitle"
        :enable-feedback="false"
      />
      <Composer
        :suggestions="suggestions"
        :read-only="sending || !conversationId"
        :loading-assist="sending"
        @send="sendMessage"
        @stop="stopGeneration"
      />
    </div>
  </StagePanel>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import StagePanel from './StagePanel.vue'
import AssistantPicker from '../chat/AssistantPicker.vue'
import OctopTutorPanel from './OctopTutorPanel.vue'
import ChatBox from '../chat/ChatBox.vue'
import Composer from '../chat/Composer.vue'
import { aiToolApi } from '../../api'
import http from '../../api/http'
import { useAssistantChoice } from '../../composables/useAssistantChoice'
import { postSse } from '../../api/sse'
import { useAuthStore } from '../../stores/auth'

const props = defineProps({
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
const messages = ref([])
const sending = ref(false)
const bootError = ref('')
const assistAbort = ref(null)
const octopAvailable = ref(false)
const provider = useAssistantChoice()
const octopSending = ref(false)
const usingOctop = computed(() => octopAvailable.value && provider.value === 'octop')

const welcomeSubtitle = computed(() =>
  props.experimentName ? `围绕「${props.experimentName}」提问，回答会结合本实验讲义。` : props.desc
)

onMounted(() => {
  bootstrap()
  if (props.toolCode === 'explore') {
    http.get('/api/ai/octop-preview')
      .then(({ data }) => { octopAvailable.value = data?.enabled === true })
      .catch(() => {})
      .finally(() => { if (!octopAvailable.value) provider.value = 'dify' })
  }
})
watch(() => props.toolCode, bootstrap)

async function bootstrap() {
  bootError.value = ''
  messages.value = []
  conversationId.value = null
  try {
    const { data: conversations } = await aiToolApi.conversations(props.toolCode)
    if (conversations?.length) {
      conversationId.value = conversations[0].id
      await loadMessages()
    } else {
      await startNewConversation()
    }
  } catch (e) {
    bootError.value = e.response?.data?.message || e.message || '加载失败'
  }
}

async function startNewConversation() {
  const { data } = await aiToolApi.createConversation(props.toolCode)
  conversationId.value = data.id
  messages.value = []
}

async function loadMessages() {
  if (!conversationId.value) return
  const { data } = await aiToolApi.messages(conversationId.value)
  messages.value = (data || []).map((msg) => ({
    id: msg.id,
    role: msg.role === 'user' ? 'user' : 'ai',
    text: msg.text || '',
    ts: msg.createdAt ? Date.parse(msg.createdAt) || Date.now() : Date.now()
  }))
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

function finishAiMessage(aiIndex) {
  if (!messages.value[aiIndex]) return
  messages.value[aiIndex].streaming = false
  sending.value = false
}

async function sendMessage(text) {
  const prompt = (text || '').trim()
  if (!prompt || sending.value) return false
  if (!conversationId.value) return false

  if (assistAbort.value) assistAbort.value.abort()
  const abortCtrl = new AbortController()
  assistAbort.value = abortCtrl
  sending.value = true

  messages.value.push({ role: 'user', text: prompt, ts: Date.now() })
  const aiIndex = messages.value.length
  messages.value.push({ role: 'ai', text: '', streaming: true, ts: Date.now() })
  let doneHandled = false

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
        onChunk: (chunk) => { messages.value[aiIndex].text += chunk },
        onAnswerEnd: () => { finishAiMessage(aiIndex) },
        onDone: (data) => {
          if (doneHandled) return
          doneHandled = true
          finishAiMessage(aiIndex)
          if (data?.feedback && !messages.value[aiIndex].text.trim()) messages.value[aiIndex].text = data.feedback
          if (data?.aiMessageId) messages.value[aiIndex].id = data.aiMessageId
        },
        onError: (msg) => {
          finishAiMessage(aiIndex)
          if (!messages.value[aiIndex].text) messages.value[aiIndex].text = `**请求失败**：${msg}`
        },
        onStreamEnd: () => { finishAiMessage(aiIndex) }
      },
      abortCtrl.signal
    )
    return true
  } catch (e) {
    if (!abortCtrl.signal.aborted && messages.value[aiIndex] && !messages.value[aiIndex].text) {
      messages.value[aiIndex].text = `**请求失败**：${e.message || '网络异常'}`
    }
    return false
  } finally {
    if (assistAbort.value === abortCtrl) {
      assistAbort.value = null
    }
    finishAiMessage(aiIndex)
  }
}
</script>
