<script setup>
import { computed, ref, defineAsyncComponent } from 'vue'
import DashboardHeader from '~/components/DashboardHeader.vue'
import TopStatsRow from '~/components/TopStatsRow.vue'

// Lazy load components untuk better performance
const LeftSidebar = defineAsyncComponent(() => import('~/components/LeftSidebar.vue'))
const MainMapArea = defineAsyncComponent(() => import('~/components/MainMapArea.vue'))
const RightSidebar = defineAsyncComponent(() => import('~/components/RightSidebar.vue'))

definePageMeta({
  layout: 'blank'
})

const activeMenu = ref('beranda')
const activeMobilePanel = ref('map') // 'left', 'map', 'right'

const createDefaultPanels = () => ({
  left: LeftSidebar,
  main: MainMapArea,
  right: RightSidebar
})

const panelRegistry = {
  beranda: createDefaultPanels(),
  'blu-e': createDefaultPanels(),
  odol: createDefaultPanels(),
  'e-manifest': createDefaultPanels()
}

const currentPanels = computed(() => {
  return panelRegistry[activeMenu.value] || panelRegistry.beranda
})
</script>

<template>
  <div class="min-h-screen w-screen bg-gradient-to-br from-[#030712] via-[#0a0e27] to-[#0f1729] text-white">
    <!-- Desktop: Fixed height with overflow -->
    <div class="hidden lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <DashboardHeader v-model="activeMenu" class="shrink-0" />
      <div class="shrink-0 px-4 pb-3 mt-4">
        <TopStatsRow :menu="activeMenu" />
      </div>
      <div class="flex-1 overflow-hidden px-4 pb-4">
        <div class="grid grid-cols-[360px_minmax(0,1fr)_360px] gap-4 h-full overflow-hidden">
        <Suspense>
          <component
            :is="currentPanels.left"
            :menu="activeMenu"
            :key="`left-${activeMenu}`"
            class="h-full min-h-0 overflow-hidden"
          />
          <template #fallback>
            <div class="h-full flex items-center justify-center text-white/60">
              <div class="animate-pulse">Memuat...</div>
            </div>
          </template>
        </Suspense>
        
        <Suspense>
          <component
            :is="currentPanels.main"
            :menu="activeMenu"
            :key="`main-${activeMenu}`"
            class="h-full min-h-0 overflow-hidden"
          />
          <template #fallback>
            <div class="h-full flex items-center justify-center text-white/60">
              <div class="animate-pulse">Memuat peta...</div>
            </div>
          </template>
        </Suspense>
        
        <Suspense>
          <component
            :is="currentPanels.right"
            :menu="activeMenu"
            :key="`right-${activeMenu}`"
            class="h-full min-h-0 overflow-hidden"
          />
          <template #fallback>
            <div class="h-full flex items-center justify-center text-white/60">
              <div class="animate-pulse">Memuat...</div>
            </div>
          </template>
        </Suspense>
        </div>
      </div>
    </div>

    <!-- Mobile: Scrollable layout -->
    <div class="lg:hidden flex flex-col min-h-screen">
      <!-- Sticky Header -->
      <div class="sticky top-0 z-50 bg-gradient-to-br from-[#030712] via-[#0a0e27] to-[#0f1729]">
        <DashboardHeader v-model="activeMenu" />
      </div>

      <!-- Stats Row -->
      <div class="px-3 pb-2.5 mt-3">
        <TopStatsRow :menu="activeMenu" />
      </div>

      <!-- Mobile Tab Navigation - Sticky -->
      <div class="sticky top-[3.75rem] z-40 px-3 pb-3 bg-gradient-to-b from-[#030712] via-[#0a0e27]/95 to-transparent pt-2">
        <div class="flex gap-1.5 bg-slate-900/50 p-1 rounded-xl border border-cyan-400/20 backdrop-blur-sm">
          <button 
            @click="activeMobilePanel = 'left'"
            class="mobile-tab-btn"
            :class="{ active: activeMobilePanel === 'left' }"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
            </svg>
            <span class="text-xs">Data</span>
          </button>
          <button 
            @click="activeMobilePanel = 'map'"
            class="mobile-tab-btn"
            :class="{ active: activeMobilePanel === 'map' }"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
            <span class="text-xs">Peta</span>
          </button>
          <button 
            @click="activeMobilePanel = 'right'"
            class="mobile-tab-btn"
            :class="{ active: activeMobilePanel === 'right' }"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <span class="text-xs">Info</span>
          </button>
        </div>
      </div>

      <!-- Mobile Content - Scrollable -->
      <div class="flex-1 px-3 pb-3">
        <!-- Left Panel -->
        <Suspense>
          <component
            v-show="activeMobilePanel === 'left'"
            :is="currentPanels.left"
            :menu="activeMenu"
            :key="`mobile-left-${activeMenu}`"
            class="w-full"
          />
          <template #fallback>
            <div v-if="activeMobilePanel === 'left'" class="py-20 flex items-center justify-center text-white/60">
              <div class="animate-pulse">Memuat...</div>
            </div>
          </template>
        </Suspense>

        <!-- Map Panel -->
        <div v-show="activeMobilePanel === 'map'" class="w-full h-[calc(100vh-16rem)] min-h-[500px]">
          <Suspense>
            <component
              :is="currentPanels.main"
              :menu="activeMenu"
              :key="`mobile-main-${activeMenu}`"
              class="w-full h-full"
            />
            <template #fallback>
              <div class="h-full flex items-center justify-center text-white/60">
                <div class="animate-pulse">Memuat peta...</div>
              </div>
            </template>
          </Suspense>
        </div>

        <!-- Right Panel -->
        <Suspense>
          <component
            v-show="activeMobilePanel === 'right'"
            :is="currentPanels.right"
            :menu="activeMenu"
            :key="`mobile-right-${activeMenu}`"
            class="w-full"
          />
          <template #fallback>
            <div v-if="activeMobilePanel === 'right'" class="py-20 flex items-center justify-center text-white/60">
              <div class="animate-pulse">Memuat...</div>
            </div>
          </template>
        </Suspense>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Mobile Tab Buttons */
.mobile-tab-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  padding: 0.625rem 0.5rem;
  border-radius: 0.625rem;
  background: transparent;
  border: 1px solid transparent;
  color: rgba(255, 255, 255, 0.5);
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  min-height: 3.5rem;
}

.mobile-tab-btn:active {
  transform: scale(0.95);
}

.mobile-tab-btn.active {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.25), rgba(14, 165, 233, 0.2));
  border-color: rgba(6, 182, 212, 0.5);
  color: rgb(6, 182, 212);
  box-shadow: 
    0 0 20px rgba(6, 182, 212, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  font-weight: 600;
}

.mobile-tab-btn:not(.active):active {
  background: rgba(255, 255, 255, 0.05);
}

.mobile-tab-btn svg {
  flex-shrink: 0;
  transition: transform 0.2s ease;
}

.mobile-tab-btn.active svg {
  transform: scale(1.1);
}

.mobile-tab-btn span {
  font-weight: 500;
  letter-spacing: 0.01em;
}

/* Custom Scrollbar */
:deep(*::-webkit-scrollbar) {
  width: 6px;
  height: 6px;
}

:deep(*::-webkit-scrollbar-track) {
  background: transparent;
}

:deep(*::-webkit-scrollbar-thumb) {
  background: linear-gradient(to bottom, #00d9ff40, #8b5cf640);
  border-radius: 3px;
}

:deep(*::-webkit-scrollbar-thumb:hover) {
  background: linear-gradient(to bottom, #00d9ff60, #8b5cf660);
}
</style>
