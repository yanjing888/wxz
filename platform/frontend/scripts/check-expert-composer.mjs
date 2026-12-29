import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSSRApp, h, onServerPrefetch, reactive } from 'vue'
import { renderToString } from '@vue/server-renderer'

const cacheDir = await mkdtemp(join(tmpdir(), 'wxz-composer-'))
let server
try {
  server = await createServer({
    configFile: false, cacheDir, plugins: [vue()], appType: 'custom',
    server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }
  })
  const { default: Composer } = await server.ssrLoadModule('/src/components/chat/ExpertComposer.vue')
  const render = props => renderToString(createSSRApp({
    render: () => h(Composer, { mode: 'ask', submitMessage: () => assert.fail('Unrequested send'), ...props })
  }))
  function findButton(html, name) {
    const button = html.match(new RegExp('<button[^>]*aria-label="' + name + '"[^>]*>'))
    assert.ok(button, name)
    return button[0]
  }
  const normal = await render({})
  const embedded = await render({ embedded: true, stepId: 2, readOnly: true })
  for (const name of ['专家设置', '选择专家资源', '添加附件', '新对话', '快捷提问', '语音输入']) {
    assert.doesNotMatch(findButton(normal, name), / disabled\b/)
    assert.match(findButton(embedded, name), / disabled\b/)
  }
  assert.match(findButton(normal, '发送'), / disabled\b/)
  assert.match(normal, /maxlength="16000"/)
  assert.match(normal, /aria-label="上下文使用，首次回复后/)
  assert.match(normal, /和物理专家说点什么/)
  assert.doesNotMatch(normal, /带上本步正式读数/)
  assert.match(embedded, /带上本步正式读数/)
  assert.match(embedded, /仅可查看历史对话/)
  const limits = { maxFiles: 10, maxFileBytes: 10485760 }
  const classroom = await render({ stepId: 3, capabilities: { ...limits, modes: ['ask'] } })
  assert.match(classroom, /课堂仅开放 Ask，可读取图片、纯文本和 CSV/)
  assert.match(classroom, /不能运行命令解析二进制文件/)
  assert.match(classroom, /仅授权专家在本轮读取/)
  assert.match(classroom, /仅本轮，最近最多 10 条/)
  assert.doesNotMatch(await render({ capabilities: { ...limits, modes: ['ask', 'plan'] } }), /课堂仅开放 Ask/)
  const sending = await render({ sending: true })
  assert.doesNotMatch(findButton(sending, '停止生成'), / disabled\b/)
  assert.match(findButton(sending, '新对话'), / disabled\b/)
  assert.doesNotMatch(sending, /aria-label="发送"/)
  console.log('PASS: expert composer controls, empty input, reading context, read-only and cancellation')
  // Open the actual Vue menus in SSR. The simulated target has no browser DOM or network.
  async function renderMenu(menu, props, insideDialog = false) {
    const ssr = {}
    const modal = '#mock-simulation-mentor'
    const anchor = { closest: selector => insideDialog && selector === 'dialog[open]' ? modal : null }
    const html = await renderToString(createSSRApp({
      ...Composer,
      setup(p, ctx) {
        const editor = Composer.setup(p, ctx)
        if (menu === 'camera') {
          editor.textarea.value = anchor
          editor.cameraOpen.value = true
        } else {
          editor.openMenu(menu, { currentTarget: anchor })
        }
        return editor
      }
    }, { mode: 'ask', submitMessage: () => assert.fail('Menu must not submit'), ...props }), ssr)
    // An open native dialog makes other body children inert. Return only the simulated dialog's content.
    if (insideDialog) return ssr.teleports?.[modal] || ''
    return html + Object.values(ssr.teleports || {}).join('')
  }
  for (const props of [
    {}, { stepId: 1, collection: { manualEntry: false } },
    { stepId: 3, collection: { simulatedDevice: true, manualEntry: false } }
  ]) {
    assert.doesNotMatch(await renderMenu('settings', props), /带上本步正式读数|带上本轮仿真进度/)
  }
  const manual = await renderMenu('settings', { stepId: 3, collection: { manualEntry: true } })
  assert.match(manual, /带上本步正式读数/)
  assert.doesNotMatch(manual, /带上本轮仿真进度/)
  const virtual = await renderMenu('settings', { simulation: true }, true)
  assert.match(virtual, /带上本轮仿真进度/)
  assert.doesNotMatch(virtual, /带上本步正式读数/)
  assert.match(await renderMenu('prompts', { simulation: true }, true), /单变量对照/)
  assert.match(await renderMenu('camera', { simulation: true }, true), /拍照上传/)
  const classroomModes = await renderMenu('modes', { capabilities: { modes: ['ask'] } })
  assert.match(classroomModes, /Ask模式/)
  assert.doesNotMatch(classroomModes, /Plan模式|Craft模式/)
  const allModes = await renderMenu('modes', { capabilities: { modes: ['ask', 'plan', 'craft'] } })
  for (const mode of ['Ask模式', 'Plan模式', 'Craft模式']) assert.ok(allModes.includes(mode))
  console.log('PASS: mocked SSR menus distinguish manual steps, setup, simulation and allowed modes')
  const craft = { ...limits, modes: ['ask', 'plan', 'craft'], mcpServers: [{ id: 'wxz-data' }] }
  const lab = { mode: 'craft', capabilities: craft, labSessionId: 8, stepId: 3,
    collection: { manualEntry: true, autoCapture: true, stationRevision: 'fixture-1' } }
  const simulation = { mode: 'craft', capabilities: craft, simulation: true, attemptId: 'attempt-1' }
  assert.match(await render(lab), /按需使用.*未授权/)
  const access = await renderMenu('access', lab)
  assert.match(access, /读取正式读数/)
  assert.match(access, /允许仪器自动拍照/)
  assert.match(access, /第 3 步，每轮最多拍 1 张，照片可能自动发送给导师/)
  assert.doesNotMatch(access, /读取仿真进度摘要|type="checkbox"[^>]*checked/)
  const progressMenu = await renderMenu('access', simulation, true)
  assert.match(progressMenu, /读取仿真进度摘要/)
  assert.doesNotMatch(progressMenu, /读取正式读数|自动拍照/)
  const noStation = await renderMenu('access', { ...lab,
    collection: { manualEntry: true, autoCaptureReason: '请先确认工位。' } })
  assert.match(noStation, /请先确认工位。.*手动添加照片/)
  assert.doesNotMatch(noStation, /允许仪器自动拍照/)
  for (const overrides of [
    { mode: 'ask' }, { mode: 'plan' }, { active: false }, { readOnly: true }, { labSessionId: undefined },
    { capabilities: { ...craft, mcpServers: [] } }, { collection: { manualEntry: false, autoCapture: true } }
  ]) assert.doesNotMatch(await render({ ...lab, ...overrides }), /access-trigger/)
  console.log('PASS: on-demand entry, separate camera consent and manual fallback only appear in compatible contexts')
  // Run against reactive props while SSR's synchronous watchers are still active.
  async function exerciseGrants(scope, check) {
    const turns = []
    await renderToString(createSSRApp({
      ...Composer,
      setup(props, context) {
        const current = reactive({ ...props, collection: { ...props.collection } })
        const editor = Composer.setup(current, context)
        onServerPrefetch(async () => {
          const send = async options => {
            const prompt = '不要自动替我选择，只解释原理。'
            editor.text.value = prompt
            assert.equal(await editor.submit(), true)
            assert.equal(turns.at(-1).message, prompt)
            assert.deepEqual(turns.at(-1).options, options)
          }
          assert.equal(await editor.submit(), false)
          await send({})
          await check(current, editor, send)
        })
        return editor
      }
    }, { ...scope, submitMessage(value) { turns.push(value); return true } }))
  }
  await exerciseGrants(lab, async (current, editor, send) => {
    const { grants, selection } = editor
    const photo = { autoCapture: true, autoCaptureRevision: 'fixture-1' }
    grants.value.autoReadings = true
    assert.equal(await editor.submit(), false)
    editor.includeReadings.value = true
    await send({ includeReadings: true, autoReadings: true })
    await send({ autoReadings: true })
    grants.value.autoCapture = true
    await send({ autoReadings: true, ...photo })
    grants.value.autoReadings = false
    await send(photo)
    current.collection.stationRevision = 'fixture-2'
    await send({})
    grants.value.autoCapture = true
    grants.value.autoReadings = true
    current.stepId = 4
    current.stepId = 3
    await send({ autoReadings: true })
    grants.value.autoCapture = true
    selection.value.mcpServers = []
    await send({ mcpServers: [] })
    delete selection.value.mcpServers
    await send({})
    editor.toggleResource('mcpServers', 'wxz-data', true)
    grants.value.autoReadings = true
    await send({ mcpServers: ['wxz-data'], autoReadings: true })
    delete selection.value.mcpServers
    current.labSessionId = 9
    await send({})
    grants.value.autoReadings = true
    current.active = false
    current.active = true
    await send({})
    grants.value.autoCapture = true
    current.collection.autoCapture = false
    current.collection.autoCapture = true
    await send({})
    grants.value.autoReadings = true
    editor.conversationMode.value = 'ask'
    await send({})
    editor.conversationMode.value = 'craft'
    await send({})
  })
  await exerciseGrants(simulation, async (current, editor, send) => {
    editor.grants.value = { autoReadings: true, autoCapture: true, autoSimulationProgress: true }
    editor.includeProgress.value = true
    await send({ autoSimulationProgress: true, includeSimulationProgress: true })
    await send({ autoSimulationProgress: true })
    current.attemptId = 'attempt-2'
    await send({})
    editor.grants.value.autoSimulationProgress = true
    current.active = false
    current.active = true
    await send({})
  })
  console.log('PASS: explicit, scoped Craft grants survive one-turn sharing and clear on mode, connector, account scope or station changes')
  // Pause the actual submit handler before upload/stream completion, without a live service.
  let state, payload, finish
  const TestComposer = {
    ...Composer,
    setup(props, context) {
      state = Composer.setup(props, context)
      return state
    }
  }
  for (const embedded of [false, true]) {
    await renderToString(createSSRApp(TestComposer, {
      mode: 'ask', embedded, stepId: embedded ? 2 : 0,
      submitMessage(value) {
        payload = value
        return new Promise(resolve => { finish = resolve })
      }
    }))
    const original = '  请检查读数。\n'
    state.text.value = original
    state.drafts.value = [{ path: '读数.csv', file: new File(['3.5'], '读数.csv') }]
    state.includeReadings.value = embedded
    const first = state.submit()
    assert.equal(state.text.value, '')
    assert.equal(payload.message, original.trim())
    assert.equal(payload.drafts[0].path, '读数.csv')
    assert.equal(!!payload.options.includeReadings, embedded)
    assert.equal(await state.submit(), false)
    finish(false)
    assert.equal(await first, false)
    assert.equal(state.text.value, original)
    assert.equal(state.drafts.value[0].path, '读数.csv')
    assert.equal(state.includeReadings.value, embedded)
    const retry = state.submit()
    assert.equal(state.text.value, '')
    state.text.value = '下一条问题'
    finish(true)
    assert.equal(await retry, true)
    assert.equal(state.text.value, '下一条问题')
    assert.equal(state.drafts.value.length, 0)
    assert.equal(state.includeReadings.value, false)
    const interrupted = state.submit()
    state.text.value = '新的草稿'
    finish(false)
    assert.equal(await interrupted, false)
    assert.equal(state.text.value, '新的草稿')
  }
  console.log('PASS: immediate clear, duplicate send prevention, draft recovery and retry in both expert views')
  await renderToString(createSSRApp({
    ...Composer,
    setup(props, context) {
      const current = reactive({ ...props })
      const editor = Composer.setup(current, context)
      editor.includeReadings.value = true
      editor.text.value = '待补充问题'
      editor.drafts.value = [{ path: '旧步骤照片.jpg', file: new File(['mock'], '旧步骤照片.jpg') }]
      editor.cameraOpen.value = true
      current.stepId = 3
      assert.equal(editor.text.value, '待补充问题')
      assert.equal(editor.drafts.value.length, 0)
      assert.equal(editor.cameraOpen.value, false)
      assert.match(editor.notice.value, /附件已移除/)
      current.stepId = 2
      assert.equal(editor.includeReadings.value, false)
      editor.includeReadings.value = true
      current.labSessionId = 12
      assert.equal(editor.includeReadings.value, false)
      return editor
    }
  }, { mode: 'ask', labSessionId: 11, stepId: 2, submitMessage: () => assert.fail('Unrequested send') }))
  console.log('PASS: changing steps or lab sessions clears reading consent even when returning to the original step')
  const virtualTurns = []
  await renderToString(createSSRApp(TestComposer, {
    mode: 'ask', simulation: true,
    submitMessage(value) { virtualTurns.push(value); return true }
  }))
  assert.equal(state.includeProgress.value, false)
  assert.equal(await state.submit(), false)
  state.includeProgress.value = true
  assert.equal(await state.submit(), true)
  assert.match(virtualTurns[0].message, /仿真摘要/)
  assert.deepEqual(virtualTurns[0].options, { includeSimulationProgress: true })
  assert.equal(state.includeProgress.value, false)
  state.text.value = '再解释一下'
  assert.equal(await state.submit(), true)
  assert.deepEqual(virtualTurns[1].options, {})
  console.log('PASS: mocked simulation summary requires explicit one-turn consent and cannot grant lab readings')
  const { default: Usage } = await server.ssrLoadModule('/src/components/chat/ExpertContextUsage.vue')
  const renderRing = (usedTokens, context) => renderToString(createSSRApp({
    ...Usage,
    setup(props, context) {
      const ring = Usage.setup(props, context)
      ring.usage.value = { usedTokens, maxTokens: 1000000, segments: [{ key: 'skills', tokens: 3000 }] }
      ring.trigger.value = {}
      ring.open.value = true
      return ring
    }
  }), context)
  const usageContext = {}
  assert.match(await renderRing(26444, usageContext), /上下文使用，已用 3%/)
  assert.match(usageContext.teleports.body, /~3k/)
  assert.doesNotMatch(usageContext.teleports.body, /1,000,000|1000000|26,444/)
  assert.match(await renderRing(400), /上下文使用，已用 1%/)
  assert.match(await renderRing(1200000), /上下文使用，已用 100%/)
  console.log('PASS: context ring uses the latest model window and bounds its percentage')
  const { default: Activity } = await server.ssrLoadModule('/src/components/chat/ExpertActivity.vue')
  const renderActivity = message => renderToString(createSSRApp({ render: () => h(Activity, { message }) }))
  const thought = { kind: 'thinking', id: 'thinking-1', text: '模拟思考内容' }
  const tool = { kind: 'tool_started', id: 'tool-1', label: '读取测量文件', status: '运行中' }
  const thinking = await renderActivity({ streaming: true, thinking: true, activity: [thought] })
  assert.match(thinking, /正在思考/)
  assert.match(thinking, /aria-expanded="false"/)
  assert.doesNotMatch(thinking, /模拟思考内容|工具调用/)
  const toolOnly = await renderActivity({ streaming: true, activity: [tool] })
  assert.match(toolOnly, /正在调用 · 读取测量文件/)
  assert.doesNotMatch(toolOnly, /思考/)
  const restored = await renderActivity({ streaming: false, activity: [thought, { ...tool, status: '失败' }] })
  assert.match(restored, /深度思考/)
  assert.match(restored, /工具调用 1 次 · 失败/)
  assert.equal(restored.match(/aria-expanded="false"/g).length, 2)
  assert.doesNotMatch(restored, /模拟思考内容|正在思考/)
  console.log('PASS: collapsed live and restored reasoning, independent tool status')
} finally {
  await server?.close()
  await rm(cacheDir, { recursive: true, force: true })
}
