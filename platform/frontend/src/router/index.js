import { Capacitor } from '@capacitor/core'
import { createRouter, createWebHashHistory, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { studentExperimentApi } from '../api'
import { useTaskStore } from '../stores/tasks'
import { lastExperiment } from '../utils/experimentFlow'
import {
  experimentCodeFromRoute,
  labEntryBlockedRoute,
  physicsLabRoute,
  SIMULATION_GATED_ROUTE_NAMES
} from '../utils/prepSimulation'

const studentMeta = { requiresAuth: true, role: 'STUDENT' }

const routes = [
  {
    path: '/',
    component: () => import('../layouts/StudentLayout.vue'),
    meta: studentMeta,
    children: [
      { path: '', redirect: { name: 'experiments' } },
      { path: 'learning', name: 'my-learning', component: () => import('../views/MyLearningView.vue'), meta: studentMeta },
      { path: 'tasks', name: 'student-tasks', redirect: { name: 'experiments' } },
      {
        path: 'reports',
        name: 'student-reports',
        redirect: () => {
          const code = useTaskStore().current?.experimentCode || lastExperiment() || localStorage.getItem('wxz_exp')
          return code ? { name: 'after-center', params: { code }, query: { tab: 'report' } } : { name: 'lab' }
        },
        meta: studentMeta
      },
      {
        path: 'experiments',
        name: 'experiments',
        component: () => import('../views/experiment/MyExperimentsView.vue'),
        meta: studentMeta
      },
      {
        path: 'after/:code',
        name: 'after-center',
        component: () => import('../views/after/AfterCenterView.vue'),
        meta: studentMeta
      },
      {
        path: 'agents',
        name: 'agents',
        component: () => import('../views/AgentHubView.vue'),
        meta: studentMeta
      },
      {
        path: 'agents/:code/:agent',
        name: 'agent-workspace',
        component: () => import('../views/AgentWorkspaceView.vue'),
        meta: studentMeta
      },
      {
        path: 'prep/:code',
        name: 'prep-ready',
        component: () => import('../views/experiment/PrepareReadyView.vue'),
        meta: studentMeta
      },
      {
        path: 'prep/:code/physics-lab',
        name: 'physics-lab',
        component: () => import('../views/experiment/PhysicsLabView.vue'),
        props: true,
        meta: studentMeta
      },
      {
        path: 'prep/:code/simulation',
        name: 'prep-simulation',
        component: () => import('../views/experiment/SimulationPrepView.vue'),
        meta: studentMeta
      },
      {
        path: 'lab',
        name: 'lab',
        component: () => import('../views/LabView.vue'),
        meta: studentMeta
      },
      {
        path: 'monitor',
        name: 'lab-monitor',
        redirect: to => ({ name: 'lab', query: to.query }),
        meta: studentMeta
      },
      {
        path: 'after/:code/report',
        name: 'after-report',
        component: () => import('../views/after/AfterReportView.vue'),
        meta: studentMeta
      },
      {
        path: 'after/:code/review',
        name: 'after-review',
        component: () => import('../views/after/AfterReviewView.vue'),
        meta: studentMeta
      },
      {
        path: 'files',
        name: 'files',
        component: () => import('../views/FilesView.vue'),
        meta: studentMeta
      },
      { path: 'profile', redirect: { name: 'lab' } },
      {
        path: 'experiments/:code',
        redirect: (to) => ({ name: 'lab', query: { exp: to.params.code } })
      },
      {
        path: 'experiments/:code/:rest(.*)',
        redirect: (to) => ({ name: 'lab', query: { exp: to.params.code } })
      }
    ]
  },
  { path: '/home', redirect: { name: 'experiments' } },
  { path: '/admin', name: 'admin', component: () => import('../views/AdminView.vue'), meta: { requiresAuth: true, role: 'ADMIN' } },
  { path: '/ai', redirect: { name: 'agents' } },
  { path: '/ai/:code', redirect: { name: 'agents' } },
  { path: '/experiment/:code', redirect: (to) => ({ name: 'lab', query: { exp: to.params.code } }) },
  {
    path: '/teacher',
    name: 'teacher',
    component: () => import('../views/TeacherView.vue'),
    meta: { requiresAuth: true, role: 'TEACHER' }
  },
  { path: '/login', name: 'login', component: () => import('../views/LoginView.vue') },
  { path: '/teacher/process/:sessionId', name: 'teacher-process-detail', component: () => import('../views/TeacherProcessDetailView.vue'), meta: { requiresAuth: true, role: 'TEACHER' } },
  { path: '/:pathMatch(.*)*', redirect: { name: 'lab' } }
]

const router = createRouter({
  history: Capacitor.isNativePlatform() ? createWebHashHistory() : createWebHistory(),
  routes
})

function routeMeta(to, key) {
  for (let i = to.matched.length - 1; i >= 0; i -= 1) {
    if (to.matched[i].meta[key] !== undefined) {
      return to.matched[i].meta[key]
    }
  }
  return undefined
}

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (auth.token && !auth.authChecked) {
    await auth.validateSession()
  }

  const requiresAuth = to.matched.some((record) => record.meta.requiresAuth)
  const role = routeMeta(to, 'role')

  if (requiresAuth && !auth.token) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.name === 'login' && auth.token) {
    return auth.homeRoute()
  }
  if (role && auth.role !== role) {
    return auth.homeRoute()
  }
  // Resolve the current assignment inside the original experiment page.
  if (['lab', 'lab-monitor'].includes(String(to.name)) && !to.query.exp && auth.token && !auth.isTeacher) {
    try {
      const tasks = useTaskStore()
      await tasks.load()
      const code = tasks.current?.experimentCode || tasks.reports.at(-1)?.experimentCode
      if (code) return { name: to.name, query: { ...to.query, exp: code } }
    } catch { /* The experiment page shows connection errors. */ }
  }
  const gated = [...SIMULATION_GATED_ROUTE_NAMES, 'prep-simulation'].includes(String(to.name))
  const experimentPage = ['prep-ready', 'after-center', 'after-review', 'after-report', 'physics-lab'].includes(String(to.name))
  if ((gated || experimentPage) && auth.token && !auth.isTeacher) {
    const code = experimentCodeFromRoute(to, lastExperiment())
    if (code) {
      try {
        const { data: progress } = await studentExperimentApi.getProgress(code)
        if (progress?.simulationOnly) {
          if (!progress.currentTask && !progress.simulationPassed) return { name: 'experiments' }
          return to.name === 'physics-lab' || physicsLabRoute(code)
        }
        if (to.name === 'physics-lab') return { name: 'experiments' }
        if (!gated) return true
        if (progress?.currentTask === false && !progress.labCompleted) {
          const tasks = useTaskStore()
          await tasks.load()
          return tasks.current
            ? { name: 'lab', query: { exp: tasks.current.experimentCode } }
            : { name: 'student-reports' }
        }
        const simBlock = labEntryBlockedRoute(progress, code)
        if (simBlock && to.name !== 'prep-simulation') return simBlock
      } catch {
        // 进度拉取失败时不阻断，由目标页自行提示
      }
    }
  }
  return true
})

export default router
