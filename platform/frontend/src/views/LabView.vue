<template>
  <div class="page-root flex flex-col flex-1 min-h-0 w-full overflow-hidden">
    <div v-if="booting" class="flex flex-col flex-1 items-center justify-center text-ink-muted text-sm gap-4">
      <div class="w-12 h-12 rounded-2xl brand-gradient flex items-center justify-center text-white font-bold shadow-brand chat-loading-avatar">智</div>
      <p>正在进入实验室<span class="chat-loading-dots ml-1"><span /><span /><span /></span></p>
    </div>

    <div v-else-if="bootError" class="flex flex-col flex-1 items-center justify-center px-6 text-center gap-4">
      <div class="w-14 h-14 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-500 text-2xl">!</div>
      <p class="text-red-600 text-sm max-w-md leading-relaxed">{{ bootError }}</p>
      <button type="button" class="btn-brand px-7 py-2.5 rounded-xl text-sm font-bold" @click="retryBoot">重新连接</button>
    </div>

    <div v-else class="lab-page flex flex-col flex-1 min-h-0 w-full overflow-hidden">
    <!-- 顶栏 -->
    <LabHeader
      :session-id="lab.finishedSessionId || (lab.session?.status === 'FINISHED' ? lab.session.id : null)"
      :env-level="lab.envLevel"
      :dify-status="lab.difyStatus"
      :dify-status-loading="lab.difyStatusLoading"
      :session-finished="labQaLocked"
      :can-finish="processState != null && processState.completedCount === processState.totalCount"
      :finish-hint="finishHint"
      @quick-stats="showQuickStats = true"
      @report="openReport"
    />

    <!-- 主体：嵌入式工作台 — 贴顶栏底、贴左右边、贴底，仅保留顶部圆角 -->
    <div class="lab-main flex-1 flex flex-row overflow-hidden min-h-0 px-3">
      <div
        ref="workspaceFrame"
        class="flex-1 workspace-frame workspace-frame-resizable min-h-0 h-full overflow-hidden"
        :class="{ 'workspace-frame-collapsed-left': stepPanelCollapsed }"
        :style="workspaceColumns"
      >
      <!-- 左：连续工作区 -->
      <aside class="min-w-0 min-h-0 h-full flex flex-col overflow-hidden" :inert="labContextPending || labSessionMismatch">
        <!-- 收起状态：窄条 -->
        <div v-if="stepPanelCollapsed" class="step-collapsed-bar flex flex-col items-center gap-3 py-4 px-2 h-full">
          <button
            type="button"
            class="w-7 h-7 rounded-lg border border-line-soft bg-white text-ink-muted hover:text-brand-600 hover:border-brand-300 transition-colors flex items-center justify-center shrink-0"
            title="展开步骤引导"
            @click="stepPanelCollapsed = false"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
          </button>
          <span class="text-[10px] font-bold text-ink-faint writing-vertical" :style="{ writingMode: 'vertical-rl' }">
            STEP {{ String(lab.activeStep).padStart(2, '0') }}
          </span>
          <span class="text-[10px] text-ink-faint writing-vertical flex-1 truncate" :style="{ writingMode: 'vertical-rl' }" :title="lab.stepConfig?.title || ''">
            {{ lab.stepConfig?.title || '—' }}
          </span>
        </div>
        <!-- 展开状态 -->
        <div v-else class="left-workzone-scroll custom-scroll">
          <StepPanel
            :menu-labels="lab.experiment?.menuLabels || []"
            :active-step="lab.activeStep"
            :step="lab.stepConfig"
            :collapsed="stepPanelCollapsed"
            :can-advance="canAdvanceStep"
            @select="onSelectStep"
            @tutorial="openTutorial"
            @instrument-guide="showInstrumentGuide = true"
            @collapse="stepPanelCollapsed = true"
          />
          <div class="workzone-divider" />
          <div v-if="currentCollection?.requiresStation" class="flex items-center gap-2 px-5 py-2 text-xs text-ink-muted">
            <span class="flex-1" role="status">{{ currentCollection.autoCaptureReason }}</span>
            <button type="button" class="shrink-0 text-blue-700 hover:underline"
                    :disabled="checkingCollection" @click="refreshCollection()">
              {{ checkingCollection ? '核对中…' : '刷新工位' }}
            </button>
          </div>
          <DeviceReadBar
            v-if="lab.canCaptureCcdImage && currentCollection?.ccdCapture"
            :busy="lab.deviceReadBusy || lab.ccdCaptureBusy"
            :disabled="labQaLocked || labContextPending || labSessionMismatch"
            @ccd-capture="onCaptureCcdImage"
          />
          <p v-if="lab.useDeviceData" class="px-5 py-2 text-xs text-ink-muted">
            本步为仪器模拟演示，模拟值不能保存为实测数据。
          </p>
          <DataCollectionSection
            v-if="lab.hasDataPanel"
            :open="lab.dataPanelOpen"
            @toggle="lab.toggleDataPanel()"
          >
            <DataCollectionPanel
              :fields="lab.currentDataFields"
              :step-title="lab.stepConfig?.title || ''"
              :values="dataFormValues"
              :submission-count="lab.currentStepDataRows.length"
              :last-saved="lab.currentStepHasSubmissions"
              :submitting="lab.submittingData"
              :validation-errors="lab.dataSubmitErrors"
              :read-only="labQaLocked"
              @update:values="dataFormValues = $event"
              @submit-check="onCheckStepData"
              @save-official="onSaveOfficialData"
            />
          </DataCollectionSection>
          <StepAssessmentPanel :session-id="lab.session?.id" :step-id="lab.activeStep" @state="onProcessState" @select-step="onSelectStep" />
          <StepWorkPanel :step="lab.stepConfig" />
        </div>
      </aside>

      <div
        v-show="!stepPanelCollapsed"
        class="workspace-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label="调整左右区域宽度"
        title="拖动调整左右区域宽度"
        @pointerdown="startWorkspaceResize"
      />

      <!-- 右：物小智与本次数据 -->
      <section class="flex-1 min-w-0 min-h-0 h-full flex flex-col overflow-hidden">
        <p v-if="labSessionMismatch" role="status" class="m-auto text-sm text-ink-muted">
          {{ lab.switchingExperiment ? '正在切换实验…' : '当前会话与所选实验不一致，请刷新实验台。' }}
        </p>
        <LabWorkbench
          v-else
          ref="workbench"
          v-model="workbenchTab"
          :data-count="sessionDataCount"
          :session-data-revision="lab.sessionDataRevision"
          :session-id="lab.session?.id || 0"
          :step-id="lab.activeStep"
          :collection="currentCollection"
          :context-pending="labContextPending"
          :experiment-code="lab.experiment?.code || ''"
          :experiment-name="lab.experiment?.name || ''"
          :step-title="lab.stepConfig?.title || ''"
          :student-name="lab.session?.studentName || ''"
          :messages="lab.messages"
          :loading-assist="lab.loadingAssist"
          :submitting-data="lab.submittingData"
          :uploading-image="lab.uploadingImage"
          :image-preview="lab.composerImagePreview"
          :image-ready="lab.composerImageReady"
          :data-attachment="lab.composerDataAttachment"
          :read-only="labQaLocked"
          :qa-locked="labQaLocked"
          :session-history="lab.sessionHistory"
          :current-session-id="lab.session?.id || 0"
          :session-history-loading="lab.sessionHistoryLoading"
          :history-busy="archivingSession"
          @new-session="startNewSession"
          @select-session="onSelectSession"
          @archive-session="onArchiveSession"
          @send="onSendMessage"
          @stop="lab.stopAssist()"
          @upload-image="onComposerUpload"
          @capture-image="onComposerCapture"
          @clear-image="lab.clearComposerImage()"
          @clear-data="lab.clearComposerDataAttachment()"
          @data-deleted="lab.loadSessionData()"
        />
      </section>
      </div>
    </div>

    <TutorialModal
      :visible="showTutorial"
      :experiment-name="lab.experiment?.name"
      :step="lab.stepConfig"
      :step-no="lab.activeStep"
      @close="showTutorial = false"
    />
    <QuickStatsModal
      :visible="showQuickStats"
      :step-title="lab.stepConfig?.title"
      :help-count="lab.session?.helpCount ?? 0"
      :error-point-count="lab.session?.errorPointCount ?? 0"
      :tut-view-count="lab.session?.tutViewCount ?? 0"
      :lab-l3-count="lab.session?.labL3Count ?? 0"
      @close="showQuickStats = false"
    />
    <InstrumentGuideModal
      :visible="showInstrumentGuide"
      :experiment-code="lab.experiment?.code || ''"
      :experiment-name="lab.experiment?.name || ''"
      :step-no="lab.activeStep"
      :step-title="lab.stepConfig?.title || ''"
      :step-desc="lab.stepConfig?.desc || ''"
      :device-type="lab.stepConfig?.deviceType || lab.deviceType || ''"
      :data-fields="lab.currentDataFields"
      @close="showInstrumentGuide = false"
    />
    <TabletCameraCapture
      :visible="tabletCameraOpen"
      @close="tabletCameraOpen = false"
      @captured="onTabletCameraCaptured"
    />
    </div>

    <AppConfirmDialog
      :visible="appDialog.visible"
      :mode="appDialog.mode"
      :title="appDialog.title"
      :message="appDialog.message"
      :detail="appDialog.detail"
      :confirm-text="appDialog.confirmText"
      :cancel-text="appDialog.cancelText"
      @confirm="resolveAppDialog(true)"
      @cancel="resolveAppDialog(false)"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLabStore } from '../stores/lab'
