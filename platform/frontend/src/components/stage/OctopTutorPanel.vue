<template>
  <p v-if="accountChanged" role="alert" class="p-3 text-sm text-ink-muted">账号已切换，请重新进入实验后再提问。</p>
  <section v-else class="physics-chat" :class="{ embedded }" aria-label="物理专家">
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
      {{ historyError }} <button type="button" class="underline" :disabled="historyBusy" @click="loadHistory">重试</button>
      <button v-if="!readOnly" type="button" class="archive-action" :disabled="historyBusy" @click="startConversation">新建对话</button>
    </div>
    <p v-if="restoring" role="status" class="px-4 py-2 text-sm text-ink-muted">正在恢复历史对话…</p>
    <PhysicsWelcome
      v-if="!messages.length && !restoring && !historyError && !readOnly && !isArchived && !otherSession && !legacyReadOnly"
      :expert-name="expertName" :experiment-name="experimentName"
      :step-title="stepTitle" :step-id="stepId" :collection="collection" :simulation="!!attemptId"
      :disabled="historyBusy || configuring" @choose="prefill"
    />
    <p v-else-if="!messages.length" class="m-auto text-sm text-ink-muted">
      {{ readOnly && !restoring && !historyError ? '本次实验没有物理专家对话记录' : '' }}
    </p>
    <ChatBox
      v-else
      :key="conversationId"
      :messages="messages"
      :assistant-avatar="assistantIcon"
      :student-name="studentName"
      :enable-feedback="false"
      rich-reply
    >
      <template #activity="{ message }">
        <p v-if="message.role === 'user' && message.stepId" class="mb-1 text-xs">
          第 {{ message.stepId }} 步{{ message.includeReadings ? ' · 本步正式读数' : '' }}
        </p>
        <p v-if="message.role === 'user' && message.includeSimulationProgress" class="mb-1 text-xs">本轮仿真进度摘要</p>
        <p v-if="message.role === 'user' && message.access" class="mb-1 text-xs">已授权按需使用 · {{ message.access }}</p>
        <p v-if="message.attachments?.length === 1" class="mb-1 break-all text-xs">附件 · {{ message.attachments[0].name }}</p>
        <details v-else-if="message.attachments?.length" class="mb-1 break-all text-xs">
          <summary class="cursor-pointer">{{ message.attachments[0].name }} 等 {{ message.attachments.length }} 个附件</summary>
          <ul class="max-h-32 overflow-y-auto">
            <li v-for="(file, index) in message.attachments" :key="index">{{ file.name }}</li>
          </ul>
        </details>
        <ExpertActivity v-if="message.activity?.length" :message="message" />
      </template>
    </ChatBox>
    <div v-if="isArchived" class="archive-note" role="status">
      <span>{{ legacyReadOnly ? '旧对话已归档，恢复后仍仅供查看。' : '对话已归档，当前仅可查看' }}</span>
      <button type="button" :disabled="historyBusy" class="archive-action" @click="setArchived(currentItem, false)">恢复对话</button>
      <button v-if="!readOnly" type="button" :disabled="historyBusy" class="archive-action" @click="startConversation">新对话</button>
    </div>
    <div v-else-if="legacyReadOnly" class="archive-note" role="status">
      <span>旧对话仅供查看，请新建对话继续提问。</span>
      <button v-if="!readOnly" type="button" class="archive-action" :disabled="historyBusy" @click="startConversation">新建对话</button>
    </div>
    <div v-else-if="otherSession" class="archive-note" role="status">
      <span>正在查看同一实验的另一次对话，读数仍保留在原会话中。</span>
      <button type="button" class="archive-action" :disabled="historyBusy" @click="resumeOriginal">切回原实验会话</button>
      <button v-if="!readOnly" type="button" class="archive-action" :disabled="historyBusy" @click="startConversation">在当前会话新建对话</button>
    </div>
    <div v-if="!otherSession && !legacyReadOnly" v-show="!isArchived" class="shrink-0">
      <p v-if="followUpHint" role="status" class="px-3 py-1.5 text-xs text-ink-muted">{{ followUpHint }}</p>
      <ExpertComposer
        :key="conversationId"
        ref="composer"
        :embedded="embedded"
        :active="active"
        :experiment-code="experimentCode"
        :attempt-id="attemptId"
        v-model:mode="conversationMode"
        :capabilities="capabilities"
        :conversation-id="messages.length && !isArchived ? conversationId : ''"
        :lab-session-id="labSessionId"
        :read-only="readOnly || isArchived"
        :loading="contextPending || restoring || archiving || configuring || !!historyError"
        :sending="sending"
        :progress="uploadStatus"
        :step-id="labSessionId ? stepId : 0" :collection="collection" :simulation="!!attemptId"
        :submit-message="send"
        @new-conversation="startConversation"
        @edit-files="uploadStatus = ''"
        @retry="loadCapabilities"
        @stop="request?.abort()"
      />
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import http from '../../api/http'
import { postSse } from '../../api/sse'
import { apiUrl } from '../../api/runtime'
import ChatBox from '../chat/ChatBox.vue'
import ExpertActivity from '../chat/ExpertActivity.vue'
import ExpertComposer from '../chat/ExpertComposer.vue'
import { uploadExpertFiles } from '../../utils/expertAttachments'
import { accessSummary, applyExpertAccess, expertAccess } from '../../utils/expertAccess'
import { useAuthStore } from '../../stores/auth'
import PhysicsWelcome from './PhysicsWelcome.vue'
import assistantIcon from './physics-assistant.svg'

