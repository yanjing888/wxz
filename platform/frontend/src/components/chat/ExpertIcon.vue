<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[name]" />
  </svg>
</template>

<script setup>
defineProps({ name: { type: String, required: true } })
const paths = {
  plus: 'M5 12h14M12 5v14',
  bolt: 'M13.5 2 3.8 13.4a.8.8 0 0 0 .6 1.3H11L10.5 22l9.7-11.4a.8.8 0 0 0-.6-1.3H13z',
  clip: 'm21 12-8 8a6 6 0 0 1-8.5-8.5L14 2a4 4 0 0 1 5.7 5.7l-9.5 9.5a2 2 0 0 1-2.8-2.8L16 6',
  chat: 'M4 4h16q1 0 1 1v12q0 1-1 1H8l-5 4V5q0-1 1-1ZM9 11h6m-3-3v6',
  wand: 'm15 6 3 3L6 21l-3-3zM4 6h4M6 4v4m10 9h4m-2-2v4m0-16h3m-1.5-1.5v3M11 10l3 3',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2m-7 9v3',
  send: 'M21 3 3 10.5l7.4 3.1L13.5 21 21 3ZM10.4 13.6 21 3',
  stop: 'M6 6h12v12H6z',
  mode: 'M10 2q8 0 9 6l3 2-4 4-3-3-1-1L5 20a2 2 0 1 1-3-3l10-9-1-4z',
  thinking: 'M9 17c0-4-4-3-4-9a7 7 0 1 1 14 0c0 6-4 5-4 9H9zm0 4h6',
  camera: 'M3 6h5l1-2h6l1 2h5v14H3zM8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  readings: 'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11',
  file: 'M5 2h10l5 5v15H5zM14 2v6h6M12 18v-7m-3 3 3-3 3 3',
  folder: 'M2 5h7l2 3h11v12H2zM12 17v-6m-3 3 3-3 3 3',
  check: 'm5 12 4 4 10-10',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6'
}
</script>

<style scoped>
svg { width: 17px; height: 17px; flex: none; }
</style>
