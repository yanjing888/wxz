import http from './http'
import { postSse } from './sse'
import { apiUrl, mediaUrl } from './runtime'

function withMediaUrl(file) {
  if (!file || typeof file !== 'object') return file
  return { ...file, rawUrl: file.url, url: mediaUrl(file.url) }
}

export const authApi = {
  register: (data) => http.post('/api/auth/register', data),
  login: (data) => http.post('/api/auth/login', data),
  me: () => http.get('/api/auth/me'),
  resetPassword: (data) => http.patch('/api/auth/password', data)
}

export const experimentApi = {
  list: () => http.get('/api/experiments'),
  get: (code) => http.get(`/api/experiments/${code}`)
}

export const sessionApi = {
  start: (data) => http.post('/api/sessions', data),
  list: (params = {}) => http.get('/api/sessions', { params }),
  archived: (experimentCode) => http.get('/api/sessions/archived', { params: { experimentCode } }),
  latest: (experimentCode) => http.get('/api/sessions/latest', { params: { experimentCode } }),
  resume: (experimentCode) => http.get('/api/sessions/resume', { params: { experimentCode } }),
  get: (id) => http.get(`/api/sessions/${id}`),
  messages: (id) => http.get(`/api/sessions/${id}/messages`),
  attachLatestAiImage: (id, data) => http.patch(`/api/sessions/${id}/messages/latest-ai-image`, data),
  process: (id) => http.get(`/api/sessions/${id}/process`),
  completeStep: (id, stepId, data, images = []) => {
    if (!images.length) return http.post(`/api/sessions/${id}/steps/${stepId}/complete`, data)
    const form = new FormData()
    form.append('submission', new Blob([JSON.stringify(data)], { type: 'application/json' }))
    images.forEach(file => form.append('images', file, file.name || 'check-image.jpg'))
    return http.post(`/api/sessions/${id}/steps/${stepId}/complete`, form, { timeout: 120000 })
  },
  updateStep: (id, stepId) => http.patch(`/api/sessions/${id}/step?stepId=${stepId}`),
  updateCameraStatus: (id, data) => http.patch(`/api/sessions/${id}/camera-status`, data),
  updateEnvCheckEnabled: (id, data) => http.patch(`/api/sessions/${id}/env-check-enabled`, data),
  assist: (id, data) => http.post(`/api/sessions/${id}/assist`, data),
  assistStream: (id, data, handlers, signal) =>
    postSse(`/api/sessions/${id}/assist/stream`, data, handlers, signal),
  envCheck: (id, data = {}) => http.post(`/api/sessions/${id}/env-check`, data),
  envLogs: (id) => http.get(`/api/sessions/${id}/env-logs`),
  tutorialView: (id) => http.post(`/api/sessions/${id}/tutorial-view`),
  getData: (id) => http.get(`/api/sessions/${id}/data`),
  submitData: (id, data) => http.post(`/api/sessions/${id}/data`, data, { timeout: 120000 }),
  deleteData: (id, dataLogId) => http.delete(`/api/sessions/${id}/data/${dataLogId}`),
  deviceConnect: (id, stepId) => http.post(`/api/sessions/${id}/device/connect?stepId=${stepId}`),
  deviceStatus: (id, stepId) => http.get(`/api/sessions/${id}/device/status?stepId=${stepId}`),
  deviceRead: (id, stepId) => http.post(`/api/sessions/${id}/device/read?stepId=${stepId}`),
  deviceAcquire: (id, stepId) => http.post(`/api/sessions/${id}/device/acquire?stepId=${stepId}`),
  deviceStop: (id, stepId) => http.post(`/api/sessions/${id}/device/stop?stepId=${stepId}`),
  deviceSnapshot: (id, stepId) => http.get(`/api/sessions/${id}/device/snapshot?stepId=${stepId}`),
  ccdCapture: (id, stepId) => http.post(`/api/sessions/${id}/ccd-capture?stepId=${stepId}`, null, { timeout: 30000 }),
  finish: (id) => http.post(`/api/sessions/${id}/finish`),
  archive: (id) => http.post(`/api/sessions/${id}/archive`),
  restore: (id) => http.post(`/api/sessions/${id}/restore`),
  report: (id) => http.get(`/api/sessions/${id}/report`),
  processRecordDocx: (id) => http.get(`/api/sessions/${id}/process-record/docx`, { responseType: 'blob' }),
  reportDocx: (id) => http.get(`/api/sessions/${id}/report/docx`, { responseType: 'blob' }),
  studentReportDocx: (id, data) =>
    http.post(`/api/sessions/${id}/report/student-docx`, data, { responseType: 'blob' })
}

