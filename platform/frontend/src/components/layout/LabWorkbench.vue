<template>
  <section class="workbench flex-1 min-h-0 flex flex-col overflow-hidden">
    <div class="wb-toolbar shrink-0">
    <nav class="wb-tabs" aria-label="实验台侧栏">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        class="wb-tab"
        :class="{ 'wb-tab--active': modelValue === tab.key }"
        @click="$emit('update:modelValue', tab.key)"
      >
        {{ tab.label }}
      </button>
    </nav>
    </div>

    <div class="wb-body flex-1 min-h-0 flex flex-col overflow-hidden">
      <div v-show="modelValue === 'guide'" class="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div class="wb-assistant shrink-0">
          <AssistantPicker v-model="provider" :expert-available="octopAvailable" :expert-unavailable-reason="octopUnavailableReason"
            :disabled="loadingAssist || submittingData || uploadingImage || octopSending" />
          <p v-if="showingDataCheck && !archive.open" role="status" class="mt-1 text-xs text-ink-muted">
            本次读数由实验助教检查。点击物理专家可返回原对话。
          </p>
          <div v-if="!usingOctop && archive.open" class="flex items-center justify-between gap-2 mt-2 text-xs text-ink-muted">
            <span role="status">已归档 · 仅供查看</span>
            <button type="button" class="text-brand-700 font-semibold" @click="closeArchive">返回当前对话</button>
          </div>
          <p v-if="!usingOctop && archive.error" role="alert" class="mt-1 text-xs text-rose-600">
            {{ archive.error }}
            <button v-if="!archive.items.length" type="button" class="underline" @click="browse(true)">重新加载</button>
          </p>
        </div>
        <RightPanel
          class="flex-1 min-h-0"
          :inert="contextPending && !usingOctop"
          :show-header="false"
          :messages="archive.open ? archive.messages : messages"
          :assistant-session-id="archive.open ? archive.selectedId : currentSessionId"
          :loading-assist="loadingAssist"
          :submitting-data="submittingData"
          :uploading-image="uploadingImage"
          :image-preview="imagePreview"
          :image-ready="imageReady"
          :data-attachment="dataAttachment"
          :experiment-code="experimentCode"
          :experiment-name="experimentName"
          :step-title="stepTitle"
          :student-name="studentName"
          :read-only="readOnly || archive.open"
          :qa-locked="qaLocked"
          :session-history="usingOctop ? expertHistory.items : archive.open ? archive.items : sessionHistory"
          :current-session-id="usingOctop ? expertHistory.currentId : archive.open ? archive.selectedId : currentSessionId"
          :session-history-loading="usingOctop ? expertHistory.loading : archive.open ? archive.busy : sessionHistoryLoading"
          :alternative-active="usingOctop"
          archive-browse-enabled
          :show-archived="usingOctop ? expertHistory.showArchived : archive.open"
          :history-busy="contextPending || (usingOctop ? expertHistory.busy : archive.busy || historyBusy || loadingAssist || submittingData || uploadingImage)"
          @new-session="newConversation"
          @select-session="selectConversation"
          @toggle-archived="usingOctop ? expertPanel?.browseArchive($event) : browse($event)"
          @archive-session="usingOctop ? expertPanel?.setArchived($event, true) : $emit('archive-session', $event)"
          @restore-archived="usingOctop ? expertPanel?.setArchived($event, false) : selectArchive($event, true)"
          @send="$emit('send', $event)"
          @stop="$emit('stop')"
          @upload-image="$emit('upload-image', $event)"
          @capture-image="$emit('capture-image')"
          @clear-image="$emit('clear-image')"
          @clear-data="$emit('clear-data')"
        >
          <template #alternative>
            <OctopTutorPanel
              v-if="octopAvailable && sessionId"
              :key="sessionId"
              ref="expertPanel"
              embedded
              :active="usingOctop && modelValue === 'guide'"
              :lab-session-id="sessionId"
              :collection="collection" :step-title="stepTitle"
              :experiment-code="experimentCode"
              :step-id="stepId"
              :context-pending="contextPending || historyBusy || submittingData"
              :experiment-name="experimentName"
              :read-only="readOnly || qaLocked"
              :student-name="studentName"
              @busy="octopSending = $event"
              @resume-lab-session="$emit('select-session', $event)"
              @history-state="expertHistory = $event"
            />
          </template>
        </RightPanel>
      </div>

      <LabSessionDataPanel
        v-if="modelValue === 'data'"
        :session-id="sessionId"
        :session-data-revision="sessionDataRevision"
        :read-only="readOnly"
        @deleted="$emit('data-deleted')"
      />

      <ChatRecordPanel
        v-else-if="modelValue === 'record'"
        :key="currentSessionId"
        :session-id="currentSessionId"
      />
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import http from '../../api/http'
import { useAssistantChoice } from '../../composables/useAssistantChoice'
import { useLabArchive } from '../../composables/useLabArchive'
import OctopTutorPanel from '../stage/OctopTutorPanel.vue'
import AssistantPicker from '../chat/AssistantPicker.vue'
import RightPanel from './RightPanel.vue'
import ChatRecordPanel from '../lab/ChatRecordPanel.vue'
import LabSessionDataPanel from '../lab/LabSessionDataPanel.vue'

