<template>
  <section
    class="right-panel-shell relative flex-1 h-full grid overflow-hidden min-h-0 min-w-0"
    :class="{ 'right-panel-history-collapsed': historyCollapsed }"
    :style="{ '--history-panel-width': `${historyWidth}px` }"
  >
    <aside
      class="history-panel order-2 min-w-0 min-h-0 h-full flex-col gap-3 overflow-hidden border-l border-line-soft bg-white"
      :class="{ '!flex-none !w-0 !overflow-hidden !border-l-0': historyCollapsed }"
      v-show="!historyCollapsed"
    >
      <button
        type="button"
        class="mx-3 mt-3 h-10 rounded-lg text-sm font-bold flex items-center justify-center gap-2"
        :style="archiveBrowseEnabled ? { marginRight: '32px' } : undefined"
        :class="qaLocked
          ? 'bg-surface-muted text-ink-faint cursor-not-allowed'
          : 'brand-gradient text-white shadow-brand btn-active-scale'"
        :disabled="qaLocked || historyBusy"
        :title="qaLocked ? '实验已结束，仅可查看历史对话' : '开始新的问答会话'"
        @click="qaLocked ? null : $emit('new-session')"
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14m-7-7h14" />
        </svg>
        新建对话
      </button>

      <div class="min-h-0 flex-1 flex flex-col overflow-hidden border-t border-line-soft bg-white">
        <div v-if="archiveBrowseEnabled" role="group" aria-label="对话列表" class="history-switch">
          <button
            v-for="tab in historyTabs" :key="tab.label" type="button"
            :aria-pressed="browsingArchive === tab.archived" :disabled="historyLocked"
            @click="switchHistory(tab.archived)"
          >{{ tab.label }}</button>
        </div>
        <div v-else class="shrink-0 px-3 py-2 border-b border-line-soft flex items-center justify-between bg-white">
          <span class="text-[11px] font-bold text-ink-faint">最近对话</span>
          <span v-if="sessionHistoryLoading" class="text-[10px] text-ink-faint">加载中</span>
        </div>

        <div class="relative min-h-0 flex-1">
          <div class="absolute inset-0 overflow-y-auto custom-scroll px-2 pt-2 pb-6">
            <div v-if="archiveBrowseEnabled && sessionHistoryLoading" role="status" class="px-2 py-4 text-xs text-ink-muted">
              加载中…
            </div>
            <div v-else-if="!sessionHistoryLoading && !sessionHistory.length" class="px-2 py-4 text-[11px] text-ink-faint leading-relaxed">
              {{ browsingArchive ? '暂无已归档对话' : '暂无历史会话' }}
            </div>
            <div
              v-for="item in sessionHistory"
              :key="item.id"
              class="history-item group flex items-center gap-0.5 mb-1.5 rounded-lg border"
              :class="item === selectedItem ? 'bg-brand-50 border-brand-200' : 'bg-transparent border-transparent hover:bg-surface-soft'"
            >
              <button
                type="button"
                class="min-w-0 flex-1 text-left rounded-lg pl-2.5 pr-1 py-2.5 transition-all btn-active-scale"
                :class="item === selectedItem ? 'text-brand-900' : 'text-ink-muted group-hover:text-ink-base'"
                :title="sessionTitle(item)"
                :disabled="historyLocked"
                @click="$emit('select-session', item)"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <svg v-if="!archiveBrowseEnabled" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M7 8h10M7 12h6m-8 8l3-3h9a3 3 0 003-3V7a3 3 0 00-3-3H7a3 3 0 00-3 3v7a3 3 0 003 3" />
                  </svg>
                  <span class="text-xs font-semibold" :class="archiveBrowseEnabled ? 'line-clamp-2 break-all' : 'truncate'">{{ sessionTitle(item) }}</span>
                </div>
              </button>
              <button
                v-if="historyArchiveEnabled"
                type="button"
                class="archive-btn shrink-0 mr-1 px-1.5 py-2 rounded-md text-[11px] font-semibold leading-none text-ink-muted hover:text-brand-600 hover:bg-brand-50"
                :title="archiveHint"
                :aria-label="archiveAction + '「' + sessionTitle(item) + '」'"
                :disabled="historyLocked"
                @click.stop="changeArchive(item)"
              >
                {{ archiveAction }}
              </button>
            </div>
          </div>
          <div class="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-white to-transparent" />
        </div>
      </div>
    </aside>

    <!-- 历史面板收起时的展开按钮 -->
    <button
      v-if="!historyCollapsed"
      type="button"
      class="history-collapse-btn absolute right-1 z-30 w-5 h-8 rounded-lg border border-line-soft bg-white text-ink-muted hover:text-brand-600 hover:border-brand-300 transition-colors items-center justify-center shadow-card"
      :class="archiveBrowseEnabled ? 'top-4' : 'top-1/2 -translate-y-1/2'"
      title="收起历史对话"
      @click="historyCollapsed = true"
    >
      <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
    </button>

    <!-- 历史面板收起后的展开按钮 -->
    <button
      v-if="historyCollapsed"
      type="button"
      class="history-expand-btn absolute right-0 top-0 bottom-0 z-30 w-6 border-l border-line-soft bg-white text-ink-muted hover:text-brand-600 hover:border-brand-300 transition-colors items-center justify-center"
      title="展开历史对话"
      @click="historyCollapsed = false"
    >
      <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg>
    </button>

    <div
      v-show="!historyCollapsed"
      class="history-resizer"
      title="拖拽调整会话记录宽度"
      @pointerdown="startResize"
    />

    <div class="order-1 min-w-0 min-h-0 h-full flex flex-col overflow-hidden">
      <div class="mobile-history shrink-0 gap-2 px-3 py-2 border-b border-line-soft">
        <button type="button" class="text-xs font-semibold shrink-0" :disabled="qaLocked || historyBusy" @click="$emit('new-session')">新建对话</button>
        <select
          v-if="archiveBrowseEnabled" aria-label="对话列表"
          class="shrink-0 text-xs border border-line-soft rounded px-1 py-1.5"
          :value="browsingArchive ? 'archived' : 'recent'" :disabled="historyLocked"
          @change="switchHistory($event.target.value === 'archived')"
        >
          <option value="recent">最近对话</option>
          <option value="archived">已归档</option>
        </select>
        <select
          :key="browsingArchive ? 'archived' : 'recent'"
          :aria-label="browsingArchive ? '已归档对话' : '最近对话'"
          class="min-w-0 flex-1 text-xs border border-line-soft rounded px-2 py-1.5"
          :value="selectedItem?.id ?? ''" :disabled="historyLocked || !sessionHistory.length"
          @change="selectHistory($event.target.value)"
        >
          <option v-if="!selectedItem" value="" disabled>{{ mobilePlaceholder }}</option>
          <option v-for="item in sessionHistory" :key="item.id" :value="item.id">{{ sessionTitle(item) }}</option>
        </select>
        <button
          v-if="archiveBrowseEnabled && historyArchiveEnabled" type="button"
          class="shrink-0 py-1.5 text-xs font-semibold text-brand-700 disabled:text-ink-faint"
          :disabled="historyLocked || !selectedItem" :title="archiveHint"
          @click="changeArchive(selectedItem)"
        >{{ archiveAction }}</button>
      </div>
      <header v-if="showHeader" class="shrink-0 flex items-center gap-2.5 px-5 pt-3 pb-2">
        <div class="w-8 h-8 rounded-xl brand-gradient flex items-center justify-center text-white text-[13px] font-bold shadow-brand">智</div>
        <div class="flex flex-col leading-tight min-w-0">
          <span class="text-[13px] font-bold text-ink-strong">实验助教</span>
          <span v-if="!showAssistantWelcome" class="text-[10px] text-ink-faint truncate" :title="subtitle">{{ subtitle }}</span>
        </div>
      </header>
      <div v-if="showHeader" class="workzone-divider" />

      <div v-show="!alternativeActive" class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <AssistantWelcome v-if="showAssistantWelcome" lab :experiment-code="experimentCode"
        @choose="assistantComposer?.insertQuestion($event)" />
      <p v-else-if="!chatMessages.length && !loadingAssist && !submittingData" class="m-auto text-sm text-ink-muted">
        {{ archivePlaceholder || '暂无对话记录' }}
      </p>
      <ChatBox
        v-else
        :key="assistantSessionId"
        :messages="chatMessages"
        :enable-feedback="!viewingArchive"
        :loading="loadingAssist || submittingData"
        :welcome-subtitle="subtitle"
        :student-name="studentName"
      />
      <Composer
        v-show="!viewingArchive"
        ref="assistantComposer"
        :loading-assist="loadingAssist"
        :submitting-data="submittingData"
        :uploading-image="uploadingImage"
        :image-preview="imagePreview"
        :image-ready="imageReady"
        :data-attachment="dataAttachment"
        :read-only="readOnly"
        @send="onComposerSend"
        @stop="$emit('stop')"
        @upload-image="(file) => $emit('upload-image', file)"
        @capture-image="(file) => $emit('capture-image', file)"
        @clear-image="$emit('clear-image')"
        @clear-data="$emit('clear-data')"
      />
      </div>
      <div v-show="alternativeActive" class="flex-1 min-h-0 flex flex-col overflow-hidden">
        <slot name="alternative" />
      </div>
      <AiContentNotice />
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import ChatBox from '../chat/ChatBox.vue'
import Composer from '../chat/Composer.vue'
import AssistantWelcome from '../chat/AssistantWelcome.vue'
import AiContentNotice from '../ai/AiContentNotice.vue'

