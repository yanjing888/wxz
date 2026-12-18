<template>
  <section class="physics-chat" :class="{ embedded }" aria-label="物理专家">
    <div v-if="!embedded && conversations.length" class="history-row">
      <select aria-label="物理专家历史对话" :value="conversationId" :disabled="historyBusy" class="expert-history" @change="restoreConversation($event.target.value)">
        <option v-if="!currentItem" :value="conversationId">新对话</option>
        <optgroup v-if="recent.length" label="最近对话">
          <option v-for="item in recent" :key="item.id" :value="item.id">{{ item.title }}</option>
        </optgroup>
        <optgroup v-if="archived.length" label="已归档">
          <option v-for="item in archived" :key="item.id" :value="item.id">{{ item.title }}</option>
        </optgroup>
      </select>
      <button v-if="currentItem && !isArchived" class="archive-action" type="button" :disabled="historyBusy" @click="setArchived(currentItem, true)">归档</button>
    </div>
    <p v-if="archiveError" role="alert" class="px-3 py-2 text-xs text-rose-600">{{ archiveError }}</p>
    <div v-if="historyError" role="alert" class="px-4 py-2 text-sm text-rose-600">
      {{ historyError }} <button type="button" class="underline" @click="loadHistory">重试</button>
    </div>
    <p v-if="restoring" role="status" class="px-4 py-2 text-sm text-ink-muted">正在恢复历史对话…</p>
    <PhysicsWelcome
      v-if="!messages.length && !restoring && !historyError && !readOnly && !isArchived"
      :expert-name="expertName"
      :disabled="historyBusy || configuring" @choose="prefill"
    />
    <p v-else-if="!messages.length" class="m-auto text-sm text-ink-muted">
      {{ readOnly && !restoring && !historyError ? '本次实验没有物理专家对话记录' : '' }}
    </p>
    <ChatBox
      v-else
      :messages="messages"
      :assistant-avatar="assistantIcon"
      :student-name="studentName"
      :enable-feedback="false"
      rich-reply
    >
      <template #activity="{ message }">
        <p v-if="message.includeReadings" class="mb-1 text-xs">第 {{ message.stepId }} 步正式读数</p>
        <p v-if="message.attachments?.length === 1" class="mb-1 break-all text-xs">附件 · {{ message.attachments[0].name }}</p>
        <details v-else-if="message.attachments?.length" class="mb-1 break-all text-xs">
          <summary class="cursor-pointer">{{ message.attachments[0].name }} 等 {{ message.attachments.length }} 个附件</summary>
          <ul class="max-h-32 overflow-y-auto">
            <li v-for="(file, index) in message.attachments" :key="index">{{ file.name }}</li>
          </ul>
        </details>
        <details v-if="message.activity?.length" class="tutor-activity" :open="message.activityOpen ?? message.streaming"
          @toggle="onActivityToggle(message, $event)">
          <summary>
            {{ message.streaming ? '正在处理' : '处理记录' }}
            <span v-if="message.thinkingCount"> · {{ message.thinkingCount }} 次深度思考</span>
            <span v-if="message.toolCount"> · {{ message.toolCount }} 次工具调用</span>
          </summary>
          <div class="tutor-trace">
            <template v-for="entry in message.activity" :key="entry.id">
              <div v-if="entry.kind === 'thinking'" class="tutor-reasoning">{{ entry.text }}</div>
              <div v-else class="tutor-tool">
                <span>{{ entry.label }}</span>
                <span>{{ entry.status }}<template v-if="entry.detail"> · {{ entry.detail }}</template></span>
              </div>
            </template>
          </div>
        </details>
      </template>
    </ChatBox>
    <div v-if="isArchived" class="archive-note" role="status">
      <span>对话已归档，当前仅可查看</span>
      <button type="button" :disabled="historyBusy" class="archive-action" @click="setArchived(currentItem, false)">恢复对话</button>
      <button v-if="!readOnly" type="button" :disabled="historyBusy" class="archive-action" @click="startConversation">新对话</button>
    </div>
    <div v-show="!isArchived" class="shrink-0">
      <ExpertComposer
        :key="conversationId"
        ref="composer"
        :embedded="embedded"
        v-model:mode="conversationMode"
        :capabilities="capabilities"
        :read-only="readOnly || isArchived"
        :loading="restoring || archiving || configuring || !!historyError"
        :sending="sending"
        :progress="uploadStatus"
        :step-id="labSessionId ? stepId : 0"
        :submit-message="send"
        @new-conversation="startConversation"
        @edit-files="uploadStatus = ''"
        @retry="loadCapabilities"
        @stop="request?.abort()"
      />
    </div>
    <p class="privacy">AI 内容请核实 · 演示共用工作区，请勿上传隐私资料</p>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import http from '../../api/http'
