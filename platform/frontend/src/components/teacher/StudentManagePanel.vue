<template>
  <div class="student-manage">
    <div class="sm-toolbar">
      <input v-model.trim="searchQuery" class="sm-search" type="search" aria-label="搜索学生" placeholder="搜索班级、学号或姓名" />
      <select v-model="assignmentFilter" class="sm-select" aria-label="实验分配状态">
        <option value="all">全部学生</option>
        <option value="assigned">已分配本实验</option>
        <option value="unassigned">未分配本实验</option>
      </select>
      <div class="sm-actions">
        <button type="button" class="sm-btn sm-btn--neutral" @click="downloadTemplate">下载模板</button>
        <label class="sm-btn sm-btn--import">
          导入名单
          <input type="file" accept=".csv,.txt" class="hidden-file" @change="onImportFile" />
        </label>
        <button type="button" class="sm-btn sm-btn--neutral" @click="openAddModal">添加学生</button>
        <button type="button" class="sm-btn sm-btn--neutral" :aria-expanded="showSettings" aria-controls="assignment-settings" @click="showSettings = !showSettings">{{ showSettings ? '收起设置' : standalone ? '仿真任务设置' : '分配设置' }}</button>
        <button type="button" class="sm-btn sm-btn--primary" :disabled="busy || !experimentCode || !selectedRows.length" @click="assignSelected">
          分配实验{{ selectedRows.length ? '（' + selectedRows.length + ' 人）' : '' }}
        </button>
      </div>
    </div>
    <section v-show="showSettings" class="task-publishing" id="assignment-settings" aria-label="分配设置">
        <ol v-if="experimentSteps.length"><li v-for="step in experimentSteps" :key="step.id">{{ step.title }}</li></ol>
        <label>补充要求<textarea v-model="taskInstructions" maxlength="4000" placeholder="选填" rows="2"></textarea></label>
        <label v-if="!standalone">报告截止时间<input v-model="reportDueAt" type="datetime-local" /></label>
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
            <th class="col-actions">操作</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="group in studentGroups" :key="group.name"><tr class="student-class-row"><td colspan="6">{{ group.name }} · {{ group.students.length }} 人</td></tr><tr v-for="stu in group.students" :key="studentKey(stu)"><td><input v-model="checkedStudents" type="checkbox" :value="studentKey(stu)" :aria-label="'选择' + group.name + '的' + stu.displayName" /></td>
            <td>{{ stu.username }}</td>
            <td><strong>{{ stu.displayName }}</strong></td>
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
            <td class="col-actions">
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
                @click="addToCurrent(stu)"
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
    <p v-if="message" class="sm-message" role="status" :class="messageType">{{ message }}</p>

    <!-- 添加学生 -->
    <div v-if="addModalOpen" class="sm-modal-overlay" @click.self="closeAddModal">
      <form class="sm-modal" role="dialog" aria-modal="true" aria-label="添加学生" @keydown.esc="closeAddModal" @submit.prevent="submitAddStudent">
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
          <input v-model="addForm.joinCurrent" type="checkbox" />
          加入当前实验「{{ experimentName || experimentCode }}」
        </label>
        <p v-if="addError" class="sm-error">{{ addError }}</p>
        <div class="sm-modal-actions">
          <button type="button" class="sm-btn sm-btn--neutral" @click="closeAddModal">取消</button>
          <button type="submit" class="sm-btn sm-btn--primary" :disabled="submitting">{{ submitting ? '保存中…' : '确认添加' }}</button>
        </div>
      </form>
    </div>

    <!-- 导入结果 -->
    <div v-if="importResultOpen" class="sm-modal-overlay" @click.self="importResultOpen = false">
      <div class="sm-modal" role="dialog" aria-modal="true" aria-label="导入结果" @keydown.esc="importResultOpen = false">
        <h3>导入完成</h3>
        <ul class="sm-result-list">
          <li>新建 {{ importResult.created }} 人</li>
          <li>更新 {{ importResult.updated }} 人</li>
          <li>跳过 {{ importResult.skipped }} 人</li>
          <li v-if="importResult.assigned">已加入本实验 {{ importResult.assigned }} 人</li>
        </ul>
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

