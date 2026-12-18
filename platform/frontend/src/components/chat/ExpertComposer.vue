<template>
  <div class="expert-composer" :class="{ embedded }">
    <div class="input-surface" :class="{ active: menu }">
      <div v-if="progress || voiceMessage || notice" role="status" class="input-notice">
        <span>{{ progress || voiceMessage || notice }}</span>
        <button v-if="voiceActive" type="button" @click="voice?.cancel()">取消</button>
      </div>
      <div v-if="drafts.length || includeReadings" class="drafts">
        <button v-if="drafts.length" type="button" class="draft" :disabled="disabled" @click="attachmentDialog.showModal()">
          <img v-if="drafts[0].preview" :src="drafts[0].preview" alt="" class="h-7 w-7 rounded object-cover" />
          <ExpertIcon v-else name="file" />
          <span class="truncate">{{ drafts[0].path }}</span>
          <span v-if="drafts.length > 1" class="shrink-0">等 {{ drafts.length }} 个文件</span>
        </button>
        <button v-if="includeReadings" type="button" class="draft" :disabled="disabled" aria-label="移除本步正式读数" @click="includeReadings = false">
          第 {{ stepId }} 步正式读数 ×
        </button>
      </div>
      <textarea ref="textarea" v-model="text" :disabled="disabled" :maxlength="limit" rows="2"
        aria-label="向专家提问" :placeholder="placeholder" @paste="pasteFiles" @keydown="onKeydown" />
      <div class="toolbar">
        <div class="controls">
          <button type="button" class="circle" title="对话模式与实验工具" aria-label="专家设置" aria-haspopup="dialog"
            :aria-expanded="menu === 'settings' || menu === 'modes'" :disabled="disabled" @click="openMenu('settings', $event)">
            <ExpertIcon name="plus" />
          </button>
          <button type="button" class="circle" :class="{ customized }" title="技能、知识库和连接器" aria-label="选择专家资源"
            aria-haspopup="dialog" :aria-expanded="menu === 'resources'" :disabled="disabled" @click="openMenu('resources', $event)">
            <ExpertIcon name="bolt" />
          </button>
          <button type="button" class="circle" title="添加图片、文件或文件夹" aria-label="添加附件"
            aria-haspopup="dialog" :aria-expanded="menu === 'files'" :disabled="disabled" @click="openMenu('files', $event)">
            <ExpertIcon name="clip" />
          </button>
        </div>
        <div class="controls">
          <span class="count" :class="{ nearing: text.length >= limit * .9 }"
            :style="{ '--used': text.length / limit * 100 + '%' }" :title="text.length + ' / ' + limit + ' 字'">{{ text.length }}</span>
          <button type="button" class="circle" title="新对话" aria-label="新对话" :disabled="disabled || voiceActive" @click="$emit('new-conversation')">
            <ExpertIcon name="chat" />
          </button>
          <button type="button" class="circle" title="快捷提问" aria-label="快捷提问" aria-haspopup="dialog"
            :aria-expanded="menu === 'prompts'" :disabled="disabled" @click="openMenu('prompts', $event)">
            <ExpertIcon name="wand" />
          </button>
          <ExpertVoice ref="voice" class="circle" :disabled="disabled" @text="insertPrompt" @status="updateVoice" />
          <button v-if="sending" type="button" class="send stop" title="停止生成" aria-label="停止生成" @click="$emit('stop')">
            <ExpertIcon name="stop" />
          </button>
          <button v-else type="button" class="send" title="发送（Enter）" aria-label="发送" :disabled="!canSend" @click="submit">
            <ExpertIcon name="send" />
          </button>
        </div>
      </div>
    </div>
    <input ref="filesInput" hidden type="file" multiple :disabled="disabled || !canAttach" @change="chooseFiles" />
    <input ref="folderInput" hidden type="file" webkitdirectory multiple :disabled="disabled || !canAttach" @change="chooseFiles" />
  </div>

  <ExpertPopover v-if="menu" :key="menu" :anchor="anchor" :width="menuInfo[menu].width"
    :label="menuInfo[menu].label" @close="menu = ''">
    <template v-if="menu === 'settings'">
      <button type="button" class="row" @click="menu = 'modes'">
        <ExpertIcon name="mode" /> 对话模式 <span class="value">{{ activeMode.label }}模式</span> <ExpertIcon name="right" />
      </button>
      <label v-if="capabilities" class="row">
        <ExpertIcon name="thinking" /> 深度思考
        <select v-model="reasoningMode" aria-label="深度思考" class="value">
          <option value="">开启（默认）</option>
          <option value="auto">自动</option>
          <option value="disabled">关闭</option>
        </select>
      </label>
      <button v-else type="button" class="row" @click="retry">仅支持 Ask，重新获取专家配置</button>
      <label v-if="stepId" class="row">
        <ExpertIcon name="readings" />
        <span>带上本步正式读数<small>仅本次，最近 10 条</small></span>
        <input v-model="includeReadings" type="checkbox" class="value" />
      </label>
      <button v-if="canAttach" type="button" class="row" @click="openCamera">
        <ExpertIcon name="camera" /> 拍照
      </button>
    </template>
    <template v-else-if="menu === 'modes'">
      <button type="button" class="row" @click="menu = 'settings'"><ExpertIcon name="left" /> 对话模式</button>
      <button v-for="mode in modes" :key="mode.value" type="button" class="row"
        :aria-pressed="conversationMode === mode.value" @click="selectMode(mode.value)">
        <span>{{ mode.label }}模式<small>{{ mode.hint }}</small></span>
        <ExpertIcon v-if="conversationMode === mode.value" name="check" class="value" />
      </button>
    </template>
    <template v-else-if="menu === 'files'">
      <template v-if="canAttach">
        <button type="button" class="row" @click="pick(filesInput)"><ExpertIcon name="file" /> 文件</button>
        <button type="button" class="row" :disabled="!folderSupported" @click="pick(folderInput)"><ExpertIcon name="folder" /> 文件夹</button>
        <small v-if="!folderSupported">当前浏览器请使用多选文件。</small>
      </template>
      <p v-else-if="capabilities" class="px-2 py-1">当前专家未开放文件上传。</p>
      <button v-else type="button" class="row" @click="retry">重新获取专家配置</button>
    </template>
    <template v-else-if="menu === 'prompts'">
      <button v-for="prompt in suggestions" :key="prompt" type="button" class="row" @click="insertPrompt(prompt)">{{ prompt }}</button>
    </template>
    <div v-else-if="menu === 'resources'" class="resources">
      <header><strong>专家资源</strong><button type="button" @click="closeMenu">完成</button></header>
      <p v-if="!capabilities">未能获取配置，<button type="button" @click="retry">重试</button></p>
      <template v-else>
        <small>默认跟随专家配置，自选仅用于当前对话。</small>
        <fieldset v-for="group in resources" :key="group.field">
          <legend>{{ group.label }}</legend>
          <small v-if="!group.items.length">暂未配置</small>
          <template v-else>
            <div class="flex flex-wrap items-center gap-2 py-1">
              <small>{{ selection[group.field] ? '已选 ' + selection[group.field].length + ' 项' : '跟随专家' }}</small>
              <button type="button" @click="delete selection[group.field]">恢复默认</button>
              <button type="button" @click="selection[group.field] = []">清空</button>
            </div>
            <label v-for="item in group.items" :key="item.id" class="row">
              <input type="checkbox" :checked="selection[group.field]?.includes(item.id)" @change="toggleResource(group.field, item.id, $event.target.checked)" />
              {{ item.name }}
            </label>
          </template>
        </fieldset>
      </template>
    </div>
  </ExpertPopover>

  <dialog ref="attachmentDialog" class="expert-dialog" aria-label="添加实验资料">
    <header><strong>添加实验资料</strong><button type="button" @click="attachmentDialog.close()">完成</button></header>
    <p>演示共用专家工作区，请勿上传隐私资料。核对后点击发送才会上传。</p>
    <div v-if="canAttach" class="flex flex-wrap gap-2">
      <button type="button" class="control" @click="openCamera">拍照</button>
      <button type="button" class="control" @click="filesInput.click()">图片或文件</button>
      <button type="button" class="control" :disabled="!folderSupported" @click="folderInput.click()">文件夹</button>
      <small>最多 {{ capabilities.maxFiles }} 个文件，单个不超过 {{ formatFileSize(capabilities.maxFileBytes) }}。请先检查文件夹内容。{{ folderSupported ? '' : '当前浏览器请使用多选文件。' }}</small>
    </div>
    <p v-else-if="capabilities">当前专家未开放文件上传。</p>
    <p v-else>暂时无法上传文件。<button type="button" @click="$emit('retry')">重新获取专家配置</button></p>
    <label v-if="stepId" class="flex items-center gap-2 border-t pt-3">
      <input v-model="includeReadings" type="checkbox" />
      带上本步正式读数
      <small>仅本次，最近 10 条</small>
    </label>
    <p v-if="notice" role="status" class="text-amber-800">{{ notice }}</p>
    <template v-if="drafts.length">
      <div class="flex justify-between border-t pt-3">
        <strong>已选 {{ drafts.length }} 个文件 · {{ totalSize }}</strong>
        <button type="button" @click="clearFiles">全部移除</button>
      </div>
      <ul class="max-h-[36vh] overflow-y-auto">
        <li v-for="(item, index) in drafts" :key="item.path" class="flex items-center gap-2 py-1">
          <button v-if="item.preview" type="button" class="shrink-0" :aria-label="'预览 ' + item.path" @click="showPreview(item)">
            <img loading="lazy" :src="item.preview" alt="" class="h-11 w-11 rounded object-cover" />
          </button>
          <span class="min-w-0 flex-1 break-all">{{ item.path }} <small>{{ formatFileSize(item.file.size) }}</small></span>
          <button type="button" class="shrink-0" :aria-label="'移除 ' + item.path" @click="removeFile(index)">移除</button>
        </li>
      </ul>
    </template>
  </dialog>
  <dialog ref="imageDialog" class="expert-dialog" aria-label="预览图片" @close="preview = null">
    <header><strong>预览图片</strong><button type="button" @click="imageDialog.close()">返回</button></header>
    <img v-if="preview" :src="preview.preview" :alt="preview.path" class="max-h-[70vh] w-full object-contain" />
  </dialog>
  <TabletCameraCapture :visible="cameraOpen" @close="cameraOpen = false" @captured="addPhoto" />