export const uploadApi = {
  async image(file, { signal } = {}) {
    const fd = new FormData()
    fd.append('file', file, file.name || 'image.jpg')
    const token = localStorage.getItem('wxz_token')

    let res
    try {
      res = await fetch(apiUrl('/api/upload'), {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
        signal
      })
    } catch (error) {
      if (error.name === 'AbortError' || signal?.aborted) throw error
      throw new Error('无法连接后端，请确认 backend 已启动（端口见 config/application.yml）')
    }

    const text = await res.text()
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new Error(text || `上传失败 (${res.status})`)
    }

    if (!res.ok) {
      throw new Error(payload.message || `上传失败 (${res.status})`)
    }

    return { data: payload }
  }
}

export const voiceApi = {
  async transcribe(file) {
    const fd = new FormData()
    fd.append('file', file, file.name || 'voice.wav')
    const token = localStorage.getItem('wxz_token')

    let res
    try {
      res = await fetch(apiUrl('/api/voice/transcribe'), {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd
      })
    } catch {
      throw new Error('无法连接后端，请确认 backend 已启动（端口见 config/application.yml）')
    }

    const text = await res.text()
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new Error(text || `语音识别失败 (${res.status})`)
    }

    if (!res.ok) {
      throw new Error(payload.message || `语音识别失败 (${res.status})`)
    }

    return { data: payload }
  }
}

export const systemApi = {
  difyStatus: () => http.get('/api/system/dify-status'),
  benchCamera: () => http.get('/api/system/bench-camera')
}

export const feedbackApi = {
  submit: (sessionId, messageId, rating) =>
    http.post(`/api/sessions/${sessionId}/messages/${messageId}/feedback`, { rating })
}

export const studentExperimentApi = {
  profileSummary: () => http.get('/api/student/experiments/profile-summary'),
  listProgress: () => http.get('/api/student/experiments/progress'),
  experimentAvailability: () => http.get('/api/student/experiments/availability'),
  getProgress: (code) => http.get(`/api/student/experiments/${code}/progress`),
  completePreLab: (code) => http.post(`/api/student/experiments/${code}/progress/pre-lab`),
  completeSimulation: (code) => http.post(`/api/student/experiments/${code}/progress/simulation`),
  saveSimulationResult: (code, result) => http.put(`/api/student/experiments/${code}/simulation-result`, result),
  completeReport: (code, data) => http.post(`/api/student/experiments/${code}/progress/report`, data || {}),
  uploadReport: (code, sessionId, file) => {
    const data = new FormData(); data.append('file', file)
    return http.post(`/api/student/experiments/${code}/report-file`, data, { params: { sessionId }, timeout: 120000 })
  },
  reportFile: (code, sessionId) => http.get(`/api/student/experiments/${code}/report-file`, { params: { sessionId }, responseType: 'blob' }),
  saveReportDraft: (code,data) => http.put(`/api/student/experiments/${code}/progress/report/draft`,data),
  completeRecap: (code) => http.post(`/api/student/experiments/${code}/progress/recap`)
}

export const studentFileApi = {
  async list(experimentCode) {
    const res = await http.get('/api/student/files', { params: { experimentCode } })
    res.data = Array.isArray(res.data) ? res.data.map(withMediaUrl) : res.data
    return res
  },
  save: (data) => http.post('/api/student/files', data),
  rename: (id, data) => http.patch(`/api/student/files/${id}`, data),
  remove: (id) => http.delete(`/api/student/files/${id}`),
  async upload(file, meta = {}) {
    const fd = new FormData()
    fd.append('file', file, file.name || 'file')
    Object.entries(meta).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') fd.append(key, value)
    })
    const token = localStorage.getItem('wxz_token')

    let res
    try {
      res = await fetch(apiUrl('/api/student/files/upload'), {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd
      })
    } catch {
      throw new Error('无法连接后端，请确认 backend 已启动（端口见 config/application.yml）')
    }

    const text = await res.text()
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new Error(text || `上传失败 (${res.status})`)
    }
    if (!res.ok) throw new Error(payload.message || `上传失败 (${res.status})`)
    return { data: payload }
  }
}

