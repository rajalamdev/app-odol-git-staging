<script setup>
import { ref, shallowRef, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { getMainHeaderStats, getWeighingsTrend, getViolationsTrendByType } from '~/services/odolService'

const props = defineProps({
  menu: {
    type: String,
    default: 'beranda'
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

const statsData = ref(null)
const loading = ref(false)
const error = ref(null)

const weighingsRaw = shallowRef([])
const weighingsLoading = ref(false)
const weighingsError = ref(null)

const violationsRaw = shallowRef([])
const violationsLoading = ref(false)
const violationsError = ref(null)

// Request cancellation
let weighingsAbortController = null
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

const parseISODate = value => {
  return parseLocalDate(value)
}

const formatNumericDate = date => {
  if (!date) return '—'
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${day}-${month}-${year}`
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

const normaliseWeighingsTrendData = raw => {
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
        total: 0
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

    return map
  }, new Map())

  return Array.from(groupedByDate.values()).sort((a, b) => a.date - b.date)
}

const granularityOptions = [
  { value: 'daily', label: 'Harian' },
  { value: 'weekly', label: 'Mingguan' },
  { value: 'monthly', label: 'Bulanan' }
]

const granularityPreferenceViolations = ref('weekly')
const granularityPreferenceWeighings = ref('weekly')

const trendGranularityViolations = computed(() => granularityPreferenceViolations.value || 'daily')
const trendGranularityWeighings = computed(() => granularityPreferenceWeighings.value || 'daily')

const startOfWeek = date => {
  const weekStart = new Date(date)
  const day = weekStart.getDay()
  const diff = (day + 6) % 7 // make Monday the first day
  weekStart.setDate(weekStart.getDate() - diff)
  weekStart.setHours(0, 0, 0, 0)
  return weekStart
}

const aggregateTrendData = (data, granularity, valueKeys, includeBreakdown = false) => {
  if (!Array.isArray(data) || !data.length || granularity === 'daily') return data

  const groups = new Map()

  data.forEach(item => {
    const sourceDate =
      item?.date instanceof Date && !Number.isNaN(item.date.getTime())
        ? item.date
        : parseLocalDate(item?.iso)
    if (!sourceDate) return

    let groupDate = new Date(sourceDate)
    let label = formatNumericDate(groupDate)
    if (granularity === 'monthly') {
      groupDate = new Date(sourceDate.getFullYear(), sourceDate.getMonth(), 1)
      label = groupDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
    } else if (granularity === 'weekly') {
      groupDate = startOfWeek(sourceDate)
      const weekEnd = new Date(groupDate)
      weekEnd.setDate(weekEnd.getDate() + 6)
      label = `${formatNumericDate(groupDate)} — ${formatNumericDate(weekEnd)}`
    }

    const key = `${granularity}-${groupDate.getTime()}`
    if (!groups.has(key)) {
      const base = {
        date: groupDate,
        label,
        iso: formatLocalISODate(groupDate)
      }
      valueKeys.forEach(valueKey => {
        base[valueKey] = 0
      })
      if (includeBreakdown) {
        base.breakdown = {}
      }
      groups.set(key, base)
    }

    const target = groups.get(key)
    valueKeys.forEach(valueKey => {
      target[valueKey] += parseNumber(item?.[valueKey]) ?? 0
    })

    if (includeBreakdown && item?.breakdown) {
      Object.entries(item.breakdown).forEach(([bk, value]) => {
        target.breakdown[bk] = (target.breakdown[bk] ?? 0) + (parseNumber(value) ?? 0)
      })
    }
  })

  return Array.from(groups.values()).sort((a, b) => a.date - b.date)
}

const buildValueDefaults = valueKeys =>
  valueKeys.reduce((acc, key) => {
    acc[key] = 0
    return acc
  }, {})

const ensureMonthlyContinuity = (data, valueKeys, filter = {}) => {
  if (!Array.isArray(data) || !data.length) return data

  const startDate = parseISODate(filter?.start) ?? data[0]?.date ?? null
  const endDate = parseISODate(filter?.end) ?? data[data.length - 1]?.date ?? null
  if (!startDate || !endDate) return data

  const entriesByKey = data.reduce((map, item) => {
    if (item?.date instanceof Date && !Number.isNaN(item.date.getTime())) {
      const monthKey = `${item.date.getFullYear()}-${item.date.getMonth()}`
      map.set(monthKey, item)
    }
    return map
  }, new Map())

  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1)
  const limit = new Date(endDate.getFullYear(), endDate.getMonth(), 1)
  const result = []

  while (cursor <= limit) {
    const monthKey = `${cursor.getFullYear()}-${cursor.getMonth()}`
    if (entriesByKey.has(monthKey)) {
      result.push(entriesByKey.get(monthKey))
    } else {
      const label = cursor.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
      result.push({
        date: new Date(cursor),
        label,
        iso: formatLocalISODate(cursor),
        ...buildValueDefaults(valueKeys),
        breakdown: {}
      })
    }
    cursor.setMonth(cursor.getMonth() + 1)
  }

  return result
}

const violationValueKeys = ['uppkb', 'wimUppkb', 'wimPu', 'wimPuBujt', 'total']
const weighingValueKeys = ['uppkb', 'wimUppkb', 'wimPu', 'wimPuBujt', 'total']

const applyCumulativeTotals = (data, valueKeys) => {
  if (!Array.isArray(data) || !data.length) return data
  const running = valueKeys.reduce((acc, key) => {
    acc[key] = 0
    return acc
  }, {})
  return data.map(item => {
    const clone = { ...item }
    valueKeys.forEach(key => {
      const val = parseNumber(item?.[key]) ?? 0
      running[key] += val
      clone[key] = running[key]
    })
    return clone
  })
}

const violations = computed(() => {
  const normalized = normaliseTrendData(violationsRaw.value)
  if (!normalized.length) return normalized

  const granularity = trendGranularityViolations.value
  const aggregated = aggregateTrendData(normalized, granularity, violationValueKeys, true)
  if (!aggregated.length) return normalized

  if (granularity === 'monthly') {
    const filled = ensureMonthlyContinuity(aggregated, violationValueKeys, dateFilterState.value || {})
    return applyCumulativeTotals(filled, violationValueKeys)
  }

  return aggregated
})

const weighings = computed(() => {
  const normalized = normaliseWeighingsTrendData(weighingsRaw.value)
  if (!normalized.length) return normalized

  const granularity = trendGranularityWeighings.value
  const aggregated = aggregateTrendData(normalized, granularity, weighingValueKeys)
  if (!aggregated.length) return normalized

  if (granularity === 'monthly') {
    const filled = ensureMonthlyContinuity(aggregated, weighingValueKeys, dateFilterState.value || {})
    return applyCumulativeTotals(filled, weighingValueKeys)
  }

  return aggregated
})

const createSeriesBuilder = source => key =>
  (source.value || [])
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

const buildViolationsSeriesData = createSeriesBuilder(violations)
const buildWeighingsSeriesData = createSeriesBuilder(weighings)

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

const weighingsSeries = computed(() => [
  {
    name: 'JTO UPPKB',
    data: buildWeighingsSeriesData('uppkb')
  },
  {
    name: 'WIM UPPKB',
    data: buildWeighingsSeriesData('wimUppkb')
  },
  {
    name: 'WIM PU',
    data: buildWeighingsSeriesData('wimPu')
  },
  {
    name: 'WIM BUJT',
    data: buildWeighingsSeriesData('wimPuBujt')
  }
])

const hasViolationsSeries = computed(() => violations.value.length > 0)
const hasWeighingsSeries = computed(() => weighings.value.length > 0)

const chartHeight = 230
const chartStateClass = 'flex h-[230px] w-full items-center justify-center text-[10px]'

const baseTooltipFormatter = value => formatNumber(value)

const createAreaChartOptions = (dataSource, tooltipLabel, granularitySource) =>
  computed(() => {
    const dataPoints = dataSource.value || []
    const granularity = granularitySource?.value || 'daily'
    const isMonthly = granularity === 'monthly'
    const hasMultipleYears =
      dataPoints.length > 0 &&
      (() => {
        const firstYear = (dataPoints[0]?.date || parseLocalDate(dataPoints[0]?.iso))?.getFullYear?.()
        const lastYear = (dataPoints[dataPoints.length - 1]?.date ||
          parseLocalDate(dataPoints[dataPoints.length - 1]?.iso))?.getFullYear?.()
        return firstYear !== lastYear
      })()

    const formatShortDay = (date, includeYear = false) =>
      date instanceof Date && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString('id-ID', includeYear
          ? { day: '2-digit', month: 'short', year: '2-digit' }
          : { day: '2-digit', month: 'short' })
        : ''

    const formatShortWeekLabel = (date, includeYear = false) => formatShortDay(date, includeYear)

    const formatWeeklyRange = (startDate, fallback = '', includeYear = false) => {
      if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime())) return fallback
      const start = new Date(startDate)
      const end = new Date(startDate)
      end.setDate(end.getDate() + 6)
      return `${formatShortDay(start, includeYear)} — ${formatShortDay(end, includeYear)}`
    }

    const formatLabelByGranularity = date => {
      if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
      if (granularity === 'monthly') {
        const fmtOptions = hasMultipleYears ? { month: 'short', year: '2-digit' } : { month: 'short' }
        return date.toLocaleDateString('id-ID', fmtOptions)
      }
      if (granularity === 'weekly') {
        const start = startOfWeek(date)
        return formatWeeklyRange(start, '', hasMultipleYears)
      }
      return formatShortDay(date, hasMultipleYears)
    }

    const timestampLabelMap = new Map(
      dataPoints.map(item => {
        const resolvedDate =
          item?.date instanceof Date && !Number.isNaN(item.date.getTime())
            ? item.date
            : parseLocalDate(item?.iso)
        const ts = resolvedDate?.getTime()
        if (typeof ts !== 'number' || Number.isNaN(ts)) return [null, null]
        let label = item?.label || ''
        let full = item?.label || ''
        if (granularity === 'weekly') {
          label = formatShortWeekLabel(resolvedDate, hasMultipleYears) || item?.label || ''
          full = formatWeeklyRange(resolvedDate, item?.label, true)
        } else if (granularity === 'monthly') {
          label = formatLabelByGranularity(resolvedDate) || item?.label || ''
          full = resolvedDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
        } else {
          label = formatShortDay(resolvedDate, hasMultipleYears) || item?.label || ''
          full = formatShortDay(resolvedDate, true) || item?.label || ''
        }
        return [ts, { label, full }]
      })
    )

    const formatXAxisLabel = (value, timestamp) => {
      const target = typeof timestamp === 'number' ? timestamp : Number(value)
      const parsed =
        Number.isFinite(target) && !Number.isNaN(target)
          ? new Date(target)
          : parseLocalDate(value)
      if (!(parsed instanceof Date) || Number.isNaN(parsed.getTime())) return value
      const mapped = timestampLabelMap.get(parsed.getTime())
      if (mapped?.label) return mapped.label
      return formatLabelByGranularity(parsed)
    }

    let lastRenderedDayKey = null
    let lastRenderedTimestamp = null
    const formatUniqueDayLabel = (value, timestamp) => {
      const target =
        typeof timestamp === 'number' && !Number.isNaN(timestamp)
          ? timestamp
          : Number(value)
      const label = formatXAxisLabel(value, timestamp)
      if (!Number.isFinite(target)) return label
      const dayKey = new Date(target)
      if (!(dayKey instanceof Date) || Number.isNaN(dayKey.getTime())) return label
      dayKey.setHours(0, 0, 0, 0)
      const dayKeyTime = dayKey.getTime()

      // If this is a different tick within the same day, hide it
      if (dayKeyTime === lastRenderedDayKey && target !== lastRenderedTimestamp) {
        return ''
      }

      lastRenderedDayKey = dayKeyTime
      lastRenderedTimestamp = target
      return label
    }

    const xaxis = {
      type: 'datetime',
      labels: {
        show: true,
        showDuplicates: false,
        style: {
          colors: '#94a3b8',
          fontSize: granularity === 'weekly' ? '9px' : '10px',
          fontWeight: 600
        },
        rotate: isMonthly ? -35 : granularity === 'weekly' ? -25 : -12,
        rotateAlways: true,
        hideOverlappingLabels: true,
        offsetY: 12,
        formatter: (value, timestamp) => formatUniqueDayLabel(value, timestamp),
        datetimeFormatter: {
          year: 'yyyy',
          month: isMonthly ? 'MMM' : 'MMM yyyy',
          day: 'dd MMM',
          hour: 'HH:mm'
        },
        datetimeUTC: false,
        format: isMonthly ? 'MMM' : 'dd MMM'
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
      },
      tickPlacement: isMonthly ? 'on' : 'between'
    }

    if (dataPoints.length) {
      if (granularity === 'weekly') {
        xaxis.tickAmount = Math.min(dataPoints.length, 8)
      } else if (granularity === 'monthly') {
        xaxis.tickAmount = Math.min(dataPoints.length, 12)
      } else {
        xaxis.tickAmount = Math.min(dataPoints.length, 6)
      }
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

      if (isMonthly) {
        const hasFewMonths = dataPoints.length <= 6
        xaxis.labels.rotate = hasFewMonths ? 0 : -35
        xaxis.labels.style.fontSize = hasFewMonths ? '11px' : '10px'
        xaxis.tickAmount = Math.min(dataPoints.length, 12)
        xaxis.tickPlacement = 'on'
      } else if (granularity === 'weekly') {
        xaxis.tickPlacement = 'on'
      } else {
        xaxis.tickPlacement = 'between'
      }
    }

    const baseGridPadding = { left: 10, right: 10, top: 0, bottom: 8 }
    if (granularity === 'weekly') {
      baseGridPadding.bottom = 34
    } else if (granularity === 'monthly') {
      baseGridPadding.bottom = 24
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
        padding: baseGridPadding,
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
              const mapped = timestampLabelMap.get(date.getTime())
              if (mapped?.full) return mapped.full
              return isMonthly
                ? date.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
                : formatFullDate(date)
            }
          }
      const parsed = Date.parse(val)
      if (!Number.isNaN(parsed)) {
        const parsedDate = new Date(parsed)
        const mapped = timestampLabelMap.get(parsedDate.getTime())
        if (mapped?.full) return mapped.full
        return isMonthly
          ? parsedDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
          : formatFullDate(parsedDate)
      }
      return val ?? '—'
    }
        },
        y: {
          formatter: value => `${baseTooltipFormatter(value)} ${tooltipLabel}`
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

const violationsAreaChartOptions = createAreaChartOptions(
  violations,
  'pelanggaran',
  trendGranularityViolations
)
const weighingsAreaChartOptions = createAreaChartOptions(
  weighings,
  'penimbangan',
  trendGranularityWeighings
)

const buildParams = () => {
  const filter = dateFilterState.value || {}
  const province = provinceFilterState.value || {}
  const location = locationFilterState.value || {}
  const violationType = violationTypeFilterState.value || {}
  const params = {}
  if (filter.start) params.start = filter.start
  if (filter.end) params.end = filter.end
  if (province.value) params.prov = province.value
  if (location.value) {
    const isWim = String(location.type || '').toLowerCase().includes('wim')
    params[isWim ? 'wim' : 'uppkb'] = location.value
  }
  if (violationType.value) params.jenis = violationType.value
  const dataSourceValue = dataSourceFilterState.value?.value
  if (dataSourceValue === 'blue') {
    params.blue_registered = 1
  } else if (dataSourceValue === 'non_blue') {
    params.blue_registered = 0
  }
  return params
}

let activeViolationsRequestId = 0
let fetchViolationsDebounceTimer = null
let activeWeighingsRequestId = 0
let fetchWeighingsDebounceTimer = null

const fetchViolationsTrend = async () => {
  if (fetchViolationsDebounceTimer) {
    clearTimeout(fetchViolationsDebounceTimer)
  }

  // Cancel previous request
  if (violationsAbortController) {
    violationsAbortController.abort()
  }
  violationsAbortController = new AbortController()

  return new Promise((resolve) => {
    fetchViolationsDebounceTimer = setTimeout(async () => {
      const params = buildParams()
      const requestId = ++activeViolationsRequestId
      violationsLoading.value = true
      violationsError.value = null
      try {
        const response = await getViolationsTrendByType(params)
        if (requestId !== activeViolationsRequestId) {
          resolve()
          return
        }
        violationsRaw.value = Array.isArray(response?.data) ? response.data : []
        violationsError.value = null
      } catch (error) {
        if (requestId !== activeViolationsRequestId) {
          resolve()
          return
        }
        if (error.name !== 'AbortError') {
          violationsError.value = error
          console.error('Gagal mengambil data trend pelanggaran', error)
        }
      } finally {
        if (requestId === activeViolationsRequestId) {
          violationsLoading.value = false
        }
        resolve()
      }
    }, 500)
  })
}

const fetchWeighingsTrend = async () => {
  if (fetchWeighingsDebounceTimer) {
    clearTimeout(fetchWeighingsDebounceTimer)
  }

  // Cancel previous request
  if (weighingsAbortController) {
    weighingsAbortController.abort()
  }
  weighingsAbortController = new AbortController()

  return new Promise((resolve) => {
    fetchWeighingsDebounceTimer = setTimeout(async () => {
      const params = buildParams()
      const requestId = ++activeWeighingsRequestId
      weighingsLoading.value = true
      weighingsError.value = null
      try {
        const response = await getWeighingsTrend(params)
        if (requestId !== activeWeighingsRequestId) {
          resolve()
          return
        }
        weighingsRaw.value = Array.isArray(response?.data) ? response.data : []
        weighingsError.value = null
      } catch (error) {
        if (requestId !== activeWeighingsRequestId) {
          resolve()
          return
        }
        if (error.name !== 'AbortError') {
          weighingsError.value = error
          console.error('Gagal mengambil data trend penimbangan', error)
        }
      } finally {
        if (requestId === activeWeighingsRequestId) {
          weighingsLoading.value = false
        }
        resolve()
      }
    }, 300)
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

const tryFetchWeighingsTrend = () => {
  if (props.menu !== 'beranda') return
  fetchWeighingsTrend()
}

const penimbanganCards = computed(() => {
  const data = statsData.value || {}
  
  const defaultGradient = 'bg-gradient-to-br from-[#0a1929]/95 via-[#0d1f35]/95 to-[#112640]/95'
  const defaultBorder = 'border border-cyan-400/40 shadow-[0_0px_0px_rgba(59,130,246,0.25)]'
  const defaultGlowEffect = 'bg-gradient-to-r from-blue-400/10 via-transparent to-blue-400/10'
  
  return [
    {
      id: 'uppkb',
      title: 'JTO UPPKB',
      active: parseNumber(data?.uppkb?.active),
      total: parseNumber(data?.uppkb?.total),
      gradient: defaultGradient,
      border: defaultBorder,
      glowEffect: defaultGlowEffect
    },
    {
      id: 'wim-uppkb',
      title: 'WIM UPPKB',
      active: parseNumber(data?.wim_uppkb?.active),
      total: parseNumber(data?.wim_uppkb?.total),
      gradient: defaultGradient,
      border: defaultBorder,
      glowEffect: defaultGlowEffect
    },
    {
      id: 'wim-pu',
      title: 'WIM PU',
      active: parseNumber(data?.wim_pu?.active),
      total: parseNumber(data?.wim_pu?.total),
      gradient: defaultGradient,
      border: defaultBorder,
      glowEffect: defaultGlowEffect
    },
    {
      id: 'wim-pu-bujt',
      title: 'WIM BUJT',
      active: parseNumber(data?.wim_pu_bujt?.active),
      total: parseNumber(data?.wim_pu_bujt?.total),
      gradient: defaultGradient,
      border: defaultBorder,
      glowEffect: defaultGlowEffect
    }
  ]
})

const fetchData = async () => {
  if (loading.value || props.menu !== 'beranda') return
  
  loading.value = true
  error.value = null
  
  try {
    const params = buildParams()
    const response = await getMainHeaderStats(params)
    statsData.value = response?.data ?? null
  } catch (err) {
    error.value = err
    console.error('Failed to fetch infrastructure data', err)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (props.menu === 'beranda') {
    fetchData()
    tryFetchViolationsTrend()
    tryFetchWeighingsTrend()
  }
})

onBeforeUnmount(() => {
  if (fetchViolationsDebounceTimer) {
    clearTimeout(fetchViolationsDebounceTimer)
    fetchViolationsDebounceTimer = null
  }
  if (fetchWeighingsDebounceTimer) {
    clearTimeout(fetchWeighingsDebounceTimer)
    fetchWeighingsDebounceTimer = null
  }
  // Cancel all pending requests
  if (violationsAbortController) violationsAbortController.abort()
  if (weighingsAbortController) weighingsAbortController.abort()
})

watch(
  () => props.menu,
  (newMenu) => {
    if (newMenu === 'beranda' && !statsData.value) {
      fetchData()
    }
    if (newMenu === 'beranda') {
      tryFetchViolationsTrend()
      tryFetchWeighingsTrend()
    }
  }
)

watch(
  () => dateFilterState.value,
  () => {
    if (props.menu === 'beranda') {
      fetchData()
    }
  },
  { deep: true }
)

watch(
  () => provinceFilterState.value,
  () => {
    if (props.menu === 'beranda') {
      fetchData()
      tryFetchViolationsTrend()
      tryFetchWeighingsTrend()
    }
  },
  { deep: true }
)

watch(
  () => locationFilterState.value,
  () => {
    if (props.menu === 'beranda') {
      fetchData()
      tryFetchViolationsTrend()
      tryFetchWeighingsTrend()
    }
  },
  { deep: true }
)

watch(
  () => currentFilterKey.value,
  () => {
    if (props.menu === 'beranda') {
      tryFetchViolationsTrend()
      tryFetchWeighingsTrend()
    }
  }
)

watch(
  () => violationTypeFilterState.value,
  () => {
    if (props.menu === 'beranda') {
      fetchData()
      tryFetchViolationsTrend()
      tryFetchWeighingsTrend()
    }
  },
  { deep: true }
)

watch(
  () => dataSourceFilterState.value,
  () => {
    if (props.menu === 'beranda') {
      fetchData()
      tryFetchViolationsTrend()
      tryFetchWeighingsTrend()
    }
  },
  { deep: true }
)
</script>

<template>
  <aside class="sidebar-card">
    <!-- Cards Section - Only on beranda -->
    <div v-if="menu === 'beranda'" class="cards-container">
      <div
        v-if="loading"
        class="loading-state"
      >
        <div class="spinner"></div>
      </div>
      
      <div
        v-else-if="error"
        class="error-state"
      >
        <p>Gagal memuat data.</p>
        <button
          type="button"
          class="retry-button"
          @click="fetchData"
        >
          Coba lagi
        </button>
      </div>

      <div
        v-else
        class="cards-grid"
      >
        <article
          v-for="card in penimbanganCards"
          :key="card.id"
          class="penimbangan-card group"
          :class="[card.gradient, card.border]"
        >
          <!-- Content -->
          <div class="card-content">
            <p class="card-title">{{ card.title }}</p>
            <div class="card-value-wrapper">
              <p class="card-value">
                {{ card.active !== null ? formatNumber(card.active) : '—' }}<span class="card-separator">/</span>{{ card.total !== null ? formatNumber(card.total) : '—' }}
              </p>
            </div>
          </div>

          <!-- Glow Effect -->
          <div class="card-glow" :class="card.glowEffect"></div>
        </article>
      </div>
    </div>

    <!-- Trend Pelanggaran Chart - Only on beranda -->
    <div v-if="menu === 'beranda'" class="chart-card">
      <div class="title-wrapper">
        <div class="title-left">
          <div class="title-icon">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
            </svg>
          </div>
          <h3 class="chart-title">Jumlah Pelanggaran</h3>
        </div>
        <div class="title-actions">
          <select
            id="granularity-violations"
            v-model="granularityPreferenceViolations"
            class="granularity-select"
          >
            <option v-for="option in granularityOptions" :key="option.value" :value="option.value">
              {{ option.label }}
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
          <div :class="[chartStateClass, 'text-slate-300']">Menyiapkan chart...</div>
        </template>

        <div
          v-if="violationsLoading"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Memuat data...
        </div>
        <div
          v-else-if="violationsError"
          :class="[chartStateClass, 'flex-col gap-2 text-rose-100']"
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
          v-else-if="!hasViolationsSeries"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Tidak ada data untuk rentang ini.
        </div>
        <apexchart
          v-else
          type="area"
          width="100%"
          :height="chartHeight"
          :options="violationsAreaChartOptions"
          :series="violationsSeries"
          class="w-full"
        />
      </ClientOnly>
    </div>

    <!-- Trend Penimbangan Chart - Only on beranda -->
    <div v-if="menu === 'beranda'" class="chart-card">
      <div class="title-wrapper">
        <div class="title-left">
          <div class="title-icon">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v17.25m0 0c-1.472 0-2.882.265-4.185.75M12 20.25c1.472 0 2.882.265 4.185.75M18.75 4.97A48.416 48.416 0 0012 4.5c-2.291 0-4.545.16-6.75.47m13.5 0c1.01.143 2.01.317 3 .52m-3-.52l2.62 10.726c.122.499-.106 1.028-.589 1.202a5.988 5.988 0 01-2.031.352 5.988 5.988 0 01-2.031-.352c-.483-.174-.711-.703-.59-1.202L18.75 4.971zm-16.5.52c.99-.203 1.99-.377 3-.52m0 0l2.62 10.726c.122.499-.106 1.028-.589 1.202a5.989 5.989 0 01-2.031.352 5.989 5.989 0 01-2.031-.352c-.483-.174-.711-.703-.59-1.202L5.25 4.971z" />
            </svg>
          </div>
          <h3 class="chart-title">Jumlah Penimbangan</h3>
        </div>
        <div class="title-actions">
          <select
            id="granularity-weighings"
            v-model="granularityPreferenceWeighings"
            class="granularity-select"
          >
            <option v-for="option in granularityOptions" :key="option.value" :value="option.value">
              {{ option.label }}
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
          <div :class="[chartStateClass, 'text-slate-300']">Menyiapkan chart...</div>
        </template>

        <div
          v-if="weighingsLoading"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Memuat data...
        </div>
        <div
          v-else-if="weighingsError"
          :class="[chartStateClass, 'flex-col gap-2 text-rose-100']"
        >
          <p>Gagal memuat data.</p>
          <button
            type="button"
            class="retry-button"
            @click="fetchWeighingsTrend"
          >
            Coba lagi
          </button>
        </div>
        <div
          v-else-if="!hasWeighingsSeries"
          :class="[chartStateClass, 'text-slate-300']"
        >
          Tidak ada data untuk rentang ini.
        </div>
        <apexchart
          v-else
          type="area"
          width="100%"
          :height="chartHeight"
          :options="weighingsAreaChartOptions"
          :series="weighingsSeries"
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

.cards-container {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  margin-bottom: 0.75rem;
}

.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 2rem 1rem;
  color: rgba(148, 163, 184, 0.8);
  font-size: 0.75rem;
}

.spinner {
  width: 28px;
  height: 28px;
  border: 2.5px solid rgba(56, 189, 248, 0.15);
  border-top-color: #38bdf8;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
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

.cards-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.75rem;
}

.penimbangan-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 0.75rem;
  border-radius: 12px;
  overflow: hidden;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  cursor: pointer;
  min-height: 75px;
  backdrop-filter: blur(8px);
}

.penimbangan-card::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 12px;
  padding: 1px;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.3), rgba(14, 165, 233, 0.1));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.penimbangan-card:hover {
  transform: translateY(-3px) scale(1.02);
  box-shadow: 
    0 12px 28px rgba(0, 0, 0, 0.4),
    0 4px 12px rgba(56, 189, 248, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.penimbangan-card:active {
  transform: translateY(-1px) scale(1.01);
}

.card-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.7rem;
  text-align: center;
  width: 100%;
  z-index: 1;
}

.card-title {
  font-size: 0.65rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: rgba(203, 213, 225, 0.85);
  line-height: 1.2;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  background: linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.card-value-wrapper {
  display: flex;
  align-items: baseline;
  gap: 0;
  justify-content: center;
}

.card-value {
  font-size: 1rem;
  font-weight: 700;
  color: #e0f2fe;
  text-shadow: 0 1px 3px rgba(15, 23, 42, 0.6);
  line-height: 1.1;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}

.card-separator {
  margin: 0 0.25rem;
  color: rgba(148, 163, 184, 0.7);
  font-weight: 600;
  font-size: 0.9rem;
}

.card-glow {
  position: absolute;
  inset: -2px;
  border-radius: 12px;
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
  background: radial-gradient(
    circle at center,
    rgba(56, 189, 248, 0.15) 0%,
    transparent 70%
  );
}

.penimbangan-card:hover .card-glow {
  opacity: 1;
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% {
    opacity: 0.5;
  }
  50% {
    opacity: 1;
  }
}

/* Shimmer effect on hover */
.penimbangan-card::after {
  content: '';
  position: absolute;
  top: -50%;
  left: -50%;
  width: 200%;
  height: 200%;
  background: linear-gradient(
    45deg,
    transparent 30%,
    rgba(255, 255, 255, 0.05) 50%,
    transparent 70%
  );
  transform: rotate(45deg);
  transition: all 0.5s ease;
  opacity: 0;
}

.penimbangan-card:hover::after {
  opacity: 1;
  animation: shimmer 1.5s ease-in-out infinite;
}

@keyframes shimmer {
  0% {
    transform: translateX(-100%) translateY(-100%) rotate(45deg);
  }
  100% {
    transform: translateX(100%) translateY(100%) rotate(45deg);
  }
}

.chart-card {
  background: transparent;
  border: none;
  border-radius: 0;
  padding: 0;
  flex-shrink: 0;
  margin-top: 0.5rem;
}

.title-wrapper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.625rem;
  margin-bottom: 0.25rem;
  padding: 0.25rem 0;
}

.title-left {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  flex: 1;
  min-width: 0;
}

.title-actions {
  flex-shrink: 0;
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

.chart-controls {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 0.9rem;
}

.granularity-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.32rem;
  width: 100%;
  max-width: 360px;
}

.granularity-select {
  background: rgba(15, 23, 42, 0.82);
  border: 1.4px solid rgba(56, 189, 248, 0.35);
  border-radius: 8px;
  padding: 0.24rem 0.4rem;
  color: #e0f2fe;
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.008em;
  outline: none;
  box-shadow: 0 1px 8px rgba(56, 189, 248, 0.12);
  min-width: 96px;
  width: fit-content;
}

.granularity-select:focus {
  border-color: rgba(14, 165, 233, 0.7);
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.25);
}

.granularity-select option {
  background: #0f172a;
  color: #e2e8f0;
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