import { useAuthStore } from '../stores/auth'
import LabHeader from '../components/layout/LabHeader.vue'
import LabWorkbench from '../components/layout/LabWorkbench.vue'
import StepPanel from '../components/step/StepPanel.vue'
import StepWorkPanel from '../components/step/StepWorkPanel.vue'
import StepAssessmentPanel from '../components/step/StepAssessmentPanel.vue'
import DeviceReadBar from '../components/data/DeviceReadBar.vue'
import DataCollectionSection from '../components/data/DataCollectionSection.vue'
import DataCollectionPanel from '../components/data/DataCollectionPanel.vue'
import TabletCameraCapture from '../components/camera/TabletCameraCapture.vue'
import TutorialModal from '../components/modals/TutorialModal.vue'
import QuickStatsModal from '../components/modals/QuickStatsModal.vue'
import InstrumentGuideModal from '../components/modals/InstrumentGuideModal.vue'
import AppConfirmDialog from '../components/modals/AppConfirmDialog.vue'
import { rememberVisit } from '../utils/experimentFlow'
import { labEntryBlockedRoute } from '../utils/prepSimulation'
import { studentFileApi, studentExperimentApi } from '../api'
import http from '../api/http'

const processState = ref(null)
const finishHint = computed(() => {
  if (!processState.value) return '正在读取实验步骤状态'
  const pending = processState.value.steps.filter(step => !step.submitted || (step.blocking && !['PASSED', 'COMPLETED'].includes(step.status)))
  return pending.map(step => `步骤 ${step.stepId}：${!step.submitted ? '未提交检查材料' : '等待教师确认关键检查点'}`).join('；') || '可以结束实验'
})
const canAdvanceStep = computed(() => labQaLocked.value || !!processState.value?.steps?.find(s => s.stepId === lab.activeStep + 1)?.accessible)
function onProcessState(state) {
  processState.value = state
  if (!state || labQaLocked.value) return
  const current = state.steps.find(s => s.stepId === lab.activeStep)
  if (current && !current.accessible) {
    const next = state.steps.find(s => s.accessible && (!s.submitted || (s.blocking && s.status !== 'PASSED')))
    if (next) onSelectStep(next.stepId)
  }
}
async function onSelectStep(stepId) {
  try { await lab.selectStep(stepId) }
  catch (e) { await showAppAlert('暂不能切换步骤', e.response?.data?.message || e.message || '步骤切换失败') }
}
const lab = useLabStore()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const queryExperimentCode = computed(() => String(route.query.exp || '').trim())

