<script setup>
import { defineAsyncComponent, computed } from 'vue'

const props = defineProps({
  menu: {
    type: String,
    default: 'beranda'
  }
})

const components = {
  'beranda': defineAsyncComponent(() => import('~/components/sidebars/beranda/BerandaRight.vue')),
  'blu-e': defineAsyncComponent(() => import('~/components/sidebars/blue/BlueRight.vue')),
  'odol': defineAsyncComponent(() => import('~/components/sidebars/odol/OdolRight.vue')),
  'e-manifest': defineAsyncComponent(() => import('~/components/sidebars/emanifest/EmanifestRight.vue'))
}

const currentComponent = computed(() => components[props.menu] || components.beranda)
</script>

<template>
  <aside class="sidebar-card">
    <Suspense>
      <component :is="currentComponent" />
      <template #fallback>
        <div class="loading-state">
          <div class="loading-text">Memuat...</div>
        </div>
      </template>
    </Suspense>
  </aside>
</template>

<style scoped>
.sidebar-card {
  height: 100%;
  border-radius: 18px;
  background: transparent;
  padding: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  scroll-behavior: smooth;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

@media (max-width: 1023px) {
  .sidebar-card {
    height: auto;
    min-height: 100%;
    overflow-y: visible;
    border-radius: 0;
  }
}

.sidebar-card::-webkit-scrollbar {
  display: none;
}

.loading-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  width: 100%;
}

.loading-text {
  color: rgba(148, 163, 184, 0.6);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}
</style>
