<template>
  <section class="workstation-monitor" :class="{ 'compact-monitor': !management }">
    <div class="station-toolbar">
      <div class="room-picker"><label>实验室 <select v-model="roomId" :disabled="busy" aria-label="选择实验室"><option v-for="room in roomOptions" :key="room.id" :value="room.id">{{ room.name }}</option></select></label><span class="muted">工位 {{ stations.length }} 个</span>
        <span class="muted">已配摄像头 {{ configuredCount }} 个</span>
        <template v-if="!management">
          <span class="muted">已绑定 {{ boundCount }} 人</span>
          <span class="muted">未绑定工位 {{ stations.filter(s => !s.bindingCount).length }} 个</span>
        </template>
      </div>
      <div class="toolbar-actions">
        <button v-if="management" :disabled="busy" @click="createRoom">新增实验室</button>
        <button v-if="management && roomId" :disabled="busy" @click="renameRoom">重命名实验室</button>
        <button v-if="management" class="primary" :disabled="busy || !roomId" @click="editStation()">新增工位</button>
        <button v-if="!management" :disabled="busy || !boundCount" @click="clearRoomBindings">清空学生绑定</button>
        <button :disabled="busy || loading" @click="load">刷新</button>
      </div>
    </div>
    <p v-if="error" class="station-error" role="alert">{{ error }}</p>
    <div v-if="!stations.length" class="station-empty">{{ loading ? '加载工位…' : management ? '尚未配置工位，点击“新增工位”添加摄像头。' : '尚未配置工位，请联系管理员添加摄像头。' }}</div>
    <div v-if="management && stations.length" class="station-table">
      <table>
        <thead><tr><th>工位编号</th><th>名称</th><th>工位状态</th><th>摄像头</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="station in stationItems" :key="station.id">
            <td>{{ station.code }}</td>
            <td>{{ station.name }}</td>
            <td>{{ station.enabled ? '启用' : '停用' }}</td>
            <td>{{ station.cameraType === 'USB' ? 'USB 摄像头' : station.streamConfigured ? '已配视频流' : '未配置' }}</td>
            <td class="station-operations">
              <button :disabled="busy" @click="editStation(station)">编辑工位</button>
              <button :disabled="!station.enabled || (!station.streamConfigured && station.cameraType !== 'USB')" @click="openLive(station)">测试画面</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="!management" class="station-grid">
      <article v-for="station in stationItems" :key="station.id" class="station-card">
        <header><div class="station-title"><span class="station-number">{{ station.code }}</span><div><strong>{{ station.name }}</strong></div></div><span class="status-tag" :class="{ configured: station.enabled && (station.streamConfigured || station.cameraType === 'USB') }">{{ !station.enabled ? '已停用' : station.streamConfigured || station.cameraType === 'USB' ? '已配置' : '待配置' }}</span></header>
        <WorkstationPreview :station="station" :live="active && !pageHidden && !dialog" />
        <div class="station-members"><div class="members-heading"><span>当前学生</span><span>{{ station.bindingCount || 0 }} 人</span></div><div v-if="station.members?.length" class="member-tags"><span v-for="member in station.members" :key="member.id" :title="member.className + ' · ' + member.username">{{ member.name }}<small>{{ member.className }}</small></span></div><p v-else>{{ station.bindingCount ? '其他教学班已绑定' : '暂未绑定学生' }}</p></div>
        <div class="card-actions">
          <button :disabled="busy || station.canBind === false" @click="openBinding(station)">{{ station.bindingCount ? '调整学生' : '绑定学生' }}</button>
          <button class="primary" :disabled="!station.enabled || (!station.streamConfigured && station.cameraType !== 'USB')" @click="openLive(station)">放大画面</button>
        </div>
      </article>
    </div>
    <ListPagination v-model:page="stationPage" v-model:page-size="stationSize" :total="stationTotal" />
    <div v-if="dialog" class="station-overlay" @click.self="dialog = ''" @keydown.esc="dialog = ''">
      <section class="station-dialog" :class="{ 'video-dialog': dialog === 'live' }" role="dialog" aria-modal="true" :aria-label="dialogTitle">
        <header><h2>{{ dialogTitle }}</h2><button aria-label="关闭" @click="dialog = ''">关闭</button></header>
        <p v-if="error" class="station-error" role="alert">{{ error }}</p>
        <WorkstationPreview v-if="dialog === 'live' && liveStation" :station="liveStation" :live="active && !pageHidden" />
        <form v-if="dialog === 'binding'" class="binding-form" @submit.prevent="saveBinding">
          <label>教学班<select v-model="bindingClass" :disabled="busy" @change="bindingIds = []"><option value="" disabled>请选择教学班</option><option v-for="name in bindingRoster.classes" :key="name" :value="name">{{ name }}</option></select></label>
          <input v-model.trim="bindingSearch" type="search" placeholder="搜索姓名或学号" aria-label="搜索绑定学生" />
          <div class="binding-list"><label v-for="student in bindingItems" :key="student.id" :class="{ unavailable: student.stationId && student.stationId !== selectedId }"><input v-model="bindingIds" type="checkbox" :value="student.id" :disabled="busy || !!(student.stationId && student.stationId !== selectedId)" /><span><strong>{{ student.name }}</strong><small>{{ student.username }}</small></span><em v-if="student.stationId && student.stationId !== selectedId">已绑定其他工位</em></label><p v-if="!bindingCandidates.length" class="muted">{{ bindingClass ? '没有符合条件的学生，请先在学生管理中维护名单。' : '请先选择教学班' }}</p></div>
          <ListPagination v-model:page="bindingPage" v-model:page-size="bindingSize" :total="bindingTotal" :disabled="busy" />
          <div class="binding-footer"><span>已选 {{ bindingIds.length }} 人 / 最多 8 人</span><button type="button" :disabled="busy" @click="bindingIds = []">取消全选</button><button class="primary" :disabled="busy || bindingIds.length > 8">{{ busy ? '保存中…' : '保存绑定' }}</button></div>
        </form>
        <form v-if="dialog === 'edit'" class="device-form" @submit.prevent="save">
          <label>工位编号<input v-model.trim="form.code" required maxlength="32" placeholder="例如 01" /></label>
          <label>工位名称（选填）<input v-model.trim="form.name" maxlength="80" placeholder="例如 1 号实验台" /></label>
          <label class="wide">视频流地址或摄像头 IP<input v-model.trim="form.address" maxlength="1024" placeholder="ws://摄像头地址/实际路径.flv 或 192.168.1.20" /></label>
          <p class="muted wide">填写 IP 时，使用部署配置中的该型号播放路径。其他型号请填写完整 FLV 视频流地址。暂未接入设备可先留空。</p>
          <label class="check-label wide"><input v-model="form.enabled" type="checkbox" />启用工位</label>
          <button class="primary wide" :disabled="busy">{{ busy ? '保存中…' : '保存配置' }}</button>
        </form>
      </section>
    </div>
  </section>
