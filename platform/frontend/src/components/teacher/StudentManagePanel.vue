<template>
  <div class="student-manage">
    <div class="sm-toolbar">
      <input v-model.trim="searchQuery" class="sm-search" type="search" aria-label="搜索学生" placeholder="搜索班级、学号或姓名" />
      <select v-model="assignmentFilter" class="sm-select" aria-label="实验分配状态">
        <option value="all">全部学生</option>
        <option value="assigned">已分配本实验</option>
        <option value="scheduled">本实验待开放</option>
        <option value="unassigned">未分配本实验</option>
      </select>
      <div class="sm-actions">
        <button type="button" class="sm-btn sm-btn--neutral" @click="downloadTemplate">下载模板</button>
        <label class="sm-btn sm-btn--import">
          导入名单
          <input type="file" accept=".csv,.txt" class="hidden-file" :disabled="busy" @change="onImportFile" />
        </label>
        <button type="button" class="sm-btn sm-btn--primary" :disabled="busy" @click="openAddModal">添加学生</button>
      </div>
    </div>

    <section class="task-publishing">
      <div class="publish-actions">
        <h3>{{ experimentName || experimentCode }}</h3>
        <span>已选 {{ selectedRows.length }} 人</span>
        <button type="button" class="sm-btn sm-btn--neutral" :disabled="busy || !supportsSchedule || !openCount" @click="openNow(selectedRows)">
          {{ unassignedSelection.length ? '分配并立即开放' : '立即开放' }}{{ openCount ? '（' + openCount + ' 人）' : '' }}
        </button>
        <button type="button" class="sm-btn sm-btn--primary" :disabled="busy || !supportsSchedule || !canSave" @click="assignSelected(selectedRows)">
          {{ saveLabel }}
        </button>
      </div>
      <div class="schedule-fields">
        <label>实验开始时间<input ref="startInput" v-model="startAt" type="datetime-local" :disabled="busy || !supportsSchedule" /></label>
        <label>报告截止时间<input ref="dueInput" v-model="reportDueAt" type="datetime-local" :disabled="busy || !supportsSchedule" /></label>
        <span v-if="supportsSchedule" role="status">{{ selectionHint }}</span>
        <span v-else class="upgrade-warning" role="alert">{{ upgradeWarning }}</span>
      </div>
      <details>
        <summary>实验步骤与补充要求</summary>
        <ol v-if="experimentSteps.length"><li v-for="step in experimentSteps" :key="step.id">{{ step.title }}</li></ol>
        <label>补充要求<textarea v-model="taskInstructions" maxlength="4000" placeholder="选填，留空保留原要求" rows="2" :disabled="busy"></textarea></label>
      </details>
      <p v-if="message" class="sm-message" :class="messageType" role="status">{{ message }}</p>
    </section>
    <div v-if="busy" class="sm-state">处理中…</div>
    <div v-else-if="!displayStudents.length" class="sm-state">
      {{ searchQuery || assignmentFilter !== 'all' ? '无匹配学生。' : '暂无学生。' }}
    </div>
    <div v-else class="sm-table-wrap custom-scroll">
      <table class="sm-table">
        <thead>
          <tr>
            <th><input type="checkbox" :checked="studentItems.length > 0 && pageSelectedCount === studentItems.length" :indeterminate="pageSelectedCount > 0 && pageSelectedCount < studentItems.length" aria-label="选择本页全部学生" @change="togglePageSelection($event.target.checked)" /></th>
            <th>学号</th>
            <th>姓名</th>
            <th>班级</th>
            <th>已分配实验</th>
            <th>本实验开放时间</th>
            <th class="col-actions">操作</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="group in studentGroups" :key="group.name">
          <tr class="student-class-row">
            <td colspan="7">
              {{ group.name }} · 本页 {{ group.students.length }} 人
              <button v-if="supportsSchedule && !searchQuery && group.scheduled.length" type="button" class="sm-link class-open" @click="openNow(group.scheduled)">
                全班立即开放（待开放 {{ group.scheduled.length }} 人）
              </button>
            </td>
          </tr>
          <tr v-for="stu in group.students" :key="studentKey(stu)" class="student-row"
              :class="{ selected: isSelected(stu) }" :aria-selected="isSelected(stu)" @click="toggleStudent(stu)">
            <td><input v-model="checkedStudents" type="checkbox" :value="studentKey(stu)" :aria-label="'选择' + group.name + '的' + stu.displayName" @click.stop /></td>
            <td>{{ stu.username }}</td>
            <td>{{ stu.displayName }}</td>
            <td>{{ stu.studentClass || '未分班' }}</td>
            <td>
              <span v-if="!stu.assignedExperimentNames?.length" class="sm-tag muted">无</span>
              <span
                v-for="(name, idx) in stu.assignedExperimentNames"
                :key="`${stu.userId}-${idx}`"
                class="sm-tag"
                :class="{ current: stu.assignedExperimentCodes?.[idx] === experimentCode }"
              >
                {{ name }}
              </span>
            </td>
            <td class="sm-schedule">
              <template v-if="currentSchedule(stu)">
                <span :class="{ planned: isScheduled(stu) }">{{ isScheduled(stu) ? '待开放' : '已开放' }}</span>
                <time v-if="currentSchedule(stu).startAt" :datetime="currentSchedule(stu).startAt">{{ dateLabel(currentSchedule(stu).startAt) }}</time>
                <small v-else>{{ isScheduled(stu) ? '等待手动开放' : '未设开始时间' }}</small>
              </template>
              <small v-else>{{ isAssignedToCurrent(stu) ? '状态未知' : '未分配' }}</small>
            </td>
            <td class="col-actions" @click.stop>
              <button v-if="supportsSchedule && (isScheduled(stu) || !isAssignedToCurrent(stu))" type="button" class="sm-link open-now" @click="openNow([stu])">
                {{ isScheduled(stu) ? '立即开放' : '分配并立即开放' }}
              </button>
              <button
                v-if="isAssignedToCurrent(stu)"
                type="button"
                class="sm-link danger"
                @click="removeFromCurrent(stu)"
              >
                移出本实验
              </button>
              <button
                v-else
                type="button"
                class="sm-link"
                :disabled="!supportsSchedule"
                @click="assignSelected([stu])"
              >
                加入本实验
              </button>
            </td>
          </tr>
          </template>
        </tbody>
      </table>
    </div>

    <ListPagination v-model:page="studentPage" v-model:page-size="studentSize" :total="studentTotal" />

    <!-- 添加学生 -->
    <div v-if="addModalOpen" class="sm-modal-overlay" @click.self="closeAddModal">
      <form class="sm-modal" @submit.prevent="submitAddStudent">
        <h3>添加学生</h3>
        <label class="sm-field">
          <span>学号</span>
          <input v-model.trim="addForm.username" required placeholder="如：20240101" />
        </label>
        <label class="sm-field">
          <span>姓名</span>
          <input v-model.trim="addForm.displayName" required placeholder="如：张三" />
        </label>
        <label class="sm-field">
          <span>班级</span>
          <input v-model.trim="addForm.studentClass" required placeholder="如：物理 2401 班" />
        </label>
        <label class="sm-field">
          <span>初始密码</span>
          <input v-model="addForm.password" type="password" minlength="6" placeholder="默认 123456" />
        </label>
        <label class="sm-check">
          <input v-model="addForm.joinCurrent" type="checkbox" :disabled="!supportsSchedule" />
          加入当前实验「{{ experimentName || experimentCode }}」
        </label>
        <p v-if="!supportsSchedule" class="sm-error">{{ upgradeWarning }}</p>
        <p v-if="addForm.joinCurrent" class="sm-modal-hint">
          {{ startAt ? dateLabel(startAt) + ' 开放' : '等待教师手动开放' }}
          <template v-if="reportDueAt"> · {{ dateLabel(reportDueAt) }} 报告截止</template>
        </p>
        <p v-if="addError" class="sm-error">{{ addError }}</p>
        <div class="sm-modal-actions">
          <button type="button" class="sm-btn sm-btn--neutral" @click="closeAddModal">取消</button>
          <button type="submit" class="sm-btn sm-btn--primary" :disabled="submitting">{{ submitting ? '保存中…' : '确认添加' }}</button>
        </div>
      </form>
    </div>

    <!-- 导入结果 -->
    <div v-if="importResultOpen" class="sm-modal-overlay" @click.self="importResultOpen = false">
      <div class="sm-modal">
        <h3>导入完成</h3>
        <ul class="sm-result-list">
          <li>新建 {{ importResult.created }} 人</li>
          <li>更新 {{ importResult.updated }} 人</li>
          <li>跳过 {{ importResult.skipped }} 人</li>
          <li v-if="importResult.assigned">已加入本实验 {{ importResult.assigned }} 人</li>
        </ul>
        <p v-if="!importResult.assigned" class="sm-modal-hint">导入名单后，勾选学生并设置实验开始时间，再点击“分配实验”。</p>
        <div v-if="importResult.errors?.length" class="sm-result-errors custom-scroll">
          <p v-for="(err, i) in importResult.errors" :key="i">{{ err }}</p>
        </div>
        <div class="sm-modal-actions">
          <button type="button" class="sm-btn sm-btn--primary" @click="importResultOpen = false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