const currentExperimentCode = computed(() => lab.experiment?.code || queryExperimentCode.value)
const fileCount = ref(0)

watch(currentExperimentCode, (code) => {
  if (code) rememberVisit(code, 'lab')
  refreshFileCount()
}, { immediate: true })

watch(() => lab.session?.id, () => {
  refreshFileCount()
})

watch(
  () => lab.submittingData,
  (busy, wasBusy) => {
    if (wasBusy && !busy && lab.lastDataSubmitMode === 'official' && sessionDataCount.value > 0) {
      workbenchTab.value = 'data'
    }
  }
)

const sessionDataCount = computed(() => lab.sessionDataLogCount)

const showTutorial = ref(false)
const showQuickStats = ref(false)
const showInstrumentGuide = ref(false)
const booting = ref(true)
const bootError = ref('')
const tabletCameraOpen = ref(false)
const appDialog = ref({
  visible: false,
  mode: 'confirm',
  title: '',
  message: '',
  detail: '',
  confirmText: '确定',
  cancelText: '取消',
  resolve: null
})
const workspaceFrame = ref(null)
const WORKSPACE_WIDTH_KEY = 'wxz_workspace_left_width'
const DEFAULT_WORKSPACE_LEFT_WIDTH = 400
const MIN_WORKSPACE_LEFT_WIDTH = 320
const workspaceLeftWidth = ref(readStoredWorkspaceWidth())
const workbenchTab = ref('guide')
const workbench = ref(null)
const stepPanelCollapsed = ref(false)
const dataFormValues = ref({})
let viewActive = true

