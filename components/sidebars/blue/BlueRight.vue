<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import BlueTopAreasChart from '~/components/BlueTopAreasChart.vue'
import { getBlueLulusByJenis } from '~/services/odolService'

const props = defineProps({
  menu: {
    type: String,
    default: 'blue'
  }
})

const formatLocalISODate = date => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const buildDefaultDateFilter = () => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const startOfYear = new Date(today.getFullYear(), 0, 1)
  startOfYear.setHours(0, 0, 0, 0)

  return {
    preset: 'Tahun Ini',
    start: formatLocalISODate(startOfYear),
    end: formatLocalISODate(today)
  }
}

const dateFilterState = useState('map-last-sync-filter', buildDefaultDateFilter)
const provinceFilterState = useState('province-filter', () => ({
  label: 'Semua Provinsi',
  value: null
}))

const lulusData = ref([])
const loading = ref(false)
const error = ref(null)

let abortController = null

const numberFormatter = new Intl.NumberFormat('id-ID')

const parseNumber = value => {
  if (value === null || value === undefined) return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

const formatNumber = value => {
  const numeric = parseNumber(value)
  return numeric === null ? '—' : numberFormatter.format(numeric)
}

const normalizeLabel = value => {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed ? trimmed.toUpperCase() : 'TIDAK DIKETAHUI'
  }
  if (value === null || value === undefined) return 'TIDAK DIKETAHUI'
  const stringValue = String(value).trim()
  return stringValue ? stringValue.toUpperCase() : 'TIDAK DIKETAHUI'
}

const fullDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric'
})

const formatFullDate = date => (date ? fullDateFormatter.format(date) : '—')

const parseLocalDate = value => {
  if (!value && value !== 0) return null

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const clone = new Date(value)
    clone.setHours(0, 0, 0, 0)
    return clone
  }

  const stringValue = String(value).trim()
  if (!stringValue) return null

  const isoDateOnlyMatch = stringValue.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoDateOnlyMatch) {
    const [, year, month, day] = isoDateOnlyMatch
    const dateFromMatch = new Date(Number(year), Number(month) - 1, Number(day))
    dateFromMatch.setHours(0, 0, 0, 0)
    return dateFromMatch
  }

  const parsed = new Date(stringValue)
  if (Number.isNaN(parsed.getTime())) return null
  parsed.setHours(0, 0, 0, 0)
  return parsed
}

const normalisedLulusData = computed(() => {
  if (!Array.isArray(lulusData.value) || !lulusData.value.length) return []

  return lulusData.value
    .map(item => ({
      jenisKendaraan: normalizeLabel(item?.jenis_kendaraan),
      totalLulus: parseNumber(item?.total_lulus_pengujian) ?? 0
    }))
    .sort((a, b) => b.totalLulus - a.totalLulus)
})

const totalLulusAll = computed(() =>
  normalisedLulusData.value.reduce((sum, item) => sum + item.totalLulus, 0)
)

const chartCategories = computed(() =>
  normalisedLulusData.value.map(item => item.jenisKendaraan)
)

// Limit to top 5 categories for the pie chart
const topLulusData = computed(() => normalisedLulusData.value.slice(0, 5))

const rangeLabel = computed(() => {
  const filter = dateFilterState.value || {}
  if (!filter.start || !filter.end) return 'Rentang tidak tersedia'
  const start = parseLocalDate(filter.start)
  const end = parseLocalDate(filter.end)
  return `${formatFullDate(start)} — ${formatFullDate(end)}`
})

const hasLulusData = computed(() => normalisedLulusData.value.length > 0)

const baseTooltipFormatter = value => formatNumber(value)

const MIN_CHART_HEIGHT = 360
const CHART_ROW_HEIGHT = 32
const CHART_EXTRA_SPACE = 80

const chartHeight = computed(() => {
  const totalRows = normalisedLulusData.value.length
  if (!totalRows) return MIN_CHART_HEIGHT
  return Math.max(MIN_CHART_HEIGHT, totalRows * CHART_ROW_HEIGHT + CHART_EXTRA_SPACE)
})

