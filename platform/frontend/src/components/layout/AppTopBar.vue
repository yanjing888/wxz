<template>
  <header class="app-header">
    <div class="header-main">
      <div class="brand-block">
        <img src="/images/jyd-logo.png" alt="竞业达 JYD" class="jyd-logo" />
        <div v-if="title || subtitle" class="brand-text">
          <h1 v-if="title" class="brand-title">{{ title }}</h1>
          <p v-if="subtitle" class="brand-sub">{{ subtitle }}</p>
        </div>
      </div>

      <slot name="left-extra" />

      <div v-if="$slots.center || center" class="header-center-slot">
        <slot name="center">{{ center }}</slot>
      </div>
      <div class="user-area">
        <div class="user-avatar brand-gradient">{{ userInitial }}</div>
        <span class="user-name">{{ auth.displayName || auth.username }}</span>
        <span class="user-sep" aria-hidden="true" />
        <button type="button" class="logout-link" @click="emit('logout')">退出</button>
      </div>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useAuthStore } from '../../stores/auth'

defineProps({
  title: { type: String, default: '大学物理实验智能体' },
  subtitle: { type: String, default: '' },
  center: { type: String, default: '' }
})

const emit = defineEmits(['logout'])
const auth = useAuthStore()

const userInitial = computed(() => {
  const n = (auth.displayName || auth.username || '').trim()
  return n ? n.charAt(0) : '用'
})
</script>

<style scoped>
.app-header {
  @apply shrink-0 bg-white border-b border-line-soft px-6;
  position: relative;
}
.header-main {
  @apply flex items-center gap-4 h-14;
}
.brand-block {
  @apply flex items-center gap-3 shrink-0 relative z-10;
}
.jyd-logo {
  @apply h-8 w-auto shrink-0 object-contain;
}
.brand-text {
  @apply min-w-0 leading-tight;
}
.brand-title {
  @apply text-[17px] font-bold text-ink-strong truncate;
}
.brand-sub {
  @apply mt-0.5 text-[12px] text-ink-faint truncate;
}
.header-center-slot {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  justify-content: center;
}
.user-area {
  @apply flex items-center gap-2.5 shrink-0 ml-auto relative z-10;
}
.user-avatar {
  @apply w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-bold shrink-0;
}
.user-name {
  @apply text-[13px] text-ink-base truncate max-w-[100px];
}
.user-sep {
  @apply w-px h-3.5 bg-line-soft shrink-0;
}
.logout-link {
  @apply text-[13px] text-ink-muted hover:text-brand-600 transition-colors;
}

.logout-link { min-height:36px }
.header-main :deep(.exp-select) { flex:0 1 auto; min-width:0 }
.header-main :deep(.exp-select-trigger) { max-width:min(240px,100%); min-height:36px }
@media (max-width:1080px) {
  .app-header { padding-inline:14px }
  .header-main { gap:10px; min-height:48px; height:auto; flex-wrap:wrap; row-gap:0; padding-top:5px }
  .header-center-slot { order:3; flex:1 0 100%; height:44px }
  .user-area { height:40px }
  .jyd-logo { height:26px }
  .header-main :deep(.exp-select) { flex:1; min-width:0 }
  .header-main :deep(.exp-select-trigger) { width:100%; max-width:300px }
}
@media (max-width:600px) {
  .user-name,.user-sep { display:none }
  .header-center-slot :deep(.tab-bar) { width:100%; overflow-x:auto; justify-content:safe center }
  .header-center-slot :deep(.tab-item) { flex:1; padding:0 5px; min-width:max-content }
  .header-center-slot :deep(.tab-label) { font-size:13px }
  .header-center-slot :deep(.tab-icon) { display:none }
}
</style>