const props = defineProps({
  modelValue: { type: String, default: 'guide' },
  dataCount: { type: Number, default: 0 },
  sessionId: { type: Number, default: 0 },
  stepId: { type: Number, default: 0 },
  contextPending: Boolean,
  collection: Object,
  sessionDataRevision: { type: Number, default: 0 },
  experimentCode: { type: String, default: '' },
  experimentName: { type: String, default: '' },
  stepTitle: { type: String, default: '' },
  studentName: { type: String, default: '' },
  messages: { type: Array, default: () => [] },
  loadingAssist: { type: Boolean, default: false },
  submittingData: { type: Boolean, default: false },
  uploadingImage: { type: Boolean, default: false },
  imagePreview: { type: String, default: '' },
  imageReady: { type: Boolean, default: false },
  dataAttachment: { type: Object, default: null },
  readOnly: { type: Boolean, default: false },
  qaLocked: { type: Boolean, default: false },
  sessionHistory: { type: Array, default: () => [] },
  historyBusy: { type: Boolean, default: false },
  currentSessionId: { type: Number, default: 0 },
  sessionHistoryLoading: { type: Boolean, default: false }
})

const emit = defineEmits([
  'update:modelValue',
  'new-session',
  'select-session',
  'archive-session',
  'send',
  'stop',
  'upload-image',
  'capture-image',
  'clear-image',
  'clear-data',
  'data-deleted'
])

const octopAvailable = ref(false)
const octopUnavailableReason = ref('')
const preferredProvider = useAssistantChoice()
const showingDataCheck = ref(false)
watch(() => props.sessionId, () => { showingDataCheck.value = false })
const provider = computed({
  get: () => !octopAvailable.value || showingDataCheck.value ? 'dify' : preferredProvider.value,
  set(value) {
    showingDataCheck.value = false
    preferredProvider.value = value
  }
})
const octopSending = ref(false)
const expertPanel = ref(null)
const expertHistory = ref({ items: [], currentId: '', loading: true, busy: true })
const usingOctop = computed(() => props.sessionId > 0 && octopAvailable.value && provider.value === 'octop')
const { archive, browse, select: selectArchive, close: closeArchive } = useLabArchive(props)

function selectConversation(item) {
  if (usingOctop.value) return expertPanel.value?.restoreConversation(item.id)
  if (archive.open) return selectArchive(item)
  emit('select-session', item)
}

function newConversation() {
  if (usingOctop.value) return expertPanel.value?.startConversation()
  closeArchive()
  emit('new-session')
}

defineExpose({
  expertCaptureTarget() {
    if (!usingOctop.value) return null
    const id = expertHistory.value.currentId
    const { sessionId, stepId } = props
    return file => usingOctop.value && !props.contextPending && props.sessionId === sessionId && props.stepId === stepId &&
      id === expertHistory.value.currentId && expertPanel.value?.addFiles([file])
  },
  showDataCheck() {
    if (octopSending.value) return false
    closeArchive()
    showingDataCheck.value = octopAvailable.value && preferredProvider.value === 'octop'
    return true
  }
})
onMounted(async () => {
  try {
    const { data } = await http.get('/api/ai/octop-preview')
    octopAvailable.value = data?.enabled === true && data.labEnabled !== false
    octopUnavailableReason.value = data?.message || ''
  } catch {
    // The Octop preview endpoint is optional.
  }
})

const tabs = [
  { key: 'guide', label: '物小智' },
  { key: 'data', label: '我的数据' },
  { key: 'record', label: '问答记录' }
]
</script>

<style scoped>
.workbench { @apply bg-white; }
.wb-toolbar { @apply flex items-center gap-2 px-3 border-b border-line-soft bg-white min-w-0; }
.wb-tabs {
  @apply flex flex-1 min-w-0 items-center gap-1 pt-1 overflow-x-auto;
}
.wb-assistant { @apply px-4 py-2 border-b border-line-soft bg-white; }
.wb-tab {
  @apply relative shrink-0 whitespace-nowrap px-3.5 py-2.5 text-[13px] font-semibold text-ink-muted
    hover:text-ink-strong transition-colors;
}
.wb-tab--active { @apply text-brand-700; }
.wb-tab--active::after {
  content: '';
  @apply absolute left-3 right-3 bottom-0 h-0.5 bg-brand-600 rounded-full;
}
.wb-body { @apply flex flex-col; }
@media (max-width: 480px) {
  .wb-toolbar { @apply px-2 gap-1; }
  .wb-tab { @apply px-2; }
}
</style>