import { computed, reactive, ref, watch } from 'vue'
import { teacherApi } from '../../api'

const props = defineProps({
  experimentSteps:{type:Array,default:()=>[]},
  experimentCode: { type: String, default: '' },
  experimentName: { type: String, default: '' },
  allStudents: { type: Array, default: () => [] }
})

const emit = defineEmits(['refresh'])

const assignmentFilter = ref('all')
const checkedStudents = ref([])
const taskInstructions = ref('')
const startAt = ref(''), reportDueAt = ref('')
const startInput = ref(null), dueInput = ref(null)
const searchQuery = ref('')
const busy = ref(false)
const message = ref('')
const messageType = ref('info')

const addModalOpen = ref(false)
const submitting = ref(false)
const addError = ref('')
const addForm = reactive({
  username: '',
  displayName: '',
  studentClass: '',
  password: '',
  joinCurrent: false
})

const importResultOpen = ref(false)
const importResult = reactive({
  created: 0,
  updated: 0,
  skipped: 0,
  assigned: 0,
  errors: []
})

const displayStudents = computed(() => {
  const source = props.allStudents || []
  const q = searchQuery.value.toLowerCase()
  return source.filter((s) =>
    (!q || (s.username || '').toLowerCase().includes(q) ||
    (s.displayName || '').toLowerCase().includes(q) ||
    (s.studentClass || '未分班').toLowerCase().includes(q)) &&
    matchesAssignmentFilter(s)
  )
})

