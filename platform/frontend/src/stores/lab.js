import { defineStore } from 'pinia'
import { experimentApi, feedbackApi, sessionApi, studentExperimentApi, studentFileApi, systemApi, uploadApi } from '../api'
import { mediaUrl } from '../api/runtime'
import { sniffImageMime, readFileAsDataUrl, imageDataUrlToFile } from '../utils/imageFile'
import { blobToFile, composeMarkedImage } from '../utils/markedImage'
import { buildComposerDataAttachment, buildDataCorrectionPrompt, formatDataValuesSummary } from '../utils/composerData'
import { countSessionDataLogs, normalizeSessionDataByStep } from '../utils/sessionReport'

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function sessionStorageKey(experimentCode) {
  return `wxz_session_${experimentCode || ''}`
}

function readStoredSessionId(experimentCode) {
  const raw = Number(localStorage.getItem(sessionStorageKey(experimentCode)))
  return Number.isFinite(raw) && raw > 0 ? raw : 0
}

function persistStoredSessionId(session) {
  if (!session?.id || !session.experimentCode) return
  localStorage.setItem(sessionStorageKey(session.experimentCode), String(session.id))
}

function clearStoredSessionId(experimentCode) {
  if (!experimentCode) return
  localStorage.removeItem(sessionStorageKey(experimentCode))
}

function effectiveDataFields(experiment, step) {
  const stepFields = Array.isArray(step?.dataFields) ? step.dataFields : []
  const common = Array.isArray(experiment?.commonDataFields) ? experiment.commonDataFields : []
  // 优先使用步骤专属字段；无专属字段时才继承实验级 common（兼容旧配置）
  const source = stepFields.length ? stepFields : common
  const seen = new Set()
  return source.filter((field) => {
    if (!field?.key?.trim() || seen.has(field.key)) return false
    seen.add(field.key)
    return true
  })
}

function briefEnvSummary(text, maxLen = 80) {
  if (!text) return '暂无异常'
  const plain = String(text)
    .replace(/[#*_>`[\]()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!plain) return '暂无异常'
  return plain.length <= maxLen ? plain : `${plain.slice(0, maxLen)}…`
}

const WELCOME_MESSAGE = `<div class="welcome-guide">
  <p class="welcome-guide-hello">你好，我是你的实验台助教。</p>
  <p class="welcome-guide-title">卡住就直接问我，或拍一张现场照片——不用先选工具。</p>
  <div class="welcome-guide-row"><strong>操作</strong><span>描述现象或拍照，我告诉你下一步怎么做。</span></div>
  <div class="welcome-guide-row"><strong>采集</strong><span>在已开放仪器拍照的步骤，点击左侧「数据采集」可拍摄仪器画面。</span></div>
  <div class="welcome-guide-row"><strong>记录</strong><span>在「步骤检查」提交图片、表格和说明后，到「我的数据」按步骤查看。</span></div>
  <p class="welcome-guide-foot">你也可以点上方推荐问题开始。</p>
</div>`

const DIFY_STATUS_UNAVAILABLE_INTERVAL = 2 * 60 * 1000
const DIFY_STATUS_AVAILABLE_INTERVAL = 5 * 60 * 1000
const DIFY_STATUS_CRITICAL_STALE_MS = 60 * 1000
// 快速跨实验导航时，后一次进入必须等前一次的会话恢复或创建结束。
let labEntry = Promise.resolve()

function welcomeChatMessage() {
  return { role: 'ai', text: WELCOME_MESSAGE, localWelcome: true, ts: 0 }
}

function mapChatMessage(message) {
  const imageUrl = message?.imageUrl || ''
  const isAi = message?.role !== 'user'
  return {
    id: message?.id || null,
    role: isAi ? 'ai' : 'user',
    text: message?.text || '',
    image: imageUrl,
    imageFallback: imageUrl,
    annotated: isAi && !!imageUrl,
    stepId: message?.stepId,
    feedbackRating: message?.feedbackRating || '',
    ts: message?.createdAt ? Date.parse(message.createdAt) || Date.now() : Date.now()
  }
}

function emitAppAlert(title, message = '') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('wxz-app-alert', {
    detail: { title, message }
  }))
}

function ellipsis(text, maxLen) {
  const normalized = String(text || '').trim()
  if (normalized.length <= maxLen) return normalized
  return `${normalized.slice(0, maxLen - 1)}…`
}

