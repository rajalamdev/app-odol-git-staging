import { defineNuxtConfig } from 'nuxt/config'

export default defineNuxtConfig({
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss'],
  css: ['@/assets/css/tailwind.css', 'leaflet/dist/leaflet.css'],
  runtimeConfig: {
    public: {
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || 'https://odol.citakelolakreasi.id/api'
    }
  },
  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {}
    }
  },
  tailwindcss: {
    viewer: false
  },
  app: {
    head: {
      title: 'Dashboard ODOL – Pemantauan Pelanggaran Kendaraan Over Dimension Over Loading Nasional',
      meta: [
        {
          name: 'description',
          content: 'Platform analitik terpadu untuk memantau pelanggaran kendaraan ODOL di seluruh Indonesia. Menyediakan data, peta sebaran pelanggaran, serta indikator kinerja guna mendukung kebijakan transportasi yang aman, efisien, dan berkelanjutan.'
        }
      ]
    }
  },
  // Performance optimizations
  experimental: {
    payloadExtraction: false,
    renderJsonPayloads: true,
    componentIslands: true
  },
  vite: {
    optimizeDeps: {
      include: ['apexcharts', 'vue3-apexcharts']
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            leaflet: ['leaflet'],
            supercluster: ['supercluster'],
            apexcharts: ['apexcharts', 'vue3-apexcharts']
          }
        }
      }
    }
  },
  // Pastikan transpile untuk apexcharts
  build: {
    transpile: ['vue3-apexcharts']
  }
})
