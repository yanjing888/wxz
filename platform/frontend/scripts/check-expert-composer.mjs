import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSSRApp, h } from 'vue'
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
  assert.match(normal, /和物理专家说点什么/)
  assert.doesNotMatch(normal, /带上本步正式读数/)
  assert.match(embedded, /带上本步正式读数/)
  assert.match(embedded, /仅可查看历史对话/)
  const sending = await render({ sending: true })
  assert.doesNotMatch(findButton(sending, '停止生成'), / disabled\b/)
  assert.match(findButton(sending, '新对话'), / disabled\b/)
  assert.doesNotMatch(sending, /aria-label="发送"/)
  console.log('PASS: expert composer controls, empty input, reading context, read-only and cancellation')
} finally {
  await server?.close()
  await rm(cacheDir, { recursive: true, force: true })
}
