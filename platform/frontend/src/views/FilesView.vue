<template>
  <div class="page flex-1 min-h-0 overflow-y-auto custom-scroll">
    <div class="inner">
      <h1 class="sr-only">实验资料</h1>
      <div class="filter-bar">
        <select v-model="expFilter" class="filter-select" aria-label="按实验筛选资料">
          <option value="">全部实验</option>
          <ExperimentOptions :items="experiments" />
        </select>
        <div class="chip-row" role="group" aria-label="资料类型">
          <button
            type="button"
            class="chip"
            :aria-pressed="!categoryFilter"
            @click="categoryFilter = ''"
          >
            全部 {{ countOf() }}
          </button>
          <button
            v-for="cat in FILE_CATEGORIES"
            :key="cat.key"
            type="button"
            class="chip"
            :aria-pressed="categoryFilter === cat.key"
            @click="categoryFilter = cat.key"
          >
            {{ cat.label }} {{ countOf(cat.key) }}
          </button>
        </div>
        <button type="button" class="btn-brand upload" @click="fileInput?.click()">上传资料</button>
        <input ref="fileInput" type="file" class="hidden" @change="onFileChange" />
      </div>

      <p v-if="message" role="status" class="msg" :class="{ 'msg--error': isError }">{{ message }}</p>

      <div v-if="loading" class="state-box">正在加载资料…</div>
      <div v-else-if="!filtered.length" class="state-box">
        {{ files.length ? '当前筛选条件下没有资料。' : '暂无资料，可上传文件。' }}
      </div>

      <section v-for="group in groups" v-else :key="group.code" class="group-block">
        <h2 class="group-title">
          {{ group.name }}
          <span class="group-count">{{ group.items.length }} 份</span>
        </h2>
        <ul class="file-grid">
          <li v-for="file in group.items" :key="file.id" class="file-card">
            <a :href="file.url" target="_blank" rel="noopener" class="file-thumb" :aria-label="`打开 ${file.fileName}`">
              <img v-if="file.previewable" :src="file.url" :alt="file.fileName" />
              <span v-else class="file-ext">{{ fileType(file) }}</span>
            </a>
            <div class="file-body">
              <a class="file-name" :title="file.fileName" :href="file.url" target="_blank" rel="noopener">{{ file.fileName }}</a>
              <p class="file-meta">
                <span class="file-tag">{{ file.categoryLabel }}</span>
                {{ formatBytes(file.sizeBytes) }} · {{ formatSessionTime(file.createdAt) }}
              </p>
              <p v-if="file.note" class="file-note">{{ file.note }}</p>
            </div>
            <div class="file-actions">
              <a :href="file.url" :download="file.fileName" class="act-btn">下载</a>
              <button type="button" class="act-btn act-btn--danger" @click="remove(file)">删除</button>
            </div>
          </li>
        </ul>
      </section>
      <ListPagination v-model:page="filePage" v-model:page-size="fileSize" :total="fileTotal" />
    </div>

    <div v-if="pendingFile" class="modal-mask" @click.self="cancelUpload">
      <div class="modal">
        <h3 class="modal-title">上传资料</h3>
        <p class="modal-file">{{ pendingFile.name }}（{{ formatBytes(pendingFile.size) }}）</p>
        <label class="modal-label">归属实验</label>
        <select v-model="uploadExp" class="modal-input">
          <option value="">未归类</option>
          <ExperimentOptions :items="experiments" />
        </select>
        <label class="modal-label">资料类型</label>
        <select v-model="uploadCategory" class="modal-input">
          <option v-for="cat in FILE_CATEGORIES" :key="cat.key" :value="cat.key">{{ cat.label }}</option>
        </select>
        <label class="modal-label">备注（可选）</label>
        <input v-model="uploadNote" class="modal-input" placeholder="如：第 3 组重复测量数据" />
        <div class="modal-actions">
          <button type="button" class="btn-ghost px-4 py-2 rounded-md text-[14px]" @click="cancelUpload">取消</button>
          <button type="button" class="btn-brand px-5 py-2 rounded-md text-[14px] font-semibold" :disabled="uploading" @click="confirmUpload">
            {{ uploading ? '上传中…' : '确认上传' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import ListPagination from '../components/common/ListPagination.vue'
import ExperimentOptions from '../components/layout/ExperimentOptions.vue'
import { usePagination } from '../composables/usePagination'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { experimentApi, studentFileApi } from '../api'
import { FILE_CATEGORIES, formatBytes } from '../utils/experimentFlow'
import { formatSessionTime } from '../utils/studentFlow'

const route = useRoute()

const files = ref([])
const experiments = ref([])
const loading = ref(true)
const expFilter = ref(String(route.query.exp || ''))
const categoryFilter = ref('')
const message = ref('')
const isError = ref(false)

const fileInput = ref(null)
const pendingFile = ref(null)
const uploadExp = ref('')
const uploadCategory = ref('other')
const uploadNote = ref('')
const uploading = ref(false)

const filtered = computed(() =>
  files.value.filter(
    (f) =>
      (!expFilter.value || f.experimentCode === expFilter.value) &&
      (!categoryFilter.value || f.category === categoryFilter.value)
  )
)

const groups = computed(() => {
  const map = new Map()
  fileItems.value.forEach((file) => {
    const key = file.experimentCode || ''
    if (!map.has(key)) map.set(key, { code: key, name: file.experimentName || '未归类', items: [] })
    map.get(key).items.push(file)
  })
  return [...map.values()]
})

watch(() => route.query.exp, (value) => {
  expFilter.value = String(value || '')
})

onMounted(async () => {
  const [expRes] = await Promise.allSettled([experimentApi.list()])
  if (expRes.status === 'fulfilled') experiments.value = expRes.value.data || []
  await reload()
})

async function reload() {
  loading.value = true
  try {
    const { data } = await studentFileApi.list()
    files.value = data || []
  } catch (e) {
    notify(e.response?.data?.message || '资料加载失败，请确认后端已启动', true)
  } finally {
    loading.value = false
  }
}

function fileType(file) {
  return file.fileName?.match(/\.([a-z0-9]{1,6})$/i)?.[1].toUpperCase() || '文件'
}

function countOf(category) {
  return files.value.filter(
    (f) => (!category || f.category === category) && (!expFilter.value || f.experimentCode === expFilter.value)
  ).length
}

function onFileChange(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  pendingFile.value = file
  uploadExp.value = expFilter.value
  uploadCategory.value = guessCategory(file)
  uploadNote.value = ''
}

function guessCategory(file) {
  if (file.type.startsWith('image/')) return 'photo'
  if (/\.(csv|xlsx?|txt)$/i.test(file.name)) return 'raw_data'
  if (/\.(docx?|pdf)$/i.test(file.name)) return 'report'
  return 'other'
}

function cancelUpload() {
  pendingFile.value = null
}

async function confirmUpload() {
  if (!pendingFile.value) return
  uploading.value = true
  try {
    const stage = FILE_CATEGORIES.find((c) => c.key === uploadCategory.value)?.stage || 'lab'
    await studentFileApi.upload(pendingFile.value, {
      experimentCode: uploadExp.value,
      category: uploadCategory.value,
      stage,
      note: uploadNote.value
    })
    pendingFile.value = null
    notify('上传成功')
    await reload()
  } catch (e) {
    notify(e.message || '上传失败', true)
  } finally {
    uploading.value = false
  }
}

async function remove(file) {
  if (!window.confirm(`确定删除「${file.fileName}」吗？删除后无法恢复。`)) return
  try {
    await studentFileApi.remove(file.id)
    files.value = files.value.filter((f) => f.id !== file.id)
    notify('已删除')
  } catch (e) {
    notify(e.response?.data?.message || '删除失败', true)
  }
}

function notify(text, error = false) {
  message.value = text
  isError.value = error
  setTimeout(() => {
    if (message.value === text) message.value = ''
  }, 4000)
}
const { page: filePage, pageSize: fileSize, total: fileTotal, items: fileItems } = usePagination(filtered, [expFilter, categoryFilter])
</script>

<style scoped>
.page { background:white; color:#1b2a40; font-size:14px }
.inner { width:100%; max-width:1320px; margin:0 auto; padding:16px 24px 32px }
.filter-bar { display:grid; grid-template-columns:minmax(160px,22%) minmax(0,1fr) auto; align-items:center; gap:12px; margin-bottom:16px }
.filter-select,.modal-input { min-width:0; border:1px solid #d5dce8; background:white; border-radius:6px; padding:0 10px; height:36px }
.chip-row,.file-actions,.file-meta { display:flex; align-items:center; gap:4px }
.chip-row { overflow-x:auto }
.chip,.act-btn,.upload { min-height:36px; border-radius:6px; padding:0 10px; white-space:nowrap }
.chip { color:#53647b; font-variant-numeric:tabular-nums }
.chip[aria-pressed=true] { background:#eef2ff; color:#4338ca; font-weight:600 }
.msg { color:#047857; margin-bottom:12px }
.msg--error,.act-btn--danger { color:#be123c }
.state-box { padding:40px 12px; text-align:center; color:#53647b }
.group-block { margin-bottom:16px }
.group-title { display:flex; align-items:baseline; gap:10px; padding:8px 12px; background:#f5f7fb; font-size:16px; font-weight:600; overflow-wrap:anywhere }
.group-count { color:#53647b; font-size:13px; font-weight:400; white-space:nowrap }
.file-card { display:grid; grid-template-columns:52px minmax(0,1fr) auto; gap:14px; align-items:center; padding:12px; border-bottom:1px solid #e4e9f1 }
.file-thumb { display:grid; place-items:center; height:52px; background:#f5f7fb; border-radius:6px; overflow:hidden }
.file-thumb img { width:52px; height:52px; object-fit:cover }
.file-ext { font-size:12px; font-weight:600; color:#53647b }
.file-name { display:block; font-weight:600; overflow-wrap:anywhere }
.file-name:hover,.file-actions a { color:#4338ca }
.file-meta,.file-note { font-size:13px; color:#53647b; margin-top:4px; flex-wrap:wrap; gap:4px 12px; overflow-wrap:anywhere }
.act-btn { display:inline-flex; align-items:center; justify-content:center }
.act-btn:hover,.chip[aria-pressed=false]:hover { background:#f5f7fb }
@media (max-width:950px) {
  .filter-bar { grid-template-columns:minmax(0,1fr) auto; gap:8px }
  .chip-row { grid-column:1/-1; grid-row:2 }
}
@media (max-width:600px) {
  .inner { padding:12px }
  .filter-select,.chip,.act-btn,.upload,.modal-input,.modal-actions button { min-height:44px }
  .file-card { grid-template-columns:52px minmax(0,1fr); gap:4px 10px; padding:12px 6px 4px }
  .file-actions { grid-column:2; justify-content:flex-end }
}

.modal-mask { @apply fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4; }
.modal { @apply w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl; }
.modal-title { @apply text-[16px] font-bold text-ink-strong; }
.modal-file { @apply text-[12.5px] text-ink-muted mt-1 mb-4 truncate; }
.modal-label { @apply block text-[12.5px] font-semibold text-ink-muted mt-3 mb-1.5; }
.modal-input { @apply w-full text-[14px]; }
.modal-actions { @apply flex justify-end gap-2 mt-5; }
</style>