import { postSse } from '../../api/sse'
import { apiUrl } from '../../api/runtime'
import ChatBox from '../chat/ChatBox.vue'
import ExpertComposer from '../chat/ExpertComposer.vue'
import { uploadExpertFiles } from '../../utils/expertAttachments'
import PhysicsWelcome from './PhysicsWelcome.vue'
import assistantIcon from './physics-assistant.svg'

const props = defineProps({
  embedded: Boolean,
  readOnly: Boolean,
  studentName: String,
  labSessionId: Number,
  stepId: Number,
  experimentName: String
})

const emit = defineEmits(['busy', 'history-state'])

const api = '/api/ai/octop-preview'
const lifecycle = new AbortController()
const composer = ref(null)
const capabilities = ref(null)
const expertName = computed(() => capabilities.value?.name || '物理专家')
const configuring = ref(true)
const conversationMode = ref('ask')
const defaultMode = computed(() => capabilities.value?.defaultMode || 'ask')
let restoredMode
function applyConversationMode() {
  conversationMode.value = capabilities.value?.modes.includes(restoredMode) ? restoredMode : defaultMode.value
}
const messages = ref([])
const uploadStatus = ref('')
const sending = ref(false)
watch(sending, (busy) => emit('busy', busy))
let request
// LabWorkbench keys the whole panel by session, including drafts and outstanding requests.
const task = props.labSessionId ? { labSessionId: props.labSessionId } : {}
const historyOptions = { params: task, signal: lifecycle.signal }
const listOptions = { params: { ...task, includeArchived: true }, signal: lifecycle.signal }
const conversationId = ref(newConversationId())
const activeConversationKey = 'wxz_expert_conversation:' + (localStorage.getItem('wxz_userId') || 'guest')
  + (props.labSessionId ? ':lab:' + props.labSessionId : '')
const conversations = ref([])
const recent = computed(() => conversations.value.filter(item => !item.archived))
const archived = computed(() => conversations.value.filter(item => item.archived))
const currentItem = computed(() => conversations.value.find(item => item.id === conversationId.value))
const isArchived = computed(() => !!currentItem.value?.archived)
const showArchived = ref(false)
const archiving = ref(false)
const archiveError = ref('')
const restoring = ref(true)
const historyError = ref('')
const historyBusy = computed(() => sending.value || restoring.value || archiving.value)
watch([recent, archived, conversationId, restoring, historyBusy, showArchived], () => {
  emit('history-state', { items: showArchived.value ? archived.value : recent.value, currentId: conversationId.value,
    showArchived: showArchived.value, loading: restoring.value, busy: historyBusy.value })
}, { immediate: true })
defineExpose({ startConversation, restoreConversation, browseArchive, setArchived,
  addFiles: files => !isArchived.value && composer.value?.addFiles(files) })

function browseArchive(value) {
  if (historyBusy.value) return
  showArchived.value = value
  archiveError.value = ''
}

async function setArchived(item, value) {
  if (!item || historyBusy.value || !conversations.value.some(entry => entry.id === item.id)) return
  archiveError.value = ''
  archiving.value = true
  ++refreshSequence
  try {
    const { data } = await http.patch(api + '/conversations/' + encodeURIComponent(item.id) + '/archive',
      { archived: value }, historyOptions)
    if (lifecycle.signal.aborted) return
    if (data.id !== item.id || data.archived !== value) throw new Error('archive state mismatch')
    conversations.value = conversations.value.map(entry => entry.id === item.id ? data : entry)
    if (item.id === conversationId.value) {
      rememberConversation(value ? 'new' : item.id)
      if (!value) showArchived.value = false
    }
  } catch {
    archiveError.value = (value ? '归档' : '恢复') + '失败，请刷新记录后重试。'
    await refreshConversations()
  } finally {
    archiving.value = false
  }
}

function prefill(prompt) {
  if (props.readOnly || sending.value || restoring.value || configuring.value) return
  // Standalone questions have no lab session. Let the student edit the experiment name.
  const intro = !props.labSessionId && props.experimentName ? '关于「' + props.experimentName + '」，' : ''
  composer.value?.insertPrompt(intro + prompt)
}

onMounted(() => {
  loadCapabilities()
  loadHistory()
})

