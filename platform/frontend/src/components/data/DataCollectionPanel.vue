<template>
  <section>
    <div @keydown.enter.prevent>
      <div
        v-for="field in fields"
        :key="field.key"
        class="field-row"
        :class="{ 'is-required': field.required }"
      >
        <label :for="`reading-${field.key}`" class="field-label">
          {{ field.label }}
          <small v-if="isComputedField(field) || field.readOnly">自动计算</small>
        </label>
        <input
          :id="`reading-${field.key}`"
          :aria-required="!!field.required"
          :value="localValues[field.key] ?? ''"
          @input="updateField(field.key, $event.target.value)"
          :type="field.type === 'number' ? 'number' : 'text'"
          :aria-label="[field.label, field.unit].filter(Boolean).join(' ')"
          :min="field.min"
          :max="field.max"
          step="any"
          class="field-input"
          :placeholder="field.placeholder || '—'"
          :disabled="readOnly || submitting || isComputedField(field) || field.readOnly"
        />
        <span class="field-unit">{{ field.unit || '' }}</span>
      </div>

      <p v-if="!fields.length" class="text-sm text-ink-muted text-center py-2">本步骤暂无需要采集的数据。</p>

      <div v-if="validationErrors.length" role="alert" class="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 space-y-0.5">
        <p v-for="(err, i) in validationErrors" :key="i">{{ err }}</p>
      </div>
    </div>

    <div v-if="!readOnly && fields.length" class="submit-row">
      <button
        type="button"
        class="btn-ghost data-action-btn border border-line-soft text-ink-base bg-white hover:border-brand-200 hover:bg-brand-50/50"
        :disabled="readOnly || submitting || !fields.length || !hasAnyValue"
        @click="onCheck"
      >
        {{ submitting && submitMode === 'check' ? '检查中…' : checkButtonLabel }}
      </button>
      <button
        type="button"
        class="btn-brand data-action-btn"
        :disabled="readOnly || submitting || !fields.length || !hasAnyValue"
        @click="onSaveOfficial"
      >
        {{ submitting && submitMode === 'official' ? '保存中…' : '保存为实验数据' }}
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  fields: { type: Array, default: () => [] },
  values: { type: Object, default: () => ({}) },
  submitMode: { type: String, default: '' },
  submitting: { type: Boolean, default: false },
  validationErrors: { type: Array, default: () => [] },
  readOnly: { type: Boolean, default: false }
})

const emit = defineEmits(['submit-check', 'save-official', 'update:values'])

const localValues = computed(() => withComputedValues(props.values))
const hasAnyValue = computed(() => Object.keys(currentPayload()).length > 0)
const hasScaleReadingField = computed(() =>
  props.fields.some((field) => field.scaleReading && !field.computed && !field.readOnly)
)
const checkButtonLabel = computed(() =>
  hasScaleReadingField.value ? '检查读数' : '检查数据'
)

function updateField(key, value) {
  const next = withComputedValues({ ...props.values, [key]: value })
  emit('update:values', payloadFromValues(next))
}

function isComputedField(field) {
  return !!String(field?.computed || '').trim()
}


function withComputedValues(values) {
  const next = { ...(values || {}) }
  for (const field of props.fields) {
    if (!isComputedField(field)) continue
    const computed = computeExpression(field.computed, next)
    next[field.key] = computed == null ? '' : formatNumber(computed)
  }
  return next
}

function computeExpression(expression, values) {
  const expr = String(expression || '').trim()
  const abs = expr.match(/^abs\((.+)\)$/i)
  if (abs) {
    const inner = computeExpression(abs[1], values)
    return inner == null ? null : Math.abs(inner)
  }
  const binary = expr.match(/^\s*([a-zA-Z_][\w]*)\s*([+\-*/])\s*([a-zA-Z_][\w]*)\s*$/)
  if (!binary) return null
  if ([binary[1], binary[3]].some(key => !String(values[key] ?? '').trim())) return null
  const left = Number(values[binary[1]])
  const right = Number(values[binary[3]])
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null
  switch (binary[2]) {
    case '+': return left + right
    case '-': return left - right
    case '*': return left * right
    case '/': return right === 0 ? null : left / right
    default: return null
  }
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return ''
  return Number(value.toFixed(6)).toString()
}

function payloadFromValues(values) {
  const payload = {}
  for (const f of props.fields) {
    const raw = values?.[f.key]
    if (raw == null || String(raw).trim() === '') continue
    payload[f.key] = String(raw).trim()
  }
  return payload
}

function currentPayload() {
  return payloadFromValues(localValues.value)
}

function onCheck() {
  emit('submit-check', currentPayload())
}

function onSaveOfficial() {
  emit('save-official', currentPayload())
}
</script>

<style scoped>
.submit-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 8px; padding-block: 10px 6px; }
.data-action-btn { @apply w-full rounded-md text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed; min-height: 36px; }
.field-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(88px, 38%) minmax(40px, 20%); align-items: center; gap: 8px; padding: 5px 0; border: none; }
.field-label, .field-unit { width: auto; font-size: 14px; overflow-wrap: anywhere; color: #53647b; }
.field-label small { display: block; color: #53647b; }
.field-input { width: 100%; min-height: 36px; padding: 4px 8px; border: 1px solid #e4e9f1; font-size: 14px; font-weight: 500; color: #1b2a40; }
.field-input:disabled { background: #f6f8fb; }
@media (max-width: 600px) { .field-input { font-size: 16px; } }
</style>
