<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { getBlueTopAreas } from '~/services/odolService'

const props = defineProps({
  limit: {
    type: Number,
    default: 5
  },
  defaultStatus: {
    type: String,
    default: 'tidak_aktif'
  },
  title: {
    type: String,
    default: null
  },
  showStatusFilter: {
    type: Boolean,
    default: true
  }
})

const showStatusFilter = computed(() => props.showStatusFilter !== false)

const dateFilterState = useState('map-last-sync-filter')
const provinceFilterState = useState('province-filter', () => ({
  label: 'Semua Provinsi',
  value: null
}))

const statusOptions = [
  { value: 'all', label: 'Semua Status' },
  { value: 'aktif', label: 'Aktif' },
  { value: 'tidak_aktif', label: 'Kadaluarsa' }
]

const resolveStatusValue = (value) => {
  const match = statusOptions.find(option => option.value === value)
  return match ? match.value : 'all'
}

const selectedStatus = ref(resolveStatusValue(props.defaultStatus))
const selectedStatusOption = computed(() => statusOptions.find(option => option.value === selectedStatus.value) || statusOptions[0])
const selectedStatusLabel = computed(() => selectedStatusOption.value?.label ?? 'Blue')

watch(() => props.defaultStatus, (newStatus) => {
  selectedStatus.value = resolveStatusValue(newStatus)
})

const chartData = ref([])
const loading = ref(false)
const error = ref(null)

const limitParam = computed(() => (typeof props.limit === 'number' && props.limit > 0 ? props.limit : 5))

const numberFormatter = new Intl.NumberFormat('id-ID')
const formatNumber = value => {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numberFormatter.format(numeric) : '—'
}

const formatCompactNumber = value => {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '—'
  if (numeric >= 1_000_000) return `${(numeric / 1_000_000).toFixed(1)}jt`
  if (numeric >= 1_000) return `${(numeric / 1_000).toFixed(1)}k`
  return numberFormatter.format(numeric)
}

const normalizeBlueData = (items = [], useAreaName = false) => {
  if (!Array.isArray(items) || !items.length) return []

  return items.map((item, index) => {
    const totalValue = Number(item?.total)
    const safeTotal = Number.isFinite(totalValue) ? totalValue : 0

    const fallbackName = useAreaName
      ? (item?.area || item?.name || `Lokasi ${index + 1}`)
      : (item?.province || item?.provinsi_nama || item?.area || item?.name || `Lokasi ${index + 1}`)

    return {
      id: `${item?.area || 'lokasi'}-${index}`,
      name: fallbackName,
      province_id: item?.province_id,
      province: item?.province || item?.provinsi_nama || 'Unknown',
      status: item?.status || '—',
      total: safeTotal
    }
  })
}

const fetchData = async () => {
  loading.value = true
  error.value = null

  try {
    const filter = dateFilterState.value || {}
    const province = provinceFilterState.value || {}

    const params = {
      status: selectedStatus.value || 'all',
      limit: limitParam.value
    }

    if (filter.start) {
      params.start = filter.start
    }
    if (filter.end) {
      params.end = filter.end
    }
    if (province.value) {
      params.prov = province.value
    }

    const response = await getBlueTopAreas(params)
    const data = response?.data?.data || response?.data || []
    const useAreaName = Boolean(province?.value)
    chartData.value = normalizeBlueData(data, useAreaName)
  } catch (err) {
    console.error('Failed to fetch Blue top areas data:', err)
    error.value = err
    chartData.value = []
  } finally {
    loading.value = false
  }
}