function compactQuestion(text) {
  let plain = String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_>`[\]()]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!plain) return ''
  if (plain.startsWith('【数据提交】')) return '数据提交纠错'
  if (plain.startsWith('【仪器采集】')) return '仪器采集纠错'
  if (plain === '请分析上传的实验图片。' || plain === '请分析上传的实验图片') return '实验图片分析'
  plain = plain.replace(/^(请问|老师|物小智|我想问一下|想问一下|帮我看看|请帮我|请|帮我)/, '').trim()
  const stops = ['？', '?', '。', '；', ';', '\n']
    .map((char) => plain.indexOf(char))
    .filter((index) => index >= 0)
  if (stops.length) {
    plain = plain.slice(0, Math.min(...stops)).trim()
  }
  return ellipsis(plain, 12)
}

function buildHistoryTitleFromMessages(messages = []) {
  const parts = []
  for (const msg of messages) {
    if (msg?.role !== 'user') continue
    const title = compactQuestion(msg.text)
    if (title && !parts.includes(title)) parts.push(title)
    if (parts.length >= 3) break
  }
  return ellipsis(parts.join('、'), 24)
}

export const useLabStore = defineStore('lab', {
  state: () => ({
    experiments: [],
    experiment: null,
    session: null,
    sessionHistory: [],
    sessionHistoryLoading: false,
    labCompleted: false,
    finishedSessionId: null,
    activeStep: 1,
    switchingStep: false,
    composerImageUrl: '',
    composerImagePreview: '',
    composerImageFile: null,
    composerDataAttachment: null,
    composerDataLoading: false,
    messages: [],
    envCheckEnabled: false,
    envLevel: 'L0',
    envHint: '暂无异常',
    envSuggestion: '',
    envLogs: [],
    envCheckRunning: false,
    benchCamera: null,
    difyStatus: null,
    difyStatusLoading: false,
    difyStatusCheckedAt: 0,
    difyStatusTimer: null,
    _difyStatusPromise: null,
    envTimer: null,
    _envCaptureFn: null,
    _envEnsureCamFn: null,
    tutViewCount: 0,
    uploadingImage: false,
    ccdCaptureBusy: false,
    ccdCaptureRunId: 0,
    lastDataSubmitMode: null,
    loadingAssist: false,
    assistStreamAbort: null,
    uploadSeq: 0,
    uploadError: '',
    sessionDataByStep: {},
    sessionDataRevision: 0,
    submittingData: false,
    dataSubmitErrors: [],
    deviceConnected: false,
    deviceState: 'idle',
    deviceName: '',
    deviceType: '',
    deviceSamplingHz: 0,
    deviceSnapshot: {},
    deviceLive: {},
    deviceCurve: [],
    deviceConnecting: false,
    deviceReading: false,
    deviceStreamAbort: null,
    deviceAcquireProgress: null,
    _deviceAcquireRunId: 0,
    _pendingAcquireSnapshot: null,
    _playbackSamples: [],
    switchingExperiment: false,
    /** 用户手动切换数据采集区折叠态的覆盖值：{ [stepNo]: boolean } */
    dataPanelOverride: {}
  }),
  getters: {
    stepConfig(state) {
      return state.experiment?.steps?.[String(state.activeStep)] || null
    },
    dataCollectionEnabled(state) {
      return !!state.experiment?.dataCollection?.enabled
    },
    useDeviceData(state) {
      const step = state.experiment?.steps?.[String(state.activeStep)]
      return step?.collection?.simulatedDevice ?? (step?.dataSource === 'device')
    },
    /** 当前步骤是否可以采集数据（用于折叠态默认值与开关可见性） */
    hasDataPanel(state) {
      if (!state.experiment?.dataCollection?.enabled) return false
      const step = state.experiment?.steps?.[String(state.activeStep)]
      if (!step || this.useDeviceData) return false
      if (step.collection) return step.collection.manualEntry === true
      // Legacy servers can still display editable forms. Hardware always requires an explicit grant.
      return effectiveDataFields(state.experiment, step).some(field => !field.readOnly && !field.computed?.trim())
    },
    /** 数据采集区是否展开：用户手动覆盖优先，否则按步骤配置自动决定 */
    dataPanelOpen(state) {
      if (!this.hasDataPanel) return false
      const override = state.dataPanelOverride[String(state.activeStep)]
      if (override != null) return override
      return true
    },
    useManualDataCorrection() {
      return this.hasDataPanel && !this.useDeviceData
    },
    deviceBusy(state) {
      return state.deviceConnecting || state.deviceReading
    },
    deviceHasSubmitData(state) {
      const snap = state.deviceSnapshot || {}
      const fields = state.experiment?.steps?.[String(state.activeStep)]?.dataFields || []
      const required = fields.filter((f) => f.required !== false)
      if (!required.length) return Object.keys(snap).length > 0
      return required.every((f) => {
        const v = snap[f.key]
        return v != null && String(v).trim() !== ''
      })
    },
    /** Legacy simulated readings only. The image service never supplies a numeric reading. */
    canReadDeviceData(state) {
      return state.experiment?.dataCollection?.enabled === true && this.useDeviceData
    },
    canCaptureCcdImage(state) {
      return this.stepConfig?.collection?.ccdCapture === true && this.hasDataPanel
        && state.session?.experimentCode === state.experiment?.code
        && state.session?.activeStep === state.activeStep
    },
    composerDataReady(state) {
      return !!state.composerDataAttachment?.values
        && Object.keys(state.composerDataAttachment.values).length > 0
    },
    /** 仪器读数按钮是否处于忙碌态 */
    deviceReadBusy(state) {
      return state.composerDataLoading
        || state.deviceConnecting
        || state.deviceReading
        || state.deviceState === 'acquiring'
    },
    currentDataFields(state) {
      const step = state.experiment?.steps?.[String(state.activeStep)]
      return effectiveDataFields(state.experiment, step)
    },
    currentStepDataRows(state) {
      return state.sessionDataByStep[String(state.activeStep)]?.rows || []
    },
    currentStepHasSubmissions(state) {
      return (state.sessionDataByStep[String(state.activeStep)]?.rows || []).length > 0
    },
    sessionDataLogCount(state) {
      return countSessionDataLogs(state.sessionDataByStep)
    },
    currentStepDataValues() {
      return {}
    },
    currentStepDataSaved() {
      return this.currentStepHasSubmissions
    },
    stepCount(state) {
      return state.experiment?.menuLabels?.length || 5
    },
    /** 聊天输入区待发送的图片（仅 composer，不含左侧实拍区已展示的图片） */
    readyImageUrl(state) {
      const raw = state.composerImageUrl
      if (!raw || !raw.startsWith('/uploads/')) return ''
      return raw.split('?')[0]
    },
    composerImageReady(state) {
      return !state.uploadingImage && !!(state.composerImageFile || this.readyImageUrl)
    },
    envCheckDifyStatus(state) {
      return state.difyStatus?.workflowStatuses?.['env-check'] || null
    },
    labQaLocked(state) {
      return state.labCompleted || state.session?.status === 'FINISHED'
    },
    /** 图片上传区：始终可用，所有步骤都允许拍照求助 */
    useVisionCorrection() {
      return true
    },
    envCheckAvailable() {
      return this.envCheckDifyStatus?.available === true
    },
    envCaptureFn() {
      return this._envCaptureFn
    },
    envEnsureCamFn() {
      return this._envEnsureCamFn
    }
  },
  actions: {
    async loadExperiments() {
      const { data } = await experimentApi.list()
      const order = ['newton_rings', 'air_wedge_thickness', 'microscope_length_measurement']
      this.experiments = [...(data || [])].sort((a, b) => {
        const ia = order.indexOf(a.code)
        const ib = order.indexOf(b.code)
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
      })
    },
    async loadExperiment(code) {
      const { data } = await experimentApi.get(code)
      this.experiment = data
    },
    async loadSessionHistory(experimentCode = '') {
      const session = this.session?.id
      this.sessionHistoryLoading = true
      try {
        const params = experimentCode ? { experimentCode } : {}
        const { data } = await sessionApi.list(params)
        if (session !== this.session?.id || (experimentCode && this.experiment?.code !== experimentCode)) return []
        this.sessionHistory = data || []
        this.updateCurrentSessionHistoryTitle()
        await this.hydrateMissingHistoryTitles()
        return this.sessionHistory
      } finally {
        if (session === this.session?.id) this.sessionHistoryLoading = false
      }
    },
    async loadLabProgress(experimentCode = '') {
      this.finishedSessionId = null
      const code = (experimentCode || this.experiment?.code || '').trim()
      if (!code) {
        this.labCompleted = this.session?.status === 'FINISHED'
        return this.labCompleted
      }
      try {
        const { data } = await studentExperimentApi.getProgress(code)
        this.labCompleted = !!(data?.labCompleted || data?.finishedSessionId)
        this.finishedSessionId = data?.finishedSessionId || null
      } catch {
        this.labCompleted = this.session?.status === 'FINISHED'
          || this.sessionHistory.some((item) => item?.status === 'FINISHED')
      }
      return this.labCompleted
    },
    async archiveSession(sessionOrId) {
      const sessionId = typeof sessionOrId === 'object' ? sessionOrId?.id : sessionOrId
      if (!sessionId) return false
      await sessionApi.archive(sessionId)
      const wasCurrent = this.session?.id === sessionId
      this.sessionHistory = this.sessionHistory.filter((item) => item.id !== sessionId)
      if (wasCurrent && this.session) {
        this.session = { ...this.session, historyArchived: true }
        clearStoredSessionId(this.session.experimentCode || this.experiment?.code || '')
      }
      return { wasCurrent }
    },
    async restoreToHistory(item) {
      const { data } = await sessionApi.restore(item.id)
      if (data?.id !== item.id || data.historyArchived !== false || data.experimentCode !== item.experimentCode) {
        throw new Error('恢复状态未确认')
      }
      if (this.experiment?.code !== data.experimentCode) return
      if (this.session?.id === data.id) {
        this.session.historyArchived = false
        persistStoredSessionId(this.session)
      }
      // Update the list without resuming this session or replacing live readings.
      const restored = { ...data, historyTitle: item.historyTitle }
      this.sessionHistory = [restored, ...this.sessionHistory.filter(entry => entry.id !== data.id)]
        .sort((a, b) => (b.startTime || '').localeCompare(a.startTime || ''))
    },
    async hydrateMissingHistoryTitles() {
      const missing = this.sessionHistory
        .filter((item) => item?.id && !item.historyTitle)
        .slice(0, 20)
      if (!missing.length) return

      const titles = await Promise.all(missing.map(async (item) => {
        if (item.id === this.session?.id) {
          return [item.id, buildHistoryTitleFromMessages(this.messages)]
        }
        try {
          const { data } = await sessionApi.messages(item.id)
          return [item.id, buildHistoryTitleFromMessages((data || []).map(mapChatMessage))]
        } catch {
          return [item.id, '']
        }
      }))

      const titleById = new Map(titles.filter(([, title]) => title))
      if (!titleById.size) return
      this.sessionHistory = this.sessionHistory.map((item) => {
        const title = titleById.get(item.id)
        return title ? { ...item, historyTitle: title } : item
      })
    },
    updateCurrentSessionHistoryTitle() {
      if (!this.session?.id || this.session.historyArchived) return
      const title = buildHistoryTitleFromMessages(this.messages)
      if (!title) return

      const current = { ...this.session, historyTitle: title }
      const index = this.sessionHistory.findIndex((item) => item.id === this.session.id)
      if (index >= 0) {
        this.sessionHistory = this.sessionHistory.map((item, i) =>
          i === index ? { ...item, historyTitle: item.historyTitle || title } : item
        )
        return
      }

      const sameExperiment = !this.experiment?.code || current.experimentCode === this.experiment.code
      if (sameExperiment) {
        this.sessionHistory = [current, ...this.sessionHistory]
      }
    },
    async getLatestActiveSession(experimentCode) {
      try {
        const { data } = await sessionApi.latest(experimentCode)
        return data || null
      } catch (e) {
        if (e.response?.status === 404) return null
        throw e
      }
    },
    async getResumeSession(experimentCode) {
      try {
        const { data } = await sessionApi.resume(experimentCode)
        return data || null
      } catch (e) {
        if (e.response?.status === 404) return null
        throw e
      }
    },
    async restoreSessionForExperiment(experimentCode, { forceNew = false } = {}) {
      const code = (experimentCode || '').trim()
      if (!code || forceNew) return null

      const savedId = readStoredSessionId(code)
      if (savedId) {
        try {
          const ok = await this.resumeSession(savedId)
          if (ok) return this.session
        } catch {
          // 本地记下的会话已不存在或已归档
        }
        clearStoredSessionId(code)
      }

      const resumed = await this.getResumeSession(code)
      if (resumed) {
        await this.resumeSession(resumed)
        return this.session
      }
      return null
    },
    async loadBenchCamera() {
      try {
        const { data } = await systemApi.benchCamera()
        this.benchCamera = data || null
      } catch {
        this.benchCamera = null
      }
    },
    async reportCameraActive(active) {
      if (!this.session?.id) return
      const key = `wxz_monitor_cam_${this.session.id}`
      if (active) {
        localStorage.setItem(key, '1')
      } else {
        localStorage.removeItem(key)
      }
      try {
        await sessionApi.updateCameraStatus(this.session.id, { active: !!active })
      } catch {
        // 上报失败不阻断监控
      }
    },
    shouldRestoreMonitorCamera() {
      if (!this.session?.id) return false
      return localStorage.getItem(`wxz_monitor_cam_${this.session.id}`) === '1'
    },
    async loadDifyStatus({ silent = false } = {}) {
      if (this._difyStatusPromise) return this._difyStatusPromise
      if (!silent) this.difyStatusLoading = true
      this._difyStatusPromise = (async () => {
        try {
          const { data } = await systemApi.difyStatus()
          this.difyStatus = data || null
        } catch {
          this.difyStatus = null
        } finally {
          this.difyStatusCheckedAt = Date.now()
          if (!silent) this.difyStatusLoading = false
          this._difyStatusPromise = null
          this.applyEnvDifyStatus()
        }
        return this.difyStatus
      })()
      return this._difyStatusPromise
    },
    async refreshDifyStatusIfStale(maxAgeMs = DIFY_STATUS_CRITICAL_STALE_MS) {
      if (Date.now() - this.difyStatusCheckedAt <= maxAgeMs) return this.difyStatus
      return this.loadDifyStatus({ silent: true })
    },
    startDifyStatusTimer() {
      this.stopDifyStatusTimer()
      if (typeof document !== 'undefined' && document.hidden) return
      const available = this.difyStatus?.available === true
      const delay = available ? DIFY_STATUS_AVAILABLE_INTERVAL : DIFY_STATUS_UNAVAILABLE_INTERVAL
      this.difyStatusTimer = setTimeout(async () => {
        await this.loadDifyStatus({ silent: true })
        this.startDifyStatusTimer()
      }, delay)
    },
    stopDifyStatusTimer() {
      if (this.difyStatusTimer) {
        clearTimeout(this.difyStatusTimer)
        this.difyStatusTimer = null
      }
    },
    applyEnvDifyStatus() {
      if (this.envCheckAvailable) {
        if (this.envLevel === 'NA') {
          this.envLevel = 'L0'
          this.envHint = '暂无异常'
        }
        return
      }
      this.stopEnvTimer()
      this.envCheckEnabled = false
      this.envLevel = 'NA'
      this.envHint = '智能安全巡检服务不可用'
      this.envSuggestion = ''
    },
    async switchExperiment(code, { progress, isCurrent, restart, studentName, studentClass }) {
      const enter = labEntry.then(async () => {
        if (!isCurrent()) return
        this.switchingExperiment = true
        this.stopEnvTimer()
        try {
          if (!progress || progress.experimentCode !== code) throw new Error('实验进度与所选实验不一致')
          this.resetLabUi()
          this.session = null
          this.sessionHistory = []
          this.activeStep = 1
          this.labCompleted = !!(progress.labCompleted || progress.finishedSessionId)
          this.finishedSessionId = progress.finishedSessionId || null
          await this.loadExperiment(code)
          if (!isCurrent()) return
          localStorage.setItem('wxz_exp', code)
          const restored = await this.restoreSessionForExperiment(code, { forceNew: restart && !this.labCompleted })
          if (restored || !isCurrent()) return
          if (!this.labCompleted) await this.startSession(code, studentName, studentClass)
          else {
            this.messages = [welcomeChatMessage()]
            await this.loadSessionHistory(code)
          }
        } finally {
          this.switchingExperiment = false
        }
      })
      labEntry = enter.catch(() => {})
      return enter
    },
    async startSession(experimentCode, studentName, studentClass = '') {
      if (await this.loadLabProgress(experimentCode)) {
        throw new Error('实验已结束，仅可查看历史对话')
      }
      this.stopEnvTimer()
      const { data } = await sessionApi.start({ experimentCode, studentName, studentClass })
      this.session = data
      this.activeStep = data.activeStep || 1
      this.resetLabUi()
      persistStoredSessionId(this.session)
      this.messages = [welcomeChatMessage()]
      if (this.useDeviceData) {
        await this.prepareDeviceStep()
      }
      this.applyEnvCheckFromSession(this.session)
      this.loadSessionHistory(experimentCode).catch(() => {})
    },
    async resumeSession(sessionOrId) {
      this.stopEnvTimer()
      const session = typeof sessionOrId === 'object'
        ? sessionOrId
        : (await sessionApi.get(sessionOrId)).data
      if (!session?.id) return false

      if (session.experimentCode !== this.experiment?.code || session.historyArchived) return false

      this.resetLabUi()
      this.session = session
      this.activeStep = session.activeStep || 1
      persistStoredSessionId(this.session)
      await this.loadMessages()
      if (this.useDeviceData && session.status === 'ACTIVE') {
        await this.prepareDeviceStep()
      }
      this.loadSessionHistory(session.experimentCode || '').catch(() => {})
      this.applyEnvCheckFromSession(session)
      return true
    },
    async fetchSessionMessages(id) {
      const { data } = await sessionApi.messages(id)
      return (data || []).map(mapChatMessage)
    },
    async loadMessages() {
      const id = this.session?.id
      if (!id) return
      try {
        const messages = await this.fetchSessionMessages(id)
        if (this.session?.id === id) this.messages = [welcomeChatMessage(), ...messages]
      } catch {
        if (this.session?.id === id) this.messages = [welcomeChatMessage()]
      }
    },
    resetLabUi() {
      this.clearComposerImage()
      this.composerDataAttachment = null
      this.composerDataLoading = false
      this.messages = []
      this.envLogs = []
      this.envCheckEnabled = false
      this.envLevel = 'L0'
      this.envHint = '暂无异常'
      this.envSuggestion = ''
      this.tutViewCount = 0
      this.sessionDataByStep = {}
      this.sessionDataRevision = 0
      this.dataSubmitErrors = []
      this.dataPanelOverride = {}
      this.teardownDevice()
      this.applyEnvDifyStatus()
    },
    toggleDataPanel(forceOpen) {
      if (!this.hasDataPanel) return
      const key = String(this.activeStep)
      const next = typeof forceOpen === 'boolean' ? forceOpen : !this.dataPanelOpen
      this.dataPanelOverride = { ...this.dataPanelOverride, [key]: next }
    },
    teardownDevice() {
      this.ccdCaptureRunId++
      this.cancelDeviceAcquirePlayback()
      if (this.session?.id && this.deviceState === 'acquiring') {
        sessionApi.deviceStop(this.session.id, this.activeStep).catch(() => {})
      }
      this.deviceConnected = false
      this.deviceState = 'idle'
      this.deviceName = ''
      this.deviceType = ''
      this.deviceSamplingHz = 0
      this.deviceSnapshot = {}
      this.deviceLive = {}
      this.deviceCurve = []
      this.deviceConnecting = false
      this.deviceReading = false
      this.ccdCaptureBusy = false
      this.deviceAcquireProgress = null
      this._pendingAcquireSnapshot = null
      this._playbackSamples = []
    },
    cancelDeviceAcquirePlayback() {
      this._deviceAcquireRunId += 1
      if (this.deviceStreamAbort) {
        this.deviceStreamAbort.abort()
        this.deviceStreamAbort = null
      }
    },
    summarizePartialSamples(samples) {
      if (!samples?.length) return {}
      let fMax = 0
      let fYield = 0
      let strainYield = 0
      let yieldSet = false
      for (const s of samples) {
        const f = Number(s.forceKn) || 0
        const stress = Number(s.stressMpa) || 0
        if (f > fMax) fMax = f
        if (!yieldSet && stress >= 230 && stress <= 250) {
          fYield = f
          strainYield = Number(s.strainPct) || 0
          yieldSet = true
        }
      }
      if (!yieldSet && samples.length > 20) {
        const p = samples[25]
        fYield = Number(p.forceKn) || 0
        strainYield = Number(p.strainPct) || 0
      }
      return {
        F_max_kN: Math.round(fMax * 1000) / 1000,
        F_yield_kN: Math.round(fYield * 1000) / 1000,
        strain_yield_pct: Math.round(strainYield * 1000) / 1000
      }
    },
    async playAcquireSamples(samples, finalSnapshot, runId) {
      const hz = this.deviceSamplingHz > 0 ? this.deviceSamplingHz : 10
      const intervalMs = Math.max(40, Math.floor(1000 / hz))
      const total = samples.length
      this._playbackSamples = samples

      for (let i = 0; i < total; i++) {
        if (runId !== this._deviceAcquireRunId) return false
        const s = samples[i]
        this.deviceCurve.push({
          strainPct: s.strainPct,
          stressMpa: s.stressMpa
        })
        this.deviceLive = {
          forceKn: s.forceKn,
          strainPct: s.strainPct,
          stressMpa: s.stressMpa,
          displacementMm: s.displacementMm
        }
        this.deviceAcquireProgress = { current: i + 1, total }
        if (i < total - 1) {
          await sleep(intervalMs)
        }
      }
      if (runId !== this._deviceAcquireRunId) return false
      this.deviceSnapshot = { ...finalSnapshot }
      this.deviceState = 'completed'
      this.deviceAcquireProgress = { current: total, total }
      this._pendingAcquireSnapshot = null
      return true
    },
    async loadSessionData() {
      const id = this.session?.id
      if (!id) return
      try {
        const { data } = await sessionApi.getData(id)
        if (this.session?.id !== id) return
        this.sessionDataByStep = normalizeSessionDataByStep(data || {})
        this.sessionDataRevision += 1
      } catch {
        if (this.session?.id === id) this.sessionDataByStep = {}
      }
    },
    async selectStep(stepId) {
      const id = this.session?.id
      if (!id || this.switchingStep || this.switchingExperiment) return
      if (this.labQaLocked) {
        if (this.experiment?.steps?.[String(stepId)]) this.activeStep = stepId
        return
      }
      this.switchingStep = true
      try {
        const { data } = await sessionApi.updateStep(id, stepId)
        if (this.session?.id !== id || this.labQaLocked || this.session.historyArchived) return
        if (data?.id !== id || data.activeStep !== stepId) throw new Error('实验步骤未同步，请刷新实验台后重试')
        this.teardownDevice()
        this.clearComposerDataAttachment()
        this.session = data
        this.activeStep = data.activeStep
        this.dataSubmitErrors = []
      } finally {
        this.switchingStep = false
      }
      if (this.useDeviceData) {
        await this.prepareDeviceStep()
      }
    },
    async prepareDeviceStep() {
      if (!this.session?.id) return
      this.deviceType = this.stepConfig?.deviceType || ''
      await this.connectDevice()
    },
    async connectDevice() {
      if (!this.session?.id) return
      this.deviceConnecting = true
      try {
        const { data } = await sessionApi.deviceConnect(this.session.id, this.activeStep)
        this.applyDeviceStatus(data)
      } catch (e) {
        this.deviceConnected = false
        this.deviceState = 'idle'
        this.dataSubmitErrors = [e.response?.data?.message || e.message || '仪器连接失败']
      } finally {
        this.deviceConnecting = false
      }
    },
    applyDeviceStatus(data) {
      const nextState = data?.state || 'idle'
      if (this.deviceState === 'completed' && nextState === 'acquiring') {
        return
      }
      this.deviceConnected = !!data?.connected
      this.deviceState = nextState
      this.deviceName = data?.deviceName || ''
      this.deviceType = data?.deviceType || this.stepConfig?.deviceType || ''
      this.deviceSamplingHz = data?.samplingHz || 0
      if (data?.snapshot && Object.keys(data.snapshot).length) {
        this.deviceSnapshot = { ...data.snapshot }
      }
    },
    async syncDeviceSnapshot() {
      if (!this.session?.id) return
      try {
        const { data } = await sessionApi.deviceSnapshot(this.session.id, this.activeStep)
        if (data?.values && Object.keys(data.values).length) {
          this.deviceSnapshot = { ...data.values }
        }
        if (data?.curve?.length) {
          this.deviceCurve = data.curve.map((p) => ({
            strainPct: p.strainPct,
            stressMpa: p.stressMpa
          }))
        }
        if (data?.live) {
          this.deviceLive = { ...data.live }
        }
        const serverState = data?.state
        if (this.deviceHasSubmitData) {
          this.deviceState = 'completed'
        } else if (serverState && serverState !== 'acquiring') {
          this.deviceState = serverState
        }
      } catch {
        if (this.deviceCurve.length > 0 && this.deviceLive?.forceKn != null) {
          this.deviceState = 'completed'
        }
      }
    },
    async readDeviceOnce(silent = false) {
      if (!this.session?.id || this.deviceReading) return
      this.cancelDeviceAcquirePlayback()
      const runId = this._deviceAcquireRunId
      this.deviceReading = true
      if (!silent) this.dataSubmitErrors = []
      try {
        if (!this.deviceConnected) {
          await this.connectDevice()
        }
        const { data } = await sessionApi.deviceAcquire(this.session.id, this.activeStep)
        if (runId !== this._deviceAcquireRunId) return
        await this.animateStaticRead(data, runId)
        this.deviceName = this.deviceName || this.stepConfig?.title
      } catch (e) {
        const msg = e.response?.data?.message || e.message || '读取失败'
        if (!silent) this.dataSubmitErrors = [msg]
      } finally {
        this.deviceReading = false
      }
    },
    applyAcquireResult(data) {
      if (data?.values && Object.keys(data.values).length) {
        this.deviceSnapshot = { ...data.values }
      }
      if (data?.curve?.length) {
        this.deviceCurve = data.curve.map((p) => ({
          strainPct: p.strainPct,
          stressMpa: p.stressMpa
        }))
      }
      if (data?.live) {
        this.deviceLive = {
          forceKn: data.live.forceKn,
          strainPct: data.live.strainPct,
          stressMpa: data.live.stressMpa,
          displacementMm: data.live.displacementMm
        }
      } else if (this.deviceCurve.length) {
        const last = this.deviceCurve[this.deviceCurve.length - 1]
        const snap = this.deviceSnapshot || {}
        this.deviceLive = {
          forceKn: snap.F_max_kN,
          strainPct: last.strainPct,
          stressMpa: last.stressMpa,
          displacementMm: null
        }
      }
      this.deviceState = this.deviceHasSubmitData ? 'completed' : data?.state || 'ready'
    },
    async startDeviceAcquisition() {
      if (!this.session?.id || this.deviceState === 'acquiring') return
      this.cancelDeviceAcquirePlayback()
      const runId = this._deviceAcquireRunId
      this.dataSubmitErrors = []
      this.deviceCurve = []
      this.deviceSnapshot = {}
      this.deviceLive = {}
      this.deviceAcquireProgress = { current: 0, total: 0 }
      this.deviceState = 'acquiring'

      try {
        if (!this.deviceConnected) {
          await this.connectDevice()
        }
        if (runId !== this._deviceAcquireRunId) return

        const { data } = await sessionApi.deviceAcquire(this.session.id, this.activeStep)
        if (runId !== this._deviceAcquireRunId) return

        if (this.deviceType === 'universal_tester') {
          const samples = data?.samples?.length
            ? data.samples
            : (data?.curve || []).map((p) => ({
                strainPct: p.strainPct,
                stressMpa: p.stressMpa,
                forceKn: null,
                displacementMm: null
              }))
          const finalSnap = { ...(data?.values || {}) }
          this._pendingAcquireSnapshot = finalSnap
          this.deviceAcquireProgress = { current: 0, total: samples.length }

          if (!samples.length) {
            this.applyAcquireResult(data)
            if (!this.deviceHasSubmitData) {
              this.dataSubmitErrors = ['采集完成但未得到有效特征点，请重试']
              this.deviceState = 'ready'
            }
            return
          }

          const ok = await this.playAcquireSamples(samples, finalSnap, runId)
          if (!ok) return
          if (!this.deviceHasSubmitData) {
            this.dataSubmitErrors = ['采集完成但未得到有效特征点，请重试']
            this.deviceState = 'ready'
          }
          return
        }

        await this.animateStaticRead(data, runId)
      } catch (e) {
        if (runId === this._deviceAcquireRunId) {
          this.dataSubmitErrors = [e.response?.data?.message || e.message || '采集失败']
          this.deviceState = 'ready'
          this.deviceAcquireProgress = null
        }
      }
    },
    async animateStaticRead(data, runId) {
      const values = data?.values || {}
      const keys = Object.keys(values)
      this.deviceState = 'acquiring'
      this.deviceSnapshot = {}
      for (let i = 0; i < keys.length; i++) {
        if (runId !== this._deviceAcquireRunId) return
        const k = keys[i]
        this.deviceSnapshot = { ...this.deviceSnapshot, [k]: values[k] }
        await sleep(380)
      }
      if (runId !== this._deviceAcquireRunId) return
      this.applyAcquireResult(data)
    },
    async stopDeviceAcquisition() {
      const runId = this._deviceAcquireRunId
      this.cancelDeviceAcquirePlayback()

      if (this.deviceType === 'universal_tester' && this._pendingAcquireSnapshot) {
        const played = this.deviceCurve.length
        if (played > 5 && this.deviceAcquireProgress) {
          const partial = this.summarizePartialSamples(this._playbackSamples.slice(0, played))
          this.deviceSnapshot = {
            ...this._pendingAcquireSnapshot,
            ...partial,
            point_count: played
          }
          this.deviceState = 'completed'
        } else {
          this.deviceState = 'ready'
          this.deviceSnapshot = {}
        }
        this._pendingAcquireSnapshot = null
        this.deviceAcquireProgress = null
        return
      }

      if (this.session?.id) {
        await sessionApi.deviceStop(this.session.id, this.activeStep).catch(() => {})
      }
      await this.syncDeviceSnapshot()
      if (this.deviceState === 'acquiring' && !this.deviceHasSubmitData) {
        this.deviceState = 'ready'
      }
    },
    async submitDeviceData() {
      if (!this.deviceHasSubmitData) {
        await this.syncDeviceSnapshot()
      }
      const values = { ...this.deviceSnapshot }
      if (!Object.keys(values).length) {
        this.dataSubmitErrors = ['暂无采集数据，请先完成仪器采集或读取测量值']
        return false
      }
      return this.submitStepData(values, { fromDevice: true, officialData: false, runCorrection: true })
    },
    async submitStepData(values, options = {}) {
      const sessionId = this.session?.id
      if (!sessionId || this.submittingData || this.switchingStep || this.labQaLocked) return false
      const normalized = typeof options === 'boolean'
        ? { fromDevice: options }
        : { ...(options || {}) }
      const fromDevice = normalized.fromDevice === true
      const officialData = normalized.officialData !== false
      if (officialData && this.useDeviceData) {
        this.dataSubmitErrors = ['模拟值不能作为正式实验数据保存']
        return false
      }
      const runCorrection = normalized.runCorrection !== false
      const extraMessage = normalized.extraMessage || ''
      this.submittingData = true
      this.dataSubmitErrors = []

      const stepId = this.activeStep
      const stepTitle = this.stepConfig?.title || ''
      let displayText = ''
      let aiIndex = -1
      this.lastDataSubmitMode = runCorrection && !officialData
        ? 'check'
        : (officialData ? 'official' : 'other')

      if (runCorrection) {
        displayText = buildDataCorrectionPrompt({
          stepTitle,
          fields: this.currentDataFields,
          values: values || {},
          fromDevice,
          officialData,
          extraMessage
        })
        if (this.useDeviceData) displayText = '【模拟演示，非实测】' + displayText
        const userMsg = { role: 'user', text: displayText, ts: Date.now() }
        const aiMsg = { role: 'ai', text: '', streaming: true, ts: Date.now() }
        this.messages = [...this.messages, userMsg, aiMsg]
        aiIndex = this.messages.length - 1
        this.updateCurrentSessionHistoryTitle()
      }

      try {
        const { data } = await sessionApi.submitData(sessionId, {
          stepId,
          values,
          officialData,
          runCorrection,
          displayMessage: runCorrection ? displayText : undefined
        })
        if (this.session?.id !== sessionId) return false
        const feedback = data.assist?.feedback || ''
        if (runCorrection && aiIndex >= 0) {
          this.messages[aiIndex].text = feedback
          this.messages[aiIndex].streaming = false
        } else if (officialData) {
          emitAppAlert('已保存实验数据', feedback || '已保存为正式实验数据，实验报告会引用这条记录。')
        }

        if (data.validation?.errors?.length) {
          this.dataSubmitErrors = data.validation.errors
        }

        if (runCorrection) {
          await this.loadMessages()
        }

        await this.loadSessionData()
        if (this.session?.id !== sessionId) return false
        const refreshed = await sessionApi.get(sessionId)
        if (this.session?.id !== sessionId) return false
        this.session = refreshed.data
        this.loadSessionHistory(this.experiment?.code || '').catch(() => {})
        return true
      } catch (e) {
        if (this.session?.id !== sessionId) return false
        const msg = e.response?.data?.message || e.message || '数据提交失败'
        this.dataSubmitErrors = [msg]
        if (runCorrection && aiIndex >= 0) {
          this.messages[aiIndex].streaming = false
          this.messages[aiIndex].text = `**提交失败**：${msg}`
        } else {
          emitAppAlert('保存失败', msg)
        }
        return false
      } finally {
        this.submittingData = false
      }
    },
    /**
     * 对话附件仅在浏览器暂存，发送问题时才上传保存。
     */
    async uploadImage(file) {
      if (!file || !file.size) {
        throw new Error('请选择有效的图片文件')
      }

      const seq = ++this.uploadSeq
      this.uploadingImage = true
      this.uploadError = ''
      this.clearComposerDataAttachment()
      this.composerImageFile = null
      this.composerImageUrl = ''
      this.composerImagePreview = ''

      try {
        if (file.size > 20 * 1024 * 1024) throw new Error('图片超过 20MB 限制')
        const sniffed = await sniffImageMime(file)
        if (sniffed.includes('heic') || sniffed.includes('heif') || /\.hei[cf]$/i.test(file.name || '')) {
          throw new Error('当前浏览器不支持 HEIC/HEIF 格式，请先将图片转为 JPG 或 PNG')
        }
        const dataUrl = await readFileAsDataUrl(file)
        if (seq !== this.uploadSeq) return
        this.composerImageFile = file
        this.composerImagePreview = dataUrl
      } catch (e) {
        if (seq !== this.uploadSeq) return

        this.composerImageUrl = ''
        this.uploadError = e.message || '图片读取失败'
        throw e
      } finally {
        if (seq === this.uploadSeq) {
          this.uploadingImage = false
        }
      }
    },
    async captureCcdImageIntoComposer({ forExpert = false } = {}) {
      if (!this.session?.id || !this.canCaptureCcdImage || this.session.status !== 'ACTIVE'
          || this.session.historyArchived || this.labQaLocked || this.switchingStep
          || this.switchingExperiment || this.ccdCaptureBusy) return false

      this.ccdCaptureBusy = true
      const captureId = ++this.ccdCaptureRunId
      const sessionId = this.session.id
      const stepId = this.activeStep
      const seq = this.uploadSeq
      const current = () => captureId === this.ccdCaptureRunId && seq === this.uploadSeq
        && sessionId === this.session?.id && stepId === this.activeStep && this.canCaptureCcdImage
        && !this.labQaLocked && !this.session.historyArchived && !this.switchingStep && !this.switchingExperiment

      try {
        const { data } = await sessionApi.ccdCapture(sessionId, stepId)
        if (!current()) return false
        const file = imageDataUrlToFile(data?.previewDataUrl, data?.fileName)
        if (forExpert) return { ...data, file }
        // Replace the assistant draft only on success. Expert photos have a separate draft.
        this.clearComposerImage()
        this.clearComposerDataAttachment()
        this.composerImageFile = file
        this.composerImagePreview = data.previewDataUrl
        return data
      } catch (e) {
        if (!current()) return false
        const msg = e.response?.data?.message || e.message || '请检查相机连接，也可手动添加照片。'
        if (!forExpert) this.uploadError = msg
        emitAppAlert('仪器拍照失败', msg)
        return false
      } finally {
        if (captureId === this.ccdCaptureRunId) this.ccdCaptureBusy = false
      }
    },
    revokeBlobIfUnused(url) {
      if (!url?.startsWith('blob:')) return
      const usedInChat = this.messages.some((m) => m.image === url)
      if (!usedInChat && this.composerImagePreview !== url) {
        URL.revokeObjectURL(url)
      }
    },
    clearComposerImage() {
      const previous = this.composerImagePreview
      this.uploadSeq++
      this.composerImageUrl = ''
      this.composerImagePreview = ''
      this.composerImageFile = null
      this.uploadingImage = false
      this.uploadError = ''
      this.revokeBlobIfUnused(previous)
    },
    clearComposerDataAttachment() {
      this.composerDataAttachment = null
    },
    attachStepDataForCorrection(values = {}) {
      const cleaned = Object.fromEntries(
        Object.entries(values || {}).filter(([, value]) => value != null && String(value).trim() !== '')
      )
      if (!Object.keys(cleaned).length) {
        this.dataSubmitErrors = ['请至少填写一项数据']
        emitAppAlert('暂无可检查的数据', '请先填写读数，再点击“检查读数”。')
        return false
      }
      this.dataSubmitErrors = []
      this.composerDataAttachment = buildComposerDataAttachment({
        stepId: this.activeStep,
        stepTitle: this.stepConfig?.title || '',
        fields: this.currentDataFields,
        values: cleaned,
        fromDevice: false
      })
      if (this.composerDataAttachment) {
        this.composerDataAttachment.label = '待检查数据'
      }
      this.clearComposerImage()
      return true
    },
    /** 读数助手确认后的读数：放入对话附件，由学生发送后才入库 */
    applyPhotoReadingToComposer({ value, instrumentLabel, instrumentKey, targetFieldKey } = {}) {
      const reading = String(value || '').trim()
      if (!reading) return false
      const fields = this.currentDataFields || []
      const selectedTarget = fields.find((f) => f.key === targetFieldKey)
      const target = selectedTarget
        || fields.find((f) => /读数|reading|直径|diameter/i.test(`${f.label || ''} ${f.key || ''}`))
        || fields.find((f) => f.required !== false)
        || fields[0]
      const values = target
        ? { [target.key]: reading }
        : { reading }
      this.composerDataAttachment = buildComposerDataAttachment({
        stepId: this.activeStep,
        stepTitle: this.stepConfig?.title || instrumentLabel || '拍照获取读数',
        fields: target
          ? fields
          : [{ key: 'reading', label: instrumentLabel || '读数', unit: '' }],
        values,
        fromDevice: false
      })
      if (this.composerDataAttachment) {
        this.composerDataAttachment.label = '拍照获取读数'
        this.composerDataAttachment.title = `${target?.label || instrumentLabel || instrumentKey || '读数'}：${reading}${target?.unit || ''}`
      }
      this.clearComposerImage()
      return true
    },
    async loadDeviceDataIntoComposer() {
      if (!this.session?.id || this.composerDataLoading || this.deviceReadBusy) return false

      if (!this.canReadDeviceData) {
        emitAppAlert(
          '当前步骤无需仪器读数',
          '本步不支持读取模拟值，实测读数请手动填写。'
        )
        return false
      }

      this.composerDataLoading = true
      this.dataSubmitErrors = []

      try {
        if (!this.deviceConnected) {
          await this.connectDevice()
        }

        if (this.deviceType === 'universal_tester') {
          if (!this.deviceHasSubmitData) {
            await this.startDeviceAcquisition()
          }
        } else {
          await this.readDeviceOnce(false)
        }

        const values = { ...(this.deviceSnapshot || {}) }
        if (!Object.keys(values).length) {
          this.dataSubmitErrors = ['未读取到有效数据，请确认仪器已连接并重试']
          return false
        }

        this.composerDataAttachment = buildComposerDataAttachment({
          stepId: this.activeStep,
          stepTitle: '【模拟演示，非实测】' + (this.stepConfig?.title || ''),
          fields: this.currentDataFields,
          values,
          fromDevice: true
        })
        this.clearComposerImage()
        return true
      } catch (e) {
        const msg = e.response?.data?.message || e.message || '读取仪器数据失败'
        this.dataSubmitErrors = [msg]
        emitAppAlert('读取失败', msg)
        return false
      } finally {
        this.composerDataLoading = false
      }
    },
    pushUser(text, image, imageFallback = '') {
      this.messages.push({
        role: 'user',
        text: text || '',
        image: image || '',
        imageFallback: imageFallback || '',
        ts: Date.now()
      })
    },
    pushAi(text) {
      this.messages.push({ role: 'ai', text, ts: Date.now() })
    },
    cancelAssistStream() {
      if (this.assistStreamAbort) {
        this.assistStreamAbort.abort()
        this.assistStreamAbort = null
      }
    },
    stopAssist() {
      if (!this.loadingAssist) return
      this.cancelAssistStream()
      for (let i = this.messages.length - 1; i >= 0; i--) {
        if (this.messages[i].streaming) {
          this.messages[i].streaming = false
          break
        }
      }
      this.loadingAssist = false
    },
    async archiveSessionFile({ url, category = 'photo', fileName = '', note = '' }) {
      const code = this.experiment?.code
      if (!code || !url?.startsWith('/uploads/')) return
      try {
        await studentFileApi.save({
          experimentCode: code,
          category,
          stage: 'lab',
          url,
          sessionId: this.session?.id,
          fileName: fileName || url.substring(url.lastIndexOf('/') + 1),
          note: note || `步骤「${this.stepConfig?.title || ''}」`
        })
      } catch {
        // 资料归档失败不阻断实验流程
      }
    },
    async attachAnnotatedImageToAiMessage(aiIndex, imageSrc, marks) {
      if (!marks?.length || !imageSrc || !this.messages[aiIndex]) return

      try {
        const blob = await composeMarkedImage(imageSrc, marks)
        if (!blob) return

        const file = blobToFile(blob)
        const { data } = await uploadApi.image(file)
        const url = data.url?.split('?')[0] || ''
        if (!url) return

        this.messages[aiIndex].image = url
        this.messages[aiIndex].imageFallback = url
        this.messages[aiIndex].annotated = true

        if (this.session?.id) {
          await sessionApi.attachLatestAiImage(this.session.id, { imageUrl: url })
        }
        this.archiveSessionFile({
          url,
          category: 'photo',
          fileName: `步骤${this.activeStep}-标注.jpg`,
          note: `步骤「${this.stepConfig?.title || ''}」AI 标注图`
        })
      } catch {
        // 标注图生成或保存失败时不阻断主流程
      }
    },
    async sendMessage(userMessage) {
      if (!this.session?.id || this.loadingAssist || this.uploadingImage || this.ccdCaptureBusy || this.submittingData) return false
      if (this.labQaLocked) return false

      if (this.composerDataAttachment) {
        const attachment = this.composerDataAttachment
        this.clearComposerDataAttachment()
        return this.submitStepData(
          attachment.values,
          {
            fromDevice: attachment.fromDevice !== false,
            officialData: false,
            runCorrection: true,
            extraMessage: (userMessage || '').trim()
          }
        )
      }

      const text = (userMessage || '').trim()
      let imageUrl = this.readyImageUrl
      const pendingImage = this.composerImageFile
      const hasPreview = !!this.composerImagePreview

      if (!text && !imageUrl && !pendingImage) {
        if (hasPreview) {
          emitAppAlert(
            this.uploadError ? '图片上传失败' : '图片仍在上传',
            this.uploadError
              ? `图片上传失败：${this.uploadError}\n请重新选择图片后再发送。`
              : '图片尚未上传完成，请等待上传结束后再发送。'
          )
        }
        return false
      }

      this.cancelAssistStream()
      this.loadingAssist = true
      const abortCtrl = new AbortController()
      this.assistStreamAbort = abortCtrl
      const sessionId = this.session.id
      const stepId = this.activeStep
      const seq = this.uploadSeq
      // Claim the send before awaiting network calls so double clicks cannot
      // upload the same pending image twice. Failure leaves the draft intact.
      try {
        await this.refreshDifyStatusIfStale()
        if (abortCtrl.signal.aborted || this.session?.id !== sessionId || this.uploadSeq !== seq) {
          if (this.assistStreamAbort === abortCtrl) {
            this.assistStreamAbort = null
            this.loadingAssist = false
          }
          return false
        }
        if (pendingImage && !imageUrl) {
          const { data } = await uploadApi.image(pendingImage, { signal: abortCtrl.signal })
          imageUrl = data?.url || ''
          if (!imageUrl.startsWith('/uploads/')) throw new Error('图片保存失败，请重试发送')
          if (this.session?.id === sessionId && this.uploadSeq === seq) this.composerImageUrl = imageUrl
        }
        if (abortCtrl.signal.aborted || this.session?.id !== sessionId || this.uploadSeq !== seq) {
          if (this.assistStreamAbort === abortCtrl) {
            this.assistStreamAbort = null
            this.loadingAssist = false
          }
          return false
        }
      } catch (e) {
        if (this.assistStreamAbort === abortCtrl) {
          this.loadingAssist = false
          this.assistStreamAbort = null
          if (!abortCtrl.signal.aborted) {
            this.uploadError = e.message || '图片保存失败，请重试发送'
            emitAppAlert('发送失败', this.uploadError)
          }
        }
        return false
      }
      const hadImage = !!imageUrl
      const displayImage = this.composerImagePreview || imageUrl
      const prompt = text || (hadImage ? '请分析上传的实验图片。' : '')

      this.pushUser(prompt, hadImage ? displayImage : '', hadImage ? imageUrl : '')
      this.updateCurrentSessionHistoryTitle()
      if (hadImage) {
        this.archiveSessionFile({
          url: imageUrl,
          category: 'photo',
          fileName: `步骤${this.activeStep}-照片.jpg`,
          note: `步骤「${this.stepConfig?.title || ''}」实验照片`
        })
      }
      this.clearComposerImage()

      const aiIndex = this.messages.length
      this.messages.push({ role: 'ai', text: '', streaming: true, ts: Date.now() })

      let pendingMarks = null
      const resolveMarks = (marks) => {
        if (hadImage && marks?.length) pendingMarks = marks
      }

      try {
        await sessionApi.assistStream(
          sessionId,
          {
            userMessage: prompt,
            imageUrl: imageUrl || undefined,
            stepId
          },
          {
            onMarks: resolveMarks,
            onChunk: (chunk) => {
              if (this.session?.id !== sessionId || abortCtrl.signal.aborted) return
              this.messages[aiIndex].text += chunk
            },
            onAnswerEnd: () => {
              if (this.messages[aiIndex]) {
                this.messages[aiIndex].streaming = false
              }
              if (this.assistStreamAbort === abortCtrl) this.loadingAssist = false
            },
            onDone: async (data) => {
              if (this.session?.id !== sessionId || abortCtrl.signal.aborted) return
              this.messages[aiIndex].streaming = false
              if (data.feedback) {
                this.messages[aiIndex].text = data.feedback
              }
              if (data.aiMessageId) {
                this.messages[aiIndex].id = data.aiMessageId
              }
              if (hadImage && data.marks?.length) pendingMarks = data.marks
              if (hadImage && pendingMarks?.length) {
                await this.attachAnnotatedImageToAiMessage(aiIndex, displayImage, pendingMarks)
              }
            },
            onError: (msg) => {
              if (abortCtrl.signal.aborted) return
              this.messages[aiIndex].streaming = false
              if (!this.messages[aiIndex].text) {
                this.messages[aiIndex].text = `**请求失败**：${msg}`
              }
            }
          },
          abortCtrl.signal
        )
      } catch (e) {
        const aborted = e.name === 'AbortError' || abortCtrl.signal.aborted
        if (this.messages[aiIndex]) {
          this.messages[aiIndex].streaming = false
        }
        if (!aborted) {
          const msg = e.message || '网络异常，请稍后重试'
          if (this.messages[aiIndex] && !this.messages[aiIndex].text) {
            this.messages[aiIndex].text = `**请求失败**：${msg}`
          }
        }
      } finally {
        if (this.assistStreamAbort === abortCtrl) {
          this.loadingAssist = false
          this.assistStreamAbort = null
        }
        if (this.messages[aiIndex]) {
          this.messages[aiIndex].streaming = false
        }
      }
      if (!abortCtrl.signal.aborted && this.session?.id === sessionId) {
        sessionApi.get(sessionId).then(({ data }) => {
          if (this.session?.id !== sessionId) return
          this.session = data
          this.loadSessionHistory(this.experiment?.code || '').catch(() => {})
        }).catch(() => {})
      }
      return true
    },
    setEnvCaptureFn(fn) {
      this._envCaptureFn = typeof fn === 'function' ? fn : null
    },
    setEnvEnsureCamFn(fn) {
      this._envEnsureCamFn = typeof fn === 'function' ? fn : null
    },
    async uploadEnvSnapshot(blob) {
      if (!blob) return ''
      const file = new File([blob], `env-${Date.now()}.jpg`, { type: 'image/jpeg' })
      const { data } = await uploadApi.image(file)
      return data?.url || ''
    },
    async runEnvCheck(snapshotUrlOrBlob = '') {
      const id = this.session?.id
      if (!id || this.envCheckRunning) return
      await this.refreshDifyStatusIfStale()
      if (this.session?.id !== id) return
      if (!this.envCheckAvailable) {
        this.applyEnvDifyStatus()
        return
      }
      this.envCheckRunning = true
      try {
        let snapshotUrl = typeof snapshotUrlOrBlob === 'string' ? snapshotUrlOrBlob : ''
        if (snapshotUrlOrBlob instanceof Blob) {
          try {
            snapshotUrl = await this.uploadEnvSnapshot(snapshotUrlOrBlob)
          } catch {
            snapshotUrl = ''
          }
        }
        const payload = snapshotUrl ? { snapshotUrl } : {}
        if (this.session?.id !== id) return
        const { data } = await sessionApi.envCheck(id, payload)
        if (this.session?.id !== id) return
        this.envLevel = data.level
        this.envHint = briefEnvSummary(data.summary)
        this.envSuggestion = data.suggestion || ''
        const now = new Date()
        const time = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        const createdAt = now.toISOString()
        this.envLogs.unshift({
          time,
          createdAt,
          level: data.level,
          summary: data.summary,
          suggestion: data.suggestion || '',
          snapshotUrl: data.snapshotUrl || snapshotUrl || ''
        })
        if (this.envLogs.length > 18) this.envLogs.pop()
        const refreshed = await sessionApi.get(id)
        if (this.session?.id === id) this.session = refreshed.data
      } catch (e) {
        if (this.session?.id !== id) return
        const now = new Date()
        const time = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        const createdAt = now.toISOString()
        const reason = e.response?.data?.message || e.message || '请求失败'
        this.envLevel = 'NA'
        this.envHint = `巡检请求失败：${reason}`
        this.envLogs.unshift({
          time,
          createdAt,
          level: 'NA',
          summary: `巡检请求失败：${reason}`,
          suggestion: '',
          snapshotUrl: ''
        })
        if (this.envLogs.length > 18) this.envLogs.pop()
      } finally {
        this.envCheckRunning = false
      }
    },
    async loadEnvLogs() {
      if (!this.session?.id) return
      try {
        const { data } = await sessionApi.envLogs(this.session.id)
        this.envLogs = (data || []).map((log) => ({
          time: log.createdAt
            ? new Date(log.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
            : '',
          createdAt: log.createdAt || '',
          level: log.level || 'NA',
          summary: log.summary || '',
          suggestion: log.suggestion || '',
          snapshotUrl: log.snapshotUrl || ''
        }))
      } catch {
        // 加载失败不阻断功能
      }
    },
    async runEnvCheckWithCapture() {
      let blob = null
      if (this._envCaptureFn) {
        try {
          if (this._envEnsureCamFn) {
            await this._envEnsureCamFn()
          }
          blob = await this._envCaptureFn()
        } catch {
          blob = null
        }
      }
      if (!blob) return
      await this.runEnvCheck(blob)
    },
    applyEnvCheckFromSession(session) {
      if (!session) return
      const enabled = !!session.envCheckEnabled
      if (enabled === this.envCheckEnabled) return
      this.toggleEnvCheck(enabled, { skipApi: true })
    },
    async syncEnvCheckFromServer() {
      if (!this.session?.id) return
      try {
        const { data } = await sessionApi.get(this.session.id)
        if (!data?.id) return
        this.session = { ...this.session, envCheckEnabled: !!data.envCheckEnabled }
        this.applyEnvCheckFromSession(data)
      } catch {
        // 同步失败不阻断界面
      }
    },
    startEnvTimer() {
      this.stopEnvTimer()
      // 固定工位的自动巡检由后端调度，切换页面不会启动第二套巡检。
      if (localStorage.getItem('wxz_terminal_token')) return
      if (!this.envCheckAvailable) {
        this.applyEnvDifyStatus()
        return
      }
      if (!this.envCheckEnabled) return
      this.envTimer = setInterval(() => this.runEnvCheckWithCapture(), 60000)
    },
    stopEnvTimer() {
      if (this.envTimer) {
        clearInterval(this.envTimer)
        this.envTimer = null
      }
    },
    toggleEnvCheck(enabled, options = {}) {
      if (enabled && !this.envCheckAvailable) {
        this.applyEnvDifyStatus()
        return
      }
      this.envCheckEnabled = enabled
      if (enabled) this.startEnvTimer()
      else this.stopEnvTimer()
      if (!options.skipApi && this.session?.id) {
        sessionApi.updateEnvCheckEnabled(this.session.id, { enabled }).catch(() => {})
      }
    },
    async openTutorial() {
      if (this.session?.id) {
        const { data } = await sessionApi.tutorialView(this.session.id)
        if (data?.id !== this.session?.id) return
        this.session = data
        this.tutViewCount = data.tutViewCount
      }
    },
    async finishSession() {
      if (!this.session?.id) return null
      const { data } = await sessionApi.finish(this.session.id)
      this.session = data
      this.labCompleted = true
      this.finishedSessionId = data.id
      this.stopEnvTimer()
      const { data: report } = await sessionApi.report(this.session.id)
      this.loadSessionHistory(this.experiment?.code || '').catch(() => {})
      if (report && (!report.envLogs?.length) && this.envLogs.length) {
        report.envLogs = this.envLogs.map((l, i) => ({
          id: i,
          level: l.level,
          summary: l.summary,
          suggestion: l.suggestion || '',
          snapshotUrl: l.snapshotUrl || '',
          createdAt: l.createdAt || l.time
        }))
      }
      return report
    },
    async downloadReportDocx() {
      if (!this.session?.id) return
      const { data } = await sessionApi.reportDocx(this.session.id)
      const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `实验总结报告-${this.experiment?.name || '实验'}.docx`
      a.click()
      URL.revokeObjectURL(url)
    },
    async submitMessageFeedback(messageId, rating) {
      if (!this.session?.id || !messageId) return
      await feedbackApi.submit(this.session.id, messageId, rating)
      const msg = this.messages.find((m) => m.id === messageId)
      if (msg) msg.feedbackRating = rating
    }
  }
})
