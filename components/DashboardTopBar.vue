<template>
  <div class="relative flex-1 flex flex-col">
    <!-- Map Container with Padding -->
    <div class="relative flex-1 px-3 pt-3 pb-3">
      <div class="flex h-full w-full items-center justify-center">
        <div class="relative w-full max-w-5xl aspect-[16/9] rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-[#081423] via-[#0b1b2f] to-[#06111e] shadow-[0_25px_60px_rgba(6,182,212,0.18)] overflow-hidden">
          <div class="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top,_rgba(6,182,212,0.18)_0%,_transparent_55%)] opacity-70"></div>
          <ClientOnly>
            <LeafletMap fullscreen class="h-full w-full" />
            <template #fallback>
              <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 text-cyan-200/70">
                <svg class="h-10 w-10 animate-spin text-cyan-300" fill="none" viewBox="0 0 24 24" role="presentation">
                  <circle class="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8v4l3.5-3.5L12 1v4a7 7 0 00-7 7h-1z"></path>
                </svg>
                <p class="text-xs tracking-wider uppercase">Memuat peta...</p>
              </div>
            </template>
          </ClientOnly>
          <div class="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#06111e]/90 via-[#06111e]/50 to-transparent pointer-events-none"></div>
          <div class="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#081423]/70 border border-cyan-500/30 text-[11px] uppercase tracking-[0.2em] text-cyan-200 font-semibold">
            Realtime Map Overview
          </div>
        </div>
      </div>

      <!-- Floating Search Filter Panel -->
      <transition
        enter-active-class="transition ease-out duration-200"
        enter-from-class="opacity-0 translate-y-[-10px]"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="transition ease-in duration-150"
        leave-from-class="opacity-100 translate-y-0"
        leave-to-class="opacity-0 translate-y-[-10px]"
      >
        <div 
          v-if="showSearchFilter"
          class="absolute top-20 right-7 z-20 w-80 bg-gradient-to-br from-[#0f1729]/98 via-[#0d1520]/98 to-[#0a0e27]/98 backdrop-blur-xl rounded-xl border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 overflow-hidden"
        >
          <!-- Header -->
          <div class="relative p-4 border-b border-cyan-500/20">
            <div class="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent"></div>
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold text-white uppercase tracking-wider">Search Location</h3>
              <button @click="toggleSearchFilter" class="text-gray-400 hover:text-white transition-colors duration-200">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <!-- Search Input -->
          <div class="p-4 space-y-3">
            <div class="relative group">
              <input 
                v-model="searchQuery"
                type="text" 
                placeholder="Enter location name..." 
                class="w-full bg-gradient-to-r from-[#0a0e27] to-[#0d1520] text-white px-4 py-2.5 pl-10 rounded-lg border border-cyan-500/30 focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all duration-200 placeholder-gray-500"
              />
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-cyan-400 transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            <!-- Quick Filters -->
            <div class="space-y-2">
              <p class="text-xs text-gray-400 font-medium uppercase tracking-wider">Quick Filters</p>
              <div class="flex flex-wrap gap-2">
                <button class="px-3 py-1.5 text-xs font-medium bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 rounded-lg border border-cyan-500/20 hover:border-cyan-500/30 transition-all duration-200">
                  Jakarta
                </button>
                <button class="px-3 py-1.5 text-xs font-medium bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 rounded-lg border border-cyan-500/20 hover:border-cyan-500/30 transition-all duration-200">
                  Surabaya
                </button>
                <button class="px-3 py-1.5 text-xs font-medium bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 rounded-lg border border-cyan-500/20 hover:border-cyan-500/30 transition-all duration-200">
                  Bandung
                </button>
                <button class="px-3 py-1.5 text-xs font-medium bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 rounded-lg border border-cyan-500/20 hover:border-cyan-500/30 transition-all duration-200">
                  Bali
                </button>
              </div>
            </div>

            <!-- Search Button -->
            <button class="w-full py-2.5 bg-gradient-to-r from-cyan-500/20 to-blue-500/20 hover:from-cyan-500/30 hover:to-blue-500/30 text-white rounded-lg border border-cyan-500/30 hover:border-cyan-400/50 transition-all duration-200 font-medium text-sm shadow-lg shadow-cyan-500/10">
              Search Location
            </button>
          </div>
        </div>
      </transition>
    </div>

    <!-- Bottom Widgets (Full Width, Menyatu dengan Sidebar) -->
    <div class="bg-gradient-to-r from-[#0a0f1a]/95 via-[#0d1220]/95 to-[#0a0f1a]/95 backdrop-blur-md border-t border-cyan-500/20 relative">
      <div class="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/30 to-transparent"></div>
      <div class="px-4 py-3">
        <div class="grid grid-cols-3 gap-4">
        <!-- Weather Widget -->
        <div class="group relative bg-gradient-to-br from-[#0f1729] via-[#0d1520] to-[#0a0e27] rounded-xl border border-cyan-500/30 hover:border-cyan-400/50 transition-all duration-300 overflow-hidden shadow-lg shadow-cyan-500/5">
          <div class="absolute inset-0 bg-gradient-to-br from-cyan-500/10 via-transparent to-blue-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
          <div class="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent"></div>
          <div class="relative p-4">
            <div class="flex items-start justify-between">
              <div>
                <p class="text-xs text-gray-400 font-medium mb-1">JAKARTA</p>
                <p class="text-3xl font-bold text-white mb-1 tabular-nums transition-all duration-500">{{ Math.round(temperature) }}°C</p>
                <p class="text-xs text-gray-500 transition-all duration-500">{{ weatherDesc }}</p>
              </div>
              <div class="text-cyan-400 animate-float">
                <svg class="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        <!-- Pie Chart Widget -->
        <div class="group relative bg-gradient-to-br from-[#0f1729] via-[#0d1520] to-[#0a0e27] rounded-xl border border-cyan-500/30 hover:border-cyan-400/50 transition-all duration-300 overflow-hidden shadow-lg shadow-cyan-500/5">
          <div class="absolute inset-0 bg-gradient-to-br from-purple-500/10 via-transparent to-pink-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
          <div class="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-purple-400/50 to-transparent"></div>
          <div class="relative p-4">
            <h4 class="text-xs font-bold text-white uppercase tracking-wider mb-3">Distribution</h4>
            <div class="flex items-center gap-4">
              <div class="relative w-20 h-20">
                <svg class="w-full h-full transform -rotate-90">
                  <circle cx="40" cy="40" r="30" fill="none" stroke="#1e293b" stroke-width="8"/>
                  <circle cx="40" cy="40" r="30" fill="none" stroke="url(#gradient1)" stroke-width="8" stroke-dasharray="113 188" stroke-linecap="round"/>
                  <circle cx="40" cy="40" r="30" fill="none" stroke="url(#gradient2)" stroke-width="8" stroke-dasharray="75 188" stroke-dashoffset="-113" stroke-linecap="round"/>
                  <defs>
                    <linearGradient id="gradient1" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#00d9ff"/>
                      <stop offset="100%" stop-color="#0ea5e9"/>
                    </linearGradient>
                    <linearGradient id="gradient2" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#8b5cf6"/>
                      <stop offset="100%" stop-color="#ec4899"/>
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <div class="flex-1 space-y-1.5">
                <div class="flex items-center gap-2">
                  <div class="w-2 h-2 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500"></div>
                  <span class="text-xs text-gray-400">Type A</span>
                  <span class="ml-auto text-xs font-bold text-white">60%</span>
                </div>
                <div class="flex items-center gap-2">
                  <div class="w-2 h-2 rounded-full bg-gradient-to-r from-purple-500 to-pink-500"></div>
                  <span class="text-xs text-gray-400">Type B</span>
                  <span class="ml-auto text-xs font-bold text-white">40%</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Stats Widget -->
        <div class="group relative bg-gradient-to-br from-[#0f1729] via-[#0d1520] to-[#0a0e27] rounded-xl border border-cyan-500/30 hover:border-cyan-400/50 transition-all duration-300 overflow-hidden shadow-lg shadow-cyan-500/5">
          <div class="absolute inset-0 bg-gradient-to-br from-green-500/10 via-transparent to-emerald-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
          <div class="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-green-400/50 to-transparent"></div>
          <div class="relative p-4">
            <h4 class="text-xs font-bold text-white uppercase tracking-wider mb-3">System Status</h4>
            <div class="space-y-2">
              <div class="flex items-center justify-between group/stat">
                <span class="text-xs text-gray-400">Online</span>
                <span class="text-sm font-bold text-green-400 tabular-nums transition-all duration-500">{{ activeUsers }}</span>
              </div>
              <div class="flex items-center justify-between group/stat">
                <span class="text-xs text-gray-400">Offline</span>
                <span class="text-sm font-bold text-red-400 tabular-nums transition-all duration-500">{{ offlineUsers }}</span>
              </div>
              <div class="flex items-center justify-between group/stat">
                <span class="text-xs text-gray-400">Maintenance</span>
                <span class="text-sm font-bold text-yellow-400 tabular-nums transition-all duration-500">{{ maintenanceUsers }}</span>
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import LeafletMap from './LeafletMap.vue'