export const aiToolApi = {
  tools: () => http.get('/api/ai/tools'),
  invoke: (toolCode, data) => http.post(`/api/ai/tools/${toolCode}/invoke`, data),
  recapSessions: () => http.get('/api/ai/recap/sessions'),
  conversations: (toolCode, includeArchived = false) => http.get(`/api/ai/tools/${toolCode}/conversations`,
    includeArchived ? { params: { includeArchived: true } } : undefined),
  archiveConversation: (id, archived) => http.patch(`/api/ai/conversations/${id}/archive`, { archived }),
  createConversation: (toolCode) => http.post(`/api/ai/tools/${toolCode}/conversations`),
  messages: (conversationId) => http.get(`/api/ai/conversations/${conversationId}/messages`)
}

export const scaleReadingApi = {
  recognize: (data) => http.post('/api/scale-reading/recognize', data)
}

export const teacherApi = {
  exportGrades: (experimentCode) => http.get('/api/teacher/evaluation/exports/grades', { params: { experimentCode }, responseType: 'blob', timeout: 120000 }),
  exportReports: (experimentCode) => http.get('/api/teacher/evaluation/exports/reports', { params: { experimentCode }, responseType: 'blob', timeout: 300000 }),
  teachingContext: (experimentCode) => http.get('/api/teacher/teaching-context', { params: { experimentCode } }),
  selectTeachingClass: (experimentCode, className) => http.put('/api/teacher/teaching-context', { className }, { params: { experimentCode } }),
  processQueue: (params) => http.get('/api/teacher/process', { params }),
  processDetail: (id) => http.get(`/api/teacher/sessions/${id}/process`),
  reportFile: (id) => http.get(`/api/teacher/reports/${id}/file`, { responseType: 'blob' }),
  reviewStep: (id, stepId, data) => http.post(`/api/teacher/sessions/${id}/steps/${stepId}/review`, data),
  classes: () => http.get('/api/teacher/classes'),
  overview: () => http.get('/api/teacher/overview'),
  reports: (params = {}) => http.get('/api/teacher/reports', { params }),
  simulationResults: (params) => http.get('/api/teacher/simulation-results', { params }),
  physicsLabAttempts: (params) => http.get('/api/teacher/physics-lab', { params }),
  simulationResult: (userId, experimentCode, revision) => http.get(`/api/teacher/simulation-results/${userId}`, { params: { experimentCode, revision } }),
  report: (sessionId) => http.get(`/api/teacher/reports/${sessionId}`),
  processRecordDocx: (id) => http.get(`/api/teacher/reports/${id}/process-record/docx`, { responseType: 'blob' }),
  reportDocx: (sessionId) => http.get(`/api/teacher/reports/${sessionId}/docx`, { responseType: 'blob' }),
  reviewReport: (sessionId) => http.post(`/api/teacher/reports/${sessionId}/ai-review`, null, { timeout: 180000 }),
  completeGrade: (sessionId, data) => http.patch(`/api/teacher/reports/${sessionId}/grade`, data),
  classroom: (params = {}) => http.get('/api/teacher/classroom', { params }),
  feedback: (params = {}) => http.get('/api/teacher/feedback', { params }),
  markFeedbackProcessed: (feedbackId, data) => http.patch(`/api/teacher/feedback/${feedbackId}/processed`, data),
  students: (params = {}) => http.get('/api/teacher/students', { params }),
  createStudent: (data) => http.post('/api/teacher/students', data),
  importStudents: (data) => http.post('/api/teacher/students/import', data),
  assignExperiments: (userId, data) => http.put(`/api/teacher/students/${userId}/experiments`, data),
  bulkAssignExperiments: (data) => http.post('/api/teacher/students/assignments/bulk', data),
  openAssignmentsNow: (data) => http.post('/api/teacher/students/assignments/open-now', data),
  unassignExperiment: (userId, experimentCode) => http.delete(`/api/teacher/students/${userId}/experiments/${experimentCode}`),
  sessionEnvLogs: (sessionId) => http.get(`/api/teacher/sessions/${sessionId}/env-logs`),
  setEnvCheckEnabled: (sessionId, data) => http.patch(`/api/teacher/sessions/${sessionId}/env-check-enabled`, data),
  triggerEnvCheck: (sessionId, data = {}) => http.post(`/api/teacher/sessions/${sessionId}/env-check`, data)
}

export const experimentManagementApi = {
  list: () => http.get('/api/teacher/experiment-management'),
  create: data => http.post('/api/teacher/experiment-management', data),
  get: code => http.get(`/api/teacher/experiment-management/${code}`),
  save: (code, data) => http.put(`/api/teacher/experiment-management/${code}`, data),
  upload: file => { const body = new FormData(); body.append('file', file); return http.post('/api/teacher/experiment-management/media', body, { timeout: 120000 }) }
}