watch(() => props.experimentCode, () => {
  pendingSave = null
  assignmentFilter.value = 'all'
  checkedStudents.value = []
  startAt.value = ''
  reportDueAt.value = ''
  taskInstructions.value = ''
  addModalOpen.value = false
  message.value = ''
})

const classOf = student => student.studentClass || '未分班'
const studentKey = student => JSON.stringify([classOf(student), student.userId])
const dateLabel = time => time.replace('T', ' ').slice(0, 16)
const isAssignedToCurrent = student => student.assignedExperimentCodes?.includes(props.experimentCode)
const currentSchedule = student => student.assignmentSchedules?.[props.experimentCode]
const isScheduled = student => isAssignedToCurrent(student) && currentSchedule(student)?.open === false

function matchesAssignmentFilter(student) {
  if (assignmentFilter.value === 'scheduled') return isScheduled(student)
  if (assignmentFilter.value === 'assigned') return isAssignedToCurrent(student)
  if (assignmentFilter.value === 'unassigned') return !isAssignedToCurrent(student)
  return true
}

function groupByClass(rows) {
  const groups = new Map()
  for (const student of rows) {
    const name = classOf(student)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(student)
  }
  return groups
}
const studentGroups = computed(() => {
  const scheduled = groupByClass(displayStudents.value.filter(isScheduled))
  return [...groupByClass(studentItems.value)].map(([name, students]) => ({
    name, students, scheduled: scheduled.get(name) || []
  }))
})
const upgradeWarning = '当前后端未返回实验开放信息。请更新并重启物小智后端，再刷新页面。'
const supportsSchedule = computed(() => props.allStudents.every(student =>
  student.assignmentSchedules && typeof student.assignmentSchedules === 'object' &&
  (!isAssignedToCurrent(student) || typeof currentSchedule(student)?.open === 'boolean')
))
const isSelected = student => checkedStudents.value.includes(studentKey(student))
function toggleStudent(student) {
  const key = studentKey(student)
  if (isSelected(student)) checkedStudents.value = checkedStudents.value.filter(item => item !== key)
  else checkedStudents.value.push(key)
}

