import VueApexCharts from 'vue3-apexcharts/src/index.js'

export default defineNuxtPlugin(nuxtApp => {
  nuxtApp.vueApp.use(VueApexCharts)
})