const props = defineProps({
  embedded: Boolean,
  active: { type: Boolean, default: true },
  readOnly: Boolean,
  contextPending: Boolean,
  studentName: String,
  labSessionId: Number,
  experimentCode: String,
  stepTitle: String,
  collection: Object,
  attemptId: String,
  stepId: Number,
  experimentName: String
})

const emit = defineEmits(['busy', 'history-state', 'resume-lab-session'])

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
let stepRevision = 0
let stationChange = 0
watch([() => props.stepId, () => props.active, () => props.labSessionId, () => props.attemptId,
  () => props.experimentCode], () => { stepRevision++ }, { flush: 'sync' })
watch([() => props.collection?.stationRevision, () => props.collection?.autoCapture],
  () => { stationChange++ }, { flush: 'sync' })
// LabWorkbench keys the whole panel by session, including drafts and outstanding requests.
const task = props.labSessionId ? { labSessionId: props.labSessionId }
  : props.experimentCode ? { experimentCode: props.experimentCode, attemptId: props.attemptId } : {}
const listOptions = { params: { ...task, includeArchived: true, includeExperiment: props.labSessionId ? true : undefined }, signal: lifecycle.signal }
const conversationId = ref(newConversationId())
const auth = useAuthStore()
const owner = localStorage.getItem('wxz_userId') || ''
const userKey = 'wxz_expert_conversation:' + (owner || 'guest')
const accountChanged = ref(false)
// A shared terminal can change accounts in this tab or in a second tab during an upload.
function sameAccount() {
  if (accountChanged.value) return false
  if (String(auth.userId ?? '') === owner && (localStorage.getItem('wxz_userId') || '') === owner) return true
  accountChanged.value = true
  request?.abort()
  lifecycle.abort()
  return false
}
watch(() => auth.userId, sameAccount, { flush: 'sync' })
const sessionKey = userKey + (props.labSessionId ? ':lab:' + props.labSessionId
  : props.experimentCode ? ':study:' + props.experimentCode + ':' + (props.attemptId || '') : '')
const activeConversationKey = props.labSessionId && props.experimentCode
  ? userKey + ':experiment:' + props.experimentCode : sessionKey
