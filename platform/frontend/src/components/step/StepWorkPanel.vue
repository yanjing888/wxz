<template>
  <section v-if="description || tutorialImages.length || checklist.length || warnings.length" class="step-work-panel" aria-label="操作指导">
    <p v-if="description" class="description">{{ description }}</p>
    <ol v-if="checklist.length">
      <li v-for="(item, index) in checklist" :key="index">{{ item }}</li>
    </ol>
    <div v-if="warnings.length" class="warnings" role="note">
      <p v-for="(item, index) in warnings" :key="index">{{ item }}</p>
    </div>
    <TutorialImageGallery v-if="tutorialImages.length" :images="tutorialImages" size="compact" title-prefix="步骤示意图" />
  </section>
</template>

<script setup>
import { computed } from 'vue'
import TutorialImageGallery from '../tutorial/TutorialImageGallery.vue'

const props = defineProps({
  step: { type: Object, default: null }
})

const description = computed(() => (props.step?.desc || '').trim())

const tutorialImages = computed(() => props.step?.tut?.images || [])

const checklist = computed(() => {
  const steps = props.step?.tut?.steps
  return Array.isArray(steps) ? steps.filter(Boolean) : []
})

const warnings = computed(() => {
  const items = props.step?.tut?.warnings
  return Array.isArray(items) ? items.filter(Boolean) : []
})
</script>

<style scoped>
.step-work-panel { display: grid; gap: 8px; padding: 4px 16px 12px; font-size: 14px; line-height: 1.6; color: #1b2a40; overflow-wrap: anywhere; }
.description { white-space: pre-line; color: #53647b; }
ol { list-style: decimal; padding-left: 20px; }
li + li, .warnings p + p { margin-top: 4px; }
li::marker { @apply text-brand-700; }
.warnings { padding: 6px 10px; color: #92400e; border-left: 3px solid #f59e0b; background: #fffbeb; }
</style>