const selectedRows = computed(() => displayStudents.value.filter(isSelected))
const scheduledSelection = computed(() => selectedRows.value.filter(isScheduled))
const unassignedSelection = computed(() => selectedRows.value.filter(student => !isAssignedToCurrent(student)))
const openCount = computed(() => scheduledSelection.value.length + unassignedSelection.value.length)
const canSave = computed(() => !!(props.experimentCode && selectedRows.value.length &&
  (unassignedSelection.value.length || startAt.value || reportDueAt.value || taskInstructions.value.trim())))
const saveLabel = computed(() => {
  if (unassignedSelection.value.length || !selectedRows.value.length) return startAt.value ? '分配并保存时间' : '分配实验'
  return startAt.value || (!reportDueAt.value && !taskInstructions.value.trim()) ? '保存开放时间' : '保存任务设置'
})
const selectionHint = computed(() => {
  if (!selectedRows.value.length) return '点击学生姓名、学号或勾选学生。新任务不填开始时间时，等待教师手动开放。'
  const opened = !openCount.value ? '所选学生均已开放，无需重复开放。' : ''
  if (startAt.value) return opened + '点击“' + saveLabel.value + '”后生效，到时自动开放。'
  if (unassignedSelection.value.length) return '新任务不填时间时等待教师开放，已有任务保留原安排。要现在开始，请点“分配并立即开放”。'
  return opened + '填写开始时间后点“保存开放时间”，留空保留原安排。'
})
watch([searchQuery, assignmentFilter], () => { checkedStudents.value = []; message.value = '' })
watch([checkedStudents, startAt, reportDueAt, taskInstructions], () => {
  if (!busy.value) message.value = ''
}, { deep: true, flush: 'sync' })

function scheduleError(immediate = false) {
  if (!supportsSchedule.value) return upgradeWarning
  if (!immediate && startInput.value?.validity.badInput) return '请完整填写实验开始时间，或清空该项。'
  if (dueInput.value?.validity.badInput) return '请完整填写报告截止时间，或清空该项。'
  if (!immediate && startAt.value && reportDueAt.value && startAt.value > reportDueAt.value) return '报告截止时间不能早于实验开始时间。'
  return ''
}

function assignmentSettings() {
  return {
    experimentCodes: [props.experimentCode],
    startAt: startAt.value || null,
    reportDueAt: reportDueAt.value || null,
    instructions: taskInstructions.value.trim() || null
  }
}

function showError(text) {
  message.value = text
  messageType.value = 'error'
}

