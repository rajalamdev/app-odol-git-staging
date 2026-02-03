<script setup>
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { httpClient } from '~/services/httpClient'
import AggregatedDataCharts from '~/components/AggregatedDataCharts.vue'

const props = defineProps({
  menu: {
    type: String,
    default: 'beranda'
  }
})

const selectedViolationType = ref('all') // all, uppkb, uppkb-wim, wim-pu, wim-pu-bujt

const violationTypeDatasets = [
  { value: 'all', label: 'Semua' },
  { value: 'uppkb', label: 'JTO UPPKB' },
  { value: 'uppkb-wim', label: 'WIM UPPKB' },
  { value: 'wim-pu', label: 'WIM PU' },
  { value: 'wim-pu-bujt', label: 'WIM BUJT' }
]

const resolveViolationFilterType = typeValue => {
  if (!typeValue || typeValue === 'all') return null
  return typeValue
}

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

const violationsRaw = shallowRef([])
const violationsLoading = ref(false)
const violationsError = ref(null)

// Request cancellation
let violationsAbortController = null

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

const formatCompactNumber = value => {
  const numeric = parseNumber(value)
  if (numeric === null) return '—'
  if (numeric >= 1_000_000) return `${(numeric / 1_000_000).toFixed(1)}jt`
  if (numeric >= 1_000) return `${(numeric / 1_000).toFixed(1)}k`
  return numberFormatter.format(numeric)
}

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short'
})