const showSettings = ref(false)
const props = defineProps({
  standalone: Boolean,
  experimentSteps:{type:Array,default:()=>[]},
  experimentCode: { type: String, default: '' },
  experimentName: { type: String, default: '' },
  allStudents: { type: Array, default: () => [] }
})

const emit = defineEmits(['refresh'])

const assignmentFilter = ref('all')
const checkedStudents=ref([]),taskInstructions=ref(''),reportDueAt=ref('')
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
    (assignmentFilter.value === 'all' || (assignmentFilter.value === 'assigned' ? isAssignedToCurrent(s) : !isAssignedToCurrent(s)))
  )
})

watch(() => props.experimentCode, () => {
  assignmentFilter.value = 'all'
  checkedStudents.value=[]
  message.value = ''
})

const studentGroups = computed(() => {
  const groups = new Map()
  for (const student of studentItems.value) {
    const name = student.studentClass || '未分班'
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(student)
  }
  return [...groups].map(([name, students]) => ({ name, students }))
})
const studentKey = student => JSON.stringify([student.studentClass || '未分班', student.userId])
const selectedRows = computed(() => displayStudents.value.filter(student => checkedStudents.value.includes(studentKey(student))))
watch([searchQuery, assignmentFilter], () => { checkedStudents.value = []; message.value = '' })

