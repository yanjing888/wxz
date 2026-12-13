import { defineStore } from "pinia";
import { experimentApi, studentExperimentApi } from "../api";
let pending = null;
export const useTaskStore = defineStore("tasks", {
  state: () => ({
    items: [],
    loaded: false,
    loading: false,
    error: "",
    owner: "",
  }),
  getters: {
    current: (s) =>
      s.items.find((x) => x.currentTask) ||
      (s.items.some((x) => "currentTask" in x)
        ? null
        : s.items.find((x) => !x.labCompleted && !(x.simulationOnly && x.simulationPassed))),
    pendingReports: (s) =>
      s.items.filter((x) => !x.simulationOnly && x.labCompleted && !x.reportCompleted),
    reports: (s) => s.items.filter((x) => !x.simulationOnly && x.labCompleted),
    queued: (s) => s.items.filter((x) => !x.labCompleted && !x.currentTask && !(x.simulationOnly && x.simulationPassed)),
  },
  actions: {
    async load() {
      const owner = localStorage.getItem("wxz_userId") || "guest",
        token = localStorage.getItem("wxz_token");
      if (this.owner !== owner) {
        this.$reset();
        this.owner = owner;
      }
      if (pending?.owner === owner) return pending.promise;
      this.loading = true;
      this.error = "";
      const promise = studentExperimentApi
        .listProgress()
        .then(async ({ data }) => {
          // Earlier servers provide category and simulation links only in the assigned catalog.
          if (data?.some(item => !('category' in item))) {
            try {
              const response = await experimentApi.list()
              const byCode = new Map(response.data.map(item => [item.code, item]))
              data = data.map(item => {
                const config = byCode.get(item.experimentCode)
                return { ...item, category: item.category ?? config?.category,
                  simulationUrl: item.simulationUrl ?? config?.simulation?.url }
              })
            } catch { /* Keep tasks usable when only the catalog request fails. */ }
          }
          if (token === localStorage.getItem("wxz_token")) {
            this.items = data || [];
            this.loaded = true;
          }
        })
        .catch((e) => {
          if (this.owner === owner)
            this.error = e.response?.data?.message || "任务加载失败，请重试";
          throw e;
        })
        .finally(() => {
          if (pending?.promise === promise) pending = null;
          if (this.owner === owner) this.loading = false;
        });
      pending = { owner, promise };
      return promise;
    },
  },
});