const HISTORY_WIDTH_KEY = 'wxz_history_panel_width'
const MIN_HISTORY_WIDTH = 150
const MAX_HISTORY_WIDTH = 320
const DEFAULT_HISTORY_WIDTH = 180

const savedHistoryWidth = Number(localStorage.getItem(HISTORY_WIDTH_KEY))
const historyWidth = ref(
  Number.isFinite(savedHistoryWidth)
    ? Math.min(MAX_HISTORY_WIDTH, Math.max(MIN_HISTORY_WIDTH, savedHistoryWidth))
    : DEFAULT_HISTORY_WIDTH
)

const historyCollapsed = ref(false)
const assistantComposer = ref(null)

const props = defineProps({
  messages: { type: Array, default: () => [] },
  loadingAssist: { type: Boolean, default: false },
  submittingData: { type: Boolean, default: false },
  uploadingImage: { type: Boolean, default: false },
  imagePreview: { type: String, default: '' },
  imageReady: { type: Boolean, default: false },
  dataAttachment: { type: Object, default: null },
  experimentCode: String,
  experimentName: { type: String, default: '' },
  stepTitle: { type: String, default: '' },
  studentName: { type: String, default: '' },
  readOnly: { type: Boolean, default: false },
  qaLocked: { type: Boolean, default: false },
  sessionHistory: { type: Array, default: () => [] },
  currentSessionId: { type: [Number, String], default: 0 },
  assistantSessionId: [Number, String],
  historyBusy: { type: Boolean, default: false },
  historyArchiveEnabled: { type: Boolean, default: true },
  archiveBrowseEnabled: { type: Boolean, default: false },
  showArchived: { type: Boolean, default: false },
  alternativeActive: { type: Boolean, default: false },
  sessionHistoryLoading: { type: Boolean, default: false },
  showHeader: { type: Boolean, default: true }
})