</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import ExpertIcon from './ExpertIcon.vue'
import ExpertPopover from './ExpertPopover.vue'
import ExpertVoice from './ExpertVoice.vue'
import TabletCameraCapture from '../camera/TabletCameraCapture.vue'
import { formatFileSize, prepareExpertFiles } from '../../utils/expertAttachments'

const props = defineProps({
  capabilities: Object,
  embedded: Boolean,
  readOnly: Boolean,
  loading: Boolean,
  sending: Boolean,
  progress: String,
  stepId: Number,
  submitMessage: { type: Function, required: true }
})
const conversationMode = defineModel('mode', { type: String, required: true })
const emit = defineEmits(['stop', 'retry', 'edit-files', 'new-conversation'])

const suggestions = computed(() => [props.stepId ? '这一步要检查哪些操作？' : '怎样理解实验原理？', '怎样判断读数是否可靠？'])
const canAttach = computed(() => props.capabilities?.maxFiles > 0 && props.capabilities?.maxFileBytes > 0)
const text = ref('')
const textarea = ref(null)
const voice = ref(null)
const voiceMessage = ref('')
const voiceActive = ref(false)
const submitting = ref(false)
const limit = 16000
const disabled = computed(() => props.readOnly || props.loading || props.sending || submitting.value)
const canSend = computed(() => !disabled.value && !voiceActive.value && !!(text.value.trim() || drafts.value.length || includeReadings.value))
const placeholder = computed(() => {
  if (props.readOnly) return '实验已结束，仅可查看历史对话'
  if (props.loading) return '正在准备专家对话…'
  if (props.sending) return '正在处理，可随时停止'
  return props.embedded ? '描述现场现象，或附上仪器照片和数据…' : '和物理专家说点什么吧～'
})