watch(
  [() => lab.session?.id, () => lab.activeStep],
  () => {
    dataFormValues.value = {}
    lab.dataSubmitErrors = []
  }
)

watch(
  () => [route.query.tab, route.query.agent],
  ([tab, agent]) => {
    const allowed = ['guide', 'record', 'data']
    if (typeof tab === 'string' && allowed.includes(tab)) {
      workbenchTab.value = tab
    }
  },
  { immediate: true }
)

watch(queryExperimentCode, async (code, previous) => {
  if (!code || code === previous || booting.value) return
  if (!lab.experiment?.code || code === lab.experiment.code) return
  try {
    await lab.switchExperiment(code)
  } catch (e) {
    await showAppAlert('切换失败', e.response?.data?.message || e.message || '切换实验失败')
  }
})

const workspaceColumns = computed(() => ({
  '--workspace-left-width': `${workspaceLeftWidth.value}px`
}))

const labQaLocked = computed(() => lab.labQaLocked)
const switchingSession = ref(false)
const labContextPending = computed(() => lab.switchingStep || lab.switchingExperiment || switchingSession.value)
const labSessionMismatch = computed(() => !!lab.session?.id && lab.session.experimentCode !== lab.experiment?.code)

// The experiment catalog only tells us whether this step can use an instrument in principle.
// Always obtain the current teacher binding from this student's active session before offering capture.
const collectionKey = computed(() => !booting.value && !labQaLocked.value && !labContextPending.value
  && !labSessionMismatch.value && lab.session?.status === 'ACTIVE' && lab.canCaptureCcdImage
  ? [lab.session.id, lab.experiment.code, lab.activeStep].join('/') : '')
const sessionCollection = ref(null)
const checkingCollection = ref(false)
const currentCollection = computed(() => {
  const step = lab.stepConfig?.collection
  if (!step) return null
  const live = collectionKey.value ? sessionCollection.value : null
  return {
    ...step,
    ccdCapture: live?.ccdCapture === true,
    requiresStation: live?.requiresStation === true,
    autoCapture: live?.autoCapture === true && live.ccdCapture === true && !!live.stationRevision,
    autoCaptureReason: live?.autoCaptureReason || '',
    stationRevision: live?.stationRevision || ''
  }
})
let collectionRequest = null
let collectionTimer = null

function stopCollectionCheck() {
  clearTimeout(collectionTimer)
  collectionRequest?.abort()
  collectionRequest = null
  checkingCollection.value = false
  sessionCollection.value = null
}