const emit = defineEmits(['send', 'stop', 'upload-image', 'capture-image', 'clear-image', 'clear-data', 'new-session',
  'select-session', 'archive-session', 'toggle-archived', 'restore-archived'])

const historyTabs = [{ archived: false, label: '最近对话' }, { archived: true, label: '已归档' }]
const browsingArchive = computed(() => props.archiveBrowseEnabled && props.showArchived)
const viewingArchive = computed(() => browsingArchive.value && props.readOnly)
const archivePlaceholder = computed(() => {
  if (!viewingArchive.value) return ''
  if (props.sessionHistoryLoading) return '加载中…'
  if (!props.sessionHistory.length) return '暂无已归档对话'
  return selectedItem.value ? '这次实验会话没有问答消息' : '请选择已归档对话'
})
// The lab store prepends an HTML welcome message even to restored conversations.
const chatMessages = computed(() => props.messages.filter(message => !message.localWelcome))
const showAssistantWelcome = computed(() => !props.readOnly && !props.qaLocked && !props.loadingAssist &&
  !props.submittingData && !chatMessages.value.some(message => message.role === 'user' || message.streaming))
const historyLocked = computed(() => props.historyBusy || props.sessionHistoryLoading)
const selectedItem = computed(() => props.sessionHistory.find(item => String(item.id) === String(props.currentSessionId)))
const archiveAction = computed(() => browsingArchive.value ? '恢复' : '归档')
const archiveHint = computed(() => browsingArchive.value ? '恢复到最近对话' : '归档后从最近对话隐藏，对话仍会保留')
const mobilePlaceholder = computed(() => {
  if (props.sessionHistoryLoading) return '加载中…'
  if (browsingArchive.value) return props.sessionHistory.length ? '选择已归档对话' : '暂无已归档对话'
  if (props.archiveBrowseEnabled) return props.sessionHistory.length ? '选择最近对话' : '暂无最近对话'
  return '当前新对话'
})

