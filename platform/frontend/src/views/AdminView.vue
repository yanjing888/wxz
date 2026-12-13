<template>
  <div class="admin-app">
    <AppTopBar title="系统管理" :inert="dialog ? true : undefined" @logout="logout">
      <template #center>
        <nav class="admin-nav" aria-label="管理端导航">
          <button
            v-for="item in tabs" :key="item.key" type="button"
            :aria-current="tab === item.key ? 'page' : undefined"
            @click="tab = item.key"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" :d="item.icon" />
            </svg>
            {{ item.label }}
          </button>
        </nav>
      </template>
    </AppTopBar>

    <main class="admin-main" :inert="dialog ? true : undefined">
      <p v-if="error && !dialog" class="admin-error" role="alert">{{ error }}</p>
      <section v-if="tab === 'users'" class="admin-list" aria-label="用户管理">
        <div class="admin-toolbar">
          <div class="user-filters">
            <input v-model.trim="query" type="search" placeholder="搜索账号或姓名" aria-label="搜索账号或姓名" />
            <select v-model="role" aria-label="用户身份">
              <option value="">全部身份</option>
              <option value="STUDENT">学生</option>
              <option value="TEACHER">教师</option>
              <option value="ADMIN">管理员</option>
            </select>
            <select v-model="className" aria-label="用户班级">
              <option value="">全部教学班</option>
              <option v-for="cls in classes" :key="cls" :value="cls">{{ cls }}</option>
            </select>
          </div>
          <div class="toolbar-actions">
            <button type="button" :disabled="busy || loading" @click="loadUsers">{{ loading ? '加载中…' : '刷新' }}</button>
            <button type="button" class="primary" :disabled="busy" @click="editUser()">新增用户</button>
          </div>
        </div>
        <div class="admin-table-scroll custom-scroll">
          <table class="admin-table users-table" :aria-busy="loading" aria-label="用户列表">
            <thead>
              <tr>
                <th scope="col">账号 / 学号</th>
                <th scope="col">姓名</th>
                <th scope="col">身份</th>
                <th scope="col">班级</th>
                <th scope="col">状态</th>
                <th scope="col" class="actions-title">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in userItems" :key="user.id">
                <td data-label="账号 / 学号">{{ user.username }}</td>
                <td data-label="姓名">{{ user.displayName }}</td>
                <td data-label="身份">{{ roleName(user.role) }}</td>
                <td data-label="班级">{{ userClasses(user) }}</td>
                <td data-label="状态"><span class="account-state" :class="{ disabled: !user.enabled }">{{ user.enabled ? '启用' : '停用' }}</span></td>
                <td class="actions-cell">
                  <div class="row-actions">
                    <button type="button" :disabled="busy" @click="editUser(user)">编辑</button>
                    <button type="button" :disabled="busy" @click="openPassword(user)">重置密码</button>
                    <button
                      type="button" :class="{ danger: user.enabled }"
                      :disabled="busy || user.id === Number(auth.userId)"
                      :title="user.id === Number(auth.userId) ? '不能停用当前登录账号' : undefined"
                      @click="toggleUser(user)"
                    >{{ user.enabled ? '停用' : '启用' }}</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!userTotal && !error">
                <td colspan="6" class="empty-state">{{ loading ? '加载中…' : '暂无符合条件的账号' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ListPagination v-model:page="userPage" v-model:page-size="userSize" :total="userTotal" :disabled="loading" />
      </section>

      <section v-else-if="tab === 'devices'" class="devices-section" aria-label="实验室与工位">
        <TeacherWorkstationMonitor :active="tab === 'devices'" management />
      </section>

      <section v-else class="admin-list" aria-label="操作记录">
        <div class="admin-toolbar">
          <div class="toolbar-actions">
            <button type="button" :disabled="busy" @click="loadAudit">{{ busy ? '加载中…' : '刷新' }}</button>
          </div>
        </div>
        <div class="admin-table-scroll custom-scroll">
          <table class="admin-table audit-table" :aria-busy="busy" aria-label="管理员操作记录">
            <thead><tr><th scope="col">时间</th><th scope="col">管理员 ID</th><th scope="col">操作</th></tr></thead>
            <tbody>
              <tr v-for="log in auditItems" :key="log.id">
                <td data-label="时间">{{ time(log.createdAt) }}</td>
                <td data-label="管理员 ID">{{ log.actorId }}</td>
                <td data-label="操作">{{ log.summary }}</td>
              </tr>
              <tr v-if="!auditTotal && !error"><td colspan="3" class="empty-state">{{ busy ? '加载中…' : '暂无操作记录' }}</td></tr>
            </tbody>
          </table>
        </div>
        <ListPagination v-model:page="auditPage" v-model:page-size="auditSize" :total="auditTotal" :disabled="busy" />
      </section>
    </main>

    <div v-if="dialog" class="admin-overlay" @click.self="closeDialog" @keydown.esc="closeDialog">
      <section class="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-dialog-title">
        <header>
          <h2 id="admin-dialog-title">{{ dialog === 'password' ? '重置密码' : form.id ? '编辑用户' : '新增用户' }}</h2>
          <button ref="closeButton" type="button" :disabled="busy" aria-label="关闭" @click="closeDialog">×</button>
        </header>
        <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
        <form v-if="dialog === 'user'" class="user-form" @submit.prevent="saveUser">
          <label>账号 / 学号<input v-model.trim="form.username" :disabled="!!form.id" maxlength="64" required autocomplete="off" /></label>
          <label>姓名<input v-model.trim="form.displayName" maxlength="64" required /></label>
          <label>身份
            <select v-model="form.role" :disabled="form.id === Number(auth.userId)">
              <option value="STUDENT">学生</option>
              <option value="TEACHER">教师</option>
              <option value="ADMIN">管理员</option>
            </select>
          </label>
          <label class="inline-label"><input v-model="form.enabled" type="checkbox" :disabled="form.id === Number(auth.userId)" />启用账号</label>
          <label v-if="form.role !== 'ADMIN'" :class="{ wide: form.role === 'TEACHER' }">
            {{ form.role === 'STUDENT' ? '行政班级' : '任教班级（留空可查看全部）' }}
            <input v-model.trim="form.studentClass" maxlength="64" />
          </label>
          <label v-if="form.role === 'STUDENT'">其他教学班（用逗号分隔）<input v-model="form.classesText" placeholder="选填" /></label>
          <label v-if="!form.id" class="wide">初始密码<input v-model="form.password" type="password" maxlength="128" required autocomplete="new-password" /></label>
          <div class="dialog-actions wide">
            <button type="button" :disabled="busy" @click="closeDialog">取消</button>
            <button class="primary" type="submit" :disabled="busy">{{ busy ? '保存中…' : '保存用户' }}</button>
          </div>
        </form>
        <form v-else class="password-form" @submit.prevent="resetPassword">
          <p>{{ passwordUser.displayName }}（{{ passwordUser.username }}）</p>
          <label>新密码<input v-model="newPassword" type="password" maxlength="128" required autocomplete="new-password" aria-describedby="reset-warning" /></label>
          <p id="reset-warning">重置后原登录会立即失效，需要使用新密码重新登录。</p>
          <div class="dialog-actions">
            <button type="button" :disabled="busy" @click="closeDialog">取消</button>
            <button type="submit" class="primary" :disabled="busy || !newPassword">{{ busy ? '重置中…' : '确认重置' }}</button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>
<script setup>
import ListPagination from '../components/common/ListPagination.vue'
import { usePagination } from '../composables/usePagination'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { adminApi } from '../api/admin'
import { workstationError } from '../api/workstations'
import TeacherWorkstationMonitor from '../components/teacher/TeacherWorkstationMonitor.vue'
import AppTopBar from '../components/layout/AppTopBar.vue'
const auth=useAuthStore(),router=useRouter()
const tabs=[
  {key:'users',label:'用户管理',icon:'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2m20 0v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75M13 7a4 4 0 11-8 0 4 4 0 018 0z'},
  {key:'devices',label:'实验室与工位',icon:'M3 21h18M5 21V5a2 2 0 012-2h10a2 2 0 012 2v16M9 7h1m4 0h1M9 11h1m4 0h1M10 21v-6h4v6'},
  {key:'audit',label:'操作记录',icon:'M12 8v4l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z'}
]
const tab=ref('users'),query=ref(''),role=ref(''),className=ref(''),users=ref([]),classes=ref([]),error=ref(''),busy=ref(false),loading=ref(false)
const dialog=ref(''),form=ref({}),passwordUser=ref(null),newPassword=ref(''),auditLogs=ref([])
const closeButton = ref(null)
let returnFocus
watch(dialog, async value => {
  if (value) {
    returnFocus = globalThis.document?.activeElement
    await nextTick()
    closeButton.value?.focus?.()
  } else {
    newPassword.value = ''
    form.value = {}
    passwordUser.value = null
    await nextTick()
    returnFocus?.focus?.()
  }
})
function closeDialog() {
  if (busy.value) return
  error.value = ''
  dialog.value = ''
}
function userClasses(user) {
  if (user.role === 'STUDENT') return user.classes.join('、') || '待分配'
  if (user.role === 'TEACHER') return user.studentClass || '全部教学班'
  return '—'
}
let sequence=0,filterTimer
const roleName=value=>({STUDENT:'学生',TEACHER:'教师',ADMIN:'管理员'})[value] || value
const time=value=>new Date(value).toLocaleString('zh-CN',{hour12:false})
async function loadUsers() {
  const run = ++sequence
  loading.value = true
  if (tab.value === 'users' && !dialog.value) error.value = ''
  try {
    const { data } = await adminApi.users({ query: query.value, role: role.value, className: className.value })
    if (run !== sequence) return
    users.value = data.users
    classes.value = data.classes
  } catch (e) {
    if (run === sequence && tab.value === 'users' && !dialog.value) error.value = workstationError(e)
  } finally {
    if (run === sequence) loading.value = false
  }
}
async function act(operation){if(busy.value)return false;busy.value=true;error.value='';try{await operation();return true}catch(e){error.value=workstationError(e);return false}finally{busy.value=false}}
function editUser(user){error.value='';form.value=user?{...user,classesText:user.classes.filter(c=>c!==user.studentClass).join('、'),password:null}:{username:'',displayName:'',role:'STUDENT',studentClass:'',classesText:'',enabled:true,password:''};dialog.value='user'}
async function saveUser(){const data={...form.value,classes:form.value.role==='STUDENT'?form.value.classesText.split(/[,，、\n]/).map(c=>c.trim()).filter(Boolean):[]};if(await act(()=>adminApi.saveUser(data,form.value.id))){dialog.value='';await loadUsers()}}
async function toggleUser(user){if(!window.confirm(`确认${user.enabled?'停用':'启用'}账号 ${user.username}？`))return;await act(async()=>{await adminApi.saveUser({...user,enabled:!user.enabled,password:null},user.id);await loadUsers()})}
function openPassword(user){passwordUser.value=user;newPassword.value='';error.value='';dialog.value='password'}
async function resetPassword(){if(await act(()=>adminApi.resetPassword(passwordUser.value.id,newPassword.value))){newPassword.value='';dialog.value='';await loadUsers()}}
async function loadAudit(){await act(async()=>{auditLogs.value=(await adminApi.audit()).data})}
function logout(){auth.logout();router.replace('/login')}
watch([query,role,className],()=>{clearTimeout(filterTimer);filterTimer=setTimeout(loadUsers,250)})
watch(tab,value=>{error.value='';if(value==='audit')loadAudit()})
onMounted(loadUsers)
onBeforeUnmount(()=>{clearTimeout(filterTimer);sequence++})
const { page: userPage, pageSize: userSize, total: userTotal, items: userItems } = usePagination(users, [query, role, className])
const { page: auditPage, pageSize: auditSize, total: auditTotal, items: auditItems } = usePagination(auditLogs, [])
</script>
<style scoped>
.admin-app {
  --line: #e4e9f1;
  --ink: #1b2a40;
  --muted: #53647b;
  --primary: #4f46e5;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background: white;
  color: var(--ink);
  font-size: 14px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}
.admin-main, .admin-list, .devices-section {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
button, input, select { min-width: 0; font: inherit; }
button, input:not([type=checkbox]), select {
  min-height: 36px;
  padding: 0 10px;
  border: 1px solid #d7dfea;
  border-radius: 6px;
  background: white;
  color: var(--ink);
}
button { cursor: pointer; white-space: nowrap; }
button:hover:not(:disabled) { color: var(--primary); border-color: #a5b4fc; }
button:disabled { color: #8794a5; cursor: not-allowed; }
input:disabled, select:disabled { background: #f7f9fc; color: var(--muted); }
input[type=checkbox] { width: 16px; height: 16px; accent-color: var(--primary); }
:where(button, input, select):focus-visible { outline: 2px solid #818cf8; outline-offset: -2px; }
button.primary { background: var(--primary); color: white; border-color: var(--primary); font-weight: 500; }
button.primary:hover:not(:disabled) { background: #4338ca; color: white; border-color: #4338ca; }
button.primary:disabled { opacity: .55; }

.admin-nav { display: flex; align-items: stretch; height: 100%; gap: clamp(12px, 2vw, 32px); }
.admin-nav button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 3px;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  color: var(--muted);
}
.admin-nav button[aria-current=page] { font-weight: 600; color: var(--primary); border-bottom-color: currentColor; }
.admin-nav button:hover:not(:disabled) { border-bottom-color: currentColor; }
.admin-nav svg { width: 19px; height: 19px; flex: none; }

.admin-toolbar, .user-filters, .toolbar-actions, .row-actions, .dialog-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.admin-toolbar { flex-wrap: wrap; flex-shrink: 0; padding: 10px 16px; border-bottom: 1px solid var(--line); }
.user-filters { flex: 1; min-width: 0; }
.user-filters input { width: min(32%, 270px); }
.user-filters select { max-width: min(32%, 280px); }
.toolbar-actions { margin-left: auto; }
.admin-table-scroll { flex: 1; min-height: 0; overflow: auto; }
.admin-table { width: 100%; text-align: left; border-spacing: 0; border-collapse: separate; }
.admin-table th, .admin-table td { padding: 12px 16px; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
.admin-table th { position: sticky; top: 0; z-index: 1; padding-block: 10px; background: #f7f9fc; color: var(--muted); font-size: 13px; font-weight: 600; white-space: nowrap; }
.admin-table tbody tr:hover { background: #fafbff; }
.users-table td { padding-block: 6px; }
.users-table th:nth-child(1) { width: 19%; }
.users-table th:nth-child(2) { width: 15%; }
.users-table th:nth-child(3), .users-table th:nth-child(5), .users-table th:last-child { width: 1%; }
.users-table td:nth-child(3), .users-table td:nth-child(5) { white-space: nowrap; }
.actions-title { text-align: right; }
.row-actions { justify-content: flex-end; gap: 12px; }
.row-actions button { border: 0; padding: 0; color: var(--primary); }
.row-actions button:hover:not(:disabled) { text-decoration: underline; text-underline-offset: 3px; }
.row-actions .danger:not(:disabled) { color: #b42318; }
.row-actions button:disabled { color: #8794a5; }
.account-state { display: inline-flex; align-items: center; gap: 6px; color: #047857; }
.account-state::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.account-state.disabled, .admin-table .empty-state { color: var(--muted); }
.admin-table .empty-state { padding: 32px 12px; text-align: center; }
.audit-table th:first-child { width: 208px; }
.audit-table th:nth-child(2) { width: 140px; }

.admin-error, #reset-warning { padding: 8px 12px; background: #fff4f4; color: #b42318; overflow-wrap: anywhere; }
.admin-overlay { position: fixed; inset: 0; z-index: 100; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 16px; background: #14203966; }
.admin-dialog {
  width: min(560px, 100%);
  max-height: calc(100dvh - 32px);
  min-width: 0;
  overflow: auto;
  padding: 0 20px 18px;
  background: white;
  border-radius: 10px;
  box-shadow: 0 12px 50px #14203933;
}
.admin-dialog header { display: flex; align-items: center; justify-content: space-between; min-height: 56px; margin-bottom: 16px; border-bottom: 1px solid var(--line); }
.admin-dialog h2 { font-size: 17px; font-weight: 600; }
.admin-dialog header button { width: 36px; margin-right: -8px; font-size: 22px; color: var(--muted); border: 0; }
.admin-dialog .admin-error { margin-bottom: 12px; }
.user-form, .password-form { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
.user-form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.admin-dialog label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); }
.admin-dialog .inline-label { flex-direction: row; align-items: center; align-self: end; min-height: 36px; }
.wide { grid-column: 1 / -1; }
.dialog-actions { justify-content: flex-end; padding-top: 2px; }
#reset-warning { color: #92400e; background: #fffbeb; }

@media (max-width: 900px) {
  .admin-toolbar { padding-inline: 12px; }
  .admin-table th, .admin-table td { padding-inline: 10px; }
}
@media (max-width: 720px) {
  .admin-nav { width: 100%; justify-content: space-evenly; gap: 4px; overflow-x: auto; }
  .admin-nav svg { display: none; }
  .user-filters { flex-basis: 100%; display: grid; grid-template-columns: 1fr 1fr; }
  .user-filters input, .user-filters select { width: 100%; max-width: 100%; }
  .user-filters input { grid-column: 1 / -1; }
  .admin-table, .admin-table tbody { display: block; }
  .admin-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .admin-table tbody tr { display: grid; padding: 10px 12px; border-bottom: 1px solid var(--line); }
  .admin-table td { display: block; border: 0; padding: 3px 0; }
  .admin-table td[data-label] { display: grid; grid-template-columns: 88px minmax(0, 1fr); align-items: baseline; }
  .admin-table td[data-label]::before { content: attr(data-label); color: var(--muted); font-size: 13px; }
  .row-actions { padding-top: 2px; gap: 20px; }
}
@media (max-width: 540px) {
  .admin-dialog { padding: 0 14px 14px; }
  .user-form { grid-template-columns: minmax(0, 1fr); gap: 10px; }
}
@media (max-height: 500px) {
  .admin-main { overflow-y: auto; }
  .admin-list, .devices-section { min-height: 370px; }
}
</style>