const donutChartStateClass = 'flex w-full items-center justify-center text-[10px]'
const donutChartStateStyle = computed(() => ({
  height: `${chartHeight.value}px`
}))

const showDataLabels = computed(() => normalisedLulusData.value.length <= 20)

const barChartOptions = computed(() => ({
  chart: {
    type: 'bar',
    height: chartHeight.value,
    fontFamily: 'Inter, -apple-system, sans-serif',
    toolbar: { show: false },
    background: 'transparent',
    animations: {
      enabled: true,
      easing: 'easeinout',
      speed: 800,
      animateGradually: {
        enabled: true,
        delay: 150
      },
      dynamicAnimation: {
        enabled: true,
        speed: 350
      }
    },
    dropShadow: {
      enabled: false
    }
  },
  plotOptions: {
    bar: {
      horizontal: true,
      borderRadius: 8,
      borderRadiusApplication: 'end',
      barHeight: '75%',
      distributed: true,
      dataLabels: {
        position: 'top'
      }
    }
  },
  colors: [
    '#60a5fa', // lighter blue
    '#38bdf8', // sky blue
    '#c084fc', // lighter purple
    '#f9a8d4', // lighter pink
    '#fbbf24', // amber
    '#34d399', // emerald
    '#fb7185', // rose
    '#a78bfa', // violet
    '#22d3ee', // cyan
    '#fcd34d', // yellow
    '#86efac', // light green
    '#fdba74'  // light orange
  ],
  dataLabels: {
    enabled: showDataLabels.value,
    textAnchor: 'start',
    style: {
      fontSize: '12px',
      fontWeight: 700,
      colors: ['#ffffff']
    },
    formatter: (val) => {
      if (val >= 1000) return `${(val / 1000).toFixed(1)}k`
      return Math.round(val)
    },
    offsetX: 8,
    dropShadow: {
      enabled: true,
      top: 1,
      left: 1,
      blur: 2,
      color: '#000',
      opacity: 0.8
    }
  },
  legend: {
    show: false
  },
  grid: {
    show: true,
    borderColor: 'rgba(148, 163, 184, 0.15)',
    strokeDashArray: 3,
    padding: { 
      left: 10, 
      right: 30, 
      top: 0, 
      bottom: 0 
    },
    xaxis: {
      lines: {
        show: true
      }
    },
    yaxis: {
      lines: {
        show: false
      }
    }
  },
  xaxis: {
    categories: chartCategories.value,
    labels: {
      show: true,
      style: {
        colors: '#cbd5e1',
        fontSize: '11px',
        fontWeight: 600
      },
      formatter: value => {
        const numeric = Number(value)
        if (Number.isNaN(numeric)) return value
        if (numeric >= 1000) return `${(numeric / 1000).toFixed(1)}k`
        return Math.round(numeric)
      }
    },
    axisBorder: {
      show: true,
      color: 'rgba(148, 163, 184, 0.3)',
      height: 1
    },
    axisTicks: {
      show: true,
      color: 'rgba(148, 163, 184, 0.2)'
    }
  },
  yaxis: {
    labels: {
      show: true,
      align: 'left',
      minWidth: 0,
      maxWidth: 200,
      style: {
        colors: '#e2e8f0',
        fontSize: '12px',
        fontWeight: 600
      },
      formatter: (value) => {
        // Truncate long text
        if (typeof value === 'string' && value.length > 25) {
          return value.substring(0, 25) + '...'
        }
        return value
      }
    },
    axisBorder: {
      show: false
    },
    axisTicks: {
      show: false
    }
  },
  tooltip: {
    theme: 'dark',
    fillSeriesColor: false,
    style: {
      fontSize: '12px',
      fontWeight: 600
    },
    y: {
      formatter: (value) => `${formatNumber(value)} lulus`,
      title: {
        formatter: () => ''
      }
    },
    marker: {
      show: true
    },
    custom: ({ series, seriesIndex, dataPointIndex, w }) => {
      const category = w.globals.labels[dataPointIndex]
      const value = series[seriesIndex][dataPointIndex]
      const color = w.config.colors[dataPointIndex]
      
      return `
        <div style="padding: 8px 12px; background: rgba(15, 23, 42, 0.95); border: 1px solid ${color}40; border-radius: 6px;">
          <div style="color: #cbd5e1; font-size: 11px; margin-bottom: 4px;">${category}</div>
          <div style="color: #ffffff; font-size: 14px; font-weight: 700;">${formatNumber(value)} lulus</div>
        </div>
      `
    }
  },
  stroke: {
    show: true,
    width: 1,
    colors: ['rgba(10, 25, 47, 0.3)']
  },
  states: {
    normal: {
      filter: {
        type: 'none',
        value: 0
      }
    },
    hover: {
      filter: {
        type: 'lighten',
        value: 0.1
      }
    },
    active: {
      allowMultipleDataPointsSelection: false,
      filter: {
        type: 'darken',
        value: 0.15
      }
    }
  },
  responsive: [
    {
      breakpoint: 1024,
      options: {
        chart: {
          height: chartHeight.value
        },
        yaxis: {
          labels: {
            maxWidth: 150
          }
        }
      }
    }
  ]
}))

