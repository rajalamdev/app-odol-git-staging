<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { getBlueTrend } from '~/services/odolService'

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

const trendData = ref([])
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

const formatPercentage = value => {
  const numeric = parseNumber(value)
  return numeric === null ? '—' : `${numeric.toFixed(1)}%`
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

  if (typeof value === 'number' && Number.isFinite(value)) {
    const dateFromNumber = new Date(value)
    if (Number.isNaN(dateFromNumber.getTime())) return null
    dateFromNumber.setHours(0, 0, 0, 0)
    return dateFromNumber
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

const formatNumericDate = date => {
  if (!date) return '—'
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${day}-${month}-${year}`
}

const normalisedTrendData = computed(() => {
  if (!Array.isArray(trendData.value) || !trendData.value.length) return []

  return trendData.value.map(item => {
    const date = parseLocalDate(item?.tanggal)
    return {
      date,
      label: formatNumericDate(date),
      iso: formatLocalISODate(date),
      totalPengujian: parseNumber(item?.total_pengujian) ?? 0,
      totalLulus: parseNumber(item?.total_lulus_pengujian) ?? 0,
      persentaseLulus: parseNumber(item?.persentase_lulus) ?? 0
    }
  }).sort((a, b) => a.date - b.date)
})

const buildSeriesData = key =>
  normalisedTrendData.value
    .map(item => {
      const timestamp = item.date?.getTime()
      return {
        x: typeof timestamp === 'number' && !Number.isNaN(timestamp) ? timestamp : null,
        y: item[key] ?? 0
      }
    })
    .filter(point => point.x !== null)
    .sort((a, b) => a.x - b.x)

const trendSeries = computed(() => [
  {
    name: 'Total Pengujian',
    data: buildSeriesData('totalPengujian')
  },
  {
    name: 'Total Lulus',
    data: buildSeriesData('totalLulus')
  }
])

const percentageSeries = computed(() => [
  {
    name: 'Persentase Lulus',
    data: buildSeriesData('persentaseLulus')
  }
])

const totalPengujian = computed(() =>
  normalisedTrendData.value.reduce((sum, item) => sum + item.totalPengujian, 0)
)

const totalLulus = computed(() =>
  normalisedTrendData.value.reduce((sum, item) => sum + item.totalLulus, 0)
)

const averagePersentaseLulus = computed(() => {
  if (!normalisedTrendData.value.length) return 0
  const sum = normalisedTrendData.value.reduce((acc, item) => acc + item.persentaseLulus, 0)
  return sum / normalisedTrendData.value.length
})

const rangeLabel = computed(() => {
  if (!normalisedTrendData.value.length) return 'Rentang tidak tersedia'
  const first = normalisedTrendData.value[0]
  const last = normalisedTrendData.value[normalisedTrendData.value.length - 1]
  return `${formatFullDate(first.date)} — ${formatFullDate(last.date)}`
})

const hasTrendData = computed(() => normalisedTrendData.value.length > 0)

const baseTooltipFormatter = value => formatNumber(value)
const percentageTooltipFormatter = value => formatPercentage(value)

const chartHeight = 200
const chartStateClass = 'flex h-[200px] w-full items-center justify-center text-[10px]'

const areaChartOptions = computed(() => {
  const dataPoints = normalisedTrendData.value

  const xaxis = {
    type: 'datetime',
    labels: {
      show: true,
      style: {
        colors: '#94a3b8',
        fontSize: '10px',
        fontWeight: 600
      },
      rotate: -20,
      rotateAlways: false,
      hideOverlappingLabels: true,
      datetimeFormatter: {
        year: 'yyyy',
        month: 'MMM yyyy',
        day: 'dd MMM',
        hour: 'HH:mm'
      },
      datetimeUTC: false,
      format: 'dd MMM'
    },
    axisBorder: {
      show: true,
      color: 'rgba(148, 163, 184, 0.25)',
      height: 1
    },
    axisTicks: {
      show: false
    },
    tooltip: {
      enabled: false
    }
  }

  if (dataPoints.length) {
    xaxis.tickAmount = Math.min(dataPoints.length, 8)
    const firstPoint = dataPoints[0]
    const lastPoint = dataPoints[dataPoints.length - 1]
    const minTs = firstPoint.date?.getTime()
    const maxTs = lastPoint.date?.getTime()
    if (typeof minTs === 'number' && !Number.isNaN(minTs)) {
      xaxis.min = minTs
    }
    if (typeof maxTs === 'number' && !Number.isNaN(maxTs)) {
      xaxis.max = maxTs
    }
  }

  return {
    chart: {
      type: 'area',
      height: chartHeight,
      sparkline: { enabled: false },
      toolbar: { show: false },
      zoom: { enabled: false },
      background: 'transparent',
      fontFamily: 'Inter, -apple-system, sans-serif',
      stacked: false,
      animations: {
        enabled: true,
        easing: 'easeinout',
        speed: 800,
        animateGradually: {
          enabled: true,
          delay: 120
        },
        dynamicAnimation: {
          enabled: true,
          speed: 400
        }
      },
      dropShadow: {
        enabled: true,
        enabledOnSeries: undefined,
        top: 3,
        left: 0,
        blur: 6,
        color: '#3b82f6',
        opacity: 0.15
      }
    },
    dataLabels: {
      enabled: false
    },
    stroke: {
      curve: 'smooth',
      width: 2.5,
      colors: ['#3b82f6', '#10b981'],
      lineCap: 'round'
    },
    fill: {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        opacityFrom: 0.5,
        opacityTo: 0.02,
        stops: [0, 85, 100],
        colorStops: [
          [
            { offset: 0, color: '#3b82f6', opacity: 0.5 },
            { offset: 100, color: '#3b82f6', opacity: 0.02 }
          ],
          [
            { offset: 0, color: '#10b981', opacity: 0.5 },
            { offset: 100, color: '#10b981', opacity: 0.02 }
          ]
        ]
      }
    },
    colors: ['#3b82f6', '#10b981'],
    legend: {
      show: true,
      position: 'top',
      horizontalAlign: 'center',
      fontSize: '11px',
      fontWeight: 700,
      labels: {
        colors: '#e2e8f0',
        useSeriesColors: false
      },
      markers: {
        width: 10,
        height: 10,
        radius: 3,
        offsetX: -2
      },
      itemMargin: {
        horizontal: 12,
        vertical: 3
      },
      offsetY: -3
    },
    grid: {
      show: true,
      borderColor: 'rgba(148, 163, 184, 0.12)',
      strokeDashArray: 3,
      padding: { left: 10, right: 10, top: 0, bottom: 5 },
      xaxis: {
        lines: {
          show: true
        }
      },
      yaxis: {
        lines: {
          show: true
        }
      }
    },
    xaxis,
    yaxis: {
      labels: {
        style: {
          colors: '#94a3b8',
          fontSize: '10px',
          fontWeight: 600
        },
        formatter: value => {
          if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
          return Math.round(value)
        }
      },
      tickAmount: 5
    },
    tooltip: {
      theme: 'dark',
      shared: true,
      intersect: false,
      x: {
        show: true,
        format: 'dd MMM yyyy',
        formatter: val => {
          if (typeof val === 'number') {
            const date = new Date(val)
            if (!Number.isNaN(date.getTime())) {
              return formatFullDate(date)
            }
          }
          return val ?? '—'
        }
      },
      y: {
        formatter: value => baseTooltipFormatter(value)
      },
      style: {
        fontSize: '12px'
      },
      marker: {
        show: true
      }
    },
    markers: {
      size: 0,
      strokeWidth: 3,
      strokeColors: ['#3b82f6', '#10b981'],
      strokeOpacity: 0.9,
      fillOpacity: 1,
      hover: {
        size: 8,
        sizeOffset: 4
      },
      shape: 'circle'
    }
  }
})

const percentageChartOptions = computed(() => {
  const dataPoints = normalisedTrendData.value

  const xaxis = {
    type: 'datetime',
    labels: {
      show: true,
      style: {
        colors: '#94a3b8',
        fontSize: '10px',
        fontWeight: 600
      },
      rotate: -20,
      rotateAlways: false,
      hideOverlappingLabels: true,
      datetimeFormatter: {
        year: 'yyyy',
        month: 'MMM yyyy',
        day: 'dd MMM',
        hour: 'HH:mm'
      },
      datetimeUTC: false,
      format: 'dd MMM'
    },
    axisBorder: {
      show: true,
      color: 'rgba(148, 163, 184, 0.25)',
      height: 1
    },
    axisTicks: {
      show: false
    },
    tooltip: {
      enabled: false
    }
  }

  if (dataPoints.length) {
    xaxis.tickAmount = Math.min(dataPoints.length, 8)
    const firstPoint = dataPoints[0]
    const lastPoint = dataPoints[dataPoints.length - 1]
    const minTs = firstPoint.date?.getTime()
    const maxTs = lastPoint.date?.getTime()
    if (typeof minTs === 'number' && !Number.isNaN(minTs)) {
      xaxis.min = minTs
    }
    if (typeof maxTs === 'number' && !Number.isNaN(maxTs)) {
      xaxis.max = maxTs
    }
  }

  return {
    chart: {
      type: 'line',
      height: chartHeight,
      sparkline: { enabled: false },
      toolbar: { show: false },
      zoom: { enabled: false },
      background: 'transparent',
      fontFamily: 'Inter, -apple-system, sans-serif',
      animations: {
        enabled: true,
        easing: 'easeinout',
        speed: 800,
        animateGradually: {
          enabled: true,
          delay: 120
        },
        dynamicAnimation: {
          enabled: true,
          speed: 400
        }
      }
    },
    dataLabels: {
      enabled: false
    },
    stroke: {
      curve: 'smooth',
      width: 3,
      colors: ['#8b5cf6'],
      lineCap: 'round'
    },
    colors: ['#8b5cf6'],
    legend: {
      show: true,
      position: 'top',
      horizontalAlign: 'center',
      fontSize: '11px',
      fontWeight: 700,
      labels: {
        colors: '#e2e8f0',
        useSeriesColors: false
      },
      markers: {
        width: 10,
        height: 10,
        radius: 3,
        offsetX: -2
      },
      itemMargin: {
        horizontal: 12,
        vertical: 3
      },
      offsetY: -3
    },
    grid: {
      show: true,
      borderColor: 'rgba(148, 163, 184, 0.12)',
      strokeDashArray: 3,
      padding: { left: 10, right: 10, top: 0, bottom: 5 },
      xaxis: {
        lines: {
          show: true
        }
      },
      yaxis: {
        lines: {
          show: true
        }
      }
    },
    xaxis,
    yaxis: {
      labels: {
        style: {
          colors: '#94a3b8',
          fontSize: '10px',
          fontWeight: 600
        },
        formatter: percentageTooltipFormatter
      },
      min: 0,
      max: 100,
      tickAmount: 5
    },
    tooltip: {
      theme: 'dark',
      shared: true,
      intersect: false,
      x: {
        show: true,
        format: 'dd MMM yyyy',
        formatter: val => {
          if (typeof val === 'number') {
            const date = new Date(val)
            if (!Number.isNaN(date.getTime())) {
              return formatFullDate(date)
            }
          }
          return val ?? '—'
        }
      },
      y: {
        formatter: percentageTooltipFormatter
      },
      style: {
        fontSize: '12px'
      },
      marker: {
        show: true
      }
    },
    markers: {
      size: 0,
      strokeWidth: 3,
      strokeColors: ['#8b5cf6'],
      strokeOpacity: 0.9,
      fillOpacity: 1,
      hover: {
        size: 8,
        sizeOffset: 4
      },
      shape: 'circle'
    }
  }
})

const fetchTrendData = async () => {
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
    if (province.value) params.prov = province.value

    const response = await getBlueTrend(params)
    trendData.value = response?.data || []
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error('Error fetching Blue trend data:', err)
      error.value = err
      trendData.value = []
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchTrendData()
})

onBeforeUnmount(() => {
  if (abortController) {
    abortController.abort()
  }
})

watch(dateFilterState, () => {
  fetchTrendData()
}, { deep: true })

watch(() => provinceFilterState.value, () => {
  fetchTrendData()
}, { deep: true })
</script>

<template>
  <aside class="sidebar-card">
    <!-- Summary Stats -->
    <div class="panel-header">
      <div>
        <h2 class="panel-title">Total Pengujian Kendaraan</h2>
        <p class="panel-subtitle">{{ rangeLabel }}</p>
      </div>
      <div class="panel-total">
        <strong>{{ formatNumber(totalPengujian) }}</strong>
      </div>
    </div>

    <!-- Trend Chart -->
    <div class="chart-card">
      <div class="title-wrapper">
        <div class="title-icon">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
          </svg>
        </div>
        <h3 class="chart-title">Pengujian vs Kelulusan</h3>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
      <ClientOnly>
        <template #fallback>
          <div :class="[chartStateClass, 'text-slate-300']">Menyiapkan chart...</div>
        </template>

        <div
          v-if="loading"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Memuat data...
        </div>
        <div
          v-else-if="error"
          :class="[chartStateClass, 'flex-col gap-2 text-rose-100']"
        >
          <p>Gagal memuat data.</p>
          <button
            type="button"
            class="retry-button"
            @click="fetchTrendData"
          >
            Coba lagi
          </button>
        </div>
        <div
          v-else-if="!hasTrendData"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Tidak ada data untuk rentang ini.
        </div>
        <apexchart
          v-else
          type="area"
          width="100%"
          :height="chartHeight"
          :options="areaChartOptions"
          :series="trendSeries"
          class="w-full"
        />
      </ClientOnly>
    </div>

    <!-- Percentage Chart -->
    <div class="chart-card">
      <div class="title-wrapper">
        <div class="title-icon">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z" />
          </svg>
        </div>
        <h3 class="chart-title">Tingkat Kelulusan</h3>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
      <ClientOnly>
        <template #fallback>
          <div :class="[chartStateClass, 'text-slate-300']">Menyiapkan chart...</div>
        </template>

        <div
          v-if="loading"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Memuat data...
        </div>
        <div
          v-else-if="error"
          :class="[chartStateClass, 'flex-col gap-2 text-rose-100']"
        >
          <p>Gagal memuat data.</p>
          <button
            type="button"
            class="retry-button"
            @click="fetchTrendData"
          >
            Coba lagi
          </button>
        </div>
        <div
          v-else-if="!hasTrendData"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Tidak ada data untuk rentang ini.
        </div>
        <apexchart
          v-else
          type="line"
          width="100%"
          :height="chartHeight"
          :options="percentageChartOptions"
          :series="percentageSeries"
          class="w-full"
        />
      </ClientOnly>
    </div>
  </aside>
</template>

<style scoped>
.sidebar-card {
  height: 100%;
  border-radius: 18px;
  border: 1px solid rgba(56, 189, 248, 0.16);
  background: linear-gradient(180deg, rgba(15, 25, 42, 0.98), rgba(8, 16, 30, 0.98)) !important;
  padding: 0.875rem !important;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  scroll-behavior: smooth;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
  scrollbar-width: none;
  -ms-overflow-style: none;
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

.retry-button:active {
  transform: translateY(0);
}

:deep(.apexcharts-legend) {
  padding: 4px 0 8px 0 !important;
}

:deep(.apexcharts-legend-series) {
  margin: 2px 6px !important;
}

:deep(.apexcharts-text) {
  fill: #93c5fd !important;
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
</style>
