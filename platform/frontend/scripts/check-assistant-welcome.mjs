import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSSRApp, effectScope, h, nextTick, onServerPrefetch, reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { renderToString } from '@vue/server-renderer'

const cacheDir = await mkdtemp(join(tmpdir(), 'wxz-welcome-'))
let server
try {
  globalThis.localStorage = { getItem: () => null }
  server = await createServer({
    configFile: false, cacheDir, plugins: [vue()], appType: 'custom',
    server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }
  })
  const load = async name => (await server.ssrLoadModule('/src/components/' + name + '.vue')).default
  const render = (component, props = {}) => renderToString(createSSRApp({
    render: () => h(component, props)
  }).use(createPinia()))

  const welcome = await render(await load('chat/AssistantWelcome'))
  assert.match(welcome, /实验原理或公式/)
  assert.doesNotMatch(welcome, /快速开始|@实验助教|上传仪器|干涉环/)
  assert.equal(welcome.match(/<button/g)?.length, 3)
  assert.match(welcome, /<div class="lab-mascot" aria-hidden="true"/)
  assert.doesNotMatch(welcome, /点击播放|点击重播|<div[^>]*class="lab-mascot"[^>]*title=/)
  const expert = await render(await load('stage/PhysicsWelcome'))
  assert.match(expert, /@物理专家/)
  assert.match(expert, /expert-wave/)
  assert.equal(expert.match(/<button/g)?.length, 6)
  assert.match(expert, /<div class="assistant-icon" aria-hidden="true"/)
  assert.doesNotMatch(expert, /点击播放|点击重播|<div[^>]*class="assistant-icon"[^>]*title=/)
  const Composer = await load('chat/Composer')
  const textInput = await render(Composer, { hideImageActions: true })
  assert.match(textInput, /语音输入/)
  assert.doesNotMatch(textInput, /上传附件求助|拍照求助|type="file"/)

  const RightPanel = await load('layout/RightPanel')
  const local = { role: 'ai', text: '本地欢迎语', localWelcome: true }
  const context = { messages: [local], experimentCode: 'newton_rings', stepTitle: '测试步骤' }
  const lab = await render(RightPanel, context)
  assert.match(lab, /你好，我是<span[^>]*>实验助教/)
  assert.match(lab, /上传仪器照片/)
  assert.equal(lab.split('看不到干涉环怎么办？').length, 2)
  assert.match(lab, /上传附件求助/)
  assert.match(lab, /拍照求助/)
  assert.doesNotMatch(lab, /测试步骤|本地欢迎语|快速开始/)
  const history = await render(RightPanel, { ...context, messages: [local, { role: 'user', text: '已提问' }] })
  assert.match(history, /已提问/)
  assert.doesNotMatch(history, /本地欢迎语|干涉环|assistant-empty/)
  assert.doesNotMatch(history, /快速定位提问/)
  const { chatTurns } = await server.ssrLoadModule('/src/composables/useChatScroll.js')
  const samples = [
    local, { role: 'ai', text: '导入的步骤提示' },
    { role: 'user', text: '检查牛顿环' }, { role: 'ai', text: '第一次回答' },
    { role: 'ai', text: '补充提示' }, { role: 'user', image: '/sample.jpg' },
    { role: 'user', attachments: [{ name: '读数.csv' }] }, { role: 'ai', text: '', streaming: true }
  ]
  const turns = chatTurns(samples)
  assert.deepEqual(turns.map(turn => turn.index), [2, 5, 6])
  assert.equal(turns[0].answer.text, '第一次回答')
  assert.equal(turns[1].answer, null)
  assert.equal(turns[2].answer.streaming, true)
  const threaded = await render(RightPanel, { ...context, messages: samples })
  assert.equal(threaded.match(/定位到第 /g)?.length, 3)
  assert.match(threaded, /第 2 次提问，实验图片/)
  assert.match(threaded, /第 3 次提问，附件 · 读数.csv/)
  assert.match(threaded, /data-question="5"/)
  const archive = await render(RightPanel, { ...context, readOnly: true, archiveBrowseEnabled: true, showArchived: true })
  assert.doesNotMatch(archive, /assistant-empty|本地欢迎语|干涉环/)
  const expertLab = await render(RightPanel, { ...context, alternativeActive: true })
  const explore = await render(await load('stage/AskPanel'), { toolCode: 'explore' })
  for (const html of [lab, history, archive, expertLab, explore]) {
    assert.equal(html.match(/内容由 AI 生成/g)?.length, 1)
    assert.doesNotMatch(html, /演示共用工作区/)
  }
  const DataEntry = await load('stage/DataEntryPanel')
  const manual = { headers: ['直径'], rows: [['2.50']] }
  assert.doesNotMatch(await render(DataEntry, { modelValue: manual }), /照片识别结果由 AI/)
  assert.match(await render(DataEntry, { modelValue: { ...manual, aiRecognized: true } }), /照片识别结果由 AI/)
  // Switching the assistant's lab session must keep the expert conversation discoverable,
  // while all operations on its thread still target the original lab session.
  const Tutor = await load('stage/OctopTutorPanel')
  // SSR only. Simulate a ready tutor with no network calls and no student data.
  const readyTutor = {
    ...Tutor,
    setup(props, ctx) {
      const panel = Tutor.setup(props, ctx)
      panel.configuring.value = false
      panel.restoring.value = false
      return panel
    }
  }
  const setupStep = { embedded: true, labSessionId: 7, experimentCode: 'newton_rings',
    experimentName: '牛顿环', stepId: 1, stepTitle: '仪器摆放', collection: { manualEntry: false } }
  const setupHtml = await render(readyTutor, setupStep)
  assert.match(setupHtml, /第 1 步 · 仪器摆放/)
  assert.match(setupHtml, /判断操作到位/)
  assert.doesNotMatch(setupHtml, /带上本步正式读数|可拍摄仪器图像/)
  const imageHtml = await render(readyTutor, { ...setupStep, stepId: 3, stepTitle: '测量暗环',
    collection: { manualEntry: true, ccdCapture: true } })
  assert.match(imageHtml, /可拍摄仪器图像/)
  assert.match(imageHtml, /带上本步正式读数/)
  const handHtml = await render(readyTutor, { ...setupStep, stepId: 3, experimentCode: 'hall_effect',
    experimentName: '霍尔效应', stepTitle: '换向测量', collection: { manualEntry: true } })
  assert.match(handHtml, /霍尔效应/)
  assert.match(handHtml, /手工录入/)
  assert.doesNotMatch(handHtml, /牛顿环|可拍摄仪器图像/)
  const studyHtml = await render(readyTutor, { experimentCode: 'hall_effect', experimentName: '霍尔效应' })
  assert.match(studyHtml, /原理答疑.*不读取现场进度/)
  assert.doesNotMatch(studyHtml, /带上本步正式读数|第 2 步/)
  const attempt = '00000000-0000-4000-8000-000000000001'
  const virtualHtml = await render(readyTutor, { experimentCode: 'gamma', experimentName: 'γ 射线吸收', attemptId: attempt })
  assert.match(virtualHtml, /仿真复盘/)
  assert.match(virtualHtml, /设计对照/)
  assert.doesNotMatch(virtualHtml, /带上本步正式读数|第 2 步|指导实验操作/)
  console.log('PASS: mocked tutor welcome distinguishes setup, camera, manual entry, theory and simulation')

  const { default: PhysicsLab } = await server.ssrLoadModule('/src/views/experiment/PhysicsLabView.vue')
  async function simulationEntry(code, enabled, active) {
    const page = {
      ...PhysicsLab,
      setup(props, ctx) {
        const state = PhysicsLab.setup(props, ctx)
        state.active.value = active ? { id: attempt, attemptNo: 1, status: 'ACTIVE' } : null
        state.mentorAvailable.value = enabled
        state.loading.value = false
        return state
      }
    }
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/', name: 'experiments', component: { render: () => null } },
      { path: '/sim/:code', name: 'physics-lab', component: page, props: true }
    ] })
    await router.push('/sim/' + code)
    return renderToString(createSSRApp(RouterView).use(createPinia()).use(router))
  }
  for (const code of ['gamma', 'relativity']) {
    assert.match(await simulationEntry(code, true, true), /<button[^>]*>物理专家<\/button>/)
    assert.doesNotMatch(await simulationEntry(code, false, true), /物理专家/)
    assert.doesNotMatch(await simulationEntry(code, true, false), /物理专家/)
  }
  console.log('PASS: both mocked standalone simulations show the tutor only for an active attempt with an enabled expert')
  const { default: http } = await server.ssrLoadModule('/src/api/http.js')
  const originalGet = http.get
  const originalPatch = http.patch
  const originalPost = http.post
  const originalFetch = globalThis.fetch
  const storage = new Map()
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  }
  const old = { id: 'A', labSessionId: 21, title: '原来的问题', archived: false }
  const other = { id: 'B', labSessionId: 22, title: '本次的问题', archived: false }
  const openTutor = async (labSessionId, context = {}) => {
    let instance
    await render({
      ...Tutor,
      setup(props, ctx) {
        instance = Tutor.setup(reactive({ ...props, ...context }), ctx)
        return instance
      }
    }, { labSessionId, embedded: true, experimentCode: 'newton_rings' })
    await instance.loadHistory()
    assert.equal(instance.historyError.value, '')
    return instance
  }
  try {
    const calls = []
    http.get = async (url, { params }) => {
      calls.push([url.split('/').at(-1), params.labSessionId])
      if (url.endsWith('/conversations')) {
        assert.equal(params.includeExperiment, true)
        return { data: [{ ...other }, { ...old }] }
      }
      return { data: { ...old, messages: [{ role: 'ai', text: '原来的回复' }] } }
    }
    http.patch = async (_url, changes, { params }) => {
      calls.push(['archive', params.labSessionId])
      return { data: { ...old, ...changes } }
    }
    const first = await openTutor(21)
    assert.equal(first.conversationId.value, 'A')
    const next = await openTutor(22)
    assert.equal(next.conversationId.value, 'A')
    assert.equal(next.otherSession.value, true)
    assert.equal(next.messages.value[0].text, '原来的回复')
    next.configuring.value = false
    assert.equal(await next.send({ message: '禁止混用读数', drafts: [], options: {} }), false)
    await next.setArchived(next.currentItem.value, true)
    assert.equal(next.isArchived.value, true)
    await next.setArchived(next.currentItem.value, false)
    assert.equal(next.otherSession.value, true)
    assert.deepEqual(calls, [['conversations', 21], ['A', 21], ['conversations', 22], ['A', 21], ['archive', 21], ['archive', 21]])
    next.startConversation()
    assert.equal(next.otherSession.value, false)
    assert.equal(next.threadSessionId.value, 22)
    assert.notEqual(next.conversationId.value, 'A')
    assert.equal(next.messages.value.length, 0)
    console.log('PASS: per-experiment expert history and original lab scope for preview, archive and restore')

    const turns = []
    globalThis.fetch = async (url, request) => {
      assert.equal(url, '/api/ai/octop-preview/chat/stream')
      turns.push(JSON.parse(request.body))
      return new Response('event: chunk\ndata: {"text":"模拟回复"}\n\nevent: done\ndata: {}\n\n')
    }
    http.get = async url => {
      if (url.endsWith('/conversations')) return { data: [{ ...old }] }
      return { data: { ...old, legacyReadOnly: true, messages: [{ role: 'ai', text: '旧回复' }] } }
    }
    storage.clear()
    const expert = await openTutor(21, { stepId: 2 })
    const question = { message: '接下来做什么？', drafts: [], options: {} }
    expert.configuring.value = false
    assert.equal(expert.legacyReadOnly.value, true)
    assert.equal(expert.messages.value[0].text, '旧回复')
    assert.equal(await expert.send(question), false)
    const locked = await render({
      ...Tutor,
      setup(props, ctx) {
        const panel = Tutor.setup(props, ctx)
        panel.legacyReadOnly.value = true
        panel.restoring.value = false
        return panel
      }
    })
    assert.match(locked, /旧对话仅供查看/)
    assert.match(locked, />新建对话<\/button>/)
    assert.doesNotMatch(locked, /向专家提问/)
    expert.startConversation()
    assert.equal(expert.legacyReadOnly.value, false)
    assert.notEqual(expert.conversationId.value, old.id)
    expert.props.contextPending = true
    assert.equal(await expert.send(question), false)
    assert.equal(turns.length, 0)
    expert.props.contextPending = false
    assert.equal(await expert.send(question), true)
    assert.equal(turns[0].labSessionId, 21)
    assert.equal(turns[0].stepId, 2)
    assert.equal(turns[0].includeReadings, undefined)
    assert.equal(expert.followUpHint.value, '')
    expert.props.stepId = 3
    assert.match(expert.followUpHint.value, /第 3 步.*重新勾选/)
    const withReadings = { ...question, options: { includeReadings: true } }
    assert.equal(await expert.send(withReadings), true)
    assert.equal(turns[1].stepId, 3)
    assert.equal(turns[1].includeReadings, true)
    assert.equal(turns[1].conversationId, turns[0].conversationId)
    assert.match(expert.followUpHint.value, /读数和附件仅供当轮使用/)
    let uploaded
    http.post = () => new Promise(resolve => { uploaded = resolve })
    const uploading = expert.send({ ...withReadings, drafts: [{ path: 'demo.csv', file: new File(['1'], 'demo.csv') }] })
    expert.props.stepId = 4
    uploaded({ data: { id: 'one-use' } })
    assert.equal(await uploading, false)
    assert.match(expert.uploadStatus.value, /步骤已变化/)
    assert.equal(turns.length, 2)
    http.get = async () => ({ data: [] })
    const independent = await openTutor(undefined, { experimentCode: '' })
    independent.configuring.value = false
    assert.equal(await independent.send(withReadings), false)
    assert.equal(await independent.send(question), true)
    assert.equal(turns.length, 3)
    for (const key of ['labSessionId', 'stepId', 'includeReadings', 'experimentCode', 'attemptId', 'includeSimulationProgress']) {
      assert.ok(!(key in turns[2]))
    }
    independent.messages.value.push({ role: 'user', attachments: [{ name: 'data.csv' }] })
    assert.match(independent.followUpHint.value, /附件仅授权当轮读取/)
    console.log('PASS: legacy read-only, new conversation, live step, opt-in readings, interrupted upload and standalone question')

    storage.clear()
    http.get = async url => {
      if (url.endsWith('/conversations')) return { data: [{ id: 'unavailable', title: '旧记录' }] }
      throw Error('history unavailable')
    }
    let failed
    const failedTutor = {
      ...Tutor,
      setup(props, ctx) {
        failed = Tutor.setup(props, ctx)
        failed.configuring.value = false
        onServerPrefetch(failed.loadHistory)
        return failed
      }
    }
    assert.doesNotMatch(await render(failedTutor, { readOnly: true }), />新建对话<\/button>/)
    const recoverable = await render(failedTutor)
    assert.match(recoverable, /历史对话加载失败/)
    assert.match(recoverable, /<button(?![^>]* disabled)[^>]*>新建对话<\/button>/)
    assert.equal(await failed.send(question), false)
    const previous = failed.conversationId.value
    failed.startConversation()
    assert.notEqual(failed.conversationId.value, previous)
    assert.equal(failed.historyError.value, '')
    assert.equal(await failed.send(question), true)
    assert.equal(turns[3].conversationId, failed.conversationId.value)
    assert.notEqual(turns[3].conversationId, 'unavailable')
    console.log('PASS: unreadable history allows a fresh thread without unlocking read-only chat')
    // Simulate the list and SSE responses. Only the server can resolve a saved simulation summary.
    const lists = []
    http.get = async (url, { params }) => {
      assert.ok(url.endsWith('/conversations'))
      lists.push({ ...params })
      return { data: [] }
    }
    const scopes = new Set()
    for (const context of [
      { experimentCode: 'hall_effect' },
      { experimentCode: 'gamma', attemptId: attempt },
      { experimentCode: 'gamma', attemptId: '00000000-0000-4000-8000-000000000002' },
      { experimentCode: 'relativity', attemptId: '00000000-0000-4000-8000-000000000003' }
    ]) {
      const panel = await openTutor(undefined, context)
      assert.equal(lists.at(-1).experimentCode, context.experimentCode)
      assert.equal(lists.at(-1).attemptId, context.attemptId)
      assert.equal(lists.at(-1).labSessionId, undefined)
      panel.configuring.value = false
      assert.equal(await panel.send(withReadings), false)
      assert.equal(await panel.send(question), true)
      const plain = turns.at(-1)
      assert.equal(plain.experimentCode, context.experimentCode)
      assert.equal(plain.attemptId, context.attemptId)
      for (const key of ['labSessionId', 'stepId', 'includeReadings', 'includeSimulationProgress']) {
        assert.ok(!(key in plain))
      }
      assert.ok(!scopes.has(plain.conversationId))
      scopes.add(plain.conversationId)
      if (context.attemptId) {
        assert.equal(await panel.send({ ...question, options: { includeSimulationProgress: true } }), true)
        assert.deepEqual(turns.at(-1), { ...plain, includeSimulationProgress: true })
        assert.match(panel.followUpHint.value, /仿真摘要仅供当轮使用/)
        assert.equal(await panel.send(question), true)
        assert.deepEqual(turns.at(-1), plain)
      }
    }
    console.log('PASS: mocked history and SSE keep theory, simulation attempts and opt-in progress separate from lab readings')
    const dataCraft = { modes: ['ask', 'craft'], mcpServers: [{ id: 'wxz-data' }] }
    const consent = { autoReadings: true, autoSimulationProgress: true, autoCapture: true, autoCaptureRevision: 'demo-station' }
    const authorize = panel => {
      panel.configuring.value = false
      panel.capabilities.value = dataCraft
      panel.conversationMode.value = 'craft'
    }
    function sentAccess() {
      return Object.fromEntries(Object.entries(turns.at(-1)).filter(([key]) => key.startsWith('auto')))
    }
    const lab = await openTutor(25, {
      stepId: 3, collection: { manualEntry: true, autoCapture: true, stationRevision: 'demo-station' }
    })
    authorize(lab)
    const askWith = async (panel, options, expected) => {
      assert.equal(await panel.send({ ...question, options }), true)
      assert.deepEqual(sentAccess(), expected)
      assert.equal(turns.at(-1).message, question.message)
    }
    const allowed = { autoReadings: true, autoCapture: true, autoCaptureRevision: 'demo-station' }
    await askWith(lab, consent, allowed)
    await askWith(lab, { ...consent, mcpServers: ['wxz-data'] }, allowed)
    await askWith(lab, { ...consent, mcpServers: [] }, {})
    await askWith(lab, { ...consent, mcpServers: ['wxz-physics'] }, {})
    await askWith(lab, { autoReadings: 'true', autoCapture: false, autoCaptureRevision: 'unknown' }, {})
    lab.conversationMode.value = 'ask'
    await askWith(lab, consent, {})
    lab.conversationMode.value = 'craft'
    const beforeStationChange = turns.length
    const queued = lab.send({ ...question, options: consent, drafts: [{ path: 'demo.csv', file: new File(['1'], 'demo.csv') }] })
    lab.props.collection.stationRevision = 'another-station'
    uploaded({ data: { id: 'fixture-ticket' } })
    assert.equal(await queued, false)
    assert.equal(turns.length, beforeStationChange)
    assert.match(lab.uploadStatus.value, /工位状态已变化/)
    const sim = await openTutor(undefined, { experimentCode: 'gamma', attemptId: attempt })
    authorize(sim)
    await askWith(sim, consent, { autoSimulationProgress: true })
    const study = await openTutor(undefined, { experimentCode: 'hall_effect' })
    authorize(study)
    await askWith(study, consent, {})
    const beforeChange = turns.length
    storage.set('wxz_userId', 'different-account')
    assert.equal(await sim.send({ ...question, options: consent }), false)
    assert.equal(sim.accountChanged.value, true)
    storage.clear()
    assert.equal(await sim.send({ ...question, options: consent }), false)
    assert.equal(turns.length, beforeChange)
    console.log('PASS: SSE carries only matching boolean grants and the authorized station revision, with no dispatch after account or station changes')
  } finally {
    http.get = originalGet
    http.patch = originalPatch
    http.post = originalPost
    globalThis.fetch = originalFetch
  }
  const { useLabArchive } = await server.ssrLoadModule('/src/composables/useLabArchive.js')
  const { useLabStore } = await server.ssrLoadModule('/src/stores/lab.js')
  const { sessionApi } = await server.ssrLoadModule('/src/api/index.js')
  setActivePinia(createPinia())
  const store = useLabStore()
  const scope = effectScope()
  try {
    const props = reactive({ experimentCode: 'newton_rings', sessionId: 3 })
    const item = { id: 1, experimentCode: props.experimentCode, historyArchived: true, status: 'FINISHED' }
    store.experiment = { code: props.experimentCode }
    store.session = { id: props.sessionId, experimentCode: props.experimentCode }
    store.activeStep = 2
    store.messages = [{ role: 'user', text: '当前提问' }]
    store.sessionDataByStep = { 2: [{ value: 30 }] }
    const { archive: state, browse, select } = scope.run(() => useLabArchive(props))
    sessionApi.archived = async () => ({ data: [item, { ...item, id: 2, experimentCode: 'other' }] })
    sessionApi.messages = async () => ({ data: [{ role: 'user', text: '历史提问' }] })
    await browse(true)
    assert.equal(state.items.length, 1)
    await select(item)
    assert.equal(state.messages[0].text, '历史提问')
    sessionApi.restore = async () => { throw Error('offline') }
    await select(item, true)
    assert.equal(state.selectedId, 1)
    assert.match(state.error, /恢复失败/)
    sessionApi.restore = async () => ({ data: { ...item, historyArchived: false } })
    await select(item, true)
    assert.equal(state.open, false)
    assert.equal(store.sessionHistory[0].status, 'FINISHED')
    assert.equal(store.session.id, 3)
    assert.equal(store.activeStep, 2)
    assert.equal(store.messages[0].text, '当前提问')
    assert.equal(store.sessionDataByStep[2][0].value, 30)
    let finish
    sessionApi.archived = () => new Promise(resolve => { finish = resolve })
    const pending = browse(true)
    props.experimentCode = 'other'
    await nextTick()
    finish({ data: [item] })
    await pending
    assert.equal(state.open, false)
    assert.equal(state.items.length, 0)
    let saved
    let patches = 0
    sessionApi.updateStep = () => {
      patches++
      return new Promise(resolve => { saved = resolve })
    }
    const selecting = store.selectStep(3)
    assert.equal(store.switchingStep, true)
    assert.equal(store.activeStep, 2)
    await store.selectStep(4)
    assert.equal(patches, 1)
    saved({ data: { id: 3, activeStep: 3 } })
    await selecting
    assert.equal(store.switchingStep, false)
    assert.equal(store.activeStep, 3)
    const stale = store.selectStep(4)
    store.session = { id: 5, activeStep: 1 }
    store.activeStep = 1
    saved({ data: { id: 3, activeStep: 4 } })
    await stale
    assert.equal(store.session.id, 5)
    assert.equal(store.activeStep, 1)
    sessionApi.updateStep = async () => { throw Error('offline') }
    await assert.rejects(store.selectStep(2), /offline/)
    assert.equal(store.switchingStep, false)
    assert.equal(store.activeStep, 1)
    console.log('PASS: step save lock, stale response after changing lab session and failed save recovery')
    let finishReadings, finishMessages, finishSave
    sessionApi.getData = () => new Promise(resolve => { finishReadings = resolve })
    sessionApi.messages = () => new Promise(resolve => { finishMessages = resolve })
    sessionApi.submitData = () => new Promise(resolve => { finishSave = resolve })
    const oldReadings = store.loadSessionData()
    const oldMessages = store.loadMessages()
    const oldSave = store.submitStepData({ value: 4 }, { runCorrection: false })
    store.session = { id: 6, activeStep: 1 }
    store.messages = [{ role: 'user', text: '新会话' }]
    store.sessionDataByStep = { 1: { rows: [{ value: 9 }] } }
    finishReadings({ data: {} })
    finishMessages({ data: [] })
    finishSave({ data: {} })
    await Promise.all([oldReadings, oldMessages, oldSave])
    assert.equal(store.session.id, 6)
    assert.equal(store.sessionDataByStep[1].rows[0].value, 9)
    assert.equal(store.messages[0].text, '新会话')
    console.log('PASS: late data and message responses cannot replace a different lab session at the same step')
  } finally {
    scope.stop()
  }
  console.log('PASS: welcome layouts, AI notices, contextual questions, read-only archive, restore, retry and stale results')
} finally {
  await server?.close()
  await rm(cacheDir, { recursive: true, force: true })
}