const barChartSeries = computed(() => [
  {
    name: 'Lulus',
    data: normalisedLulusData.value.map(item => item.totalLulus ?? 0)
  }
])

// Donut chart series and options (show top 5 categories only)
const pieChartSeries = computed(() => topLulusData.value.map(item => item.totalLulus ?? 0))

const pieChartOptions = computed(() => ({
  chart: {
    type: 'donut',
    height: 340,
    fontFamily: 'Inter, -apple-system, sans-serif',
    toolbar: { show: false },
    background: 'transparent',
    animations: {
      enabled: false
    }
  },
  labels: topLulusData.value.map(i => i.jenisKendaraan),
  colors: ['#3b82f6', '#06b6d4', '#8b5cf6', '#ec4899', '#f59e0b'],
  legend: {
    show: true,
    position: 'bottom',
    horizontalAlign: 'left',
    fontSize: '11.5px',
    fontWeight: 600,
    offsetY: 5,
    formatter: (seriesName, opts) => {
      const value = opts?.w?.globals?.series?.[opts.seriesIndex] ?? 0
      return `${seriesName} - (${formatNumber(value)})`
    },
    labels: {
      colors: '#ffffff',
      useSeriesColors: false
    },
    markers: {
      width: 11,
      height: 11,
      radius: 2,
      offsetX: -3
    },
    itemMargin: {
      horizontal: 10,
      vertical: 6
    }
  },
  dataLabels: {
    enabled: true,
    formatter: (val) => {
      if (val < 3) return ''
      return `${val.toFixed(1)}%`
    },
    style: {
      fontSize: '11.5px',
      fontWeight: 800,
      colors: ['#ffffff']
    },
    dropShadow: {
      enabled: true,
      top: 1,
      left: 1,
      blur: 3,
      color: '#000',
      opacity: 0.95
    }
  },
  plotOptions: {
    pie: {
      donut: {
        size: '62%',
        background: 'transparent',
        labels: {
          show: true,
          name: {
            show: true,
            fontSize: '12px',
            fontWeight: 700,
            color: '#ffffff',
            offsetY: -8
          },
          value: {
            show: true,
            fontSize: '24px',
            fontWeight: 900,
            color: '#ffffff',
            offsetY: 4,
            formatter: (val) => formatNumber(val)
          },
          total: {
            show: true,
            showAlways: true,
            label: 'Total Lulus',
            fontSize: '11px',
            fontWeight: 600,
            color: '#ffffff',
            formatter: (w) => {
              const total = w.globals.seriesTotals.reduce((a, b) => a + b, 0)
              return formatNumber(total)
            }
          }
        }
      },
      expandOnClick: false
    }
  },
  stroke: {
    show: true,
    width: 2,
    colors: ['rgba(15, 23, 42, 0.8)']
  },
  states: {
    hover: {
      filter: {
        type: 'lighten',
        value: 0.08
      }
    },
    active: {
      filter: {
        type: 'none'
      }
    }
  },
  tooltip: {
    enabled: true,
    theme: 'dark',
    fillSeriesColor: false,
    style: {
      fontSize: '12px',
      fontFamily: 'Inter, -apple-system, sans-serif'
    },
    y: {
      formatter: (value) => `${formatNumber(value)} lulus`
    },
    custom: ({ series, seriesIndex, w }) => {
      const category = w.globals.labels[seriesIndex]
      const value = series[seriesIndex]
      const total = series.reduce((a, b) => a + b, 0)
      const percentage = ((value / total) * 100).toFixed(2)
      
      return `
        <div style="padding: 10px 12px; min-width: 180px;">
          <div style="font-weight: 700; margin-bottom: 8px; font-size: 12px; color: #e2e8f0;">
            ${category}
          </div>
          <div style="margin-bottom: 4px;">
            <div style="display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px;">
              <span style="color: #94a3b8; font-size: 11px;">Jumlah:</span>
              <span style="color: #60a5fa; font-weight: 700; font-size: 11px;">${formatNumber(value)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 16px;">
              <span style="color: #94a3b8; font-size: 11px;">Persentase:</span>
              <span style="color: #38bdf8; font-weight: 700; font-size: 11px;">${percentage}%</span>
            </div>
          </div>
        </div>
      `
    }
  },
  responsive: [
    {
      breakpoint: 1024,
      options: {
        chart: { height: 320 },
        legend: {
          fontSize: '10.5px'
        }
      }
    }
  ]
}))

