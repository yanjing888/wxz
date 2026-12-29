<template>
  <div class="expert-activity">
    <div class="activity-row">
      <button v-if="thoughts.length" type="button" :aria-expanded="expanded === 'thinking'"
        :class="{ active: thinking }" @click="toggle('thinking')">
        <ExpertIcon name="thinking" />
        {{ thinking ? '正在思考' : '深度思考' }}
        <ExpertIcon name="right" class="arrow" />
      </button>
      <button v-if="tools.length" type="button" :aria-expanded="expanded === 'tools'"
        :class="{ active: running, issue: issue && !running }" @click="toggle('tools')">
        <ExpertIcon name="bolt" />
        <span class="tool-summary">{{ toolSummary }}</span>
        <ExpertIcon name="right" class="arrow" />
      </button>
    </div>
    <div v-if="expanded === 'thinking'" class="activity-body custom-scroll" tabindex="0" aria-label="深度思考详情">
      <div v-for="entry in thoughts" :key="entry.id" class="thought">{{ entry.text }}</div>
    </div>
    <div v-if="expanded === 'tools'" class="activity-body custom-scroll" tabindex="0" aria-label="工具调用详情">
      <div v-for="entry in tools" :key="entry.id" class="tool">
        <span>{{ entry.label }}</span>
        <span :class="{ issue: entry.status === '失败' }">{{ entry.status }}<template v-if="entry.detail"> · {{ entry.detail }}</template></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import ExpertIcon from './ExpertIcon.vue'

const props = defineProps({ message: { type: Object, required: true } })
const expanded = ref('')
// The chat list can reuse a row when switching to another conversation.
watch(() => props.message, () => { expanded.value = '' })
function toggle(section) {
  expanded.value = expanded.value === section ? '' : section
}

const thoughts = computed(() => props.message.activity.filter(item => item.kind === 'thinking'))
const tools = computed(() => props.message.activity.filter(item => item.kind === 'tool_started'))
const running = computed(() => tools.value.find(item => item.status === '运行中'))
const issue = computed(() => tools.value.find(item => item.status === '失败')
  || tools.value.find(item => item.status !== '已完成' && item.status !== '运行中'))
const thinking = computed(() => props.message.streaming && props.message.thinking && !running.value)
const toolSummary = computed(() => {
  if (running.value) return '正在调用 · ' + running.value.label
  return '工具调用 ' + tools.value.length + ' 次' + (issue.value ? ' · ' + issue.value.status : '')
})
</script>

<style scoped>
.expert-activity { margin-bottom: 6px; color: #626c80; font-size: 12px; line-height: 1.6; }
.activity-row { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 16px; }
.activity-row button {
  display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%;
  min-height: 24px; font-weight: 500; border-radius: 4px;
}
.activity-row button:hover, .activity-row button[aria-expanded="true"], .active { color: #4757b3; }
.activity-row svg { width: 15px; height: 15px; }
.activity-row .arrow { width: 13px; height: 13px; }
[aria-expanded="true"] .arrow { transform: rotate(90deg); }
.tool-summary { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.activity-body {
  max-height: 144px; overflow: auto; overscroll-behavior: contain; overflow-wrap: anywhere;
  padding: 2px 10px; margin: 5px 0 8px 6px; border-left: 2px solid #d9deea;
}
.thought { white-space: pre-wrap; }
.thought + .thought { margin-top: 8px; }
.tool { display: flex; justify-content: space-between; gap: 12px; padding-block: 3px; }
.tool span:last-child { text-align: right; }
.issue { color: #a14d28; }
</style>