// Keep the owner with the loaded thread, even if refreshing the list fails or omits a row.
const threadSessionId = ref(props.labSessionId)
const otherSession = computed(() => threadSessionId.value !== props.labSessionId)
const legacyReadOnly = ref(false)
function ownerOf(item) {
  return props.labSessionId ? item.labSessionId ?? props.labSessionId : undefined
}
function historyOptions(item) {
  return { params: { labSessionId: ownerOf(item) }, signal: lifecycle.signal }
}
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
const historyBusy = computed(() => props.contextPending || sending.value || restoring.value || archiving.value)
const followUpHint = computed(() => {
  if (props.readOnly || historyBusy.value || historyError.value || uploadStatus.value) return ''
  const last = messages.value.findLast(message => message.role === 'user')
  if (!last) return ''
  if (props.stepId && last.stepId && last.stepId !== props.stepId) {
    if (last.access) return '已切换到第 ' + props.stepId + ' 步。请检查授权范围，仪器拍照需重新授权。'
    return '已切换到第 ' + props.stepId + ' 步。请按需重新勾选本步读数或添加附件。'
  }
  if (last.includeSimulationProgress && !last.access) return '本次仿真摘要仅供当轮使用，追问时请按需重新勾选。'
  if (last.includeReadings && !last.access) return '读数和附件仅供当轮使用。追问时请重新勾选读数或添加附件。'
  if (last.attachments?.length) return '附件仅授权当轮读取。追问时如需参考，请重新添加。'
  return ''
})
watch([recent, archived, conversationId, restoring, historyBusy, showArchived], () => {
  emit('history-state', { items: showArchived.value ? archived.value : recent.value, currentId: conversationId.value,
    showArchived: showArchived.value, loading: restoring.value, busy: historyBusy.value })
}, { immediate: true })
defineExpose({ startConversation, restoreConversation, browseArchive, setArchived,
  addFiles: files => !legacyReadOnly.value && !otherSession.value && !isArchived.value && composer.value?.addFiles(files) })

async function resumeOriginal() {
  if (historyBusy.value || !otherSession.value || isArchived.value) return
  archiveError.value = ''
  restoring.value = true
  try {
    const { data } = await http.get('/api/sessions/' + threadSessionId.value, { signal: lifecycle.signal })
    if (lifecycle.signal.aborted) return
    if (data?.id !== threadSessionId.value || data.experimentCode !== props.experimentCode) throw new Error()
    if (data.historyArchived) {
      archiveError.value = '原实验会话已归档，请先在实验助教的「已归档」中恢复。'
      return
    }
    rememberConversation()
    emit('resume-lab-session', data)
  } catch {
    if (!lifecycle.signal.aborted) archiveError.value = '原实验会话加载失败，请稍后重试。'
  } finally {
    restoring.value = false
  }
}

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
      { archived: value }, historyOptions(item))
    if (lifecycle.signal.aborted) return
    if (data.id !== item.id || data.archived !== value) throw new Error('archive state mismatch')
    conversations.value = conversations.value.map(entry => entry.id === item.id ? { ...entry, ...data } : entry)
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
  window.addEventListener('storage', sameAccount)
  if (!sameAccount()) return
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
    try { activeId = localStorage.getItem(activeConversationKey) ?? localStorage.getItem(sessionKey) } catch { /* Optional selection cache. */ }
    const selected = recent.value.find(item => item.id === activeId)
      || recent.value.find(item => ownerOf(item) === props.labSessionId) || recent.value[0]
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
  const item = conversations.value.find(entry => entry.id === id)
  if (!item) throw new Error('对话不存在')
  const { data } = await http.get(api + '/conversations/' + encodeURIComponent(id), historyOptions(item))
  if (data.id !== id || lifecycle.signal.aborted) throw new Error('对话已切换')
  messages.value = data.messages.map(message => {
    const answer = { ...message, streaming: false, activity: [] }
    for (const status of message.statuses || []) updateActivity(answer, status)
    for (const entry of answer.activity) {
      if (entry.status === '运行中') entry.status = '未收到执行结果'
    }
    if (message.streaming) answer.text += '\n\n回复在页面离开前尚未完成，以上为已保存的内容。'
    return answer
  })
  threadSessionId.value = ownerOf(item)
  legacyReadOnly.value = data.legacyReadOnly === true
  conversationId.value = id
  uploadStatus.value = ''
  if (typeof data.archived === 'boolean' && currentItem.value) currentItem.value.archived = data.archived
  showArchived.value = isArchived.value
  if (!isArchived.value) rememberConversation()
  restoredMode = data.mode
  applyConversationMode()
}