const fetchLulusData = async () => {
  if (abortController) {
    abortController.abort()
  }

  abortController = new AbortController()
  loading.value = true
  error.value = null

  try {
    const filter = dateFilterState.value || {}
    const province = provinceFilterState.value || {}
    const params = {}

    if (filter.start) params.start = filter.start
    if (filter.end) params.end = filter.end
    if (province.value) params.province_id = province.value

    const response = await getBlueLulusByJenis(params)
    lulusData.value = response?.data || []
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error('Error fetching Blue lulus data:', err)
      error.value = err
      lulusData.value = []
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchLulusData()
})

onBeforeUnmount(() => {
  if (abortController) {
    abortController.abort()
  }
})

watch(dateFilterState, () => {
  fetchLulusData()
}, { deep: true })

watch(() => provinceFilterState.value, () => {
  fetchLulusData()
}, { deep: true })
</script>

<template>
  <aside class="sidebar-card">
    <!-- Top Lokasi Blue -->
    <BlueTopAreasChart
      v-if="props.menu === 'blue'"
      class="mb-6"
      default-status="aktif"
    />

    <!-- Bar Chart -->
    <div class="chart-card lulus-chart-card">
      <div class="title-wrapper">
        <div class="title-icon">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
          </svg>
        </div>
        <h3 class="chart-title">Kelulusan Berdasarkan Jenis</h3>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
      <ClientOnly>
        <template #fallback>
          <div
            :class="[donutChartStateClass, 'text-slate-300']"
            :style="donutChartStateStyle"
          >
            Menyiapkan chart...
          </div>
        </template>

        <div
          v-if="loading"
          :class="[donutChartStateClass, 'text-slate-300']"
          :style="donutChartStateStyle"
        >
          Memuat data...
        </div>
        <div
          v-else-if="error"
          :class="[donutChartStateClass, 'flex-col gap-2 text-rose-100']"
          :style="donutChartStateStyle"
        >
          <p>Gagal memuat data.</p>
          <button
            type="button"
            class="retry-button"
            @click="fetchLulusData"
          >
            Coba lagi
          </button>
        </div>
        <div
          v-else-if="!hasLulusData"
          :class="[donutChartStateClass, 'text-slate-300']"
          :style="donutChartStateStyle"
        >
          Tidak ada data untuk rentang ini.
        </div>
        <apexchart
          v-else
          type="donut"
          width="100%"
          :height="340"
          :options="pieChartOptions"
          :series="pieChartSeries"
          class="w-full"
        />
      </ClientOnly>
    </div>
  </aside>
</template>