function validSelection(rows) {
  if (busy.value || !props.experimentCode || !rows.length) return false
  if (!supportsSchedule.value) {
    showError(upgradeWarning)
    return false
  }
  const seen = new Set()
  for (const student of rows) {
    if (seen.has(student.userId)) {
      showError(student.displayName + ' 在多个班级被选中，请保留一个班级。')
      return false
    }
    seen.add(student.userId)
  }
  return true
}

async function assignSelected(rows) {
  if (!validSelection(rows)) return
  const error = scheduleError()
  if (error) return showError(error)
  const settings = assignmentSettings()
  const existing = rows.filter(isAssignedToCurrent).length
  if (existing === rows.length && !settings.startAt && !settings.reportDueAt && !settings.instructions) {
    return showError('请填写要保存的开放时间、报告截止时间或补充要求。')
  }
  if (settings.startAt && existing && !confirm(`已选学生中有 ${existing} 人已分配此实验。确认将所选学生的开放时间设为 ${dateLabel(settings.startAt)}？`)) return
  await updateGroups(rows, settings, false)
}

async function openNow(rows) {
  if (!validSelection(rows)) return
  const fresh = rows.filter(student => !isAssignedToCurrent(student))
  const waiting = rows.filter(isScheduled)
  const skipped = rows.length - fresh.length - waiting.length
  if (!fresh.length && !waiting.length) {
    message.value = '所选学生均已开放，无需重复开放。'
    messageType.value = 'info'
    return
  }
  const error = fresh.length && scheduleError(true)
  if (error) return showError(error)
  const scope = rows.length === 1
    ? `${classOf(rows[0])} 的 ${rows[0].displayName}`
    : [...groupByClass(rows)].map(([name, students]) => `${name} ${students.length} 人`).join('、')
  const details = [
    `确认立即开放「${props.experimentName || props.experimentCode}」？`,
    scope,
    `新分配并立即开放 ${fresh.length} 人，已分配待开放 ${waiting.length} 人，已开放跳过 ${skipped} 人。`,
    '立即开放会忽略表单中的开始时间，已有任务的截止时间和要求不变。'
  ]
  if (!confirm(details.join('\n'))) return
  await updateGroups([...fresh, ...waiting], { ...assignmentSettings(), startAt: null, openImmediately: true }, true)
}

// The bulk API only reports the number of rows. Check the persisted state in the refreshed roster.
let pendingSave = null
watch(() => props.allStudents, rows => {
  const save = pendingSave
  pendingSave = null
  if (!save || props.experimentCode !== save.code) return
  if (!supportsSchedule.value) return showError(upgradeWarning)
  const schedules = new Map(rows.map(student => [studentKey(student), currentSchedule(student)]))
  const verified = save.keys.every(key => {
    const schedule = schedules.get(key)
    if (!schedule) return false
    if (save.immediate) return schedule.open === true
    return !save.startAt || schedule.startAt?.slice(0, 16) === save.startAt.slice(0, 16)
  })
  if (!verified) return showError('服务器返回的开放状态或时间与设置不一致，请核对名单并确认后端已更新、重启。')
  messageType.value = 'success'
  const count = save.keys.length
  if (save.immediate) message.value = `已为 ${count} 人开放实验。`
  else if (save.startAt) message.value = `已为 ${count} 人保存开放时间 ${dateLabel(save.startAt)}。`
  else message.value = `已保存 ${count} 人的任务设置。新任务等待教师开放，已有任务保留原安排。`
})