onBeforeUnmount(() => {
  window.removeEventListener('storage', sameAccount)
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
  threadSessionId.value = props.labSessionId
  legacyReadOnly.value = false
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
  if (!message || !props.active || !sameAccount() || props.readOnly || legacyReadOnly.value || otherSession.value || isArchived.value ||
      historyBusy.value || configuring.value || historyError.value || lifecycle.signal.aborted) return false
  if (task.attemptId !== props.attemptId || task.labSessionId !== props.labSessionId) return false
  if (task.labSessionId && !props.stepId) return false
  if (options?.includeReadings && (!task.labSessionId || (props.collection && !props.collection.manualEntry))) return false
  if (!task.attemptId && options?.includeSimulationProgress) return false
  showArchived.value = false

  const controller = new AbortController()
  const revision = stepRevision
  const station = stationChange
  request = controller
  sending.value = true
  uploadStatus.value = ''
  const payload = { ...task, ...options, message, conversationId: conversationId.value, conversationMode: conversationMode.value }
  if (task.labSessionId && props.stepId) payload.stepId = props.stepId
  // Never infer grants from question text, earlier turns, or file uploads.
  const allowed = () => expertAccess(props, capabilities.value, conversationMode.value, payload.mcpServers)
  applyExpertAccess(payload, allowed(), options || {})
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
      if (!sameAccount() || props.readOnly || props.contextPending || otherSession.value || revision !== stepRevision ||
          payload.stepId !== (props.stepId || undefined)) {
        uploadStatus.value = '实验状态或步骤已变化，请核对后重新发送。'
        return false
      }
    }
    if (payload.autoCapture && (station !== stationChange || options.autoCaptureRevision !== payload.autoCaptureRevision ||
        options.autoCaptureRevision !== allowed().autoCaptureRevision)) {
      uploadStatus.value = '工位状态已变化，请核对仪器并重新授权拍照。'
      return false
    }
    applyExpertAccess(payload, allowed(), payload)
    rememberConversation()
    messages.value.push({ role: 'user', text: message, ts: Date.now(), stepId: payload.stepId,
      access: accessSummary(payload),
      includeReadings: payload.includeReadings, includeSimulationProgress: payload.includeSimulationProgress, attachments: drafts.map(item => ({ name: item.path })) })
    const index = messages.value.push({
      role: 'ai', text: '', streaming: true, ts: Date.now(),
      activity: [], thinking: false
    }) - 1
    answer = messages.value[index]
    // The gateway consumes tickets once, even if the subsequent reply is interrupted.
    for (const item of drafts) delete item.id
    await postSse(apiUrl(api + '/chat/stream'), payload, {
      onChunk: (chunk) => { answer.thinking = false; answer.text += chunk },
      onStatus: (status) => {
        if (status.kind === 'thinking' && payload.reasoningMode === 'disabled') return
        updateActivity(answer, status)
      },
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

function updateActivity(answer, { kind, number, text, label, detail }) {
  if (kind === 'thinking') {
    const id = `thinking-${number}`
    const block = answer.activity.find((entry) => entry.id === id)
    if (typeof text !== 'string' || (!block && !text.trim())) return
    answer.thinking = answer.streaming
    if (block) {
      block.text += text
    } else {
      answer.activity.push({ id, kind, text })
    }
    return
  }
  answer.thinking = false
  const id = `tool-${number}`
  if (kind === 'tool_started') {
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
  width: 100%;
  min-height: 0;
  min-width: 0;
  padding-inline: clamp(14px, 3vw, 28px);
  background: #fff;
}
.physics-chat.embedded { padding-inline: 12px; }
.history-row { display: flex; flex-shrink: 0; justify-content: flex-end; align-items: center; gap: 8px; padding-block: 8px 3px; }
.archive-action { color: #4856b8; font-size: 13px; font-weight: 600; padding: 6px; }
.archive-action:disabled { opacity: .55; }
.archive-action:hover { text-decoration: underline; }
.archive-note {
  display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 10px;
  padding: 8px; border-radius: 12px; color: #55627a; background: #f4f6fb; font-size: 13px;
}
.expert-history { max-width: 180px; min-height: 34px; padding: 4px 8px; border: 1px solid #e1e5eb; border-radius: 7px; font-size: 12px; }
</style>
