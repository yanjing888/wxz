<template>
  <div class="data-panel flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
    <div class="panel-body flex-1 min-h-0 overflow-y-auto custom-scroll px-4 py-3">
      <div v-if="!sessionId" class="empty">请先开始实验会话。</div>
      <div v-else-if="loading" class="empty">正在加载…</div>
      <div v-else-if="loadError" class="empty" role="alert">
        {{ loadError }} <button type="button" class="h-9 text-brand-700" @click="load">重试</button>
      </div>
      <p v-else-if="!entries.length" class="empty">{{ readOnly ? '本次实验没有数据记录' : '在实验步骤中保存读数后，可在这里查看。' }}</p>

      <div v-else class="tables-wrap">
        <section
          v-for="table in dataView.tables"
          :key="table.stepId"
          class="step-table-section"
        >
          <header class="step-table-head">
            <span class="step-badge">步骤 {{ table.stepId }}</span>
            <h4 class="step-title">{{ table.stepTitle }}</h4>
            <span class="step-count">{{ table.rows.length }} 行</span>
          </header>

          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="col-idx">序号</th>
                  <th v-for="field in table.fields" :key="field.key" class="col-field">
                    {{ field.label }}
                  </th>
                  <th class="col-time">提交时间</th>
                  <th v-if="!readOnly" class="col-action">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in table.rows" :key="row.id || `${table.stepId}-${row.index}`">
                  <td class="col-idx">{{ row.index }}</td>
                  <td v-for="field in table.fields" :key="field.key" class="col-val">
                    {{ formatCell(row.values, field.key) }}
                  </td>
                  <td class="col-time">{{ formatTime(row.createdAt) }}</td>
                  <td v-if="!readOnly" class="col-action">
                    <button
                      type="button"
                      class="delete-btn"
                      :disabled="deletingId === row.id || !row.id"
                      @click="deleteRow(row)"
                    >
                      {{ deletingId === row.id ? '删除中…' : '删除' }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { sessionApi } from '../../api'
import {
  buildSessionDataStepTables,
  formatSessionDataCell,
  parseSessionDataResponse
} from '../../utils/sessionReport'

const props = defineProps({
  sessionId: { type: Number, default: 0 },
  sessionDataRevision: { type: Number, default: 0 },
  readOnly: { type: Boolean, default: false }
})
const emit = defineEmits(['deleted'])

const loading = ref(false)
const loadError = ref('')
let loadVersion = 0
const deletingId = ref(0)
const sessionData = ref(null)

const entries = computed(() => parseSessionDataResponse(sessionData.value))

const dataView = computed(() =>
  buildSessionDataStepTables({
    experimentName: sessionData.value?.experimentName || '',
    entries: entries.value,
    stepSchemas: sessionData.value?.stepSchemas || null
  })
)

watch(
  () => [props.sessionId, props.sessionDataRevision],
  load,
  { immediate: true }
)

async function load() {
  const version = ++loadVersion
  loadError.value = ''
  if (!props.sessionId) {
    loading.value = false
    sessionData.value = null
    return
  }
  loading.value = true
  try {
    const { data } = await sessionApi.getData(props.sessionId)
    if (version === loadVersion) sessionData.value = data || null
  } catch (error) {
    if (version === loadVersion) loadError.value = error.response?.data?.message || '实验数据加载失败'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}

function formatCell(values, key) {
  return formatSessionDataCell(values, key)
}

function formatTime(raw) {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

async function deleteRow(row) {
  if (!row?.id || deletingId.value) return
  const ok = window.confirm('确定删除这条实验数据记录吗？删除后实验报告将不再引用它。')
  if (!ok) return
  deletingId.value = row.id
  try {
    await sessionApi.deleteData(props.sessionId, row.id)
    await load()
    emit('deleted')
  } catch (e) {
    window.alert(e.response?.data?.message || e.message || '删除失败')
  } finally {
    deletingId.value = 0
  }
}

defineExpose({ reload: load })
</script>

<style scoped>
.empty { padding: 20px 0; font-size: 14px; color: #53647b; }
.step-table-section + .step-table-section { margin-top: 20px; }
.step-table-head { display: flex; align-items: baseline; gap: 8px; padding-bottom: 8px; font-size: 14px; color: #1b2a40; }
.step-badge { @apply text-brand-700 shrink-0; }
.step-title { font-weight: 600; flex: 1; overflow-wrap: anywhere; }
.step-count { color: #53647b; font-variant-numeric: tabular-nums; }
.table-scroll { overflow-x: auto; }
.data-table { width: 100%; border-collapse: collapse; white-space: nowrap; font-size: 14px; color: #1b2a40; font-variant-numeric: tabular-nums; }
.data-table th, .data-table td { padding: 6px 10px; text-align: left; border-bottom: 1px solid #e4e9f1; }
.data-table th { color: #53647b; font-weight: 500; background: #f6f8fb; }
.data-table tbody tr:hover { @apply bg-brand-50; }
.data-table .col-idx { position: sticky; left: 0; text-align: center; min-width: 48px; color: #53647b; }
.data-table td.col-idx { background: white; }
.col-time { color: #53647b; font-size: 13px; }
.data-table td.col-action { padding-block: 0; }
.delete-btn { @apply px-2 h-9 rounded-md text-rose-600 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed; }
</style>
