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

    <nav class="lab-panes" aria-label="实验台视图">
      <button type="button" :aria-pressed="!showWorkbench" @click="showWorkbench = false">实验步骤</button>
      <button type="button" :aria-pressed="showWorkbench" @click="showWorkbench = true">问答与数据</button>
    </nav>
    <div class="lab-main flex-1 flex flex-row overflow-hidden min-h-0">
      <div
        ref="workspaceFrame"
        class="flex-1 workspace-frame workspace-frame-resizable min-h-0 h-full overflow-hidden"
        :class="{ 'workspace-frame-collapsed-left': stepPanelCollapsed, 'show-workbench': showWorkbench }"
        :style="workspaceColumns"
      >
      <!-- 左：连续工作区 -->
      <aside class="lab-steps min-w-0 min-h-0 h-full flex flex-col overflow-hidden">
        <!-- 收起状态：窄条 -->
        <div v-if="stepPanelCollapsed" class="step-collapsed-bar flex flex-col items-center gap-3 py-4 px-2 h-full">
          <button
            type="button"
            class="w-9 h-9 rounded-lg border border-line-soft bg-white text-ink-muted hover:text-brand-600 hover:border-brand-300 transition-colors flex items-center justify-center shrink-0"
            title="展开步骤引导"
            @click="stepPanelCollapsed = false"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
          </button>
          <span class="text-xs font-bold text-ink-faint writing-vertical" :style="{ writingMode: 'vertical-rl' }">
            步骤 {{ lab.activeStep }}
          </span>
          <span class="text-xs text-ink-faint writing-vertical flex-1 truncate" :style="{ writingMode: 'vertical-rl' }" :title="lab.stepConfig?.title || ''">
            {{ lab.stepConfig?.title || '—' }}
          </span>
        </div>
        <!-- 展开状态 -->
        <div ref="stepScroll" class="left-workzone-scroll custom-scroll">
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
          <StepWorkPanel :step="lab.stepConfig" />
          <DeviceReadBar
            v-if="lab.canCaptureCcdImage"
            :busy="lab.deviceReadBusy || lab.ccdCaptureBusy"
            :disabled="labQaLocked"
            :data-ready="lab.composerImageReady"
            @ccd-capture="onCaptureCcdImage"
          />
          <DataCollectionSection
            v-if="lab.hasDataPanel"
            :open="lab.dataPanelOpen"
            :mode="lab.useDeviceData ? 'device' : 'manual'"
            :submission-count="lab.currentStepDataRows.length"
            @toggle="lab.toggleDataPanel()"
          >
            <DataCollectionPanel
              :fields="lab.currentDataFields"
              :values="dataFormValues"
              :submit-mode="lab.lastDataSubmitMode"
              :submitting="lab.submittingData"
              :validation-errors="lab.dataSubmitErrors"
              :read-only="labQaLocked"
              @update:values="dataFormValues = $event"
              @submit-check="onCheckStepData"
              @save-official="onSaveOfficialData"
            />
          </DataCollectionSection>
          <StepAssessmentPanel
            :session-id="lab.session?.id" :step-id="lab.activeStep"
            :instructions="lab.stepConfig?.tut?.steps || []"
            :has-unsaved-data="lab.hasDataPanel && Object.keys(dataFormValues).length > 0"
            :reading-count="lab.hasDataPanel ? lab.currentStepDataRows.length : null"
            @state="onProcessState" @select-step="onSelectStep"
          />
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
      <section class="lab-workbench flex-1 min-w-0 min-h-0 h-full flex flex-col overflow-hidden">
        <LabWorkbench
          v-model="workbenchTab"
          :data-count="sessionDataCount"
          :session-data-revision="lab.sessionDataRevision"
          :session-id="lab.session?.id || 0"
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
          :suggestions="quickSuggestions"
          :read-only="labQaLocked"
          :qa-locked="labQaLocked"
          :session-history="lab.sessionHistory"
          :current-session-id="lab.session?.id || 0"
          :session-history-loading="lab.sessionHistoryLoading"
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
const stepPanelCollapsed = ref(false)
const stepScroll = ref(null)
const showWorkbench = ref(false)
watch(() => lab.activeStep, () => {
  if (stepScroll.value) stepScroll.value.scrollTop = 0
})
const fileCount = ref(0)
const readingDrafts = ref(new Map())
const draftKey = computed(() => [currentExperimentCode.value, lab.session?.id, lab.activeStep].join(':'))
const dataFormValues = computed({
  get: () => readingDrafts.value.get(draftKey.value) || {},
  set: values => readingDrafts.value.set(draftKey.value, values)
})
let viewActive = true

