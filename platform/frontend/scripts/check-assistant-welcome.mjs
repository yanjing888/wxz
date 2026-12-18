import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSSRApp, effectScope, h, nextTick, reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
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
  assert.match(welcome, /lab-mascot/)
  const expert = await render(await load('stage/PhysicsWelcome'))
  assert.match(expert, /@物理专家/)
  assert.match(expert, /expert-wave/)
  assert.equal(expert.match(/<button/g)?.length, 6)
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
  const archive = await render(RightPanel, { ...context, readOnly: true, archiveBrowseEnabled: true, showArchived: true })
  assert.doesNotMatch(archive, /assistant-empty|本地欢迎语|干涉环/)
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
  } finally {
    scope.stop()
  }
  console.log('PASS: welcome layouts, contextual questions, read-only archive, restore, retry and stale results')
} finally {
  await server?.close()
  await rm(cacheDir, { recursive: true, force: true })
}
