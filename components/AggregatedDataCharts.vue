<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { httpClient } from '~/services/httpClient'

const dateFilterState = useState('map-last-sync-filter')
const provinceFilterState = useState('province-filter', () => ({
  label: 'Semua Provinsi',
  value: null
}))
const locationFilterState = useState('location-filter', () => ({
  label: 'Semua Lokasi',
  value: null,
  type: null,
  province: null
}))
const violationTypeFilterState = useState('violation-type-filter-v2', () => ({
  label: 'Semua Pelanggaran',
  value: null
}))
const dataSourceFilterState = useState('data-source-filter', () => ({
  label: 'Semua Data',
  value: 'all'
}))

const selectedDataset = ref('all') // uppkb, uppkb-wim, wim-pu, wim-pu-bujt, all
const selectedMetric = ref('persentase') // 'persentase' or 'penimbangan'

const datasets = [
  { value: 'all', label: 'Semua' },
  { value: 'uppkb', label: 'JTO UPPKB' },
  { value: 'uppkb-wim', label: 'WIM UPPKB' },
  { value: 'wim-pu', label: 'WIM PU' },
  { value: 'wim-pu-bujt', label: 'WIM BUJT' }
]

const chartData = ref([])
const loading = ref(false)
const error = ref(null)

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

const fetchData = async () => {
  loading.value = true
  error.value = null
  
  try {
    const filter = dateFilterState.value || {}
    const province = provinceFilterState.value || {}
    const location = locationFilterState.value || {}

    const params = {
      metric: selectedMetric.value,
      limit: 5
    }

    if (selectedDataset.value && selectedDataset.value !== 'all') {
      params.type = selectedDataset.value
    }
    
    // Add date filter
    if (filter.start) {
      params.start = filter.start
    }
    if (filter.end) {
      params.end = filter.end
    }
    
    // Add province filter if selected
    if (province.value) {
      params.prov = province.value
    }

    // Add location filter
    if (location.value) {
      const isWim = String(location.type || '').toLowerCase().includes('wim')
      params[isWim ? 'wim' : 'uppkb'] = location.value
    }

    // Add violation type filter
    const violationType = violationTypeFilterState.value || {}
    if (violationType.value) {
      params.jenis = violationType.value
    }

    const dataSourceValue = dataSourceFilterState.value?.value
    if (dataSourceValue === 'blue') {
      params.blue_registered = 1
    } else if (dataSourceValue === 'non_blue') {
      params.blue_registered = 0
    }
    
    const response = await httpClient.get('/header/top-provinces', { params })
    
    // Try both possible data structures
    const data = response?.data?.data || response?.data || []
    chartData.value = Array.isArray(data) ? data : []
  } catch (err) {
    error.value = err
    console.error('Failed to fetch top provinces data:', err)
    chartData.value = []
  } finally {
    loading.value = false
  }
}

const chartCategories = computed(() => {
  return chartData.value.map(item => item.provinsi_nama || 'Unknown')
})

const violationPercentages = computed(() => {
  return chartData.value.map(item => {
    const percent = Number(item.persentase)
    return Number.isFinite(percent) ? Number(percent.toFixed(2)) : 0
  })
})

const totalViolations = computed(() => {
  return chartData.value.map(item => {
    const violations = item.total_pelanggaran
    return Number(violations) || 0
  })
})

const totalWeighings = computed(() => {
  return chartData.value.map(item => {
    const weighings = item.total_penimbangan
    return Number(weighings) || 0
  })
})