watch(draftKey, () => { lab.dataSubmitErrors = [] })

watch(
  () => [route.query.tab, route.query.agent],
  ([tab, agent]) => {
    const allowed = ['guide', 'record', 'data']
    if (typeof tab === 'string' && allowed.includes(tab)) {
      workbenchTab.value = tab
      showWorkbench.value = true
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

const quickSuggestions = computed(() => {
  const stepTitle = lab.stepConfig?.title
  const step = stepTitle ? `「${stepTitle}」` : '这一步'
  return [
    `${step}我现在该确认什么？`,
    '帮我判断装置和连线是否正确',
    lab.canReadDeviceData ? '这组读数是否可以提交？' : `${step}完成后数据该怎么记？`
  ]
})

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
    lab.stopDifyStatusTimer()
    return
  }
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
    const captured = await lab.captureCcdImageIntoComposer()
    if (!captured?.url) return
    await lab.archiveSessionFile({
      url: captured.url,
      category: 'photo',
      fileName: captured.fileName || `ccd-newton-rings-${Date.now()}.jpg`,
      note: `步骤「${lab.stepConfig?.title || ''}」CCD 成像`
    })
    workbenchTab.value = 'guide'
    showWorkbench.value = true
  } catch (e) {
    await showAppAlert('数据采集失败', e.response?.data?.message || e.message || '电子显微镜未连接或无法成像，请检查 USB 后重试')
  }
}

async function onCheckStepData(values) {
  if (labQaLocked.value) {
    await showAppAlert('实验已结束', '结束实验后不能再检查数据，仅可查看历史记录。')
    return
  }
  workbenchTab.value = 'guide'
  showWorkbench.value = true
  await lab.submitStepData(values, { officialData: false, runCorrection: true, fromDevice: false })
}

async function onSaveOfficialData(values) {
  if (labQaLocked.value) {
    await showAppAlert('实验已结束', '结束实验后不能再保存数据，仅可查看历史记录。')
    return
  }
  const key = draftKey.value
  const ok = await lab.submitStepData(values, { officialData: true, runCorrection: false, fromDevice: false })
  if (ok) readingDrafts.value.delete(key)
}

async function onSelectSession(item) {
  await lab.resumeSession(item)
  if (item.status === 'ACTIVE' && !lab.labQaLocked) {
    lab.startEnvTimer()
  } else {
    lab.stopEnvTimer()
  }
}

async function onArchiveSession(item) {
  if (!item?.id) return
  const isCurrent = item.id === lab.session?.id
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

.lab-panes { display: none; }
.workspace-frame { border: 0; border-top: 1px solid #e4e9f1; border-radius: 0; box-shadow: none; }
@media (min-width: 821px) {
  .workspace-frame-resizable { grid-template-columns: min(var(--workspace-left-width, 400px), 58%) 10px minmax(0, 1fr); }
  .workspace-frame-collapsed-left .left-workzone-scroll { display: none; }
}
@media (max-width: 820px) {
  .lab-page { min-height: 0; }
  .lab-panes { display: flex; padding-inline: 12px; background: white; border-top: 1px solid #e4e9f1; }
  .lab-panes button { flex: 1; min-height: 36px; font-size: 14px; color: #53647b; border-bottom: 2px solid transparent; }
  .lab-panes button[aria-pressed="true"] { @apply text-brand-700 border-brand-600 font-semibold; }
  .workspace-frame { display: flex; }
  .lab-steps, .lab-workbench { width: 100%; }
  .step-collapsed-bar, .workspace-frame.show-workbench .lab-steps, .workspace-frame:not(.show-workbench) .lab-workbench { display: none; }
}
</style>