const barChartOptions = computed(() => ({
  chart: {
    type: 'bar',
    height: 220,
    fontFamily: 'Inter, -apple-system, sans-serif',
    toolbar: { show: false },
    background: 'transparent',
    animations: {
      enabled: true,
      easing: 'easeinout',
      speed: 800
    }
  },
  plotOptions: {
    bar: {
      horizontal: true,
      borderRadius: 8,
      borderRadiusApplication: 'end',
      barHeight: '70%',
      distributed: true,
      dataLabels: {
        position: 'top'
      }
    }
  },
  colors: [
    '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16',
    '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9',
    '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef'
  ],
  dataLabels: {
    enabled: true,
    textAnchor: 'start',
    style: {
      fontSize: '11px',
      fontWeight: 700,
      colors: ['#ffffff']
    },
    formatter: (val) => formatCompactNumber(val),
    offsetX: 8,
    dropShadow: {
      enabled: true,
      blur: 2,
      color: '#000',
      opacity: 0.8
    }
  },
  legend: { show: false },
  grid: {
    show: true,
    borderColor: 'rgba(148, 163, 184, 0.15)',
    strokeDashArray: 3,
    padding: { left: 10, right: 30, top: 0, bottom: 0 },
    xaxis: { lines: { show: true } },
    yaxis: { lines: { show: false } }
  },
  xaxis: {
    labels: {
      show: true,
      style: {
        colors: '#cbd5e1',
        fontSize: '11px',
        fontWeight: 600
      },
      formatter: (val) => formatCompactNumber(val)
    },
    axisBorder: {
      show: true,
      color: 'rgba(148, 163, 184, 0.3)'
    }
  },
  yaxis: {
    labels: {
      show: true,
      align: 'left',
      maxWidth: 180,
      style: {
        colors: '#e2e8f0',
        fontSize: '11px',
        fontWeight: 600
      },
      formatter: (value) => {
        if (typeof value === 'string' && value.length > 22) {
          return value.substring(0, 22) + '...'
        }
        return value
      }
    },
    axisBorder: { show: false },
    axisTicks: { show: false }
  },
  tooltip: {
    theme: 'dark',
    fillSeriesColor: false,
    style: {
      fontSize: '12px',
      fontWeight: 600
    },
    x: {
      show: true,
      formatter: (value, { dataPointIndex }) => {
        const item = chartData.value[dataPointIndex]
        return item?.name || value
      }
    },
    y: {
      formatter: (value) => formatNumber(value),
      title: {
        formatter: () => `Total Kendaraan ${selectedStatusLabel.value}`
      }
    },
    custom: ({ series, seriesIndex, dataPointIndex }) => {
      const dataItem = chartData.value[dataPointIndex]
      if (!dataItem) return ''

      return `
        <div style="padding: 10px 12px; min-width: 200px;">
          <div style="font-weight: 700; margin-bottom: 6px; font-size: 12px; color: #e2e8f0;">
            ${dataItem.name}
          </div>
          <div style="margin-bottom: 6px; color: #94a3b8; font-size: 11px;">
            ${dataItem.province}
          </div>
          <div style="display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px;">
            <span style="color: #94a3b8; font-size: 11px;">Total Kendaraan:</span>
            <span style="color: #60a5fa; font-weight: 700; font-size: 11px;">${formatNumber(dataItem.total)}</span>
          </div>
        </div>
      `
    }
  },
  stroke: {
    show: true,
    width: 1,
    colors: ['rgba(10, 25, 47, 0.3)']
  }
}))

const totalsSeries = computed(() => [{
  name: `Total Kendaraan ${selectedStatusLabel.value}`,
  data: chartData.value.map(item => ({
    x: item.name || item.province || 'Lokasi',
    y: Number(item.total) || 0
  }))
}])

const hasData = computed(() => chartData.value.length > 0)

const chartTitle = computed(() => props.title || `Top Lokasi - Blue ${selectedStatusLabel.value}`)

const currentFilterKey = computed(() => {
  const filter = dateFilterState.value || {}
  const start = filter.start ?? ''
  const end = filter.end ?? ''
  return `${start}::${end}`
})

watch(selectedStatus, () => {
  fetchData()
})

watch(() => currentFilterKey.value, () => {
  fetchData()
})

watch(() => provinceFilterState.value, () => {
  fetchData()
}, { deep: true })