const menu = ref('')
const anchor = shallowRef(null)
const menuInfo = {
  settings: { label: '专家设置', width: 278 },
  modes: { label: '对话模式', width: 274 },
  files: { label: '添加附件', width: 122 },
  resources: { label: '专家资源', width: 316 },
  prompts: { label: '快捷提问', width: 244 }
}

function openMenu(name, event) {
  anchor.value = event.currentTarget
  menu.value = menu.value === name || (name === 'settings' && menu.value === 'modes') ? '' : name
}

function closeMenu() {
  menu.value = ''
  anchor.value?.focus({ preventScroll: true })
}

function selectMode(mode) {
  conversationMode.value = mode
  closeMenu()
}

function retry() {
  closeMenu()
  emit('retry')
}

function pick(input) {
  closeMenu()
  input.click()
}

function updateVoice(message, active) {
  voiceMessage.value = message
  voiceActive.value = active
}

function insertPrompt(prompt) {
  if (disabled.value || !prompt?.trim()) return false
  menu.value = ''
  const merged = text.value.trim() ? text.value.trimEnd() + '\n' + prompt : prompt
  if (merged.length > limit) {
    notice.value = '内容超过 16000 字，请先缩短问题。'
    return false
  }
  text.value = merged
  nextTick(() => {
    textarea.value?.focus()
    textarea.value?.setSelectionRange(merged.length, merged.length)
  })
  return true
}