<style scoped>
.sidebar-card {
  height: 100%;
  border-radius: 16px;
  border: 1px solid rgba(56, 189, 248, 0.2);
  background: linear-gradient(135deg, rgba(15, 25, 42, 0.95), rgba(8, 16, 30, 0.95)) !important;
  padding: 0.875rem !important;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  scroll-behavior: smooth;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(56, 189, 248, 0.1);
  scrollbar-width: none;
  -ms-overflow-style: none;
  backdrop-filter: blur(10px);
}

.sidebar-card::-webkit-scrollbar {
  display: none;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  border-bottom: 2px solid rgba(56, 189, 248, 0.2);
  padding-bottom: 0.875rem;
  margin-bottom: 0.5rem;
  flex-shrink: 0;
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.05) 0%, transparent 100%);
  padding-left: 0.5rem;
  border-radius: 8px 8px 0 0;
}

.panel-title {
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  background: linear-gradient(135deg, #67e8f9 0%, #38bdf8 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  line-height: 1.3;
}

.panel-subtitle {
  margin-top: 0.25rem;
  font-size: 0.68rem;
  color: rgba(148, 163, 184, 0.75);
  line-height: 1.4;
  font-weight: 500;
}

.panel-total {
  background: linear-gradient(135deg, rgba(15, 118, 110, 0.2), rgba(6, 78, 59, 0.15));
  border: 1.5px solid rgba(45, 212, 191, 0.35);
  border-radius: 10px;
  padding: 0.75rem 0.875rem;
  text-align: center;
  box-shadow: 0 3px 12px rgba(6, 182, 212, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  flex-shrink: 0;
  transition: all 0.3s ease;
}

.panel-total:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(6, 182, 212, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.panel-total span {
  font-size: 0.65rem;
  color: rgba(148, 163, 184, 0.85);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  display: block;
  margin-bottom: 0.25rem;
}

.panel-total strong {
  font-size: 1.1rem;
  color: #e0f2fe;
  font-weight: 800;
  display: block;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
}

.chart-card {
  background: transparent;
  border: none;
  border-radius: 0;
  padding: 0;
  flex-shrink: 0;
  margin-top: 0.5rem;
}

.lulus-chart-card :deep(.apexcharts-legend) {
  flex-direction: column !important;
  align-items: center !important;
  justify-content: center !important;
  text-align: left !important;
  width: auto;
  margin: 0 auto;
  gap: 0.35rem;
}

.lulus-chart-card :deep(.apexcharts-legend-series) {
  justify-content: flex-start !important;
  width: 100%;
  max-width: 280px;
  display: flex !important;
  align-items: center;
  gap: 0.35rem;
  margin: 0 !important;
}

.lulus-chart-card :deep(.apexcharts-legend-text) {
  text-align: left !important;
  white-space: normal !important;
  line-height: 1.2 !important;
  flex: 1;
  word-break: break-word;
}

.title-wrapper {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  margin-bottom: 0.25rem;
  padding: 0.25rem 0;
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
  box-shadow: 0 2px 8px rgba(56, 189, 248, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  animation: iconPulse 3s ease-in-out infinite;
}

.title-icon:hover {
  transform: translateY(-2px) scale(1.05);
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.3), rgba(14, 165, 233, 0.25));
  border-color: rgba(56, 189, 248, 0.6);
  box-shadow: 0 4px 12px rgba(56, 189, 248, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15);
}

.title-icon svg {
  width: 15px;
  height: 15px;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
}

@keyframes iconPulse {
  0%, 100% {
    box-shadow: 0 2px 8px rgba(56, 189, 248, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  }
  50% {
    box-shadow: 0 2px 12px rgba(56, 189, 248, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  }
}

.chart-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: #f8fafc;
  margin: 0;
  letter-spacing: 0.02em;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.4);
  background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  flex: 1;
  line-height: 1.35;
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
  border-radius: 2px;
}

.divider-glow {
  position: absolute;
  top: -2px;
  left: -50%;
  width: 50%;
  height: calc(100% + 4px);
  background: linear-gradient(90deg, 
    transparent 0%, 
    rgba(125, 211, 252, 0.6) 50%, 
    transparent 100%
  );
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
  border: 1px solid rgba(248, 113, 113, 0.3);
  padding: 0.5rem 1rem;
  font-size: 0.7rem;
  font-weight: 600;
  color: #fecaca;
  transition: all 0.2s ease;
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(220, 38, 38, 0.05));
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.retry-button:hover {
  border-color: rgba(248, 113, 113, 0.5);
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(220, 38, 38, 0.1));
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.2);
}