const formatNumericDate = date => {
  if (!date) return '—'
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${day}-${month}-${year}`
}

const fullDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric'
})

const formatShortDate = date => (date ? shortDateFormatter.format(date) : '—')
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

const parseISODate = value => {
  return parseLocalDate(value)
}

const buildMonthlyRange = referenceDate => {
  if (!referenceDate) return null
  const normalizedReference = new Date(referenceDate)
  normalizedReference.setHours(0, 0, 0, 0)

  const start = new Date(normalizedReference.getFullYear(), normalizedReference.getMonth(), 1)
  start.setHours(0, 0, 0, 0)

  const end = new Date(normalizedReference.getFullYear(), normalizedReference.getMonth() + 1, 0)
  end.setHours(23, 59, 59, 999)

  return { start, end }
}

const normaliseTrendData = raw => {
  if (!Array.isArray(raw) || !raw.length) return []

  const groupedByDate = raw.reduce((map, item) => {
    const rawDate = item?.tanggal
    const date = parseLocalDate(rawDate)
    if (!date || Number.isNaN(date.getTime())) return map

    const iso = formatLocalISODate(date)
    if (!map.has(iso)) {
      map.set(iso, {
        date,
        label: formatNumericDate(date),
        iso,
        uppkb: 0,
        wimUppkb: 0,
        wimPu: 0,
        wimPuBujt: 0,
        total: 0,
        breakdown: {}
      })
    }

    const entry = map.get(iso)
    const uppkb = parseNumber(item?.uppkb) ?? 0
    const wimUppkb = parseNumber(item?.wim_uppkb) ?? 0
    const wimPu = parseNumber(item?.wim_pu) ?? 0
    const wimPuBujt = parseNumber(item?.wim_pu_bujt) ?? 0
    const totalProvided = parseNumber(item?.total)
    const total =
      totalProvided !== null ? totalProvided : uppkb + wimUppkb + wimPu + wimPuBujt

    entry.uppkb += uppkb
    entry.wimUppkb += wimUppkb
    entry.wimPu += wimPu
    entry.wimPuBujt += wimPuBujt
    entry.total += total

    const violationType = item?.jenis_pelanggaran
    if (violationType) {
      entry.breakdown[violationType] = (entry.breakdown[violationType] ?? 0) + total
    }

    return map
  }, new Map())

  return Array.from(groupedByDate.values()).sort((a, b) => a.date - b.date)
}

const violations = computed(() => {
  const normalized = normaliseTrendData(violationsRaw.value)
  if (!normalized.length) return normalized

  const filter = dateFilterState.value || {}
  const referenceDate =
    parseISODate(filter?.end) ||
    parseISODate(filter?.start) ||
    normalized[normalized.length - 1]?.date ||
    new Date()

  const monthlyRange = buildMonthlyRange(referenceDate)
  if (!monthlyRange) return normalized

  const limited = normalized.filter(
    item => item.date >= monthlyRange.start && item.date <= monthlyRange.end
  )

  return limited.length ? limited : normalized
})

const buildViolationsSeriesData = key =>
  violations.value
    .map(item => {
      const resolvedDate =
        item.date instanceof Date && !Number.isNaN(item.date.getTime())
          ? item.date
          : parseLocalDate(item.iso)

      const timestamp = resolvedDate?.getTime()

      return {
        x: typeof timestamp === 'number' && !Number.isNaN(timestamp) ? timestamp : null,
        y: item[key] ?? 0
      }
    })
    .filter(point => point.x !== null)
    .sort((a, b) => a.x - b.x)

const violationsSeries = computed(() => [
  {
    name: 'JTO UPPKB',
    data: buildViolationsSeriesData('uppkb')
  },
  {
    name: 'WIM UPPKB',
    data: buildViolationsSeriesData('wimUppkb')
  },
  {
    name: 'WIM PU',
    data: buildViolationsSeriesData('wimPu')
  },
  {
    name: 'WIM BUJT',
    data: buildViolationsSeriesData('wimPuBujt')
  }
])

const violationTypeTotals = computed(() => {
  // Data from new API already comes aggregated by type
  return violationsRaw.value.map(item => ({
    type: item.jenis_pelanggaran || 'Unknown',
    value: Number(item.total) || 0
  })).sort((a, b) => b.value - a.value)
})

// Limit to top 5 violation types for pie chart
const topViolationTypes = computed(() => violationTypeTotals.value.slice(0, 6))

const violationTypeCategories = computed(() => violationTypeTotals.value.map(item => item.type))

const hasViolationsSeries = computed(() => violations.value.length > 0)

const totalViolations = computed(() =>
  violationTypeTotals.value.reduce((sum, item) => sum + (item.value ?? 0), 0)
)

const totalViolationsFormatted = computed(() => formatNumber(totalViolations.value))

const violationsRangeLabel = computed(() => {
  if (!violations.value.length) return 'Rentang tidak tersedia'
  const first = violations.value[0]
  const last = violations.value[violations.value.length - 1]
  return `${formatFullDate(first.date)} — ${formatFullDate(last.date)}`
})

const peakViolationsPoint = computed(() =>
  violations.value.reduce((peak, item) => {
    if (!peak || (item.total ?? 0) > (peak.total ?? 0)) return item
    return peak
  }, null)
)

const peakViolationsValue = computed(() => peakViolationsPoint.value?.total ?? null)
const peakViolationsDate = computed(() => formatShortDate(peakViolationsPoint.value?.date))

const baseTooltipFormatter = value => formatNumber(value)

const donutChartHeight = 380
const donutChartStateClass = 'flex h-[380px] w-full items-center justify-center text-[10px]'

const areaChartOptions = computed(() => {
  const dataPoints = violations.value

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
    const resolveTimestamp = point =>
      point.date instanceof Date && !Number.isNaN(point.date.getTime())
        ? point.date.getTime()
        : parseLocalDate(point.iso)?.getTime()

    const minTs = resolveTimestamp(firstPoint)
    const maxTs = resolveTimestamp(lastPoint)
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
      height: 200,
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
      colors: ['#3b82f6', '#3ce8ce', '#F9D200', '#fb923c'],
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
            { offset: 0, color: '#3ce8ce', opacity: 0.5 },
            { offset: 100, color: '#3ce8ce', opacity: 0.02 }
          ],
          [
            { offset: 0, color: '#F9D200', opacity: 0.5 },
            { offset: 100, color: '#F9D200', opacity: 0.02 }
          ],
          [
            { offset: 0, color: '#fb923c', opacity: 0.5 },
            { offset: 100, color: '#fb923c', opacity: 0.02 }
          ]
        ]
      }
    },
    colors: ['#3b82f6', '#3ce8ce', '#F9D200', '#fb923c'],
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
          const parsed = Date.parse(val)
          if (!Number.isNaN(parsed)) {
            return formatFullDate(new Date(parsed))
          }
          return val ?? '—'
        }
      },
      y: {
        formatter: value => `${baseTooltipFormatter(value)} pelanggaran`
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
      strokeColors: ['#3b82f6', '#3ce8ce', '#F9D200', '#fb923c'],
      strokeOpacity: 0.9,
      fillOpacity: 1,
      hover: {
        size: 8,
        sizeOffset: 4
      },
      discrete: [],
      shape: 'circle'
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
          value: 0.15
        }
      },
      active: {
        allowMultipleDataPointsSelection: true,
        filter: {
          type: 'darken',
          value: 0.2
        }
      }
    }
  }
})

const violationTypeChartOptions = computed(() => ({
  chart: {
    type: 'bar',
    background: 'transparent',
    toolbar: { show: false },
    zoom: { enabled: false },
    foreColor: '#cbd5f5'
  },
  plotOptions: {
    bar: {
      columnWidth: '55%',
      borderRadius: 8,
      borderRadiusApplication: 'end',
      horizontal: true,
      barHeight: '55%'
    }
  },
  colors: ['#60a5fa'],
  dataLabels: {
    enabled: false
  },
  stroke: {
    show: false
  },
  grid: {
    show: true,
    borderColor: 'rgba(148, 163, 184, 0.1)',
    strokeDashArray: 4,
    padding: { left: 6, right: 10, top: 2, bottom: 4 }
  },
  xaxis: {
    labels: {
      style: {
        colors: '#94a3b8',
        fontSize: '10px',
        fontWeight: 500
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
      color: 'rgba(148, 163, 184, 0.22)'
    },
    axisTicks: {
      show: true,
      color: 'rgba(148, 163, 184, 0.12)'
    }
  },
  yaxis: {
    categories: violationTypeCategories.value,
    labels: {
      style: {
        colors: '#94a3b8',
        fontSize: '10px',
        fontWeight: 500
      },
      minWidth: 0,
      maxWidth: 220
    },
    tickAmount: Math.min(violationTypeCategories.value.length, 6)
  },
  tooltip: {
    theme: 'dark',
    y: {
      formatter: value => baseTooltipFormatter(value)
    }
  }
}))

const violationTypeDonutOptions = computed(() => ({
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
  labels: topViolationTypes.value.map(item => item.type),
  colors: ['#3b82f6', '#06b6d4', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981'],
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
            label: 'Total Pelanggaran',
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
      formatter: (value) => `${formatNumber(value)} pelanggaran`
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

const violationTypeDonutSeries = computed(() => topViolationTypes.value.map(item => item.value ?? 0))

const hasViolationTypeDonut = computed(() => topViolationTypes.value.length > 0)

const buildViolationsParams = () => {
  const filter = dateFilterState.value || {}
  const province = provinceFilterState.value || {}
  const location = locationFilterState.value || {}
  const type = resolveViolationFilterType(selectedViolationType.value)
  const params = { limit: 5 }

  if (type) {
    params.type = type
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

  if (location.value) {
    const isWim = String(location.type || '').toLowerCase().includes('wim')
    params[isWim ? 'wim' : 'uppkb'] = location.value
  }

  // Add violation type filter (jenis pelanggaran)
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

  return params
}

let activeRequestId = 0
let fetchDebounceTimer = null
const fetchViolationsTrend = async () => {
  if (fetchDebounceTimer) {
    clearTimeout(fetchDebounceTimer)
  }

  // Cancel previous request
  if (violationsAbortController) {
    violationsAbortController.abort()
  }
  violationsAbortController = new AbortController()

  return new Promise((resolve) => {
    fetchDebounceTimer = setTimeout(async () => {
      const params = buildViolationsParams()
      const requestId = ++activeRequestId
      violationsLoading.value = true
      violationsError.value = null
      try {
        const response = await httpClient.get('/header/violations-agg-by-type', { params })
        if (requestId !== activeRequestId) {
          resolve()
          return
        }
        const data = response?.data?.data || response?.data || []
        violationsRaw.value = Array.isArray(data) ? data : []
        violationsError.value = null
      } catch (error) {
        if (requestId !== activeRequestId) {
          resolve()
          return
        }
        if (error.name !== 'AbortError') {
          violationsError.value = error
          console.error('Gagal mengambil data trend pelanggaran', error)
        }
      } finally {
        if (requestId === activeRequestId) {
          violationsLoading.value = false
        }
        resolve()
      }
    }, 500)
  })
}

const currentFilterKey = computed(() => {
  const filter = dateFilterState.value || {}
  const start = filter.start ?? ''
  const end = filter.end ?? ''
  return `${start}::${end}`
})

const tryFetchViolationsTrend = () => {
  if (props.menu !== 'beranda') return
  fetchViolationsTrend()
}

onMounted(() => {
  tryFetchViolationsTrend()
})

onBeforeUnmount(() => {
  if (fetchDebounceTimer) {
    clearTimeout(fetchDebounceTimer)
    fetchDebounceTimer = null
  }
  // Cancel all pending requests
  if (violationsAbortController) violationsAbortController.abort()
})

watch(
  () => props.menu,
  value => {
    if (value === 'beranda') {
      tryFetchViolationsTrend()
    }
  }
)

watch(
  () => currentFilterKey.value,
  () => {
    tryFetchViolationsTrend()
  }
)

watch(
  () => provinceFilterState.value,
  () => {
    tryFetchViolationsTrend()
  },
  { deep: true }
)

watch(
  () => locationFilterState.value,
  () => {
    tryFetchViolationsTrend()
  },
  { deep: true }
)

watch(
  () => selectedViolationType.value,
  () => {
    tryFetchViolationsTrend()
  }
)

watch(
  () => violationTypeFilterState.value,
  () => {
    tryFetchViolationsTrend()
  },
  { deep: true }
)

watch(
  () => dataSourceFilterState.value,
  () => {
    tryFetchViolationsTrend()
  },
  { deep: true }
)
</script>

<template>
  <aside class="sidebar-card">
    <!-- Aggregated Data Charts - Only on Beranda -->
    <AggregatedDataCharts v-if="menu === 'beranda'" />

    <!-- Komposisi Jenis Pelanggaran Chart - Only on beranda -->
    <div v-if="menu === 'beranda'" class="chart-card violation-chart-card">
      <div class="title-wrapper">
        <div class="title-content">
          <div class="title-icon">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z" />
            </svg>
          </div>
          <h3 class="chart-title">Jenis Pelanggaran</h3>
        </div>
        <div class="filters-group">
          <select v-model="selectedViolationType" class="type-select">
            <option v-for="dataset in violationTypeDatasets" :key="dataset.value" :value="dataset.value">
              {{ dataset.label }}
            </option>
          </select>
        </div>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
        <ClientOnly>
          <template #fallback>
            <div :class="[donutChartStateClass, 'text-slate-300']">Menyiapkan chart...</div>
          </template>

          <div
            v-if="violationsLoading"
            :class="[donutChartStateClass, 'text-slate-300']"
          >
            Memuat data...
          </div>
          <div
            v-else-if="violationsError"
            :class="[donutChartStateClass, 'flex-col gap-2 text-rose-100']"
          >
            <p>Gagal memuat data.</p>
            <button
              type="button"
              class="retry-button"
              @click="fetchViolationsTrend"
            >
              Coba lagi
            </button>
          </div>
          <div
            v-else-if="!hasViolationTypeDonut"
            :class="[donutChartStateClass, 'text-slate-300']"
          >
            Tidak ada data untuk rentang ini.
          </div>
          <apexchart
            v-else
            type="donut"
            width="100%"
            :height="340"
            :options="violationTypeDonutOptions"
            :series="violationTypeDonutSeries"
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
  scrollbar-width: none; /* Firefox */
  -ms-overflow-style: none; /* IE and Edge */
}

.sidebar-card::-webkit-scrollbar {
  display: none; /* Chrome, Safari, Opera */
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

.violation-chart-card :deep(.apexcharts-legend) {
  flex-direction: column !important;
  align-items: center !important;
  justify-content: center !important;
  text-align: left !important;
  width: auto;
  margin: 0 auto;
  gap: 0.35rem;
}

.violation-chart-card :deep(.apexcharts-legend-series) {
  justify-content: flex-start !important;
  width: 100%;
  max-width: 280px;
  display: flex !important;
  align-items: center;
  gap: 0.35rem;
  margin: 0 !important;
}

.violation-chart-card :deep(.apexcharts-legend-text) {
  text-align: left !important;
  white-space: normal !important;
  line-height: 1.2 !important;
  flex: 1;
  word-break: break-word;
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

.filters-group {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.type-select {
  background: rgba(15, 23, 42, 0.8);
  border: 1.5px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 0.45rem 0.75rem;
  color: #e2e8f0;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  width: 100%;
}

.type-select:hover {
  border-color: rgba(56, 189, 248, 0.5);
  background: rgba(15, 23, 42, 0.95);
}

.type-select:focus {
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
</style>
