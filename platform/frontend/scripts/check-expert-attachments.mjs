import assert from 'node:assert/strict'
import { prepareExpertFiles, uploadExpertFiles } from '../src/utils/expertAttachments.js'

function local(path, content = '1') {
  const file = new File([content], path.split('/').at(-1))
  Object.defineProperty(file, 'webkitRelativePath', { value: path })
  return file
}

const limits = { maxFiles: 3, maxFileBytes: 4 }
const { accepted, notice } = prepareExpertFiles([
  local('牛顿环/测量 A/1.csv'), local('牛顿环/测量 B/1.csv'), local('牛顿环/测量 B/1.CSV'),
  local('牛顿环/.env'), local('牛顿环/.git/config'), local('牛顿环/credentials.json'),
  local('牛顿环/a.pem'), local('牛顿环/../abc'), local('牛顿环/空.txt', ''), local('large.jpg', '12345')
], [], limits)
assert.deepEqual(accepted.map(item => item.path), ['牛顿环/测量 A/1.csv', '牛顿环/测量 B/1.csv'])
assert.ok(notice.includes('大小限制'))
assert.deepEqual(prepareExpertFiles([local('a'), local('b')], accepted, limits).accepted, [])

const session = { conversationId: '0b0d710a-2b43-401a-a28d-44608ddf1f03', labSessionId: 91 }
const abort = new AbortController()
const uploads = []
async function upload(form, signal) {
  assert.equal(signal, abort.signal)
  assert.equal(form.get('conversationId'), session.conversationId)
  assert.equal(form.get('labSessionId'), '91')
  assert.equal(form.get('file').name, '1.csv')
  uploads.push(form.get('relativePath'))
  if (uploads.length === 2) throw new Error('offline')
  return { data: { id: String(uploads.length) } }
}
const send = () => uploadExpertFiles(accepted, session, abort.signal, upload, () => {})
await assert.rejects(send(), /offline/)
assert.deepEqual(await send(), ['1', '3'])
assert.deepEqual(uploads, ['牛顿环/测量 A/1.csv', '牛顿环/测量 B/1.csv', '牛顿环/测量 B/1.csv'])
abort.abort()
await assert.rejects(send(), { name: 'AbortError' })
assert.equal(uploads.length, 3)
console.log('PASS: nested relative paths, exclusions, limits, session scope, retry and abort')