async function assignSelected() {
  if (busy.value || !props.experimentCode || !selectedRows.value.length) return
  const rows = [...selectedRows.value]
  const seen = new Set()
  for (const student of rows) {
    if (seen.has(student.userId)) {
      message.value = `${student.displayName} 在多个班级被选中，请保留一个班级。`
      messageType.value = 'error'
      return
    }
    seen.add(student.userId)
  }
  const groups = new Map()
  for (const student of rows) {
    const name = student.studentClass || '未分班'
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(student)
  }
  busy.value = true
  message.value = ''
  let assigned = 0
  try {
    for (const [className, students] of groups) {
      await teacherApi.bulkAssignExperiments({
        userIds: students.map(student => student.userId),
        experimentCodes: [props.experimentCode], className, mode: 'append',
        instructions: taskInstructions.value, reportDueAt: props.standalone ? null : reportDueAt.value || null
      })
      assigned += students.length
      checkedStudents.value = checkedStudents.value.filter(key => !students.some(student => studentKey(student) === key))
    }
    message.value = `已分配 ${assigned} 人。`
    messageType.value = 'success'
  } catch (e) {
    message.value = (assigned ? `已分配 ${assigned} 人；其余未分配：` : '') + (e.response?.data?.message || '分配失败')
    messageType.value = 'error'
  } finally {
    busy.value = false
    if (assigned) emit('refresh')
  }
}
function isAssignedToCurrent(stu) {
  return (stu.assignedExperimentCodes || []).includes(props.experimentCode)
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
      payload.experimentCodes = [props.experimentCode]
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

async function addToCurrent(stu) {
  if (!props.experimentCode) return
  busy.value = true
  message.value = ''
  try {
    await teacherApi.bulkAssignExperiments({
      userIds: [stu.userId],
      experimentCodes: [props.experimentCode],
      className:stu.studentClass,
      mode: 'append'
    })
    message.value = `已将 ${stu.displayName} 加入本实验。`
    messageType.value = 'success'
    emit('refresh')
  } catch (e) {
    message.value = e.response?.data?.message || e.message || '操作失败'
    messageType.value = 'error'
  } finally {
    busy.value = false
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
.student-manage { display:flex; flex-direction:column; min-height:0; height:100%; overflow:auto; background:white; font-size:14px; color:#1b2a40 }
.sm-toolbar,.sm-actions { display:flex; align-items:center; flex-wrap:wrap; gap:8px }
.sm-toolbar { flex:none; padding:10px 16px; border-bottom:1px solid #e4e9f1 }
.sm-actions { margin-left:auto }
.sm-search,.sm-select,.task-publishing input,.task-publishing textarea,.sm-btn { min-height:36px; border:1px solid #d7dfea; border-radius:6px; padding:0 10px; background:white }
.sm-search { flex:1; min-width:160px; max-width:280px }
.sm-btn { display:inline-flex; align-items:center; justify-content:center; cursor:pointer; white-space:nowrap }
.sm-btn:hover:not(:disabled) { background:#f6f8fb }
.sm-btn--primary { color:white; border-color:#4f46e5; background:#4f46e5 }
.sm-btn--primary:hover:not(:disabled) { background:#4338ca }
.sm-btn:disabled { opacity:.5; cursor:not-allowed }
.hidden-file { position:absolute; width:1px; height:1px; clip-path:inset(50%); overflow:hidden }
:focus-visible,.sm-btn:focus-within { outline:2px solid #818cf8; outline-offset:1px }
.task-publishing { display:flex; flex-wrap:wrap; align-items:flex-start; flex:none; gap:16px; padding:12px 16px; border-bottom:1px solid #e4e9f1 }
.task-publishing ol { flex:1; list-style:decimal; padding-left:22px; line-height:1.8; max-height:128px; overflow:auto }
.task-publishing label:first-of-type { flex:1 }
.task-publishing textarea,.task-publishing input { display:block; width:100%; margin-top:6px; padding:6px 10px }
.sm-table-wrap { min-height:220px; flex:1; overflow:auto }
.sm-table { width:100%; border-spacing:0; border-collapse:separate; min-width:730px; text-align:left }
.sm-table th,.sm-table td { padding:8px 14px; border-bottom:1px solid #e4e9f1; white-space:nowrap }
.sm-table th { position:sticky; z-index:1; top:0; font-weight:600; background:#f6f8fb }
.sm-table td:nth-child(5) { white-space:normal; overflow-wrap:anywhere; width:46% }
.sm-table tr:hover td { background:#f9faff }
.sm-table input { width:16px; height:16px; accent-color:#4f46e5; cursor:pointer; vertical-align:middle }
.student-class-row td { background:#fafbfe; color:#53647b }
.sm-link { color:#4f46e5; min-height:36px }
.sm-link:hover { text-decoration:underline }
.sm-link.danger { color:#b42318 }
.sm-tag:not(:last-child)::after { content:'、'; color:#8b98aa }
.sm-tag.current { font-weight:600; color:#4f46e5 }
.sm-tag.muted { color:#53647b }
.sm-message { padding:0 16px 10px }
@media(max-width:860px) {
  .sm-toolbar { padding:8px 12px }
  .sm-search { min-width:0; max-width:none }
  .sm-select { max-width:44% }
  .sm-actions { margin-left:0; width:100% }
  .sm-btn { padding-inline:8px }
  .task-publishing { flex-direction:column }
  .task-publishing label,.task-publishing ol { width:100% }
  .sm-table td:nth-child(2) { position:sticky; left:0; background:white }
}
.sm-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #53647b;
  font-size: 14px;
}
.sm-message {
  margin-top: 10px;
  font-size: 14px;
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
  width: 420px; max-height: 90dvh; overflow: auto;
  max-width: 92vw;
  background: #fff;
  border-radius: 14px;
  padding: 20px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.18);
}
.sm-modal h3 { font-size: 16px; font-weight: 700; color: #0f172a; }
.sm-modal-hint { margin-top: 6px; font-size: 14px; color: #53647b; line-height: 1.6; }
.sm-field { display: block; margin-top: 12px; }
.sm-field span { display: block; margin-bottom: 4px; font-size: 14px; font-weight: 600; color: #53647b; }
.sm-field input {
  width: 100%;
  height: 36px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 0 10px;
  font-size: 14px;
}
.sm-field input:focus { outline: 2px solid #c7d2fe; border-color: #818cf8; }
.sm-check {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  font-size: 14px;
  color: #475569;
}
.sm-error { margin-top: 10px; font-size: 14px; color: #dc2626; }
.sm-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.sm-result-list { margin-top: 12px; font-size: 14px; color: #334155; line-height: 1.8; }
.sm-result-errors {
  margin-top: 10px;
  max-height: 120px;
  overflow: auto;
  padding: 8px 10px;
  background: #fef2f2;
  border-radius: 8px;
  font-size: 14px;
  color: #b91c1c;
  line-height: 1.6;
}

</style>