async function refreshCollection() {
  const key = collectionKey.value
  if (!key || !viewActive || document.hidden || checkingCollection.value) return
  clearTimeout(collectionTimer)
  const request = new AbortController()
  collectionRequest = request
  checkingCollection.value = true
  try {
    const { data } = await http.get(`/api/sessions/${lab.session.id}/collection`, {
      params: { stepId: lab.activeStep }, signal: request.signal
    })
    if (collectionRequest === request && collectionKey.value === key) sessionCollection.value = data
  } catch {
    if (collectionRequest === request && collectionKey.value === key) {
      sessionCollection.value = { requiresStation: true, autoCaptureReason: '暂时无法核对仪器，请刷新后重试' }
    }
  } finally {
    if (collectionRequest === request) {
      checkingCollection.value = false
      collectionRequest = null
      if (sessionCollection.value?.requiresStation) collectionTimer = setTimeout(refreshCollection, 30000)
    }
  }
}

watch(collectionKey, () => {
  stopCollectionCheck()
  refreshCollection()
}, { flush: 'sync' })

async function refreshFileCount() {
  const code = lab.experiment?.code || queryExperimentCode.value
  if (!code) {
    fileCount.value = 0
    return
  }
  try {
    const { data } = await studentFileApi.list(code)
    fileCount.value = (data || []).length
  } catch {
    fileCount.value = 0
  }
}

async function bootstrap() {
  booting.value = true
  bootError.value = ''
  try {
    lab.loadDifyStatus()
      .catch(() => null)
      .finally(() => {
        if (viewActive) lab.startDifyStatusTimer()
      })
    if (!lab.session?.id) {
      await lab.loadExperiments()
      if (!lab.experiments.length) {
        bootError.value = '暂无分配的实验，请联系教师为您分配后再进入。'
        return
      }
      const queryExp = queryExperimentCode.value
      const saved = queryExp || localStorage.getItem('wxz_exp')
      const code = lab.experiments.some((e) => e.code === saved)
        ? saved
        : lab.experiments[0].code
      if (!queryExp) {
        router.replace({ name: 'lab', query: { ...route.query, exp: code } })
      }
      const name = auth.displayName || localStorage.getItem('wxz_displayName') || '学生'
      await lab.loadExperiment(code)
      const { data: progress } = await studentExperimentApi.getProgress(code)
      if(progress?.currentTask===false&&!progress.labCompleted){await router.replace({name:'student-tasks'});return}
      const simBlock = labEntryBlockedRoute(progress, code)
      if (simBlock) {
        await router.replace(simBlock)
        return
      }
      await lab.loadLabProgress(code)
      const restart = route.query.restart === '1' && !lab.labCompleted
      const restored = restart ? null : await lab.restoreSessionForExperiment(code)
      if (!restored && !lab.labCompleted) {
        await lab.startSession(code, name, auth.studentClass || '')
      } else if (!restored) {
        await lab.loadSessionHistory(code)
      }
    } else {
      await lab.loadLabProgress(lab.experiment?.code || queryExperimentCode.value)
    }
    if (!lab.labQaLocked) lab.startEnvTimer()
    await refreshFileCount()
  } catch (e) {
    bootError.value = e.response?.data?.message || e.message || '无法连接后端，请先启动 backend（mvn spring-boot:run）'
    lab.stopDifyStatusTimer()
    lab.stopEnvTimer()
  } finally {
    booting.value = false
  }
}

function retryBoot() {
  bootstrap()
}

function openAppDialog(options = {}) {
  return new Promise((resolve) => {
    appDialog.value = {
      visible: true,
      mode: options.mode || 'confirm',
      title: options.title || '确认操作',
      message: options.message || '',
      detail: options.detail || '',
      confirmText: options.confirmText || '确定',
      cancelText: options.cancelText || '取消',
      resolve
    }
  })
}

function resolveAppDialog(result) {
  const done = appDialog.value.resolve
  appDialog.value = {
    visible: false,
    mode: 'confirm',
    title: '',
    message: '',
    detail: '',
    confirmText: '确定',
    cancelText: '取消',
    resolve: null
  }
  if (done) done(result)
}

function showAppAlert(title, message = '') {
  return openAppDialog({
    mode: 'alert',
    title,
    message,
    confirmText: '知道了'
  })
}

function onGlobalAppAlert(event) {
  const detail = event.detail || {}
  showAppAlert(detail.title || '提示', detail.message || '')
}

async function onVisibilityChange() {
  if (document.hidden) {
    stopCollectionCheck()
    lab.stopDifyStatusTimer()
    return
  }
  refreshCollection()
  await lab.loadDifyStatus({ silent: true })
  lab.startDifyStatusTimer()
}