function onKeydown(event) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault()
    submit()
  }
}

watch(text, () => {
  if (!textarea.value) return
  textarea.value.style.height = 'auto'
  textarea.value.style.height = textarea.value.scrollHeight + 'px'
  if (!voiceActive.value) voiceMessage.value = ''
}, { flush: 'post' })
watch(disabled, value => { if (value) menu.value = '' })

const reasoningMode = ref('')
const selection = ref({})
const customized = computed(() => Object.keys(selection.value).length > 0)
const modes = computed(() => [
  { value: 'ask', label: 'Ask', hint: '解答原理、读数与现场操作问题。' },
  { value: 'plan', label: 'Plan', hint: '先梳理排查步骤和分析方案。' },
  { value: 'craft', label: 'Craft', hint: '按专家权限调用工具、处理数据和文件。' }
].filter(mode => (props.capabilities?.modes || ['ask']).includes(mode.value)))
const activeMode = computed(() => modes.value.find(mode => mode.value === conversationMode.value) || modes.value[0])
const resources = computed(() => [
  { field: 'skills', label: '技能', items: props.capabilities?.skills || [] },
  { field: 'knowledgeBaseIds', label: '知识库', items: props.capabilities?.knowledgeBases || [] },
  { field: 'mcpServers', label: '连接器（MCP）', items: props.capabilities?.mcpServers || [] }
])

function toggleResource(field, id, checked) {
  const current = selection.value[field] || []
  selection.value[field] = checked ? [...current, id] : current.filter(key => key !== id)
}

const attachmentDialog = ref(null)
const imageDialog = ref(null)
const preview = ref(null)
const filesInput = ref(null)
const folderInput = ref(null)
const folderSupported = typeof document !== 'undefined' && 'webkitdirectory' in document.createElement('input')
const cameraOpen = ref(false)
const includeReadings = ref(false)
const drafts = ref([])
const notice = ref('')
const totalSize = computed(() => formatFileSize(drafts.value.reduce((sum, item) => sum + item.file.size, 0)))
watch(() => props.stepId, () => { includeReadings.value = false })

function showPreview(item) {
  preview.value = item
  imageDialog.value.showModal()
}

function openCamera() {
  menu.value = ''
  attachmentDialog.value.close()
  cameraOpen.value = true
}

