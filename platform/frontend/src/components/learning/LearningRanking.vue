<template>
  <div class="learning-ranking" :class="{ management }">
    <table><thead><tr><th>排名</th><th>学生</th><th>积分</th><th v-if="management">完成实验</th><th v-if="management">报告均分</th><th v-if="management"></th></tr></thead>
      <tbody><tr v-for="(row, index) in rankingItems" :key="row.userId || row.username + index" :class="{ 'self-row': row.self }"><td><span class="rank-number" :class="{ leading: row.rank && row.rank <= 3, first: row.rank === 1, second: row.rank === 2, third: row.rank === 3 }">{{ row.rank || '—' }}</span></td><td><div class="student-cell"><span v-if="management" class="ranking-avatar" aria-hidden="true">{{ row.name?.trim().slice(0, 1) || '—' }}</span><div><span class="ranking-name">{{ row.name }}</span><span v-if="row.self" class="self-label">我</span><div v-if="management" class="student-number">{{ row.username }}</div></div></div></td><td class="points-cell">{{ row.points }}</td><td v-if="management" class="numeric-cell">{{ row.finishedCount }}</td><td v-if="management" class="numeric-cell" :class="{ 'score-empty': row.averageScore == null }">{{ row.averageScore ?? '—' }}</td><td v-if="management"><button type="button" @click="$emit('select', row)">查看详情<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></td></tr></tbody>
    </table><div v-if="!rows.length" class="ranking-empty">暂无记录</div>
    <ListPagination v-model:page="rankingPage" v-model:page-size="rankingSize" :total="rankingTotal" />
  </div>
</template>
<script setup>
import ListPagination from '../common/ListPagination.vue'
import { usePagination } from '../../composables/usePagination'
const props = defineProps({ rows: { type: Array, default: () => [] }, management: Boolean, paginationKey: String })
defineEmits(['select'])
const { page: rankingPage, pageSize: rankingSize, total: rankingTotal, items: rankingItems } = usePagination(() => props.rows, [])
</script>
<style scoped>
.learning-ranking{overflow:auto}.learning-ranking table{width:100%;border-collapse:collapse;font-size: 12px;color: #475569;white-space:nowrap}.learning-ranking th{background:#f8fafc;color: #53647b;font-weight:500;text-align:left;padding:10px 12px;border-bottom:1px solid #e4e9f1;position:sticky;top:0;z-index:1}.learning-ranking td{padding:10px 12px;border-bottom:1px solid #f1f5f9}.rank-number{display:inline-grid;place-items:center;min-width:23px;height:23px;border-radius:6px;color: #53647b;font-weight:600}.rank-number.leading{background:#eef2ff;color: #6366f1}.self-row{background:#fafaff}.self-label{margin-left:6px;color: #6366f1;border:1px solid #e0e7ff;border-radius:4px;padding:1px 4px;font-size: 10px}.points-cell{font-weight:600;color: #4f46e5;font-variant-numeric:tabular-nums}.student-number{margin-top:5px;color: #53647b;font-size: 12px}.ranking-empty{padding:40px;text-align:center;color: #53647b;font-size: 13px}.learning-ranking button{min-height:36px;background:white;border:1px solid #e4e9f1;border-radius:6px;padding:5px 10px;color: #6366f1;cursor:pointer}
.student-cell{display:flex;align-items:center;gap:10px}.management table{min-width:560px;font-size: 13px}.management th{padding:10px 14px;background:#fafbfe;font-size: 12px;border-bottom-color:#e9edf5}.management td{padding:10px 14px;border-bottom-color:#eef1f6;transition:background .15s}.management tr:last-child td{border-bottom:0}.management tbody tr:hover td{background:#f8f9ff}.management th:nth-child(n+3),.management td:nth-child(n+3){text-align:right}.management th:first-child{width:64px}.management th:nth-child(2){min-width:150px}.management .rank-number{width:28px;height:28px;font-size: 13px;border:1px solid transparent;border-radius:8px;font-variant-numeric:tabular-nums}.management .rank-number.first{color: #6357c6;background:#f0edff;border-color:#e5dfff}.management .rank-number.second{color: #4c718c;background:#eef5fa;border-color:#dfeaf3}.management .rank-number.third{color: #a17a48;background:#fbf4e9;border-color:#f1e5d1}.ranking-avatar{display:grid;place-items:center;width:34px;height:34px;flex-shrink:0;border-radius:10px;background:#f1f3fa;color: #69758d;border:1px solid #e7ebf3;font-size: 13px;font-weight:600}.management .ranking-name{font-size: 14px;font-weight:600;color: #1b2a40}.management .student-number{font-size: 12px;color: #53647b;margin-top:4px;font-variant-numeric:tabular-nums}.management .points-cell{font-size:16px;color: #5b54d6;font-weight:650}.management .numeric-cell{color: #475569;font-variant-numeric:tabular-nums}.management .score-empty{color: #b0b9c8}.management button{display:inline-flex;align-items:center;gap:6px;border-color:#e5e8f4;background:#fff;padding:6px 10px;font-size: 14px;color: #6366f1}.management button:hover{background:#eef2ff;border-color:#c7d2fe}.management button svg{width:12px;height:12px}.management .ranking-empty{padding:36px 16px;color: #53647b}

/* Table hierarchy: labels remain distinct from the data rows. */
thead th { font-size:13px; font-weight:700; color:#1b2a40; line-height:1.5; }
thead th button { font:inherit; color:inherit; }
tbody td { font-size:14px; line-height:1.6; }
@media(max-width:640px) {
  .learning-ranking button { min-height:44px }
  .learning-ranking :is(th,td) { padding:8px }
}
</style>
