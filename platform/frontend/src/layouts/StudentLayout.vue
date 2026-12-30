<template>
  <div class="student-app h-full flex flex-col">
    <AppTopBar v-if="route.name !== 'physics-lab'" :class="{ 'overview-header': overview, 'experiment-header': !overview }" title="" subtitle="" @logout="logout">
      <template #left-extra>
        <StudentExperimentSwitcher v-if="!overview" />
      </template>
      <template #center>
        <StudentTabBar />
      </template>
    </AppTopBar>

    <main class="content-area flex-1 min-h-0">
      <router-view v-slot="{ Component }">
        <component :is="Component" v-if="Component" :key="route.name === 'physics-lab' ? route.params.code : route.name === 'lab' ? route.query.exp : undefined" class="page-root" />
      </router-view>
    </main>
  </div>
</template>

<script setup>
import { useRouter, useRoute } from 'vue-router'
import { computed, watch } from 'vue'
import { useTaskStore } from '../stores/tasks'
import { studentExperimentApi } from '../api'
import { useExperimentAvailability } from '../composables/useExperimentAvailability'
import AppTopBar from '../components/layout/AppTopBar.vue'
import StudentExperimentSwitcher from '../components/layout/StudentExperimentSwitcher.vue'
import StudentTabBar from '../components/layout/StudentTabBar.vue'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const auth = useAuthStore()
const route=useRoute(),tasks=useTaskStore()
const overview = computed(() => ['my-learning', 'experiments'].includes(route.name))
watch(() => route.fullPath, () => tasks.load().catch(() => {}), { immediate: true })
useExperimentAvailability(tasks, studentExperimentApi.experimentAvailability)

function logout() {
  auth.logout()
  router.replace('/login')
}
</script>

<style scoped>
.content-area {
  @apply flex flex-col overflow-hidden;
}
:deep(.page-root) {
  @apply flex-1 min-h-0 flex flex-col;
}
/* Allow the experiment switcher and navigation to coexist on lab tablets. */
@media (min-width: 961px) and (max-width: 1330px) {
  .experiment-header :deep(.jyd-logo) { height: 24px; }
  .experiment-header :deep(.tab-item) { padding-inline: 10px; }
  .experiment-header :deep(.exp-select-trigger) { max-width: min(220px, calc(50vw - 345px)); }
}
@media (max-width: 960px) {
  .experiment-header :deep(.header-center-slot) { position: static; transform: none; height: 40px; }
  .experiment-header :deep(.tab-bar) { width: 100%; }
  .experiment-header :deep(.tab-item) { flex: 1; padding: 0; justify-content: center; }
  .experiment-header :deep(.tab-icon) { display: none; }
}
@media (max-width: 760px) {
  .overview-header :deep(.header-center-slot) { position: static; transform: none; height: 44px; }
  .overview-header :deep(.tab-bar) { width: 100%; }
  .overview-header :deep(.tab-item) { flex: 1; padding: 0; justify-content: center; }
  .overview-header :deep(.tab-icon) { display: none; }
  .experiment-header :deep(.jyd-logo) { height: 21px; }
  .experiment-header :deep(.exp-select) { flex: 1; min-width: 0; }
  .experiment-header :deep(.exp-select-trigger) { max-width: 100%; }
  .experiment-header :deep(.user-area) { flex-shrink: 0; }
  .experiment-header :deep(.exp-select-name) { min-width: 0; }
}
@media (max-width: 390px) {
  .experiment-header :deep(.user-avatar) { display: none; }
}
</style>
