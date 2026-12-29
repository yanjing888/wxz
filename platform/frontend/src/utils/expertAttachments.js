// Folder pickers may include hidden files and local credentials. Never read their contents.
const privatePart = /^(?:\.|__MACOSX$|node_modules$|desktop\.ini$|thumbs\.db$|id_(?:rsa|dsa|ed25519|ecdsa)(?:$|\.)|(?:secrets?|credentials?|passwords?)(?:$|\.))|\.(?:pem|key|p12|pfx|jks|keystore|kdbx)$/i

export function prepareExpertFiles(files, current, { maxFileBytes, maxFiles }) {
  const accepted = []
  const seen = new Set(current.map(item => item.path.toLowerCase()))
  let skipped = 0
  let tooLarge = 0
  for (const file of files) {
    const path = (file.webkitRelativePath || file.name).replaceAll('\\', '/')
    const parts = path.split('/')
    if (!file.size || parts.at(-1) !== file.name || parts.some(part => !part || privatePart.test(part) || /[:\u0000-\u001f]/.test(part))
        || seen.has(path.toLowerCase())) {
      skipped++
    } else if (file.size > maxFileBytes) {
      tooLarge++
    } else {
      if (current.length + accepted.length >= maxFiles) {
        return { accepted: [], notice: '一次最多添加 ' + maxFiles + ' 个文件，请分批选择。本次未添加文件。' }
      }
      seen.add(path.toLowerCase())
      accepted.push({ file, path })
    }
  }
  const messages = []
  if (skipped) messages.push('已跳过 ' + skipped + ' 个空白、重复、隐藏或敏感文件')
  if (tooLarge) messages.push(tooLarge + ' 个文件超过大小限制')
  return { accepted, notice: messages.join('，') }
}

export function formatFileSize(bytes) {
  return bytes >= 1048576 ? Number((bytes / 1048576).toFixed(1)) + ' MB' : Math.ceil(bytes / 1024) + ' KB'
}

// Successful uploads are scoped to this draft and conversation. A retry resumes at the first failed file.
export async function uploadExpertFiles(drafts, { conversationId, labSessionId }, signal, upload, onProgress) {
  const ids = []
  for (const item of drafts) {
    signal.throwIfAborted()
    if (!item.id) {
      onProgress(ids.length + 1, item.path)
      const form = new FormData()
      form.append('file', item.file)
      form.append('relativePath', item.path)
      form.append('conversationId', conversationId)
      if (labSessionId) form.append('labSessionId', String(labSessionId))
      const { data } = await upload(form, signal)
      if (!data?.id) throw new Error('未收到文件编号，请重试')
      item.id = data.id
    }
    ids.push(item.id)
  }
  return ids
}
