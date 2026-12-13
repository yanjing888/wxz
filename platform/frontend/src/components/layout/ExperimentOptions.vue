<template>
  <optgroup v-for="group in groupExperiments(items)" :key="group.key" :label="group.label">
    <option v-for="item in group.items" :key="item.code" :value="item.code">{{ item.name }}</option>
  </optgroup>
</template>

<script setup>
import { groupExperiments } from '../../utils/experimentCategories'
defineProps({ items: { type: Array, default: () => [] } })
</script>