function readStoredWorkspaceWidth() {
  const raw = Number(localStorage.getItem(WORKSPACE_WIDTH_KEY))
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_WORKSPACE_LEFT_WIDTH
}

function clampWorkspaceWidth(width) {
  const frameWidth = workspaceFrame.value?.getBoundingClientRect().width || 0
  const maxWidth = frameWidth ? Math.max(MIN_WORKSPACE_LEFT_WIDTH, Math.floor(frameWidth * 0.58)) : 640
  return Math.min(Math.max(Math.round(width), MIN_WORKSPACE_LEFT_WIDTH), maxWidth)
}

function startWorkspaceResize(event) {
  if (!workspaceFrame.value) return
  event.preventDefault()
  event.currentTarget?.setPointerCapture?.(event.pointerId)
  document.body.classList.add('is-resizing-workspace')

  const frameLeft = workspaceFrame.value.getBoundingClientRect().left

  const onPointerMove = (moveEvent) => {
    workspaceLeftWidth.value = clampWorkspaceWidth(moveEvent.clientX - frameLeft)
  }

  const onPointerUp = () => {
    localStorage.setItem(WORKSPACE_WIDTH_KEY, String(workspaceLeftWidth.value))
    document.body.classList.remove('is-resizing-workspace')
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)
  }

  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp, { once: true })
  window.addEventListener('pointercancel', onPointerUp, { once: true })
}

onMounted(() => {
  viewActive = true
  window.addEventListener('wxz-app-alert', onGlobalAppAlert)
  document.addEventListener('visibilitychange', onVisibilityChange)
  bootstrap()
})

onUnmounted(() => {
  viewActive = false
  stopCollectionCheck()
  lab.stopAssist()
  lab.clearComposerImage()
  window.removeEventListener('wxz-app-alert', onGlobalAppAlert)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  lab.stopDifyStatusTimer()
  lab.stopEnvTimer()
  lab.teardownDevice()
})

async function uploadTo(file) {
  try {
    await lab.uploadImage(file)
  } catch (e) {
    const msg = lab.uploadError || e.response?.data?.message || e.message || '图片上传失败'
    await showAppAlert('上传失败', msg)
  }
}

function onComposerUpload(file) {
  return uploadTo(file)
}

function onComposerCapture() {
  tabletCameraOpen.value = true
}

async function onTabletCameraCaptured(file) {
  tabletCameraOpen.value = false
  return uploadTo(file)
}

async function onSendMessage(text) {
  const ok = await lab.sendMessage(text)
  refreshFileCount()
  return ok
}

async function onCaptureCcdImage() {
  if (labQaLocked.value) {
    await showAppAlert('实验已结束', '结束实验后不能再获取新的 CCD 成像，仅可查看历史记录。')
    return
  }
  try {
    const addToExpert = workbench.value?.expertCaptureTarget()
    const captured = await lab.captureCcdImageIntoComposer({ forExpert: !!addToExpert })
    if (!captured) return
    workbenchTab.value = 'guide'
    if (addToExpert && !addToExpert(captured.file)) {
      await showAppAlert('未添加 CCD 照片', '请确认专家对话已就绪、附件未超出限制，再重新拍摄。')
    }
  } catch (e) {
    await showAppAlert('仪器拍照失败', e.response?.data?.message || e.message || '请检查相机连接，也可手动添加照片。')
  }
}

async function onCheckStepData(values) {
  if (labQaLocked.value) {
    await showAppAlert('实验已结束', '结束实验后不能再检查数据，仅可查看历史记录。')
    return
  }
  if (!workbench.value?.showDataCheck()) {
    await showAppAlert('专家正在回复', '请等待回复完成或停止后，再使用实验助教检查数据。')
    return
  }
  workbenchTab.value = 'guide'
  await lab.submitStepData(values, { officialData: false, runCorrection: true, fromDevice: false })
}