async function updateGroups(rows, settings, immediate) {
  const code = props.experimentCode
  busy.value = true
  pendingSave = null
  message.value = ''
  let count = 0
  try {
    // Existing tasks open through the scoped endpoint, with no changes to their metadata.
    const assign = immediate ? rows.filter(student => !isAssignedToCurrent(student)) : rows
    const open = immediate ? rows.filter(isScheduled) : []
    for (const batch of [assign, open]) {
      for (const [className, students] of groupByClass(batch)) {
        const userIds = students.map(student => student.userId)
        if (batch === open) await teacherApi.openAssignmentsNow({ className, userIds, experimentCode: code })
        else await teacherApi.bulkAssignExperiments({ ...settings, className, userIds, mode: 'append' })
        count += students.length
        const updated = new Set(students.map(studentKey))
        checkedStudents.value = checkedStudents.value.filter(key => !updated.has(key))
      }
    }
    if (code !== props.experimentCode) return
    pendingSave = { code, keys: rows.map(studentKey), startAt: settings.startAt, immediate }
    message.value = '已提交，正在核对服务器的开放状态…'
    messageType.value = 'info'
  } catch (e) {
    if (code === props.experimentCode) {
      showError((count ? `已提交 ${count} 人，请核对名单。` : '') + (e.response?.data?.message || '操作失败，请刷新重试。'))
    }
  } finally {
    busy.value = false
    emit('refresh')
  }
}

function downloadTemplate() {
  const csv = 'username,displayName,password,studentClass\n20240101,张三,123456,物理2401\n'
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = '学生名单模板.csv'
  a.click()
  URL.revokeObjectURL(url)
}

async function onImportFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  busy.value = true
  message.value = ''
  try {
    const csv = await file.text()
    const { data } = await teacherApi.importStudents({
      csv,
      defaultPassword: '123456',
      experimentCodes: [],
      assignMode: 'append'
    })
    importResult.created = data.created || 0
    importResult.updated = data.updated || 0
    importResult.skipped = data.skipped || 0
    importResult.assigned = data.assigned || 0
    importResult.errors = data.errors || []
    importResultOpen.value = true
    emit('refresh')
  } catch (e) {
    message.value = e.response?.data?.message || e.message || '导入失败'
    messageType.value = 'error'
  } finally {
    busy.value = false
  }
}

function openAddModal() {
  addForm.username = ''
  addForm.displayName = ''
  addForm.studentClass = ''
  addForm.password = ''
  addForm.joinCurrent = false
  addError.value = ''
  addModalOpen.value = true
}

function closeAddModal() {
  addModalOpen.value = false
}

async function submitAddStudent() {
  submitting.value = true
  addError.value = ''
  try {
    const payload = {
      username: addForm.username,
      displayName: addForm.displayName,
      studentClass: addForm.studentClass,
      appendExperiments: true
    }
    if (addForm.password.trim()) payload.password = addForm.password.trim()
    if (addForm.joinCurrent && props.experimentCode) {
      addError.value = scheduleError()
      if (addError.value) return
      Object.assign(payload, assignmentSettings())
    }
    await teacherApi.createStudent(payload)
    closeAddModal()
    message.value = '已添加。'
    messageType.value = 'success'
    emit('refresh')
  } catch (e) {
    addError.value = e.response?.data?.message || e.message || '添加失败'
  } finally {
    submitting.value = false
  }
}

async function removeFromCurrent(stu) {
  if (!props.experimentCode) return
  if (!confirm(`确定将 ${stu.displayName} 移出「${props.experimentName || props.experimentCode}」？`)) return
  busy.value = true
  message.value = ''
  try {
    await teacherApi.unassignExperiment(stu.userId, props.experimentCode)
    message.value = `已将 ${stu.displayName} 移出本实验。`
    messageType.value = 'success'
    emit('refresh')
  } catch (e) {
    message.value = e.response?.data?.message || e.message || '操作失败'
    messageType.value = 'error'
  } finally {
    busy.value = false
  }
}
const { page: studentPage, pageSize: studentSize, total: studentTotal, items: studentItems } = usePagination(displayStudents, [searchQuery, assignmentFilter, () => props.experimentCode])
const pageSelectedCount = computed(() => studentItems.value.filter(s => checkedStudents.value.includes(studentKey(s))).length)
function togglePageSelection(checked) {
  const keys = studentItems.value.map(studentKey)
  checkedStudents.value = checked ? [...new Set([...checkedStudents.value, ...keys])] : checkedStudents.value.filter(key => !keys.includes(key))
}
</script>