const temperature = ref(28)
const weatherDesc = ref('Partly Cloudy')
const activeUsers = ref(124)
const offlineUsers = ref(8)
const maintenanceUsers = ref(12)
const showSearchFilter = ref(false)
const searchQuery = ref('')

let weatherInterval = null
let usersInterval = null

const animateWeather = () => {
  temperature.value = 25 + Math.random() * 6
  const conditions = ['Partly Cloudy', 'Clear Sky', 'Light Rain', 'Sunny']
  weatherDesc.value = conditions[Math.floor(Math.random() * conditions.length)]
}

const animateUsers = () => {
  activeUsers.value = 120 + Math.floor(Math.random() * 10)
  offlineUsers.value = 5 + Math.floor(Math.random() * 5)
  maintenanceUsers.value = 10 + Math.floor(Math.random() * 5)
}

const toggleSearchFilter = () => {
  showSearchFilter.value = !showSearchFilter.value
}

onMounted(() => {
  weatherInterval = setInterval(animateWeather, 3000)
  usersInterval = setInterval(animateUsers, 2000)
})

onUnmounted(() => {
  if (weatherInterval) clearInterval(weatherInterval)
  if (usersInterval) clearInterval(usersInterval)
})
</script>

<style scoped>
@keyframes float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-8px); }
}

.animate-float {
  animation: float 3s ease-in-out infinite;
}
</style>