async function onSaveOfficialData(values) {
  if (labQaLocked.value) {
    await showAppAlert('实验已结束', '结束实验后不能再保存数据，仅可查看历史记录。')
    return
  }
  const { activeStep, session } = lab
  const ok = await lab.submitStepData(values, { officialData: true, runCorrection: false, fromDevice: false })
  if (ok && lab.activeStep === activeStep && lab.session?.id === session?.id) {
    dataFormValues.value = {}
  }
}

async function onSelectSession(item) {
  if (!item?.id || labContextPending.value) return
  switchingSession.value = true
  try {
    // The history list may predate the last step change.
    if (!await lab.resumeSession(item.id)) throw new Error('该实验会话已归档，请先恢复。')
    if (lab.session?.status === 'ACTIVE' && !lab.labQaLocked) lab.startEnvTimer()
    else lab.stopEnvTimer()
  } catch (e) {
    await showAppAlert('无法切换实验会话', e.response?.data?.message || e.message || '请稍后重试')
  } finally {
    switchingSession.value = false
  }
}

const archivingSession = ref(false)
async function onArchiveSession(item) {
  if (!item?.id || archivingSession.value) return
  archivingSession.value = true
  try {
    await archiveSession(item)
  } finally {
    archivingSession.value = false
  }
}

async function archiveSession(item) {
  const isCurrent = item.id === lab.session?.id
  if (isCurrent && !lab.labQaLocked) {
    const ok = await openAppDialog({
      title: '归档当前对话并开始新会话？',
      message: '现有对话和读数将保留在原实验会话中。',
      detail: '新会话不会复制这些读数。恢复对话后，可从「最近对话」重新打开原会话。',
      confirmText: '归档并新建',
      cancelText: '继续当前会话'
    })
    if (!ok || item.id !== lab.session?.id) return
  }
  try {
    await lab.archiveSession(item)
  } catch (e) {
    await showAppAlert('归档失败', e.response?.data?.message || e.message || '无法归档这条对话')
    return
  }
  if (isCurrent && !lab.labQaLocked) {
    try {
      const code = lab.experiment?.code || lab.experiments[0]?.code || localStorage.getItem('wxz_exp') || ''
      const name = auth.displayName || localStorage.getItem('wxz_displayName') || lab.session?.studentName || '学生'
      await lab.startSession(code, name, auth.studentClass || '')
      lab.startEnvTimer()
    } catch (e) {
      await showAppAlert('无法开始新会话', e.response?.data?.message || e.message || '对话已归档，请再点一次「新建对话」')
    }
  }
}

async function startNewSession() {
  if (lab.labQaLocked) {
    await showAppAlert('实验已结束', '结束实验后不能再新建问答，仅可查看历史对话。')
    return
  }
  const code = lab.experiment?.code || lab.experiments[0]?.code || localStorage.getItem('wxz_exp') || ''
  const name = auth.displayName || localStorage.getItem('wxz_displayName') || lab.session?.studentName || '学生'
  if (lab.session?.status === 'ACTIVE') {
    const ok = await openAppDialog({
      title: '开始新的实验会话？',
      message: '当前实验会话会保留在历史记录中。',
      detail: '新会话保留步骤进度和过程成绩，右侧问答使用新的上下文。',
      confirmText: '新建会话',
      cancelText: '继续当前会话'
    })
    if (!ok) return
  }
  await lab.startSession(code, name, auth.studentClass || '')
  lab.startEnvTimer()
}

async function openTutorial() {
  await lab.openTutorial()
  showTutorial.value = true
}

async function openReport() {
  const code = lab.experiment?.code || queryExperimentCode.value
  if (!code) return
  try {
    if (lab.session?.status === 'ACTIVE') {
      await lab.finishSession()
      lab.stopEnvTimer()
    }
    router.push({ name: 'after-center', params: { code }, query: { tab: 'report' } })
  } catch (e) {
    await showAppAlert('生成报告失败', e.response?.data?.message || e.message || '无法生成本次实验报告')
  }
}
</script>

<style scoped>
.left-workzone-scroll {
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  touch-action: pan-y;
}

@media (max-width: 980px), (max-height: 760px) {
  .lab-main {
    padding-left: 8px;
    padding-right: 8px;
  }
}

@media (max-width: 820px) {
  .lab-main {
    padding-left: 6px;
    padding-right: 6px;
  }
}
</style>