function addPhoto(file) {
  cameraOpen.value = false
  addFiles([file])
}

function chooseFiles(event) {
  addFiles(event.target.files)
  event.target.value = ''
}

function pasteFiles(event) {
  if (!event.clipboardData?.files.length) return
  event.preventDefault()
  addFiles(event.clipboardData.files)
}

function addFiles(files) {
  if (disabled.value) return false
  if (!canAttach.value) {
    notice.value = props.capabilities ? '当前专家未开放文件上传。' : '暂时无法添加文件，请在附件中重新获取专家配置。'
    return false
  }
  emit('edit-files')
  const result = prepareExpertFiles(files, drafts.value, props.capabilities)
  notice.value = result.notice
  for (const item of result.accepted) {
    if (/^image\/(jpeg|png|gif|webp|bmp|avif)$/i.test(item.file.type)) item.preview = URL.createObjectURL(item.file)
    drafts.value.push(item)
  }
  if ((drafts.value.length || notice.value) && !attachmentDialog.value.open) attachmentDialog.value.showModal()
  return result.accepted.length > 0
}

function removeFile(index) {
  emit('edit-files')
  const [item] = drafts.value.splice(index, 1)
  if (item.preview) URL.revokeObjectURL(item.preview)
  notice.value = ''
}

function clearFiles() {
  emit('edit-files')
  for (const item of drafts.value) if (item.preview) URL.revokeObjectURL(item.preview)
  drafts.value = []
  notice.value = ''
}

async function submit() {
  if (!canSend.value) return false
  submitting.value = true
  const options = { ...selection.value }
  if (reasoningMode.value) options.reasoningMode = reasoningMode.value
  if (props.stepId && includeReadings.value) options.includeReadings = true
  const message = text.value.trim() || (drafts.value.length
    ? '请检查所附实验资料，指出需要在现场核对的细节和下一步建议。'
    : '请检查本步正式读数，指出异常和需要复测的地方。')
  notice.value = ''
  try {
    const sent = await props.submitMessage({ message, drafts: drafts.value, options })
    if (sent) {
      text.value = ''
      includeReadings.value = false
      clearFiles()
    }
    return sent
  } finally {
    submitting.value = false
  }
}

onBeforeUnmount(clearFiles)
defineExpose({ addFiles, insertPrompt })
</script>