<style scoped>
.task-publishing { border:1px solid #e4e9f3; background:#fafbff; border-radius:8px; padding:10px 14px; margin:0 0 12px; flex-shrink:0; }
.task-publishing h3 { font-size: 13px; font-weight:600; color: #334155; margin-right:auto; }
.task-publishing details { font-size: 12px; margin-top:8px; color: #64748b; }
.task-publishing summary { cursor:pointer; }
.task-publishing textarea { display:block; width:100%; border:1px solid #e4e9f3; border-radius:6px; padding:8px; margin:6px 0 10px; background:white; font-size: 13px; }
.schedule-fields { display:flex; align-items:center; gap:8px 18px; flex-wrap:wrap; color:#475569; font-size:13px; margin-top:10px; }
.schedule-fields label { display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; font-weight:600; }
.schedule-fields input { max-width:100%; min-width:0; border:1px solid #cbd5e1; color:#1e293b; background:#fff; padding:6px 8px; border-radius:6px; font:inherit; font-weight:400; }
.schedule-fields span { flex:1 1 220px; font-size:12px; color:#64748b; line-height:1.6; }
.schedule-fields .upgrade-warning { color:#b91c1c; }
.student-manage :is(input, button, select, summary):focus-visible { outline:2px solid #818cf8; outline-offset:2px; }
.task-publishing ol { list-style:decimal; padding:10px 0 10px 20px; line-height:1.8; max-height:160px; overflow:auto; }
.publish-actions { display:flex; gap:12px; align-items:center; flex-wrap:wrap; font-size: 12px; color: #64748b; }
.student-class-row td { background:#f8f9fc; font-weight:600; color: #475569; }
.sm-table input[type=checkbox] { accent-color:#4f46e5; }
.sm-select { border:1px solid #e2e8f0; background:#fff; border-radius:8px; height:34px; padding:0 10px; font-size: 12px; color: #475569; }

.student-manage {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  overflow: auto;
  padding: 16px;
  background: #fff;
}
.sm-actions { display: flex; gap: 8px; align-items: center; margin-left: auto; flex-wrap: wrap; }
.sm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
  background: #fff;
  line-height: 1;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.sm-btn--neutral {
  color: #475569;
  border-color: #cbd5e1;
}
.sm-btn--neutral:hover:not(:disabled) {
  background: #f8fafc;
  border-color: #94a3b8;
}
.sm-btn--import {
  color: #4338ca;
  border-color: #a5b4fc;
  background: #fafaff;
}
.sm-btn--import:hover:not(:disabled) {
  background: #eef2ff;
  border-color: #818cf8;
}
.sm-btn--primary {
  color: #fff;
  border-color: #4f46e5;
  background: #4f46e5;
}
.sm-btn--primary:hover:not(:disabled) {
  background: #4338ca;
  border-color: #4338ca;
}
.sm-btn:disabled { opacity: 0.5; cursor: default; }
.hidden-file { display: none; }
.sm-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  flex-shrink: 0;
  flex-wrap: wrap;
}
.sm-filter {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #64748b;
  font-weight: 600;
  white-space: nowrap;
}
.sm-search {
  flex: 1;
  min-width: 180px;
  max-width: 280px;
  height: 34px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 0 12px;
  font-size: 13px;
}
.sm-search:focus { outline: 2px solid #c7d2fe; border-color: #818cf8; }
.sm-table-wrap { flex: 1; min-height: 190px; overflow: auto; border: 1px solid #e4e9f3; border-radius: 10px; }
.sm-table { width: 100%; min-width: 740px; border-collapse: collapse; font-size: 13px; }
.sm-table th {
  position: sticky;
  top: 0;
  background: #f8f9fc;
  text-align: left;
  padding: 10px 12px;
  font-size: 12px;
  font-weight: 700;
  color: #64748b;
  border-bottom: 1px solid #e4e9f3;
}
.sm-table td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; color: #1e293b; vertical-align: middle; }
.sm-table tr:hover td { background: #fafbff; }
.student-row { cursor:pointer; }
.sm-table .student-row.selected td { background:#eef2ff; }
.sm-table .student-row.selected td:first-child { box-shadow:inset 3px 0 #4f46e5; }
.sm-link:disabled { color:#94a3b8; cursor:default; }
.col-actions { width: 132px; white-space: nowrap; }
.sm-schedule { width: 138px; white-space: nowrap; }
.sm-schedule > span { color:#15803d; font-size:12px; font-weight:600; }
.sm-schedule > span.planned { color:#92400e; }
.sm-schedule time, .sm-schedule small { display:block; font-size:12px; color:#64748b; font-variant-numeric:tabular-nums; }
.open-now { display:block; margin-bottom:6px; }
.class-open { margin-left:16px; }
.sm-tag {
  display: inline-block;
  margin: 2px 4px 2px 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: #eef2ff;
  color: #4338ca;
  font-size: 11px;
  font-weight: 600;
}
.sm-tag.current { background: #dcfce7; color: #15803d; }
.sm-tag.muted { background: #f1f5f9; color: #64748b; }
.sm-link {
  background: none;
  border: none;
  color: #4f46e5;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
}
.sm-link:hover { text-decoration: underline; }
.sm-link.danger { color: #dc2626; }
.sm-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #64748b;
  font-size: 14px;
}
.sm-message {
  margin-top: 10px;
  font-size: 12.5px;
  font-weight: 600;
  flex-shrink: 0;
}
.sm-message.success { color: #16a34a; }
.sm-message.error { color: #dc2626; }
.sm-message.info { color: #6366f1; }
.sm-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(2px);
}
.sm-modal {
  width: 420px;
  max-width: 92vw;
  max-height: 92vh;
  overflow: auto;
  background: #fff;
  border-radius: 14px;
  padding: 20px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.18);
}
.sm-modal h3 { font-size: 16px; font-weight: 700; color: #0f172a; }
.sm-modal-hint { margin-top: 6px; font-size: 12px; color: #64748b; line-height: 1.6; }
.sm-field { display: block; margin-top: 12px; }
.sm-field span { display: block; margin-bottom: 4px; font-size: 12px; font-weight: 600; color: #64748b; }
.sm-field input {
  width: 100%;
  height: 36px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 0 10px;
  font-size: 13px;
}
.sm-field input:focus { outline: 2px solid #c7d2fe; border-color: #818cf8; }
.sm-check {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  font-size: 13px;
  color: #475569;
}
.sm-error { margin-top: 10px; font-size: 12px; color: #dc2626; }
.sm-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.sm-result-list { margin-top: 12px; font-size: 13px; color: #334155; line-height: 1.8; }
.sm-result-errors {
  margin-top: 10px;
  max-height: 120px;
  overflow: auto;
  padding: 8px 10px;
  background: #fef2f2;
  border-radius: 8px;
  font-size: 12px;
  color: #b91c1c;
  line-height: 1.6;
}

/* Table hierarchy: labels remain distinct from the data rows. */
thead th { font-size:13px; font-weight:700; color:#334155; line-height:1.5; }
thead th button { font:inherit; color:inherit; }
tbody td { font-size:13px; line-height:1.6; }
@media (max-width: 680px) {
  .student-manage { padding:10px; }
  .publish-actions h3 { width:100%; }
  .sm-actions { margin-left:0; }
  .sm-btn { padding:0 10px; }
  .sm-toolbar, .publish-actions { gap:8px; }
}
</style>
