<template>
  <section class="map-panel">
    <div class="map-container">
      <ClientOnly>
        <LeafletMap :fullscreen="true" :menu="menu" />
        <template #fallback>
          <div class="map-loading">Memuat peta...</div>
        </template>
      </ClientOnly>
    </div>
    <div class="ticker-wrapper">
      <div v-if="tickerLoading" class="ticker-state">
        <span class="ticker-spinner"></span>
        <span>Menyiapkan highlight news...</span>
      </div>
      <div v-else class="ticker-track">
        <div v-for="repeat in 2" :key="repeat" class="ticker-segment">
          <div
            v-for="(item, index) in tickerItems"
            :key="`ticker-${repeat}-${index}`"
            class="ticker-entry"
          >
            <a
              class="ticker-item"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="badge" :class="item.badgeClass">{{ item.source }}</span>
              <span class="headline">{{ item.title }}</span>
              <span class="value value-soft">{{ item.publishedLabel }}</span>
            </a>
            <span class="separator">•</span>
          </div>
        </div>
      </div>
      <div v-if="tickerError" class="ticker-error">
        <span>Gagal memuat highlight news.</span>
        <button type="button" class="retry-button" @click="refreshNews">Coba lagi</button>
      </div>
    </div>
  </section>
</template>

<script setup>
import LeafletMap from './LeafletMap.vue'
import { computed } from 'vue'

defineProps({
  menu: {
    type: String,
    default: 'beranda'
  }
})

const highlightEndpoint =
  'https://openapi.qola.id/mentions?keywords=odol&platforms=news&page=1&size=500'

const {
  data: highlightResponse,
  pending: highlightPending,
  error: highlightError,
  refresh: refreshNews
} = useFetch(highlightEndpoint, {
  server: false,
  default: () => []
})

const fallbackHighlightNews = [
  // {
  //   id: 'fallback-1',
  //   title: 'Operasi gabungan cegah ODOL di lintas Sumatra terus diperketat',
  //   source: 'Info Kemenhub',
  //   url: 'https://www.dephub.go.id',
  //   publishedAt: new Date().toISOString(),
  //   sentiment: 'netral'
  // },
  // {
  //   id: 'fallback-2',
  //   title: 'Tol Trans Jawa siapkan jalur khusus untuk armada logistik patuh ODOL',
  //   source: 'TransJawa News',
  //   url: 'https://www.transjawa.id',
  //   publishedAt: new Date().toISOString(),
  //   sentiment: 'positif'
  // },
  // {
  //   id: 'fallback-3',
  //   title: 'Pemda soroti dampak kendaraan ODOL terhadap umur jalan kabupaten',
  //   source: 'Cakrawala Daerah',
  //   url: 'https://www.cakrawaladaerah.id',
  //   publishedAt: new Date().toISOString(),
  //   sentiment: 'negatif'
  // }
]

const publishedFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})

const formatPublishedLabel = (value) => {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  return publishedFormatter.format(parsed)
}

const normalizeNewsPayload = (payload) => {
  if (!Array.isArray(payload)) return []
  return payload
    .filter((item) => item?.title?.toLowerCase().includes('odol'))
    .map((item) => ({
      id: item.id ?? item.mentionId ?? item.title,
      title: item.title?.trim() ?? 'Berita ODOL',
      source: item.domain || item.platform || 'News',
      url: item.url || item.mentionUrl || item.mentionId || '#',
      publishedAt: item.publishedAt || item.createdAt,
      sentiment: item.sentiment ?? 'netral'
    }))
    .slice(0, 20)
}

const sentimentBadgeClass = (sentiment) => {
  const normalized = (sentiment || '').toLowerCase()
  if (normalized === 'positif') return 'badge-positive'
  if (normalized === 'negatif') return 'badge-warning'
  return 'badge-info'
}

const remoteNews = computed(() => normalizeNewsPayload(highlightResponse.value))

const highlightNews = computed(() => {
  const source = remoteNews.value.length ? remoteNews.value : fallbackHighlightNews
  return source.map((item) => ({
    ...item,
    badgeClass: sentimentBadgeClass(item.sentiment),
    publishedLabel: formatPublishedLabel(item.publishedAt)
  }))
})

const tickerItems = computed(() => highlightNews.value)
const tickerLoading = computed(() => highlightPending.value && !remoteNews.value.length)
const tickerError = computed(() => Boolean(highlightError.value) && !tickerItems.value.length)
</script>

<style scoped>
.map-panel {
  height: 100%;
  display: grid;
  grid-template-rows: 1fr auto;
  border-radius: 16px;
  border: 1px solid rgba(56, 189, 248, 0.16);
  background: linear-gradient(180deg, rgba(16, 29, 51, 0.95), rgba(9, 18, 33, 0.95));
  padding: 10px;
  gap: 14px;
}

