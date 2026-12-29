import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { default: Picker } = await server.ssrLoadModule('/src/components/chat/AssistantPicker.vue')
  const render = props => renderToString(createSSRApp({ render: () => h(Picker, props) }))
  const offline = await render({ modelValue: 'dify', expertAvailable: false, expertUnavailableReason: '未配置 expertId' })
  assert.equal(offline.match(/title="未配置 expertId"/g)?.length, 1)
  assert(offline.includes('实验助教') && offline.includes('物理专家'), 'Both assistants remain visible without expert configuration')
  assert.equal((offline.match(/<button/g) || []).length, 2, 'Rename the existing expert without creating another entry')
  assert(offline.includes('暂不可用'))
  assert.equal((offline.match(/ disabled(?:[ >])/g) || []).length, 1, 'Only expert selection is disabled')
  const online = await render({ modelValue: 'octop', expertAvailable: true })
  assert(online.includes('物理专家') && !online.includes('专家顾问'))
  assert(!online.includes('暂不可用'))
  assert(!/ disabled(?:[ >])/.test(online))
  assert(online.includes('aria-pressed="true"'))
  const busy = await render({ modelValue: 'dify', expertAvailable: true, disabled: true })
  assert.equal((busy.match(/ disabled(?:[ >])/g) || []).length, 2)
  console.log('PASS: both assistants visible, expert unavailable state, online selection and busy controls')
} finally { await server.close() }