</template>
<script setup>
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WorkstationPreview from '../monitor/WorkstationPreview.vue'
import { workstationApi, workstationError } from '../../api/workstations'
const props = defineProps({ active: Boolean, management: Boolean })
const dashboard = ref({ rooms: [], stations: [] }), roomId = ref(null), loading = ref(false), busy = ref(false), error = ref('')
const dialog = ref(''), form = ref({}), selectedId = ref(null), pageHidden = ref(document.hidden)
const bindingRoster = ref({ classes: [], students: [] }), bindingClass = ref(''), bindingIds = ref([]), bindingSearch = ref('')
const configuredCount = computed(() => stations.value.filter(s => s.enabled && (s.streamConfigured || s.cameraType === 'USB')).length)
const boundCount = computed(() => stations.value.reduce((total, s) => total + (s.bindingCount || 0), 0))
const bindingCandidates = computed(() => bindingRoster.value.students.filter(s => s.classes.includes(bindingClass.value) && (!bindingSearch.value || (s.name + ' ' + s.username).toLowerCase().includes(bindingSearch.value.toLowerCase()))))
let timer, sequence = 0
const roomOptions = computed(() => props.management ? dashboard.value.rooms : dashboard.value.rooms.filter(room => dashboard.value.stations.some(station => station.roomId === room.id)))
const stations = computed(() => dashboard.value.stations.filter(station => station.roomId === roomId.value))
const liveStation = computed(() => stations.value.find(station => station.id === selectedId.value))
const dialogTitle = computed(() => dialog.value === 'binding' ? (liveStation.value?.name || '工位') + ' · 绑定学生' : dialog.value === 'live' ? (liveStation.value?.name || '工位') + ' · 实时画面' : form.value.id ? '编辑工位配置' : '新增工位')
async function openBinding(station) {
  if (busy.value) return
  busy.value = true; error.value = ''; const currentRoom = roomId.value; const run = sequence
  try {
    const { data } = await workstationApi.bindingStudents(currentRoom)
    if (run !== sequence || roomId.value !== currentRoom || !props.active) return
    bindingRoster.value = data; selectedId.value = station.id
    bindingClass.value = station.members?.[0]?.className || data.classes[0] || ''
    bindingIds.value = (station.members || []).map(m => m.id); bindingSearch.value = ''; dialog.value = 'binding'
  } catch (e) { error.value = workstationError(e) } finally { busy.value = false }
}
async function saveBinding() {
  if (await act(() => workstationApi.bindStudents(selectedId.value, bindingClass.value, bindingIds.value))) dialog.value = ''
}
async function clearRoomBindings() {
  if (!window.confirm('清空当前实验室的学生绑定？下节课可重新选择学生。')) return
  await act(() => workstationApi.clearBindings(roomId.value))
}
async function load() {
  const run = ++sequence; loading.value = true
  try {
    const { data } = await workstationApi.overview()
    if (run !== sequence) return
    dashboard.value = data; error.value = ''
    if (!roomOptions.value.some(room => room.id === roomId.value)) {
      const remembered = Number(localStorage.getItem('wxz_lab_room_id'))
      roomId.value = roomOptions.value.find(room => room.id === remembered)?.id || roomOptions.value.find(room => data.stations.some(station => station.roomId === room.id))?.id || roomOptions.value[0]?.id || null
    }
    if (dialog.value === 'live' && !liveStation.value) dialog.value = ''
  } catch (e) { if (run === sequence) error.value = workstationError(e) }
  finally { if (run === sequence) loading.value = false }
}
async function act(operation) {
  if (busy.value) return false
  busy.value = true; error.value = ''
  try { await operation(); await load(); return true } catch (e) { error.value = workstationError(e); return false } finally { busy.value = false }
}
async function createRoom() {
  const name = window.prompt('实验室名称，例如物理楼 302'); if (!name?.trim()) return
  await act(async () => { const { data } = await workstationApi.createRoom(name.trim()); roomId.value = data.id })
}
async function renameRoom() {
  const room = dashboard.value.rooms.find(item => item.id === roomId.value)
  const name = window.prompt('实验室名称', room?.name || ''); if (!name?.trim()) return
  await act(() => workstationApi.renameRoom(undefined, name.trim(), roomId.value))
}
async function editStation(station) {
  error.value = ''; const run = sequence
  const next = station ? { id: station.id, code: station.code, name: station.name, enabled: station.enabled, address: '' } : { code: '', name: '', enabled: true, address: '' }
  if (station) {
    try { const { data } = await workstationApi.config(station.id); if (run !== sequence) return; next.address = data.streamUrl || '' }
    catch (e) { error.value = workstationError(e); return }
  }
  form.value = next; dialog.value = 'edit'
}
async function save() {
  const data = { code: form.value.code.trim(), name: form.value.name.trim() || form.value.code.trim() + ' 号工位', address: form.value.address.trim(), enabled: form.value.enabled }
  if (await act(() => workstationApi.saveSimple(roomId.value, data, form.value.id))) dialog.value = ''
}
function openLive(station) { selectedId.value = station.id; error.value = ''; dialog.value = 'live' }
function updateVisibility() { pageHidden.value = document.hidden }
watch(roomId, value => { if (value) localStorage.setItem('wxz_lab_room_id', String(value)); dialog.value = '' })
watch(() => props.active, active => {
  clearInterval(timer); sequence++; dialog.value = ''
  if (active) { load(); timer = setInterval(() => { if (!busy.value && !document.hidden && !['edit', 'binding'].includes(dialog.value)) load() }, 10000) }
}, { immediate: true })
onMounted(() => document.addEventListener('visibilitychange', updateVisibility))
onBeforeUnmount(() => { clearInterval(timer); sequence++; document.removeEventListener('visibilitychange', updateVisibility) })
const { page: stationPage, pageSize: stationSize, total: stationTotal, items: stationItems } = usePagination(stations, [roomId])
const { page: bindingPage, pageSize: bindingSize, total: bindingTotal, items: bindingItems } = usePagination(bindingCandidates, [bindingClass, bindingSearch, selectedId])
</script>
<style scoped>
.workstation-monitor { height:100%; overflow:auto; min-width:0; background:white; color:#1b2a40; font-size:14px }
.station-toolbar,.room-picker,.room-picker label,.toolbar-actions,.card-actions,.station-title,.member-tags,.station-dialog>header,.station-card header { display:flex; gap:8px; align-items:center; flex-wrap:wrap }
.station-toolbar,.station-dialog>header,.station-card header { justify-content:space-between; padding:10px 16px; border-bottom:1px solid #e4e9f1 }
.room-picker { gap:10px 16px }
.room-picker select { max-width:min(430px,65vw) }
.muted,.station-members p,.member-tags small { color:#53647b }
button,input:not([type=checkbox]),select { min-width:0; min-height:36px; padding:0 10px; background:white; border:1px solid #d7dfea; border-radius:6px; font:inherit }
button { cursor:pointer }
button:disabled { cursor:default; opacity:.5 }
button:hover:not(:disabled) { color:#4f46e5; border-color:#a5b4fc }
.primary,.primary:hover:not(:disabled) { background:#4f46e5; border-color:#4f46e5; color:white }
.station-empty { padding:40px 12px; text-align:center; color:#53647b }
.station-error { color:#b42318; background:#fff4f4; padding:10px }
.station-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,288px),1fr)); padding:16px; gap:14px }
.station-card { min-width:0; border:1px solid #e4e9f1; border-radius:8px; overflow:hidden; display:flex; flex-direction:column }
.station-title,.member-tags { min-width:0; overflow-wrap:anywhere }
.station-number { color:#4f46e5; font-weight:600 }
.status-tag { font-size:13px; color:#53647b }
.status-tag.configured { color:#087458 }
.station-card :deep(.station-preview) { border-radius:0 }
.station-members { padding:10px 14px; flex:1 }
.members-heading { display:flex; justify-content:space-between; margin-bottom:6px }
.member-tags small { margin-left:5px; font-size:13px }
.card-actions { justify-content:flex-end; padding:8px 14px; border-top:1px solid #e4e9f1 }
.station-table { max-width:100%; overflow:auto }
table { min-width:640px; width:100%; text-align:left }
th,td { padding:9px 16px; border-bottom:1px solid #e4e9f1; overflow-wrap:anywhere }
th { background:#f6f8fb; font-weight:600 }
.station-operations { white-space:nowrap }
.station-operations button { border:0; padding:0; margin-right:16px; color:#4f46e5 }
.station-dialog>header { padding:0 0 12px; margin-bottom:16px }
.station-overlay{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:22px;background:#15203966}.station-dialog{width:100%;max-width:580px;max-height:90vh;overflow:auto;padding:24px;background:white;border-radius:14px;box-shadow:0 15px 70px #15203933}.station-dialog.video-dialog{max-width:1000px}.station-dialog h2{font-size:17px;margin:0}.device-form{display:grid;grid-template-columns:1fr 1fr;gap:16px}.device-form label{display:flex;flex-direction:column;gap:8px}.device-form .wide{grid-column:1/-1}.device-form .check-label{flex-direction:row;align-items:center}.device-form p{margin:0}@media(max-width:600px){.station-grid,.device-form{grid-template-columns:1fr}.station-dialog{padding:18px}}
.binding-form{display:flex;flex-direction:column;gap:14px}.binding-form>label{display:flex;align-items:center;gap:12px}.binding-form>label select{flex:1}.binding-form>.muted{margin:0}.binding-list{max-height:320px;overflow:auto;border:1px solid #e4e9f1;border-radius:8px;padding:4px 12px;min-height:100px}.binding-list>label{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #f1f5f9;cursor:pointer}.binding-list>label:last-child{border:0}.binding-list strong{font-size:13px;font-weight:600}.binding-list small{display:block;color:#53647b;font-size:13px;margin-top:4px}.binding-list em{font-size:13px;font-style:normal;color:#53647b;margin-left:auto}.binding-list .unavailable{opacity:.6;cursor:default}.binding-footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.binding-footer>span{margin-right:auto;font-size:12px;color:#64748b}input[type=checkbox]{accent-color:#6366f1;width:15px;height:15px}button,input,select{transition:border-color .15s,background .15s}:is(button,input,select):focus-visible{outline:2px solid #a5b4fc;outline-offset:2px}
@media(max-width:640px) {
  .station-toolbar,.station-grid { padding:10px 12px }
  .room-picker { gap:6px 12px }
  .room-picker label { width:100% }
  .station-overlay { padding:10px }
}
</style>