async function loadCapabilities() {
  configuring.value = true
  try {
    const { data } = await http.get(api + '/capabilities', { signal: lifecycle.signal, timeout: 30000 })
    const modes = data.modes?.filter(mode => ['ask', 'plan', 'craft'].includes(mode))
    if (!modes?.length) throw new Error('专家配置不完整')
    capabilities.value = { ...data, modes, defaultMode: modes.includes(data.defaultMode) ? data.defaultMode : modes[0] }
    applyConversationMode()
  } catch {
    capabilities.value = null
    conversationMode.value = 'ask'
  } finally {
    configuring.value = false
  }
}

async function loadHistory() {
  restoring.value = true
  historyError.value = ''
  try {
    const { data } = await http.get(api + '/conversations', listOptions)
    conversations.value = data
    showArchived.value = false
    let activeId
    try { activeId = localStorage.getItem(activeConversationKey) } catch { /* Optional selection cache. */ }
    const selected = recent.value.find(item => item.id === activeId) || recent.value[0]
    if (selected && activeId !== 'new') await readConversation(selected.id)
  } catch {
    historyError.value = '历史对话加载失败，请重试。'
  } finally {
    restoring.value = false
  }
}

async function restoreConversation(id) {
  if (historyBusy.value || !conversations.value.some(item => item.id === id)) return
  archiveError.value = ''
  restoring.value = true
  historyError.value = ''
  try {
    await readConversation(id)
  } catch {
    historyError.value = '恢复对话失败，请重试。'
  } finally {
    restoring.value = false
  }
}

async function readConversation(id) {
  const { data } = await http.get(api + '/conversations/' + encodeURIComponent(id), historyOptions)
  if (data.id !== id || lifecycle.signal.aborted) throw new Error('对话已切换')
  messages.value = data.messages.map(message => {
    const answer = { ...message, streaming: false, activity: [], thinkingCount: 0, toolCount: 0 }
    for (const status of message.statuses || []) updateActivity(answer, status)
    for (const entry of answer.activity) {
      if (entry.status === '运行中') entry.status = '未收到执行结果'
    }
    if (message.streaming) answer.text += '\n\n回复在页面离开前尚未完成，以上为已保存的内容。'
    return answer
  })
  conversationId.value = id
  uploadStatus.value = ''
  if (typeof data.archived === 'boolean' && currentItem.value) currentItem.value.archived = data.archived
  showArchived.value = isArchived.value
  if (!isArchived.value) rememberConversation()
  restoredMode = data.mode
  applyConversationMode()
}

onBeforeUnmount(() => {
  lifecycle.abort()
  request?.abort()
  emit('busy', false)
})

function newConversationId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

function startConversation() {
  if (historyBusy.value || props.readOnly) return
  showArchived.value = false
  archiveError.value = ''
  conversationId.value = newConversationId()
  restoredMode = undefined
  conversationMode.value = defaultMode.value
  historyError.value = ''
  uploadStatus.value = ''
  messages.value = []
  rememberConversation('new')
}

function rememberConversation(id = conversationId.value) {
  try { localStorage.setItem(activeConversationKey, id) } catch { /* History remains on the server. */ }
}

async function send({ message, drafts, options }) {
  if (!message || props.readOnly || isArchived.value || historyBusy.value || configuring.value || historyError.value) return false
  showArchived.value = false

  const controller = new AbortController()
  request = controller
  sending.value = true
  uploadStatus.value = ''
  const payload = { ...task, ...options, message, conversationId: conversationId.value, conversationMode: conversationMode.value }
  if (task.labSessionId && props.stepId) payload.stepId = props.stepId
  let answer
  let done = false
  let failure = ''
  let uploading = ''

  try {
    if (drafts.length) {
      payload.attachmentIds = await uploadExpertFiles(drafts, payload, controller.signal,
        (form, signal) => http.post(api + '/upload', form, { signal, timeout: 120000 }),
        (position, path) => {
          uploading = path
          uploadStatus.value = '上传中 ' + position + '/' + drafts.length + ' · ' + path
        })
      controller.signal.throwIfAborted()
      uploadStatus.value = ''
      if (props.readOnly || payload.stepId !== (props.stepId || undefined)) {
        uploadStatus.value = '实验状态或步骤已变化，请核对后重新发送。'
        return false
      }
    }
    rememberConversation()
    messages.value.push({ role: 'user', text: message, ts: Date.now(), stepId: payload.stepId,
      includeReadings: payload.includeReadings, attachments: drafts.map(item => ({ name: item.path })) })
    const index = messages.value.push({
      role: 'ai', text: '', streaming: true, ts: Date.now(),
      activity: [], thinkingCount: 0, toolCount: 0
    }) - 1
    answer = messages.value[index]
    // The gateway consumes tickets once, even if the subsequent reply is interrupted.
    for (const item of drafts) delete item.id
    await postSse(apiUrl(api + '/chat/stream'), payload, {
      onChunk: (chunk) => { answer.text += chunk },
      onStatus: (status) => updateActivity(answer, status),
      onDone: () => { done = true },
      onError: (detail) => { failure = detail }
    }, controller.signal)
    controller.signal.throwIfAborted()
    if (failure) throw new Error(failure)
    if (!done) throw new Error('回复连接提前断开，请重试')
    if (!answer.text.trim()) throw new Error('专家本轮未返回回复，请重试')
    return true
  } catch (error) {
    if (!answer) {
      uploadStatus.value = controller.signal.aborted ? '已停止上传，可重新发送。'
        : '上传失败 · ' + uploading + ' · ' + (error.response?.data?.message || error.message || '请重试')
      return false
    }
    const detail = controller.signal.aborted ? '已停止等待回复。' : '**请求失败**：' + (error.message || '网络异常')
    answer.text += answer.text ? '\n\n' + detail : detail
    return false
  } finally {
    request = null
    sending.value = false
    if (answer) {
      for (const entry of answer.activity) {
        if (entry.status === '运行中') entry.status = controller.signal.aborted ? '已停止等待' : '未收到执行结果'
      }
      answer.streaming = false
      refreshConversations()
    }
  }
}