<style scoped>
.expert-composer {
  container-type: inline-size;
  width: 100%;
  min-width: 0;
  flex: none;
  --size: 36px;
  --gap: 8px;
  --input-height: 78px;
  --pad: 16px;
}
.expert-composer.embedded { --input-height: 55px; --pad: 12px; }
.input-surface {
  background: #fff;
  border: 1px solid #e5e7ec;
  border-radius: 24px;
  padding: var(--pad) 12px 10px var(--pad);
  box-shadow: 0 8px 30px #17203309;
  transition: box-shadow .18s, border-color .18s;
}
.input-surface:focus-within, .input-surface.active {
  border-color: #f7cbd2;
  box-shadow: 0 0 0 4px #fae4e77a, 0 14px 42px #c352681f;
}
.input-surface textarea {
  display: block;
  border: none;
  outline: none;
  width: 100%;
  resize: none;
  background: transparent;
  line-height: 1.55;
  min-height: var(--input-height);
  max-height: min(220px, max(90px, 26vh));
  padding: 0 3px 6px 0;
  font-size: 14px;
  color: #172033;
}
.input-surface textarea::placeholder { color: #a5adbc; }
.input-notice, .drafts { display: flex; gap: 6px; margin-bottom: 8px; font-size: 12px; }
.input-notice { color: #935317; justify-content: space-between; overflow-wrap: anywhere; max-height: 58px; overflow: auto; }
.input-notice button { color: #bb425a; flex: none; }
.drafts { flex-wrap: wrap; }
.draft { @apply inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-line-soft px-2 py-1 text-ink-muted disabled:opacity-50; }
.toolbar, .controls { display: flex; align-items: center; gap: var(--gap); }
.toolbar { justify-content: space-between; flex-wrap: wrap; border-top: 1px solid #f6f1f3; padding-top: 10px; }
.controls:last-child { margin-left: auto; }
.circle, .send, .count {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
}
.circle { background: #f8f8fa; border: 1px solid #f0e8eb; color: #87909f; }
.circle:hover:enabled, .circle[aria-expanded=true], .circle[aria-pressed=true], .circle.customized { background: #fff0f3; color: #dd576d; border-color: #f5cad3; }
.circle:disabled { opacity: .48; }
.count {
  width: calc(var(--size) - 5px);
  height: calc(var(--size) - 5px);
  background: radial-gradient(circle closest-side, white calc(100% - 3px), transparent calc(100% - 2px)), conic-gradient(#ee8191 var(--used), #f2f3f5 0);
  font-size: 10px;
  font-weight: 600;
  color: #8d96a6;
}
.count.nearing { color: #ce3450; }
.send { border-radius: 12px; width: calc(var(--size) + 2px); height: calc(var(--size) + 2px); background: #f15f75; color: white; }
.send svg { width: 20px; height: 20px; }
.send:disabled { background: #eec5cd; }
.send:hover:enabled { background: #e04762; }
.stop { background: #fce2e8; color: #de5067; }
.stop svg { fill: currentColor; }
.stop:hover:enabled { color: white; }
.input-surface button:focus-visible, .row:focus-visible, .resources button:focus-visible { outline: 2px solid #eb8193; outline-offset: 2px; }
.row {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 40px;
  padding: 8px 10px;
  text-align: left;
  cursor: pointer;
  border-radius: 10px;
  overflow-wrap: anywhere;
}
.row:hover:enabled, label.row:hover { background: #f7f8fa; }
.row[aria-pressed=true] { color: #c83856; background: #fff3f5; }
.row:disabled { color: #a3aab3; }
.row .value { margin-left: auto; color: #7f8899; background: transparent; text-align: right; }
.row small, .resources small { display: block; font-size: 12px; color: #7c8796; }
.row input, .expert-dialog input { accent-color: #e35970; }
.resources { padding: 2px 5px; }
.resources header { display: flex; align-items: center; justify-content: space-between; }
.resources button { color: #c73853; padding: 4px; }
.resources fieldset { margin-top: 12px; border-top: 1px solid #e9ebee; }
.resources legend { padding-right: 10px; font-weight: 600; }
.resources .row { min-height: 32px; padding: 5px; }
@container (max-width: 390px) {
  .input-surface { --size: 33px; --gap: 5px; --pad: 11px; --input-height: 54px; border-radius: 19px; padding-right: 10px; }
}
@container (max-width: 323px) {
  .input-surface { --size: 29px; --gap: 3px; --pad: 9px; padding-right: 8px; }
  .count { font-size: 9px; }
}
@container (max-width: 280px) {
  .toolbar { position: relative; }
  .count { position: absolute; right: 0; top: -27px; }
  .input-surface textarea { padding-right: 28px; }
}
.control { @apply inline-flex items-center gap-1 rounded-lg border border-line-soft px-2 py-1.5 hover:border-brand-300 hover:text-brand-700 disabled:opacity-50; }
.expert-dialog { @apply m-auto rounded-2xl bg-white px-5 pb-5 text-[13px] text-ink-base shadow-xl; width: min(440px, 94vw); max-height: 88vh; }
.expert-dialog::backdrop { background: #0f172a66; }
.expert-dialog > * + * { @apply mt-3; }
.expert-dialog header { @apply sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-white py-3 text-sm text-ink-strong; }
.expert-dialog header strong { @apply min-w-0 break-all; }
.expert-dialog button { @apply min-h-8 shrink-0 py-1 text-brand-700 disabled:opacity-50; }
.expert-dialog label { @apply min-h-8 cursor-pointer; }
.expert-dialog small { @apply text-xs text-ink-muted; }
.expert-dialog legend { @apply pr-2 font-semibold; }
.expert-dialog input { @apply accent-brand-600; }
</style>