:deep(.apexcharts-legend) {
  padding: 4px 0 8px 0 !important;
}

:deep(.apexcharts-legend-series) {
  margin: 2px 6px !important;
}

:deep(.apexcharts-text) {
  fill: #ffffff !important;
}

:deep(.apexcharts-legend-text) {
  fill: #ffffff !important;
  color: #ffffff !important;
}

:deep(.apexcharts-datalabel-label),
:deep(.apexcharts-datalabel-value) {
  fill: #ffffff !important;
}

:deep(.apexcharts-datalabels-group text) {
  fill: #ffffff !important;
}

:deep(.apexcharts-pie-label) {
  fill: #ffffff !important;
}

:deep(.apexcharts-gridline) {
  stroke: rgba(148, 163, 184, 0.1) !important;
}

:deep(.apexcharts-xaxis-label),
:deep(.apexcharts-yaxis-label) {
  fill: #94a3b8 !important;
  font-size: 10px !important;
  font-weight: 500 !important;
}

:deep(.apexcharts-bar-area):hover {
  filter: brightness(1.2);
  transition: filter 0.3s ease;
}

:deep(.apexcharts-series path):hover {
  filter: brightness(1.15);
  transition: filter 0.3s ease;
}

:deep(.apexcharts-tooltip) {
  backdrop-filter: blur(10px);
  background: rgba(15, 23, 42, 0.95) !important;
  border: 1px solid rgba(56, 189, 248, 0.3) !important;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4) !important;
}

:deep(.apexcharts-tooltip-title) {
  background: rgba(56, 189, 248, 0.15) !important;
  border-bottom: 1px solid rgba(56, 189, 248, 0.3) !important;
}

:deep(.apexcharts-legend-marker) {
  cursor: pointer;
  transition: all 0.3s ease;
}

:deep(.apexcharts-legend-marker):hover {
  transform: scale(1.3);
}

:deep(.apexcharts-legend-text) {
  cursor: pointer;
  transition: all 0.2s ease;
}

:deep(.apexcharts-legend-text):hover {
  fill: #67e8f9 !important;
}

/* Clean Donut Chart Styling */
:deep(.apexcharts-pie-series path) {
  stroke: rgba(15, 23, 42, 0.8) !important;
  stroke-width: 2px !important;
  filter: drop-shadow(0 3px 8px rgba(0, 0, 0, 0.35));
  transition: all 0.3s ease;
}

:deep(.apexcharts-pie-series path):hover {
  filter: drop-shadow(0 5px 14px rgba(0, 0, 0, 0.45)) brightness(1.15);
  cursor: pointer;
}

:deep(.apexcharts-datalabel-label),
:deep(.apexcharts-datalabel-value) {
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
}

:deep(.apexcharts-pie-label) {
  fill: #ffffff !important;
  font-weight: 800 !important;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.85);
}

:deep(.apexcharts-legend) {
  padding: 10px 0 4px 0 !important;
  justify-content: center !important;
}

:deep(.apexcharts-legend-series) {
  margin: 4px 8px !important;
  cursor: pointer !important;
  transition: all 0.2s ease !important;
}

:deep(.apexcharts-legend-series):hover {
  opacity: 0.85;
}

:deep(.apexcharts-legend-marker) {
  margin-right: 7px !important;
  border-radius: 2px !important;
  transition: all 0.2s ease !important;
}

:deep(.apexcharts-legend-series):hover .apexcharts-legend-marker {
  transform: scale(1.15);
}

:deep(.apexcharts-legend-text) {
  color: #e2e8f0 !important;
  font-weight: 600 !important;
}

</style>