.map-container {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid rgba(56, 189, 248, 0.14);
  background: rgba(5, 12, 22, 0.8);
}

.map-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: rgba(148, 163, 184, 0.7);
}

.ticker-wrapper {
  position: relative;
  border-radius: 6px;
  border: 1px solid rgba(56, 189, 248, 0.16);
  background: linear-gradient(90deg, rgba(8, 32, 47, 0.92), rgba(11, 39, 65, 0.9), rgba(8, 32, 47, 0.92));
  padding: 6px 0;
  overflow: hidden;
}

@media (min-width: 640px) {
  .ticker-wrapper {
    padding: 8px 0;
  }
}

.ticker-wrapper::before,
.ticker-wrapper::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  width: 24px;
  pointer-events: none;
  z-index: 1;
}

@media (min-width: 640px) {
  .ticker-wrapper::before,
  .ticker-wrapper::after {
    width: 40px;
  }
}

.ticker-wrapper::before {
  left: 0;
  background: linear-gradient(90deg, rgba(8, 32, 47, 1), rgba(8, 32, 47, 0));
}

.ticker-wrapper::after {
  right: 0;
  background: linear-gradient(270deg, rgba(8, 32, 47, 1), rgba(8, 32, 47, 0));
}

.ticker-track {
  display: flex;
  align-items: center;
  width: max-content;
  animation: ticker 400s linear infinite;
  gap: 0;
  padding-left: 0;
  white-space: nowrap;
}

.ticker-segment {
  display: flex;
  gap: 0;
}

.ticker-entry {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-right: 0;
  flex-shrink: 0;
}

.ticker-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 4px 0;
  flex-shrink: 0;
  white-space: nowrap;
  font-size: 11px;
}

@media (min-width: 640px) {
  .ticker-item {
    gap: 10px;
    font-size: 14px;
  }
}

.ticker-item:hover .headline {
  color: #ffffff;
}

.badge {
  padding: 3px 6px;
  border-radius: 999px;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  border: 1px solid transparent;
  white-space: nowrap;
}

@media (min-width: 640px) {
  .badge {
    padding: 4px 8px;
    font-size: 10px;
    letter-spacing: 0.2em;
  }
}

.badge-primary {
  background: rgba(14, 165, 233, 0.12);
  border-color: rgba(34, 211, 238, 0.35);
  color: rgba(165, 243, 252, 0.85);
}

.badge-info {
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(59, 130, 246, 0.35);
  color: rgba(191, 219, 254, 0.85);
}

.badge-warning {
  background: rgba(234, 179, 8, 0.14);
  border-color: rgba(250, 204, 21, 0.4);
  color: rgba(253, 224, 71, 0.85);
}

.badge-positive {
  background: rgba(34, 197, 94, 0.16);
  border-color: rgba(34, 197, 94, 0.4);
  color: rgba(187, 247, 208, 0.9);
}

.ticker-state {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  font-size: 11px;
  color: rgba(226, 232, 240, 0.9);
}

@media (min-width: 640px) {
  .ticker-state {
    gap: 12px;
    padding: 12px 18px;
    font-size: 12px;
  }
}

.ticker-spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid rgba(56, 189, 248, 0.3);
  border-top-color: #38bdf8;
  animation: spin 0.8s linear infinite;
}

.ticker-error {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  color: rgba(248, 250, 252, 0.8);
  padding: 6px 18px 12px;
}

.retry-button {
  border-radius: 999px;
  border: 1px solid rgba(248, 113, 113, 0.4);
  background: transparent;
  color: rgba(248, 250, 252, 0.9);
  font-size: 10px;
  padding: 4px 10px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.retry-button:hover {
  border-color: rgba(248, 113, 113, 0.7);
  color: #ffffff;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.headline {
  font-weight: 500;
  color: rgba(228, 241, 255, 0.9);
  white-space: nowrap;
  flex-shrink: 0;
  font-size: 11px;
}

@media (min-width: 640px) {
  .headline {
    font-size: 14px;
  }
}

.value {
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}

.value-info {
  color: rgba(125, 211, 252, 0.95);
}

.value-soft {
  color: rgba(191, 219, 254, 0.85);
}

.value-warning {
  color: rgba(250, 204, 21, 0.9);
}

.separator {
  font-weight: 600;
  color: rgba(59, 130, 246, 0.4);
  font-size: 12px;
  margin: 0 16px;
  flex-shrink: 0;
}

@media (min-width: 640px) {
  .separator {
    font-size: 14px;
    margin: 0 20px;
  }
}

@keyframes ticker {
  0% {
    transform: translateX(0);
  }
  100% {
    transform: translateX(-50%);
  }
}

@media (min-width: 1024px) and (max-width: 1280px) {
  .ticker-track {
    animation-duration: 220s;
    gap: 18px;
  }
}
</style>