let refreshSequence = 0
async function refreshConversations() {
  const sequence = ++refreshSequence
  try {
    const { data } = await http.get(api + '/conversations', listOptions)
    if (sequence === refreshSequence) conversations.value = data
  } catch { /* Existing messages remain available if refreshing the list fails. */ }
}

function onActivityToggle(answer, event) {
  const open = event.currentTarget.open
  if (open !== (answer.activityOpen ?? answer.streaming)) answer.activityOpen = open
}

function updateActivity(answer, { kind, number, text, label, detail }) {
  if (kind === 'thinking') {
    const id = `thinking-${number}`
    const block = answer.activity.find((entry) => entry.id === id)
    if (block) {
      block.text += text
    } else {
      answer.thinkingCount++
      answer.activity.push({ id, kind, text })
    }
    return
  }
  const id = `tool-${number}`
  if (kind === 'tool_started') {
    answer.toolCount++
    answer.activity.push({ id, kind, label: label || `工具 ${number}`, status: '运行中' })
    return
  }
  const entry = answer.activity.find((item) => item.id === id)
  if (!entry) return
  if (kind === 'tool_updated') {
    if (label) entry.label = label
    return
  }
  entry.status = kind === 'tool_completed' ? '已完成' : '失败'
  entry.detail = detail
}
</script>

<style scoped>
.physics-chat {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  width: min(100%, 1096px);
  min-height: 0;
  min-width: 0;
  margin-inline: auto;
  padding-inline: clamp(14px, 3vw, 28px);
  background: #fff;
}
.physics-chat.embedded { padding-inline: clamp(10px, 1.4vw, 20px); }
.privacy { flex-shrink: 0; color: #7d8595; font-size: 11px; line-height: 1.5; text-align: center; padding: 8px 0 10px; }
.embedded .privacy { padding-block: 5px 6px; }
.history-row { display: flex; flex-shrink: 0; justify-content: flex-end; align-items: center; gap: 8px; padding-block: 8px 3px; }
.archive-action { color: #4856b8; font-size: 13px; font-weight: 600; padding: 6px; }
.archive-action:disabled { opacity: .55; }
.archive-action:hover { text-decoration: underline; }
.archive-note {
  display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 10px;
  padding: 8px; border-radius: 12px; color: #55627a; background: #f4f6fb; font-size: 13px;
}
.expert-history { max-width: 180px; min-height: 34px; padding: 4px 8px; border: 1px solid #e1e5eb; border-radius: 7px; font-size: 12px; }
.tutor-activity {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid #e6e8ed;
  border-radius: 9px;
  background: #f6f7f8;
  color: #4b5563;
  font-size: 13px;
}
.tutor-activity summary { cursor: pointer; font-weight: 600; }
.tutor-trace {
  display: grid;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #e8eaee;
}
.tutor-reasoning {
  padding: 10px 12px;
  border-radius: 8px;
  background: #eef0f3;
  color: #222a38;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.65;
}
.tutor-tool {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px;
  border: 1px solid #e6e8ed;
  border-radius: 8px;
}
.tutor-tool span:last-child { white-space: nowrap; color: #687385; }

</style>