function switchHistory(archived) {
  if (!historyLocked.value && archived !== browsingArchive.value) emit('toggle-archived', archived)
}

function selectHistory(id) {
  const item = props.sessionHistory.find(entry => String(entry.id) === id)
  if (!historyLocked.value && item) emit('select-session', item)
}

function changeArchive(item) {
  if (!item || historyLocked.value || !props.historyArchiveEnabled) return
  if (browsingArchive.value) emit('restore-archived', item)
  else emit('archive-session', item)
}

const subtitle = computed(() => {
  const exp = props.experimentName
  const step = props.stepTitle
  if (exp && step) return `正在协助：${exp} · ${step}`
  if (exp) return `正在协助：${exp}`
  if (step) return `当前步骤：${step}`
  return '可以根据当前实验步骤为你纠错、答疑、复盘'
})

async function onComposerSend(text) {
  return emit('send', text)
}

function startResize(event) {
  event.preventDefault()
  const startX = event.clientX
  const startWidth = historyWidth.value

  const onMove = (moveEvent) => {
    const nextWidth = startWidth - (moveEvent.clientX - startX)
    historyWidth.value = Math.min(MAX_HISTORY_WIDTH, Math.max(MIN_HISTORY_WIDTH, nextWidth))
  }

  const onUp = () => {
    localStorage.setItem(HISTORY_WIDTH_KEY, String(historyWidth.value))
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }

  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp, { once: true })
  window.addEventListener('pointercancel', onUp, { once: true })
}

function sessionTitle(item) {
  if (!item) return '实验会话'
  if (item.historyTitle) return item.historyTitle
  if (item.title) return item.title
  return item.status === 'FINISHED' ? `已完成会话 #${item.id}` : `实验会话 #${item.id}`
}

onBeforeUnmount(() => {
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
})
</script>

<style scoped>
.right-panel-shell {
  grid-template-columns: minmax(0, 1fr);
}
.mobile-history { display: flex; align-items: center; }
.history-switch { @apply grid shrink-0 grid-cols-2 gap-1 border-b border-line-soft p-1.5; }
.history-switch button { @apply rounded-md py-1.5 text-xs font-semibold text-ink-muted hover:bg-surface-soft; }
.history-switch button[aria-pressed="true"] { @apply bg-brand-50 text-brand-700; }
.history-switch button:disabled, .history-item .archive-btn:disabled { opacity: .5; }

.history-panel,
.history-resizer,
.history-collapse-btn,
.history-expand-btn {
  display: none;
}

@media (min-width: 860px) {
  .mobile-history { display: none; }
  .right-panel-shell {
    grid-template-columns: minmax(0, 1fr) var(--history-panel-width);
  }

  .right-panel-history-collapsed {
    grid-template-columns: minmax(0, 1fr) 24px !important;
  }

  .history-panel {
    display: flex;
  }

  .history-resizer,
  .history-collapse-btn,
  .history-expand-btn {
    display: flex;
  }
}

.history-resizer {
  position: absolute;
  top: 0;
  bottom: 0;
  right: var(--history-panel-width);
  z-index: 30;
  width: 10px;
  transform: translateX(50%);
  cursor: col-resize;
  background: transparent;
}

.history-resizer:hover {
  background:
    linear-gradient(
      to right,
      transparent 0,
      transparent 4px,
      rgba(79, 70, 229, 0.55) 4px,
      rgba(79, 70, 229, 0.55) 6px,
      transparent 6px
    );
}

.archive-btn {
  opacity: 0.7;
}

.history-item:hover .archive-btn,
.archive-btn:focus-visible {
  opacity: 1;
}
</style>