const percentageChartOptions = computed(() => ({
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
    formatter: (val) => {
      if (selectedMetric.value === 'penimbangan') {
        return formatCompactNumber(val)
      }
      return `${val.toFixed(1)}%`
    },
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
      formatter: (val) => {
        if (selectedMetric.value === 'penimbangan') {
          return formatCompactNumber(val)
        }
        return `${val}%`
      }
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
    }
  },
  tooltip: {
    theme: 'dark',
    fillSeriesColor: false,
    shared: false,
    intersect: true,
    followCursor: false,
    style: { 
      fontSize: '12px',
      fontFamily: 'Inter, -apple-system, sans-serif'
    },
    x: {
      show: true,
      formatter: (value) => value
    },
    y: {
      formatter: (value) => `${value.toFixed(2)}%`,
      title: { 
        formatter: () => 'Persentase Pelanggaran: ' 
      }
    },
    marker: {
      show: true
    },
    fixed: {
      enabled: true,
      position: 'topRight',
      offsetX: -10,
      offsetY: 0
    },
    custom: ({ series, seriesIndex, dataPointIndex, w }) => {
      const dataItem = chartData.value[dataPointIndex]
      if (!dataItem) return ''
      
      const category = dataItem.name || dataItem.provinsi_nama || 'Unknown'
      const percent = Number(dataItem.persentase) || 0
      const violations = Number(dataItem.total_pelanggaran) || 0
      const weighings = Number(dataItem.total_penimbangan) || 0
      
      // Show type and id if it's infrastructure data
      const typeLabel = dataItem.type ? `<div style="color: #94a3b8; font-size: 10px; margin-bottom: 4px;">${dataItem.type.toUpperCase()}${dataItem.id ? ` - ${dataItem.id}` : ''}</div>` : ''
      
      if (selectedMetric.value === 'penimbangan') {
        return `
          <div style="padding: 10px 12px; min-width: 200px;">
            <div style="font-weight: 700; margin-bottom: 8px; font-size: 12px; color: #e2e8f0;">
              ${category}
            </div>
            ${typeLabel}
            <div style="margin-bottom: 8px;">
              <div style="display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px;">
                <span style="color: #94a3b8; font-size: 11px;">Total Penimbangan:</span>
                <span style="color: #60a5fa; font-weight: 700; font-size: 11px;">${formatNumber(weighings)}</span>
              </div>
              <div style="display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px;">
                <span style="color: #94a3b8; font-size: 11px;">Melanggar:</span>
                <span style="color: #fbbf24; font-weight: 700; font-size: 11px;">${formatNumber(violations)}</span>
              </div>
              <div style="display: flex; justify-content: space-between; gap: 16px;">
                <span style="color: #94a3b8; font-size: 11px;">Persentase:</span>
                <span style="color: #38bdf8; font-weight: 700; font-size: 11px;">${percent.toFixed(2)}%</span>
              </div>
            </div>
          </div>
        `
      }
      
      return `
        <div style="padding: 10px 12px; min-width: 200px;">
          <div style="font-weight: 700; margin-bottom: 8px; font-size: 12px; color: #e2e8f0;">
            ${category}
          </div>
          ${typeLabel}
          <div style="margin-bottom: 8px;">
            <div style="display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px;">
              <span style="color: #94a3b8; font-size: 11px;">Persentase:</span>
              <span style="color: #38bdf8; font-weight: 700; font-size: 11px;">${percent.toFixed(2)}%</span>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px;">
              <span style="color: #94a3b8; font-size: 11px;">Melanggar:</span>
              <span style="color: #fbbf24; font-weight: 700; font-size: 11px;">${formatNumber(violations)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 16px;">
              <span style="color: #94a3b8; font-size: 11px;">Total Penimbangan:</span>
              <span style="color: #60a5fa; font-weight: 700; font-size: 11px;">${formatNumber(weighings)}</span>
            </div>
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

const percentageSeries = computed(() => {
  const name = selectedMetric.value === 'penimbangan' 
    ? 'Total Penimbangan' 
    : 'Persentase Pelanggaran'
  
  const data = chartData.value.map(item => {
    const value = selectedMetric.value === 'penimbangan' 
      ? Number(item.total_penimbangan) || 0
      : Number(item.persentase) || 0
    const isProvince = provinceFilterState.value?.value

    // Use 'name' for infrastructure, 'provinsi_nama' for provinces
    const label = !isProvince ? item?.provinsi_nama?.toUpperCase() : `${item?.type || item?.name } - ${item?.id || item?.provinsi_nama}`?.toUpperCase() || 'Unknown'
    
    return {
      x: label,
      y: value
    }
  })
  
  console.log('Chart series data:', data)
  console.log('Selected metric:', selectedMetric.value)
  
  return [{
    name: name,
    data: data
  }]
})

const hasData = computed(() => chartData.value.length > 0)

const chartTitle = computed(() => {
  const isProvince = provinceFilterState.value?.value
  const locationLabel = isProvince ? 'Infrastruktur' : 'Lokasi'
  const metricLabel = selectedMetric.value === 'penimbangan' 
    ? 'Total Penimbangan' 
    : 'Persentase Pelanggaran'
  return `Top ${locationLabel} - ${metricLabel}`
})

const currentFilterKey = computed(() => {
  const filter = dateFilterState.value || {}
  const start = filter.start ?? ''
  const end = filter.end ?? ''
  return `${start}::${end}`
})

watch(selectedDataset, () => {
  fetchData()
})

watch(selectedMetric, () => {
  fetchData()
})

watch(() => currentFilterKey.value, () => {
  fetchData()
})

watch(() => provinceFilterState.value, () => {
  fetchData()
}, { deep: true })

watch(() => locationFilterState.value, () => {
  fetchData()
}, { deep: true })

watch(() => violationTypeFilterState.value, () => {
  fetchData()
}, { deep: true })

watch(() => dataSourceFilterState.value, () => {
  fetchData()
}, { deep: true })

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="aggregated-charts">
    <!-- Chart Section -->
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
        <div class="filters-group">
          <select v-model="selectedMetric" class="metric-select">
            <option value="persentase">Pelanggaran</option>
            <option value="penimbangan">Penimbangan</option>
          </select>
          <select v-model="selectedDataset" class="dataset-select">
            <option v-for="dataset in datasets" :key="dataset.value" :value="dataset.value">
              {{ dataset.label }}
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
            :options="percentageChartOptions"
            :series="percentageSeries"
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

.metric-select,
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

.metric-select:hover,
.dataset-select:hover {
  border-color: rgba(56, 189, 248, 0.5);
  background: rgba(15, 23, 42, 0.95);
}

.metric-select:focus,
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
  animation: dividerGlow 3s ease-in-out infinite;
  filter: blur(4px);
}

@keyframes dividerGlow {
  0%, 100% { left: -50%; opacity: 0; }
  50% { opacity: 1; }
  100% { left: 100%; }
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