watch(() => props.limit, () => {
  fetchData()
})

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="aggregated-charts">
    <div class="chart-card">
      <div class="title-wrapper">
        <div class="title-content">
          <div class="title-icon">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
            </svg>
          </div>
          <h3 class="chart-title">{{ chartTitle }}</h3>
        </div>
        <div v-if="showStatusFilter" class="filters-group">
          <select v-model="selectedStatus" class="dataset-select">
            <option v-for="status in statusOptions" :key="status.value" :value="status.value">
              {{ status.label }}
            </option>
          </select>
        </div>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>

      <div class="chart-wrapper">
        <ClientOnly>
          <template #fallback>
            <div class="flex h-[220px] w-full items-center justify-center text-[10px] text-slate-300">
              Menyiapkan chart...
            </div>
          </template>

          <div v-if="loading" class="flex h-[220px] w-full items-center justify-center text-[10px] text-slate-300">
            Memuat data...
          </div>
          <div v-else-if="error" class="flex h-[220px] w-full flex-col items-center justify-center gap-2 text-[10px] text-rose-100">
            <p>Gagal memuat data.</p>
            <button type="button" class="retry-button" @click="fetchData">
              Coba lagi
            </button>
          </div>
          <div v-else-if="!hasData" class="flex h-[220px] w-full items-center justify-center text-[10px] text-slate-300">
            Tidak ada data untuk rentang ini.
          </div>
          <apexchart
            v-else
            type="bar"
            width="100%"
            :height="220"
            :options="barChartOptions"
            :series="totalsSeries"
            class="w-full"
          />
        </ClientOnly>
      </div>
    </div>
  </div>
</template>

<style scoped>
.aggregated-charts {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.chart-card {
  background: transparent;
  border: none;
  border-radius: 0;
  padding: 0;
  position: relative;
  overflow: visible;
}

:deep(.apexcharts-tooltip) {
  z-index: 9999 !important;
}

:deep(.apexcharts-canvas) {
  overflow: visible !important;
}

.chart-wrapper {
  position: relative;
  overflow: visible;
  margin: 0 -0.875rem;
  padding: 0 0.875rem;
}

.title-wrapper {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  margin-bottom: 0.5rem;
  padding: 0.25rem 0;
}

.title-content {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
}

.title-icon {
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(14, 165, 233, 0.15));
  border: 1.5px solid rgba(56, 189, 248, 0.4);
  border-radius: 9px;
  color: #38bdf8;
  flex-shrink: 0;
  transition: all 0.3s ease;
  box-shadow: 0 2px 8px rgba(56, 189, 248, 0.2);
}

.title-icon svg {
  width: 15px;
  height: 15px;
}

.chart-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: #f8fafc;
  margin: 0;
  background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  flex: 1;
  line-height: 1.3;
}

.filters-group {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  width: 100%;
}

.dataset-select {
  background: rgba(15, 23, 42, 0.8);
  border: 1.5px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 0.45rem 0.75rem;
  color: #e2e8f0;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  flex: 1;
  min-width: 0;
}

.dataset-select:hover {
  border-color: rgba(56, 189, 248, 0.5);
  background: rgba(15, 23, 42, 0.95);
}

.dataset-select:focus {
  outline: none;
  border-color: #38bdf8;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.15);
}

.divider {
  position: relative;
  height: 2.5px;
  margin-top: 0.5rem;
  margin-bottom: 1rem;
  overflow: hidden;
  border-radius: 2px;
}

.divider-line {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 100%;
  background: linear-gradient(90deg, 
    transparent 0%, 
    rgba(56, 189, 248, 0.2) 10%,
    rgba(56, 189, 248, 0.5) 50%,
    rgba(14, 165, 233, 0.5) 50%,
    rgba(14, 165, 233, 0.2) 90%,
    transparent 100%
  );
}

.divider-glow {
  position: absolute;
  top: -2px;
  left: -50%;
  width: 50%;
  height: calc(100% + 4px);
  background: linear-gradient(90deg, transparent 0%, rgba(125, 211, 252, 0.6) 50%, transparent 100%);
  border-radius: 2px;
  animation: dividerGlow 3s ease-in-out infinite;
  filter: blur(4px);
}

@keyframes dividerGlow {
  0% {
    left: -50%;
    opacity: 0;
  }
  50% {
    opacity: 1;
  }
  100% {
    left: 100%;
    opacity: 0;
  }
}

.retry-button {
  border-radius: 8px;
  border: 1.5px solid rgba(248, 113, 113, 0.4);
  padding: 0.5rem 0.875rem;
  font-size: 11px;
  font-weight: 700;
  color: rgba(254, 226, 226, 0.95);
  transition: all 0.3s ease;
  background: linear-gradient(135deg, rgba(255, 99, 132, 0.15), rgba(239, 68, 68, 0.1));
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.retry-button:hover {
  border-color: rgba(248, 113, 113, 0.65);
  background: linear-gradient(135deg, rgba(255, 99, 132, 0.25), rgba(239, 68, 68, 0.2));
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(248, 113, 113, 0.3);
}
</style>
