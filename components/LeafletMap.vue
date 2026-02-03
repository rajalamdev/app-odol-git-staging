<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Supercluster from 'supercluster'
import { getActiveUppkbLocations, getActiveWimPuServiceDetails, getWimUppkbLocations } from '~/services/odolService'
import { httpClient } from '~/services/httpClient'
import provincePolygons from '~/assets/data/indonesia-province-simple.json'

const props = defineProps({
  menu: {
    type: String,
    default: 'beranda'
  },
  fullscreen: {
    type: Boolean,
    default: false
  },
  center: {
    type: Array,
    default: () => [-2.8, 118]
  },
  zoom: {
    type: Number,
    default: 5
  },
  minZoom: {
    type: Number,
    default: 4
  },
  maxZoom: {
    type: Number,
    default: 18
  }
})

// Loading state
const isLoading = ref(true)
const loadingProgress = ref(0)

// Control panel state
const showControls = ref(false)
const layerControlsEnabled = false
const showLegend = ref(true)
const showViewModeFilters = ref(false)

// Detail sidebar state
const showDetailSidebar = ref(false)
const selectedMarkerData = ref(null)
const selectedMarkerType = ref(null) // 'uppkb', 'wimPu', 'wimUppkb'

const mapRoot = ref(null)
let mapInstance = null
let Leaflet = null
let uppkbLayer = null
let uppkbIconCache = {}
let wimPuLayer = null
let wimPuIconCache = {}
let wimUppkbLayer = null
let wimUppkbIconCache = {}
let uppkbClusterLayer = null
let uppkbClusterIndex = null
let wimPuClusterLayer = null
let wimPuClusterIndex = null
let heatmapLayer = null
let provinceChoroplethLayer = null
const provincePolygonFeatures = Array.isArray(provincePolygons?.features) ? provincePolygons.features : []
const provinceFeatureCache = new Map()
const provinceBoundsCache = new Map()

// Map view mode state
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

const isBlueMenu = computed(() => props.menu === 'blue' || props.menu === 'blu-e')
const isOdolMenu = computed(() => props.menu === 'odol')

const defaultMapViewOptions = [
  // { value: 'markers', label: 'Markers' },
  // { value: 'heatmap', label: 'Heatmap' }
]
const mapViewOptions = computed(() => {
  if (isBlueMenu.value) {
    return [{ value: 'heatmap', label: 'Heatmap' }]
  }
  if (isOdolMenu.value) {
    return [{ value: 'markers', label: 'Markers' }]
  }
  return defaultMapViewOptions
})

const mapViewMode = ref(isBlueMenu.value ? 'heatmap' : 'markers') // 'markers', 'heatmap', or 'both'

watch(isBlueMenu, isBlue => {
  mapViewMode.value = isBlue ? 'heatmap' : 'markers'
  if (!isBlue) {
    resetBlueChoroplethState()
  }
})

watch(isOdolMenu, isOdol => {
  if (isOdol && mapViewMode.value !== 'markers') {
    mapViewMode.value = 'markers'
  }
})

// Heatmap state
const heatmapData = ref([])
const heatmapLoading = ref(false)
const provinceCentroids = ref({})
const provinceNameToCode = ref({})
const blueProvinceStats = ref(null)
const blueLegendBuckets = ref([])
const selectedHeatmapType = ref('all')

const heatmapTypeOptions = [
  { value: 'all', label: 'Semua' },
  { value: 'uppkb', label: 'JTO UPPKB' },
  { value: 'uppkb-wim', label: 'WIM UPPKB' },
  { value: 'wim-pu', label: 'WIM PU & BUJT' }
]

const blueHeatmapStatus = ref('aktif')
const blueHeatmapStatusOptions = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'tidak_aktif', label: 'Kadaluarsa' },
  { value: 'all', label: 'Semua Status' }
]
const blueLegendFilterOptions = computed(() =>
  blueHeatmapStatusOptions.filter(option => option.value !== 'all')
)
const BLUE_HEATMAP_DEFAULT_LIMIT = 200
const blueHeatmapStatusLabel = computed(
  () => blueHeatmapStatusOptions.find(option => option.value === blueHeatmapStatus.value)?.label ?? 'Semua Status'
)

const BLUE_CHOROPLETH_COLORS = ['#102A70', '#1D4BB8', '#3D7FE0', '#6EB0FF', '#CFE5FF']
const BLUE_CHOROPLETH_COLORS_EXPIRED = ['#990000', '#D7301F', '#EF6548', '#FC8D59', '#FDBB84', '#FEF0D9']
const BLUE_CHOROPLETH_BUCKET_COUNT = 5
const BLUE_NO_DATA_COLOR = '#9ca3af'

const generalNumberFormatter = new Intl.NumberFormat('id-ID')
const legendPercentageFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0
})
const formatLegendValue = value => {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '0'
  return generalNumberFormatter.format(Math.round(numeric))
}

const normalizeHeatmapPercentage = value => {
  if (value === null || value === undefined || value === '') return null
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return null
  return Math.min(100, Math.max(0, numeric))
}

const formatBluePercentageValue = value => {
  const normalized = normalizeHeatmapPercentage(value)
  if (normalized === null) return null
  return `${legendPercentageFormatter.format(normalized)}%`
}

const formatBluePercentageRange = (start, end) => {
  const high = formatBluePercentageValue(end) ?? '0%'
  const low = formatBluePercentageValue(start) ?? '0%'
  return start === end ? high : `${low} – ${high}`
}

// Layer visibility state
const layerVisibility = ref({
  uppkb: true,
  wimPu: true
})

const statusFilterOptions = [
  { value: 'all', label: 'Semua' },
  { value: 'operational', label: 'Beroperasi' },
  { value: 'non-operational', label: 'Tidak Beroperasi' }
]

const statusFilter = ref('all')

const matchesProvinceFilter = location => {
  const target = provinceFilterState.value?.value
  if (!target) return true

  const normalizeCode = value => {
    if (value === null || value === undefined || value === '') return null
    const numeric = Number(value)
    if (Number.isFinite(numeric)) {
      return String(Math.trunc(numeric)).padStart(2, '0')
    }
    const trimmed = String(value).trim()
    return trimmed || null
  }

  const normalizeName = value => String(value ?? '').trim().toLowerCase()
  const normalizedTarget = normalizeCode(target)

  const provinceCandidates = [
    location?.province_id,
    location?.provinsi_id,
    location?.id_prov,
    location?.idProv,
    location?.kode_provinsi,
    location?.kode_prov,
    location?.kodeProvinsi,
    location?.kodeProv,
    location?.kd_prov,
    location?.kdProv,
    location?.provinsi_kode,
    location?.provinsiKode,
    location?.provinceId,
    location?.provinsi,
    location?.provinsi_nama,
    location?.province_name,
    location?.nama_provinsi,
    location?.province,
    location?.provinceIdUppercase
  ].filter(Boolean)

  if (!provinceCandidates.length) return false

  return provinceCandidates.some(candidate => {
    // Direct string match
    if (String(candidate) === String(target)) return true

    // Match by normalized province code
    const candidateCode = normalizeCode(candidate)
    if (normalizedTarget && candidateCode && candidateCode === normalizedTarget) return true

    // Match by province name mapped to code
    const nameKey = normalizeName(candidate)
    if (nameKey && normalizedTarget && provinceNameToCode.value?.[nameKey]) {
      return provinceNameToCode.value[nameKey] === normalizedTarget
    }

    return false
  })
}

const matchesLocationFilter = (location, typeKey) => {
  const target = locationFilterState.value?.value
  if (!target) return true

  const filterType = String(locationFilterState.value?.type || '').toLowerCase()
  const isWimFilter = filterType.includes('wim')
  if (filterType) {
    if (isWimFilter && typeKey !== 'wimPu') return false
    if (!isWimFilter && typeKey !== 'uppkb') return false
  }

  const targetStr = String(target)
  const codeCandidates = [
    location?.kode,
    location?.wim_id,
    location?.gen_kode,
    location?.code,
    location?.id,
    location?.kode_lokasi,
    location?.kode_lalin
  ].filter(Boolean)

  return codeCandidates.some(candidate => String(candidate) === targetStr)
}

const heatmapLegendStats = computed(() => {
  if (!isBlueMenu.value || !blueProvinceStats.value) return null
  const { min, max, average } = blueProvinceStats.value
  return {
    min,
    mid: average,
    max
  }
})

const SHOW_UPPKB_LAYER = computed(() => layerVisibility.value.uppkb)
const SHOW_WIM_PU_LAYER = computed(() => layerVisibility.value.wimPu)
const SHOW_WIM_UPPKB_LAYER = computed(() => layerVisibility.value.uppkb)

const formatDateParam = date => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const dateFilterState = useState('map-last-sync-filter', () => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const startOfYear = new Date(today.getFullYear(), 0, 1)
  startOfYear.setHours(0, 0, 0, 0)

  return {
    preset: 'Tahun Ini',
    start: formatDateParam(startOfYear),
    end: formatDateParam(today)
  }
})

const formatFilterRangeLabel = () => {
  const filter = dateFilterState.value || {}
  const start = filter.start ? formatDate(filter.start) : null
  const end = filter.end ? formatDate(filter.end) : null
  if (start && end) {
    if (start === end) return start
    return `${start} → ${end}`
  }
  if (start || end) {
    return start || end
  }
  return 'Semua periode'
}

const buildDateParams = () => {
  const filter = dateFilterState.value || {}
  const params = {}

  if (filter.start) {
    params.last_date_sync__gte = filter.start
  }

  if (filter.end) {
    params.last_date_sync__lte = filter.end
  }

  return params
}

const getClusterMaxZoom = () => Math.max(Math.floor(props.maxZoom ?? 18) - 2, 14)

// Statistics
const markerStats = ref({
  uppkb: 0,
  wimPu: 0
})

const statusStats = ref({
  uppkb: { operational: 0, nonOperational: 0 },
  wimPu: { operational: 0, nonOperational: 0 }
})

const totalStatusCounts = computed(() => {
  return Object.values(statusStats.value).reduce(
    (acc, current) => {
      acc.operational += current.operational ?? 0
      acc.nonOperational += current.nonOperational ?? 0
      return acc
    },
    { operational: 0, nonOperational: 0 }
  )
})

const sanitizeHTML = value =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const parseCoordinate = value => {
  const parsed = typeof value === 'number' ? value : parseFloat(value)
  return Number.isFinite(parsed) ? parsed : null
}

const spreadOverlappingPoints = (features, options = {}) => {
  if (!Array.isArray(features) || !features.length) return

  const precision = options.precision ?? 6
  const radius = options.radius ?? 0.00025 // ~25m offset to fan markers
  const degToRad = Math.PI / 180

  const groups = features.reduce((map, feature) => {
    const coords = feature?.geometry?.coordinates
    if (!Array.isArray(coords) || coords.length < 2) return map
    const [lon, lat] = coords
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return map
    const key = `${lat.toFixed(precision)},${lon.toFixed(precision)}`
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(feature)
    return map
  }, new Map())

  groups.forEach(group => {
    if (!Array.isArray(group) || group.length <= 1) return
    const angleStep = (2 * Math.PI) / group.length
    const baseCoords = group[0]?.geometry?.coordinates
    const baseLat = baseCoords?.[1] ?? 0
    const baseLon = baseCoords?.[0] ?? 0
    const lonScale = Math.max(Math.cos(baseLat * degToRad), 0.01) // avoid division by zero near poles

    group.forEach((feature, index) => {
      const angle = angleStep * index
      const latOffset = Math.sin(angle) * radius
      const lonOffset = (Math.cos(angle) * radius) / lonScale
      feature.geometry.coordinates = [baseLon + lonOffset, baseLat + latOffset]
    })
  })
}

const normalizeProvinceName = value => String(value ?? '').trim().toLowerCase()

const buildProvinceNameKey = value => {
  const normalized = normalizeProvinceName(value)
  return normalized ? `name:${normalized}` : null
}

const buildProvinceIdKey = value => {
  if (value === null || value === undefined || value === '') return null
  const numeric = Number(value)
  if (Number.isFinite(numeric)) {
    return `id:${String(Math.trunc(numeric)).padStart(2, '0')}`
  }
  const trimmed = String(value).trim()
  return trimmed ? `id:${trimmed}` : null
}

const updateProvinceCentroids = (locations = []) => {
  if (!Array.isArray(locations) || !locations.length) return

  const aggregates = {}

  locations.forEach(location => {
    const lat = parseCoordinate(
      location?.lat_pos ??
      location?.lat ??
      location?.latitude ??
      location?.koord_latitude ??
      location?.latPos
    )
    const lon = parseCoordinate(
      location?.lon_pos ??
      location?.lon ??
      location?.longitude ??
      location?.koord_longitude ??
      location?.lonPos
    )

    if (lat === null || lon === null) return

    const nameKey = buildProvinceNameKey(location?.provinsi_nama ?? location?.province ?? location?.province_name ?? location?.nama_provinsi)
    const idKey = buildProvinceIdKey(location?.provinsi_id ?? location?.id_prov ?? location?.province_id ?? location?.provinceId)

    const keys = [nameKey, idKey].filter(Boolean)
    if (!keys.length) return

    keys.forEach(key => {
      if (!aggregates[key]) {
        aggregates[key] = { latSum: 0, lonSum: 0, count: 0 }
      }
      aggregates[key].latSum += lat
      aggregates[key].lonSum += lon
      aggregates[key].count += 1
    })
  })

  if (!Object.keys(aggregates).length) return

  const updated = { ...provinceCentroids.value }
  Object.entries(aggregates).forEach(([key, stats]) => {
    updated[key] = {
      lat: stats.latSum / stats.count,
      lon: stats.lonSum / stats.count
    }
  })

  provinceCentroids.value = updated
}

const resolveProvinceCentroid = (provinceName, provinceId) => {
  const candidates = []
  const idKey = buildProvinceIdKey(provinceId)
  if (idKey) candidates.push(idKey)
  const nameKey = buildProvinceNameKey(provinceName)
  if (nameKey) candidates.push(nameKey)

  for (const key of candidates) {
    if (provinceCentroids.value[key]) {
      return provinceCentroids.value[key]
    }
  }

  return null
}

const findProvinceFeatureByCode = code => {
  const normalized = normalizeProvinceCode(code)
  if (!normalized || !provincePolygonFeatures.length) return null
  if (provinceFeatureCache.has(normalized)) {
    return provinceFeatureCache.get(normalized)
  }

  const feature =
    provincePolygonFeatures.find(feature => {
      const featureCode = normalizeProvinceCode(
        feature?.properties?.kode ??
          feature?.properties?.Kode_Provi ??
          feature?.properties?.code ??
          feature?.properties?.ID ??
          feature?.properties?.Kode_Provinsi
      )
      return featureCode === normalized
    }) ?? null

  provinceFeatureCache.set(normalized, feature)
  return feature
}

const computeFeatureBounds = feature => {
  const geometry = feature?.geometry
  if (!geometry || !Array.isArray(geometry.coordinates)) return null
  let minLat = Infinity
  let minLon = Infinity
  let maxLat = -Infinity
  let maxLon = -Infinity

  const updateBounds = coordinate => {
    if (!Array.isArray(coordinate) || coordinate.length < 2) return
    const [lon, lat] = coordinate
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return
    minLat = Math.min(minLat, lat)
    minLon = Math.min(minLon, lon)
    maxLat = Math.max(maxLat, lat)
    maxLon = Math.max(maxLon, lon)
  }

  const traverseCoordinates = coordinates => {
    if (!Array.isArray(coordinates)) return
    if (typeof coordinates[0] === 'number' && typeof coordinates[1] === 'number') {
      updateBounds(coordinates)
      return
    }
    coordinates.forEach(traverseCoordinates)
  }

  traverseCoordinates(geometry.coordinates)

  if (!Number.isFinite(minLat) || !Number.isFinite(minLon) || !Number.isFinite(maxLat) || !Number.isFinite(maxLon)) {
    return null
  }

  return {
    southWest: { lat: minLat, lon: minLon },
    northEast: { lat: maxLat, lon: maxLon },
    center: { lat: (minLat + maxLat) / 2, lon: (minLon + maxLon) / 2 }
  }
}

const getProvinceBoundsInfo = code => {
  const normalized = normalizeProvinceCode(code)
  if (!normalized) return null
  if (provinceBoundsCache.has(normalized)) {
    return provinceBoundsCache.get(normalized)
  }

  const feature = findProvinceFeatureByCode(normalized)
  if (!feature) {
    provinceBoundsCache.set(normalized, null)
    return null
  }

  const bounds = computeFeatureBounds(feature)
  if (!bounds) {
    provinceBoundsCache.set(normalized, null)
    return null
  }

  const info = {
    code: normalized,
    ...bounds
  }
  provinceBoundsCache.set(normalized, info)
  return info
}

const focusMapOnProvince = provinceCode => {
  if (!mapInstance) return false
  const info = getProvinceBoundsInfo(provinceCode)
  if (!info) return false

  const boundsExpression = [
    [info.southWest.lat, info.southWest.lon],
    [info.northEast.lat, info.northEast.lon]
  ]

  try {
    mapInstance.flyToBounds(boundsExpression, {
      paddingTopLeft: [80, 80],
      paddingBottomRight: [80, 80],
      maxZoom: Math.min(props.maxZoom ?? 18, 9),
      duration: 0.85
    })
  } catch {
    mapInstance.fitBounds(boundsExpression, {
      paddingTopLeft: [80, 80],
      paddingBottomRight: [80, 80],
      maxZoom: Math.min(props.maxZoom ?? 18, 9)
    })
  }

  return true
}

const focusOnSelectedProvinceFilter = () => {
  const provinceValue = provinceFilterState.value?.value
  if (!mapInstance || !provinceValue) return false
  const focused = focusMapOnProvince(provinceValue)
  if (focused) return true
  const centroid = resolveProvinceCentroid(null, provinceValue)
  if (centroid) {
    mapInstance.flyTo([centroid.lat, centroid.lon], Math.max(props.minZoom ?? 4, Math.min(props.maxZoom ?? 18, 8)), {
      duration: 0.85
    })
    return true
  }
  return false
}

const normalizeProvinceCode = value => {
  if (value === null || value === undefined || value === '') return null
  const numeric = Number(value)
  if (Number.isFinite(numeric)) {
    return String(Math.trunc(numeric)).padStart(2, '0')
  }
  const trimmed = String(value).trim()
  return trimmed || null
}

const buildProvinceLookup = () => {
  if (!provincePolygonFeatures.length) return {}
  return provincePolygonFeatures.reduce((acc, feature) => {
    const code =
      normalizeProvinceCode(
        feature?.properties?.kode ??
          feature?.properties?.Kode_Provi ??
          feature?.properties?.code ??
          feature?.properties?.ID ??
          feature?.properties?.Kode_Provinsi
      ) ?? null
    if (!code) return acc
    const names = [
      feature?.properties?.Propinsi,
      feature?.properties?.propinsi,
      feature?.properties?.Province,
      feature?.properties?.province,
      feature?.properties?.state
    ].filter(Boolean)
    names.forEach(name => {
      const key = normalizeProvinceName(name)
      if (key) {
        acc[key] = code
      }
    })
    return acc
  }, {})
}

if (!Object.keys(provinceNameToCode.value).length) {
  provinceNameToCode.value = buildProvinceLookup()
}

const resolveProvinceCodeFromEntry = entry => {
  const codeCandidates = [
    entry?.province_id,
    entry?.provinceId,
    entry?.provinsi_id,
    entry?.kode,
    entry?.kode_provinsi
  ]
  for (const candidate of codeCandidates) {
    const normalized = normalizeProvinceCode(candidate)
    if (normalized) return normalized
  }

  const nameCandidates = [
    entry?.province,
    entry?.province_name,
    entry?.nama_provinsi,
    entry?.area
  ]
  for (const name of nameCandidates) {
    const key = normalizeProvinceName(name)
    if (key && provinceNameToCode.value[key]) {
      return provinceNameToCode.value[key]
    }
  }

  return null
}

const computeBlueProvinceStats = () => {
  const totals = {}
  const percentageSums = {
    aktif: {},
    tidak_aktif: {}
  }
  const percentageWeights = {
    aktif: {},
    tidak_aktif: {}
  }

  const accumulatePercentage = (statusKey, code, percentageValue, weight) => {
    if (percentageValue === null || percentageValue === undefined) return
    const numeric = normalizeHeatmapPercentage(percentageValue)
    if (numeric === null) return
    const normalizedWeight = Number.isFinite(weight) && weight > 0 ? weight : 1
    percentageSums[statusKey][code] = (percentageSums[statusKey][code] ?? 0) + numeric * normalizedWeight
    percentageWeights[statusKey][code] = (percentageWeights[statusKey][code] ?? 0) + normalizedWeight
  }

  heatmapData.value.forEach(item => {
    const code = resolveProvinceCodeFromEntry(item)
    if (!code) return
    const value = Number(item?.total ?? item?.jumlah ?? item?.value ?? 0)
    if (!Number.isFinite(value)) return
    totals[code] = (totals[code] ?? 0) + value

    accumulatePercentage('aktif', code, item?.aktif_percentage ?? item?.percentage_aktif, value)
    accumulatePercentage('tidak_aktif', code, item?.tidak_aktif_percentage ?? item?.percentage_tidak_aktif, value)
  })

  const finalizePercentageMap = statusKey => {
    const sums = percentageSums[statusKey]
    const weights = percentageWeights[statusKey]
    return Object.keys(sums).reduce((acc, code) => {
      const totalWeight = weights[code]
      if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
        return acc
      }
      acc[code] = sums[code] / totalWeight
      return acc
    }, {})
  }

  const percentageMaps = {
    aktif: finalizePercentageMap('aktif'),
    tidak_aktif: finalizePercentageMap('tidak_aktif')
  }

  const values = Object.values(totals)
  if (!values.length) {
    return {
      totals,
      min: 0,
      max: 0,
      average: 0,
      count: 0,
      percentages: percentageMaps
    }
  }

  const min = Math.min(...values)
  const max = Math.max(...values)
  const sum = values.reduce((acc, current) => acc + current, 0)
  const average = Math.round(sum / values.length)

  return {
    totals,
    min,
    max,
    average,
    count: values.length,
    percentages: percentageMaps
  }
}

const clamp01 = value => Math.min(1, Math.max(0, value))

const formatLegendPercentageLabel = (value, max) => {
  const numericValue = Number(value)
  const numericMax = Number(max)
  if (!Number.isFinite(numericValue) || !Number.isFinite(numericMax) || numericMax <= 0) {
    return '0%'
  }
  const percentage = clamp01(numericValue / numericMax) * 100
  return `${legendPercentageFormatter.format(percentage)}%`
}

const buildLegendPercentageRange = (start, end, max) => {
  const highPercent = formatLegendPercentageLabel(end, max)
  const lowPercent = formatLegendPercentageLabel(start, max)
  return start === end ? highPercent : `${lowPercent} – ${highPercent}`
}

const hexToRgb = hex => {
  if (!hex) return { r: 0, g: 0, b: 0 }
  const normalized = hex.replace('#', '')
  const bigint = Number.parseInt(normalized, 16)
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  }
}

const rgbToHex = ({ r, g, b }) =>
  `#${[r, g, b]
    .map(channel => Math.round(channel).toString(16).padStart(2, '0'))
    .join('')}`

const interpolateHexColor = (startColor, endColor, factor) => {
  const start = hexToRgb(startColor)
  const end = hexToRgb(endColor)
  const t = clamp01(factor)
  return rgbToHex({
    r: start.r + (end.r - start.r) * t,
    g: start.g + (end.g - start.g) * t,
    b: start.b + (end.b - start.b) * t
  })
}

const getProvinceDisplayName = feature =>
  String(
    feature?.properties?.Propinsi ??
      feature?.properties?.propinsi ??
      feature?.properties?.province ??
      feature?.properties?.state ??
      'Provinsi'
  )

const buildBlueLegendBuckets = (stats, status = 'aktif', options = {}) => {
  if (!stats || !stats.count || stats.max <= 0) return []
  const bucketCount = Math.max(
    1,
    Math.min(BLUE_CHOROPLETH_BUCKET_COUNT, stats.max === stats.min ? 1 : BLUE_CHOROPLETH_BUCKET_COUNT)
  )
  const span = Math.max(1, stats.max - stats.min)
  const buckets = []
  const formatRangeLabel =
    typeof options.formatRangeLabel === 'function'
      ? options.formatRangeLabel
      : (start, end) => {
          const high = formatLegendValue(end)
          const low = formatLegendValue(start)
          return start === end ? high : `${low} – ${high}`
        }
  const formatRangePercentageLabel =
    options.formatRangePercentageLabel === null
      ? null
      : typeof options.formatRangePercentageLabel === 'function'
        ? options.formatRangePercentageLabel
        : (start, end, max) => buildLegendPercentageRange(start, end, max)

  const colors = status === 'tidak_aktif' ? BLUE_CHOROPLETH_COLORS_EXPIRED : BLUE_CHOROPLETH_COLORS

  for (let index = 0; index < bucketCount; index += 1) {
    const rangeStartRatio = 1 - (index + 1) / bucketCount
    const rangeEndRatio = 1 - index / bucketCount
    const rawStart = stats.min + span * rangeStartRatio
    const rawEnd = stats.min + span * rangeEndRatio
    const start = index === bucketCount - 1 ? stats.min : rawStart
    const end = index === 0 ? stats.max : rawEnd
    const color = colors[index] ?? colors[colors.length - 1]
    const label = formatRangeLabel(start, end)
    const percentageLabel = formatRangePercentageLabel ? formatRangePercentageLabel(start, end, stats.max) : null
    buckets.push({
      min: start,
      max: end,
      color,
      label,
      percentageLabel,
      order: index
    })
  }

  return buckets
}

const computePercentageStats = (percentageMap = {}) => {
  if (!percentageMap || typeof percentageMap !== 'object') return null
  const values = Object.values(percentageMap)
    .map(value => normalizeHeatmapPercentage(value))
    .filter(value => value !== null)
  if (!values.length) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const sum = values.reduce((acc, current) => acc + current, 0)
  const average = sum / values.length
  return {
    min,
    max,
    average,
    count: values.length
  }
}

const resolveBluePercentageMap = (percentages, status) => {
  if (!percentages || typeof percentages !== 'object') return null
  if (status && percentages[status]) {
    return percentages[status]
  }
  if (status === 'all' && (percentages.aktif || percentages.tidak_aktif)) {
    const merged = {}
    const codes = new Set([
      ...Object.keys(percentages.aktif ?? {}),
      ...Object.keys(percentages.tidak_aktif ?? {})
    ])
    codes.forEach(code => {
      const activeValue = percentages.aktif?.[code]
      const inactiveValue = percentages.tidak_aktif?.[code]
      if (activeValue !== undefined && inactiveValue !== undefined) {
        merged[code] = (Number(activeValue) + Number(inactiveValue)) / 2
      } else {
        merged[code] = activeValue ?? inactiveValue
      }
    })
    return merged
  }
  return percentages.aktif ?? percentages.tidak_aktif ?? null
}

const findBucketForValue = (value, buckets) => {
  if (!Array.isArray(buckets) || !buckets.length) return null
  return buckets.find(bucket => value >= bucket.min && value <= bucket.max) ?? buckets[buckets.length - 1]
}

const clearProvinceChoroplethLayer = () => {
  if (provinceChoroplethLayer && mapInstance) {
    mapInstance.removeLayer(provinceChoroplethLayer)
  }
  provinceChoroplethLayer = null
}

const resetBlueChoroplethState = () => {
  blueProvinceStats.value = null
  blueLegendBuckets.value = []
  clearProvinceChoroplethLayer()
}

const updateBlueProvinceLayer = () => {
  if (!Leaflet || !mapInstance) return
  const stats = computeBlueProvinceStats()

  if (!stats.count) {
    resetBlueChoroplethState()
    return
  }

  blueProvinceStats.value = stats
  const percentageMap = resolveBluePercentageMap(stats.percentages, blueHeatmapStatus.value) ?? {}
  const percentageStats = computePercentageStats(percentageMap)
  const usePercentageBuckets = Boolean(percentageStats?.count)
  const bucketStats = usePercentageBuckets
    ? {
        ...percentageStats,
        min: 0,
        max: 100
      }
    : stats
  const bucketFormatters = usePercentageBuckets
    ? {
        formatRangeLabel: (start, end) => formatBluePercentageRange(start, end),
        formatRangePercentageLabel: (start, end) => formatBluePercentageRange(start, end)
      }
    : undefined
  const buckets = buildBlueLegendBuckets(bucketStats, blueHeatmapStatus.value, bucketFormatters)
  blueLegendBuckets.value = buckets

  clearProvinceChoroplethLayer()

  const getIntensityValue = code => {
    if (usePercentageBuckets) {
      const normalized = normalizeHeatmapPercentage(percentageMap?.[code])
      return normalized === null ? null : normalized
    }
    const numeric = Number(stats.totals[code] ?? 0)
    if (!Number.isFinite(numeric) || numeric <= 0) return null
    return numeric
  }

  provinceChoroplethLayer = Leaflet.geoJSON(provincePolygons, {
    style: feature => {
      const code = normalizeProvinceCode(
        feature?.properties?.kode ??
          feature?.properties?.Kode_Provi ??
          feature?.properties?.code ??
          feature?.properties?.ID
      )
      const intensityValue = getIntensityValue(code)
      const hasValue = intensityValue !== null
      const bucket = hasValue ? findBucketForValue(intensityValue, buckets) : null
      const fallbackColor = buckets[buckets.length - 1]?.color ?? BLUE_NO_DATA_COLOR
      const fillColor = hasValue ? bucket?.color ?? fallbackColor : BLUE_NO_DATA_COLOR
      const borderColor = hasValue ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.75)'
      const fillOpacity = hasValue ? 1 : 0.85
      return {
        fillColor,
        weight: hasValue ? 2 : 1.2,
        color: borderColor,
        fillOpacity,
        opacity: 0.95
      }
    },
    onEachFeature: (feature, layer) => {
      const code = normalizeProvinceCode(
        feature?.properties?.kode ??
          feature?.properties?.Kode_Provi ??
          feature?.properties?.code ??
          feature?.properties?.ID
      )
      const provinceName = getProvinceDisplayName(feature)
      const totalValue = stats.totals[code] ?? 0
      const formattedValue = formatLegendValue(totalValue)
      const intensityValue = getIntensityValue(code)
      const hasValue = intensityValue !== null
      const bucket = hasValue ? findBucketForValue(intensityValue, buckets) : null
      const fallbackColor = buckets[buckets.length - 1]?.color ?? BLUE_NO_DATA_COLOR
      const provincePercentage = percentageMap?.[code]
      const provincePercentLabel =
        formatBluePercentageValue(provincePercentage) ?? 'Tidak tersedia'
      const bucketTierLabel = hasValue && bucket ? `Tier ${bucket.order + 1}` : 'Tidak tersedia'
      const bucketPercentile = hasValue && bucket ? `${bucket.order + 1}/${buckets.length}` : '—'
      const periodLabel = formatFilterRangeLabel()
      const statusLabel = blueHeatmapStatusLabel.value
      const tooltip = `
        <div class="blue-province-tooltip-inner">
          <div class="blue-province-tooltip__title">${provinceName}</div>
          <div class="blue-province-tooltip__stat">
            <span class="blue-province-tooltip__label">Total</span>
            <span class="blue-province-tooltip__value">${formattedValue} kendaraan</span>
          </div>
          <div class="blue-province-tooltip__stat">
            <span class="blue-province-tooltip__label">Persentase</span>
            <span class="blue-province-tooltip__value">${provincePercentLabel}</span>
          </div>
        </div>
      `
      layer.bindTooltip(tooltip, {
        sticky: true,
        direction: 'top',
        opacity: 1,
        className: 'blue-province-tooltip-wrapper',
        offset: [0, -10]
      })
    }
  })

  provinceChoroplethLayer.addTo(mapInstance)
}

const formatOperationalStatus = status => (Number(status) === 1 ? 'Beroperasi' : 'Tidak beroperasi')
const formatIntegrationStatus = value => (Number(value) === 1 ? 'Terintegrasi' : 'Belum')
const formatWimStatus = status => {
  if (!status) return 'Status tidak diketahui'
  const normalized = String(status).trim().toUpperCase()
  if (normalized === 'OPERASI') return 'Operasional'
  if (normalized === 'NON OPERASIONAL') return 'Non-operasional'
  if (normalized === 'PENGUJIAN') return 'Dalam pengujian'
  return status
}

const formatWimType = type => {
  if (!type) return 'Tidak tersedia'
  return String(type)
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

const formatDateTime = isoString => {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  return date.toLocaleString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const formatLastSync = isoString => {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  return date.toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
}

const formatDate = isoString => {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  return date.toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

const formatNumberAsWeight = value => {
  const numericValue = typeof value === 'number' ? value : parseFloat(value)
  if (!Number.isFinite(numericValue)) return null
  return `${numericValue.toLocaleString('id-ID')} ton`
}

const resolveOperationalState = (typeKey, data) => {
  if (!data) return 'unknown'
  
  if (typeKey === 'uppkb') {
    return Number(data?.is_operasi) === 1 ? 'operational' : 'non-operational'
  }

  if (typeKey === 'wimPu') {
    // Cek berbagai field status yang mungkin ada
    const statusOperasional = data?.status_operasional
    
    // Jika status_operasional adalah boolean atau number
    if (typeof statusOperasional === 'boolean') {
      return statusOperasional ? 'operational' : 'non-operational'
    }
    
    if (typeof statusOperasional === 'number') {
      return statusOperasional === 1 ? 'operational' : 'non-operational'
    }
    
    // Jika status_operasional adalah string
    if (typeof statusOperasional === 'string') {
      const normalized = statusOperasional.trim().toUpperCase()
      if (['OPERASI', 'OPERASIONAL', 'AKTIF', 'TRUE', '1'].includes(normalized)) {
        return 'operational'
      }
      if (['NON OPERASIONAL', 'NON-OPERASIONAL', 'TIDAK OPERASIONAL', 'FALSE', '0'].includes(normalized)) {
        return 'non-operational'
      }
    }
    
    // Fallback ke is_operasi jika ada
    if (data?.is_operasi !== undefined) {
      return Number(data.is_operasi) === 1 ? 'operational' : 'non-operational'
    }

    // Default ke operational karena API sudah filter WIM PU yang beroperasi
    return 'operational'
  }

  if (typeKey === 'wimUppkb') {
    return Number(data?.is_operasi) === 1 ? 'operational' : 'non-operational'
  }

  return 'unknown'
}

const matchesStatusFilter = (typeKey, data) => {
  if (statusFilter.value === 'all') return true
  const state = resolveOperationalState(typeKey, data)
  if (statusFilter.value === 'operational') {
    return state === 'operational'
  }
  return state === 'non-operational'
}

const updateStatusStats = (typeKey, locations) => {
  const stats = locations.reduce(
    (acc, location) => {
      const state = resolveOperationalState(typeKey, location)
      if (state === 'operational') {
        acc.operational += 1
      } else if (state === 'non-operational') {
        acc.nonOperational += 1
      }
      return acc
    },
    { operational: 0, nonOperational: 0 }
  )

  statusStats.value = {
    ...statusStats.value,
    [typeKey]: stats
  }
}

const getStatusCount = value => {
  if (value === 'operational') {
    return totalStatusCounts.value.operational
  }
  if (value === 'non-operational') {
    return totalStatusCounts.value.nonOperational
  }
  return totalStatusCounts.value.operational + totalStatusCounts.value.nonOperational
}

const getLayerStats = type => {
  return statusStats.value[type] || { operational: 0, nonOperational: 0 }
}

const extractApiArray = payload => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.data?.data)) return payload.data.data
  return []
}

const normalizeWimPuServiceLocation = (item, isBujt = 0) => {
  if (!item || typeof item !== 'object') return null
  const latitude = item?.lat ?? item?.latitude ?? item?.lat_pos
  const longitude = item?.long ?? item?.lon ?? item?.longitude ?? item?.lon_pos

  return {
    ...item,
    nama: item?.nama_lokasi ?? item?.alamat ?? item?.kode ?? 'WIM PU',
    nama_lokasi: item?.nama_lokasi ?? item?.alamat ?? item?.kode ?? 'WIM PU',
    kode: item?.kode ?? item?.wim_id ?? item?.gen_kode,
    gen_kode: item?.gen_kode ?? item?.kode ?? item?.wim_id,
    wim_id: item?.wim_id ?? item?.kode,
    provinsi: item?.provinsi ?? item?.provinsi_nama ?? item?.province,
    provinsi_nama: item?.provinsi ?? item?.provinsi_nama ?? item?.province,
    kota_kab_nama: item?.kota_kabupaten ?? item?.kota_kab_nama ?? item?.city,
    alamat_uppkb: item?.alamat ?? item?.alamat_uppkb,
    lat_pos: latitude,
    lon_pos: longitude,
    lat: latitude,
    lon: longitude,
    last_date_sync: item?.terakhir_sync ?? item?.last_date_sync,
    sync_at: item?.terakhir_sync ?? item?.sync_at,
    status_operasional:
      item?.status_operasional ??
      (item?.aktif === true ? 'OPERASI' : item?.aktif === false ? 'NON OPERASIONAL' : undefined),
    is_operasi:
      item?.is_operasi ??
      (item?.aktif === true ? 1 : item?.aktif === false ? 0 : undefined),
    is_bujt: isBujt
  }
}

const createPopupContent = data => {
  const name = sanitizeHTML(data?.nama ?? 'UPPKB')
  const province = sanitizeHTML(data?.provinsi_nama ?? '')
  const city = sanitizeHTML(data?.kota_kab_nama ?? '')
  const address = sanitizeHTML(data?.alamat_uppkb ?? 'Alamat tidak tersedia')
  const status = sanitizeHTML(formatOperationalStatus(data?.is_operasi))
  const isOperational = Number(data?.is_operasi) === 1
  const lastSync = sanitizeHTML(formatLastSync(data?.last_date_sync))
  const capacityValue = data?.kapasitas_timbangan ? formatNumberAsWeight(data.kapasitas_timbangan) : 'Tidak tersedia'
  const capacity = sanitizeHTML(capacityValue)
  const operationalYear = sanitizeHTML(data?.tahun_diresmikan ? String(data.tahun_diresmikan) : 'Tidak tersedia')
  const wimSupport = sanitizeHTML(formatIntegrationStatus(data?.is_wim))
  const lhrSupport = sanitizeHTML(formatIntegrationStatus(data?.is_lhr))
  const hasWim = Number(data?.is_wim) === 1
  const hasLhr = Number(data?.is_lhr) === 1

  return `
    <div class="marker-popup uppkb-popup">
      <div class="popup-header">
        <div class="popup-icon uppkb">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="16" y1="13" x2="8" y2="13"></line>
            <line x1="16" y1="17" x2="8" y2="17"></line>
            <polyline points="10 9 9 9 8 9"></polyline>
          </svg>
        </div>
        <div class="popup-header-text">
          <h3 class="popup-title">${name}</h3>
          <p class="popup-location">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
            ${province}${city ? ' • ' + city : ''}
          </p>
        </div>
      </div>

      <div class="popup-status ${isOperational ? 'operational' : 'non-operational'}">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          ${isOperational 
            ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>'
            : '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>'
          }
        </svg>
        <span>${status}</span>
      </div>

      <div class="popup-address">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
          <polyline points="9 22 9 12 15 12 15 22"></polyline>
        </svg>
        ${address}
      </div>

      <div class="popup-divider"></div>

      <div class="popup-grid">
        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Tahun Operasional</span>
            <span class="item-value">${operationalYear}</span>
          </div>
        </div>

        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="8.5" cy="7" r="4"></circle>
              <polyline points="17 11 19 13 23 9"></polyline>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Kapasitas Timbangan</span>
            <span class="item-value">${capacity}</span>
          </div>
        </div>

        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="23 4 23 10 17 10"></polyline>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Sinkronisasi Terakhir</span>
            <span class="item-value">${lastSync}</span>
          </div>
        </div>
      </div>

      <div class="popup-divider"></div>

      <div class="popup-badges">
        <div class="badge-item ${hasWim ? 'active' : 'inactive'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
          </svg>
          <span>WIM ${wimSupport}</span>
        </div>
        <div class="badge-item ${hasLhr ? 'active' : 'inactive'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
          </svg>
          <span>LHR ${lhrSupport}</span>
        </div>
      </div>
    </div>
  `
}

const createWimPuPopup = data => {
  const locationName = sanitizeHTML(data?.nama_lokasi ?? 'Lokasi WIM')
  const wimId = sanitizeHTML(data?.wim_id ?? 'ID tidak tersedia')
  const wimType = sanitizeHTML(formatWimType(data?.tipe))
  const status = sanitizeHTML(formatWimStatus(data?.status_operasional))
  const manager = sanitizeHTML(data?.pengelola ?? 'Tidak tersedia')
  const buildYear = sanitizeHTML(data?.tahun_pembuatan ? String(data.tahun_pembuatan) : 'Tidak tersedia')
  const lastSync = sanitizeHTML(formatLastSync(data?.last_date_sync))
  const syncAt = sanitizeHTML(formatDateTime(data?.sync_at))
  const cctvStatus = sanitizeHTML(data?.url_cctv ? 'Tersedia' : 'Tidak tersedia')
  const hasCctv = Boolean(data?.url_cctv)
  const isOperational = String(data?.status_operasional).trim().toUpperCase() === 'OPERASI'

  return `
    <div class="marker-popup wim-pu-popup">
      <div class="popup-header">
        <div class="popup-icon wim-pu">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <polyline points="12 6 12 12 16 14"></polyline>
          </svg>
        </div>
        <div class="popup-header-text">
          <h3 class="popup-title">${locationName}</h3>
          <p class="popup-location">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            ID ${wimId} • ${wimType}
          </p>
        </div>
      </div>

      <div class="popup-status ${isOperational ? 'operational' : 'non-operational'}">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          ${isOperational 
            ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>'
            : '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>'
          }
        </svg>
        <span>${status}</span>
      </div>

      <div class="popup-divider"></div>

      <div class="popup-grid">
        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Pengelola</span>
            <span class="item-value">${manager}</span>
          </div>
        </div>

        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Tahun Pembuatan</span>
            <span class="item-value">${buildYear}</span>
          </div>
        </div>

        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="23 4 23 10 17 10"></polyline>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Sinkronisasi Terakhir</span>
            <span class="item-value">${lastSync}</span>
          </div>
        </div>

        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Update Sistem</span>
            <span class="item-value">${syncAt}</span>
          </div>
        </div>
      </div>

      <div class="popup-divider"></div>

      <div class="popup-badges">
        <div class="badge-item ${hasCctv ? 'active' : 'inactive'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
            <circle cx="12" cy="13" r="4"></circle>
          </svg>
          <span>CCTV ${cctvStatus}</span>
        </div>
      </div>
    </div>
  `
}

const createWimUppkbPopup = data => {
  const locationName = sanitizeHTML(data?.nama ?? data?.nama_lokasi ?? 'WIM UPPKB')
  const code = sanitizeHTML(data?.gen_kode ?? data?.kode ?? '—')
  const province = sanitizeHTML(data?.provinsi_nama ?? '')
  const city = sanitizeHTML(data?.kota_kab_nama ?? '')
  const address = sanitizeHTML(data?.alamat_uppkb ?? 'Alamat tidak tersedia')
  const status = sanitizeHTML(Number(data?.is_operasi) === 1 ? 'Beroperasi' : 'Tidak beroperasi')
  const isOperational = Number(data?.is_operasi) === 1
  const lastSync = sanitizeHTML(formatLastSync(data?.last_date_sync))
  const lhrIntegration = sanitizeHTML(Number(data?.is_lhr) === 1 ? 'Terintegrasi' : 'Belum')
  const wimAvailability = sanitizeHTML(Number(data?.is_wim) === 1 ? 'Ada' : 'Tidak tersedia')
  const bptd = sanitizeHTML(data?.bptd_nama ?? 'Tidak tersedia')
  const hasLhr = Number(data?.is_lhr) === 1
  const hasWim = Number(data?.is_wim) === 1

  return `
    <div class="marker-popup wim-uppkb-popup">
      <div class="popup-header">
        <div class="popup-icon wim-uppkb">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
            <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
          </svg>
        </div>
        <div class="popup-header-text">
          <h3 class="popup-title">${locationName}</h3>
          <p class="popup-location">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
            ${code}${province ? ' • ' + province : ''}${city ? ' • ' + city : ''}
          </p>
        </div>
      </div>

      <div class="popup-status ${isOperational ? 'operational' : 'non-operational'}">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          ${isOperational 
            ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>'
            : '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>'
          }
        </svg>
        <span>${status}</span>
      </div>

      <div class="popup-address">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
          <polyline points="9 22 9 12 15 12 15 22"></polyline>
        </svg>
        ${address}
      </div>

      <div class="popup-divider"></div>

      <div class="popup-grid">
        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Unit Pengelola</span>
            <span class="item-value">${bptd}</span>
          </div>
        </div>

        <div class="popup-item">
          <span class="item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="23 4 23 10 17 10"></polyline>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </span>
          <div class="item-content">
            <span class="item-label">Sinkronisasi Terakhir</span>
            <span class="item-value">${lastSync}</span>
          </div>
        </div>
      </div>

      <div class="popup-divider"></div>

      <div class="popup-badges">
        <div class="badge-item ${hasWim ? 'active' : 'inactive'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
          </svg>
          <span>WIM ${wimAvailability}</span>
        </div>
        <div class="badge-item ${hasLhr ? 'active' : 'inactive'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
          </svg>
          <span>LHR ${lhrIntegration}</span>
        </div>
      </div>
    </div>
  `
}

const ensureUppkbIcon = (L, isOperational = true) => {
  const key = isOperational ? 'operational' : 'inactive'
  if (uppkbIconCache[key]) return uppkbIconCache[key]

  uppkbIconCache[key] = L.icon({
    iconUrl: '/svg/uppkb.svg',
    iconSize: [40, 40],
    iconAnchor: [20, 36],
    popupAnchor: [0, -32],
    tooltipAnchor: [0, -26],
    className: `uppkb-marker-icon ${isOperational ? 'status-on' : 'status-off'}`
  })

  return uppkbIconCache[key]
}

const ensureWimPuIcon = (L, isOperational = true) => {
  const key = isOperational ? 'operational' : 'inactive'
  if (wimPuIconCache[key]) return wimPuIconCache[key]

  wimPuIconCache[key] = L.icon({
    iconUrl: '/svg/wim_pu.svg',
    iconSize: [44, 44],
    iconAnchor: [22, 38],
    popupAnchor: [0, -30],
    tooltipAnchor: [0, -26],
    className: `wim-pu-marker-icon ${isOperational ? 'status-on' : 'status-off'}`
  })

  return wimPuIconCache[key]
}

const ensureWimUppkbIcon = (L, isOperational = true) => {
  const key = isOperational ? 'operational' : 'inactive'
  if (wimUppkbIconCache[key]) return wimUppkbIconCache[key]

  wimUppkbIconCache[key] = L.icon({
    iconUrl: '/svg/wim_uppkb.svg',
    iconSize: [44, 44],
    iconAnchor: [22, 38],
    popupAnchor: [0, -30],
    tooltipAnchor: [0, -26],
    className: `wim-uppkb-marker-icon ${isOperational ? 'status-on' : 'status-off'}`
  })

  return wimUppkbIconCache[key]
}

const loadAllMarkers = async L => {
  if (!mapInstance) return null

  try {
    const dateParams = buildDateParams()
    // Always fetch marker data so stats remain accurate even when layers are hidden
    const [uppkbResponse, wimUppkbResponse, wimPuResponse, wimPuBujtResponse] = await Promise.all([
      getActiveUppkbLocations(dateParams),
      getWimUppkbLocations(dateParams),
      getActiveWimPuServiceDetails({ ...dateParams, is_bujt: 0 }),
      getActiveWimPuServiceDetails({ ...dateParams, is_bujt: 1 })
    ])
    
    const uppkbLocations = extractApiArray(uppkbResponse)
    const wimUppkbLocations = extractApiArray(wimUppkbResponse)
    const normalizedWimPu = extractApiArray(wimPuResponse)
      .map(item => normalizeWimPuServiceLocation(item, 0))
      .filter(Boolean)
    const normalizedWimPuBujt = extractApiArray(wimPuBujtResponse)
      .map(item => normalizeWimPuServiceLocation(item, 1))
      .filter(Boolean)
    const wimPuLocations = [...normalizedWimPu, ...normalizedWimPuBujt]
    
    console.log('🔍 WIM PU Locations:', wimPuLocations.length, wimPuLocations)
    
    // Merge UPPKB data for stats
    const allUppkbLocations = [...uppkbLocations, ...wimUppkbLocations]
    updateProvinceCentroids([...allUppkbLocations, ...wimPuLocations])
    const filteredUppkbLocations = allUppkbLocations
      .filter(matchesProvinceFilter)
      .filter(item => matchesLocationFilter(item, 'uppkb'))
    const filteredWimPuLocations = wimPuLocations
      .filter(matchesProvinceFilter)
      .filter(item => matchesLocationFilter(item, 'wimPu'))
    const showUppkbLayer = SHOW_UPPKB_LAYER.value
    const showWimPuLayer = SHOW_WIM_PU_LAYER.value
    
    console.log('🔍 Filtered WIM PU:', filteredWimPuLocations.length)
    
    updateStatusStats('uppkb', filteredUppkbLocations)
    updateStatusStats('wimPu', filteredWimPuLocations)

    // Use filtered counts so the badge reflects active filters (province/date/status)
    markerStats.value.uppkb = filteredUppkbLocations.length
    markerStats.value.wimPu = filteredWimPuLocations.length

    if (isBlueMenu.value) {
      if (uppkbClusterLayer && mapInstance) {
        uppkbClusterLayer.clearLayers()
        mapInstance.removeLayer(uppkbClusterLayer)
      }
      if (wimPuClusterLayer && mapInstance) {
        wimPuClusterLayer.clearLayers()
        mapInstance.removeLayer(wimPuClusterLayer)
      }
      uppkbClusterLayer = null
      wimPuClusterLayer = null
      uppkbClusterIndex = null
      wimPuClusterIndex = null
      return null
    }

    const uppkbPoints = []
    const wimPuPoints = []
    const bounds = L.latLngBounds([])

    // Add UPPKB points only when the layer is visible
    if (showUppkbLayer) {
      filteredUppkbLocations.forEach(location => {
        if (!matchesStatusFilter('uppkb', location)) return
        
        const lat = parseCoordinate(location?.lat_pos ?? location?.lat)
        const lon = parseCoordinate(location?.lon_pos ?? location?.lon)

        if (lat === null || lon === null) return

        uppkbPoints.push({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [lon, lat]
          },
          properties: {
            type: 'uppkb',
            data: location
          }
        })

        bounds.extend([lat, lon])
      })
    }

    // Add WIM PU points only when the layer is visible
    if (showWimPuLayer) {
      filteredWimPuLocations.forEach(location => {
        if (!matchesStatusFilter('wimPu', location)) {
          console.log('❌ WIM PU filtered out by status:', location)
          return
        }
        
        const lat = parseCoordinate(location?.lat_pos ?? location?.lat)
        const lon = parseCoordinate(location?.lon_pos ?? location?.lon)

        if (lat === null || lon === null) {
          console.log('❌ WIM PU invalid coords:', location)
          return
        }

        console.log('✅ Adding WIM PU point:', location)

        wimPuPoints.push({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [lon, lat]
          },
          properties: {
            type: 'wim-pu',
            data: location
          }
        })

        bounds.extend([lat, lon])
      })
    }

    // Spread markers that sit on the exact same coordinate so each stays clickable
    spreadOverlappingPoints([...uppkbPoints, ...wimPuPoints])

    // Recompute bounds using adjusted coordinates
    const adjustedBounds = L.latLngBounds([])
    const extendBoundsFromFeature = feature => {
      const coords = feature?.geometry?.coordinates
      if (!Array.isArray(coords) || coords.length < 2) return
      const [lon, lat] = coords
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return
      adjustedBounds.extend([lat, lon])
    }
    uppkbPoints.forEach(extendBoundsFromFeature)
    wimPuPoints.forEach(extendBoundsFromFeature)
    const boundsForFit = adjustedBounds.isValid() ? adjustedBounds : bounds

    if (showUppkbLayer && uppkbPoints.length) {
      if (!uppkbClusterLayer) {
        uppkbClusterLayer = L.layerGroup().addTo(mapInstance)
      } else {
        uppkbClusterLayer.clearLayers()
      }

      uppkbClusterIndex = new Supercluster({
        radius: 80,
        maxZoom: getClusterMaxZoom(),
        minPoints: 2,
        extent: 512,
        nodeSize: 64
      })

      uppkbClusterIndex.load(uppkbPoints)
      updateClusterLayer(uppkbClusterIndex, uppkbClusterLayer, 'uppkb')
    } else {
      if (uppkbClusterLayer && mapInstance) {
        uppkbClusterLayer.clearLayers()
        mapInstance.removeLayer(uppkbClusterLayer)
      }
      uppkbClusterLayer = null
      uppkbClusterIndex = null
    }

    if (showWimPuLayer && wimPuPoints.length) {
      if (!wimPuClusterLayer) {
        wimPuClusterLayer = L.layerGroup().addTo(mapInstance)
      } else {
        wimPuClusterLayer.clearLayers()
      }

      wimPuClusterIndex = new Supercluster({
        radius: 80,
        maxZoom: getClusterMaxZoom(),
        minPoints: 2,
        extent: 512,
        nodeSize: 64
      })

      wimPuClusterIndex.load(wimPuPoints)
      updateClusterLayer(wimPuClusterIndex, wimPuClusterLayer, 'wim-pu')
    } else {
      if (wimPuClusterLayer && mapInstance) {
        wimPuClusterLayer.clearLayers()
        mapInstance.removeLayer(wimPuClusterLayer)
      }
      wimPuClusterLayer = null
      wimPuClusterIndex = null
    }

    return boundsForFit.isValid() ? boundsForFit : null
  } catch (error) {
    console.error('Failed to load markers', error)
    markerStats.value.uppkb = 0
    markerStats.value.wimPu = 0
    return null
  }
}

const loadUppkbMarkers = async L => {
  // Legacy function - now handled by loadAllMarkers
  return null
}

const loadWimPuMarkers = async L => {
  // Legacy function - now handled by loadAllMarkers
  return null
}

const loadWimUppkbMarkers = async L => {
  // This function is now merged with loadUppkbMarkers
  // Kept for compatibility but does nothing
  return null
}

let refreshToken = 0
let debounceRefreshTimer = null

const refreshMapData = async ({ fitBounds = true } = {}) => {
  if (!Leaflet || !mapInstance) return

  // Debounce untuk mencegah multiple refreshes
  if (debounceRefreshTimer) {
    clearTimeout(debounceRefreshTimer)
  }

  return new Promise((resolve) => {
    debounceRefreshTimer = setTimeout(async () => {
      const token = ++refreshToken

      isLoading.value = true
      loadingProgress.value = 0

      // Load all markers in mixed clustering
      const allBounds = await loadAllMarkers(Leaflet)
      if (token !== refreshToken) return
      
      loadingProgress.value = 100

      if (!fitBounds || !allBounds?.isValid()) {
        isLoading.value = false
        resolve()
        return
      }

      mapInstance.fitBounds(allBounds, {
        padding: [50, 50],
        maxZoom: 8,
        duration: 0.8
      })
      
      isLoading.value = false
      resolve()
    }, 300) // 300ms debounce
  })
}

const createClusterIcon = (L, type, count) => {
  const size = count < 10 ? 38 : count < 25 ? 46 : count < 50 ? 54 : count < 100 ? 62 : 70
  const displayCount =
    count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k` : count.toString()
  return L.divIcon({
    html: `<div class="cluster-icon__inner"><span>${displayCount}</span></div>`,
    className: `cluster-icon cluster-icon--${type}`, // Gunakan type yang dikirim
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  })
}

const createUppkbMarker = (L, location, latLng) => {
  const isOperational = resolveOperationalState('uppkb', location) === 'operational'
  const marker = L.marker(latLng, {
    icon: ensureUppkbIcon(L, isOperational),
    title: location?.nama ?? 'UPPKB',
    riseOnHover: true
  })

  const tooltipContent = `
    <div class="custom-tooltip">
      <div class="tooltip-title">${sanitizeHTML(location?.nama ?? 'UPPKB')}</div>
      <div class="tooltip-info">
        <span class="tooltip-label">Provinsi:</span>
        <span class="tooltip-value">${sanitizeHTML(location?.provinsi_nama ?? '-')}</span>
      </div>
      <div class="tooltip-info">
        <span class="tooltip-label">Status:</span>
        <span class="tooltip-value">${sanitizeHTML(formatOperationalStatus(location?.is_operasi))}</span>
      </div>
    </div>
  `

  marker.bindTooltip(tooltipContent, {
    direction: 'top',
    offset: [0, -20],
    className: 'uppkb-marker__tooltip',
    permanent: false,
    sticky: true,
    opacity: 1
  })

  marker.on('click', () => {
    selectedMarkerData.value = location
    selectedMarkerType.value = 'uppkb'
    showDetailSidebar.value = true
  })

  return marker
}

const createWimPuMarker = (L, location, latLng) => {
  const isOperational = resolveOperationalState('wimPu', location) === 'operational'
  const marker = L.marker(latLng, {
    icon: ensureWimPuIcon(L, isOperational),
    title: location?.nama_lokasi ?? 'Lokasi WIM',
    riseOnHover: true
  })

  const tooltipContent = `
    <div class="custom-tooltip">
      <div class="tooltip-title">${sanitizeHTML(location?.nama_lokasi ?? 'Lokasi WIM')}</div>
      <div class="tooltip-info">
        <span class="tooltip-label">Tipe:</span>
        <span class="tooltip-value">${sanitizeHTML(formatWimType(location?.tipe))}</span>
      </div>
      <div class="tooltip-info">
        <span class="tooltip-label">Status:</span>
        <span class="tooltip-value">${sanitizeHTML(formatWimStatus(location?.status_operasional))}</span>
      </div>
    </div>
  `

  marker.bindTooltip(tooltipContent, {
    direction: 'top',
    offset: [0, -20],
    className: 'wim-pu-marker__tooltip',
    permanent: false,
    sticky: true,
    opacity: 1
  })

  marker.on('click', () => {
    selectedMarkerData.value = location
    selectedMarkerType.value = 'wimPu'
    showDetailSidebar.value = true
  })

  return marker
}

const createWimUppkbMarker = (L, location, latLng) => {
  const isOperational = resolveOperationalState('wimUppkb', location) === 'operational'
  const marker = L.marker(latLng, {
    icon: ensureWimUppkbIcon(L, isOperational),
    title: location?.nama ?? location?.nama_lokasi ?? 'Lokasi WIM UPPKB',
    riseOnHover: true
  })

  const tooltipContent = `
    <div class="custom-tooltip">
      <div class="tooltip-title">${sanitizeHTML(location?.nama ?? location?.nama_lokasi ?? 'WIM UPPKB')}</div>
      <div class="tooltip-info">
        <span class="tooltip-label">Kode:</span>
        <span class="tooltip-value">${sanitizeHTML(location?.gen_kode ?? location?.kode ?? '-')}</span>
      </div>
      <div class="tooltip-info">
        <span class="tooltip-label">Status:</span>
        <span class="tooltip-value">${sanitizeHTML(Number(location?.is_operasi) === 1 ? 'Beroperasi' : 'Tidak beroperasi')}</span>
      </div>
    </div>
  `

  marker.bindTooltip(tooltipContent, {
    direction: 'top',
    offset: [0, -20],
    className: 'wim-uppkb-marker__tooltip',
    permanent: false,
    sticky: true,
    opacity: 1
  })

  marker.on('click', () => {
    selectedMarkerData.value = location
    selectedMarkerType.value = 'wimUppkb'
    showDetailSidebar.value = true
  })

  return marker
}

const updateClusterLayer = (clusterIndex, layer, type) => {
  if (!clusterIndex || !mapInstance || !Leaflet || !layer) return

  layer.clearLayers()

  const zoom = Math.round(mapInstance.getZoom())
  const bounds = mapInstance.getBounds()
  const clusters = clusterIndex.getClusters(
    [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
    zoom
  )

  clusters.forEach(feature => {
    const [lon, lat] = feature.geometry.coordinates
    const latLng = [lat, lon]

    if (feature.properties.cluster) {
      const marker = Leaflet.marker(latLng, {
        icon: createClusterIcon(Leaflet, type, feature.properties.point_count)
      })

      marker.on('click', () => {
        const nextZoom = Math.min(clusterIndex.getClusterExpansionZoom(feature.properties.cluster_id), props.maxZoom)
        mapInstance.flyTo(latLng, nextZoom, {
          duration: 0.5
        })
      })

      marker.addTo(layer)
    } else {
      const data = feature.properties.data
      const typeKey = type === 'wim-pu' ? 'wimPu' : 'uppkb'
      const isOperational = resolveOperationalState(typeKey, data) === 'operational'
      let markerType
      if (!isOperational) {
        markerType = 'inactive'
      } else if (type === 'wim-pu') {
        markerType = 'wim-pu'
      } else {
        markerType = 'uppkb'
      }

      const marker = Leaflet.marker(latLng, {
        icon: createClusterIcon(Leaflet, markerType, 1)
      })

      marker.on('click', () => {
        selectedMarkerData.value = data
        selectedMarkerType.value = type === 'wim-pu' ? 'wimPu' : 'uppkb'
        showDetailSidebar.value = true
      })

      marker.addTo(layer)
    }
  })
}

const updateAllClusterLayers = () => {
  updateClusterLayer(uppkbClusterIndex, uppkbClusterLayer, 'uppkb')
  updateClusterLayer(wimPuClusterIndex, wimPuClusterLayer, 'wim-pu')
}

const setMarkerLayersVisibility = visible => {
  if (!mapInstance) return
  const layers = [uppkbClusterLayer, wimPuClusterLayer]
  layers.forEach(layer => {
    if (!layer) return
    const hasLayer = mapInstance.hasLayer(layer)
    if (visible && !hasLayer) {
      layer.addTo(mapInstance)
    } else if (!visible && hasLayer) {
      mapInstance.removeLayer(layer)
    }
  })
}

const updateUppkbClusterLayer = () => {
  // Legacy function - now using mixed clustering
}

const updateWimPuClusterLayer = () => {
  // Legacy function - now using mixed clustering
}

// Toggle layer visibility
const toggleLayer = (layerType) => {
  layerVisibility.value[layerType] = !layerVisibility.value[layerType]
  
  // Refresh clusters to show/hide markers
  refreshMapData({ fitBounds: false })
}

// Reset to default view
const resetMapView = () => {
  if (!mapInstance) return
  mapInstance.flyTo(props.center, props.zoom, {
    duration: 0.8
  })
}

// Fit all markers
const fitAllMarkers = () => {
  refreshMapData({ fitBounds: true })
}

const updateAllClusters = () => {
  updateAllClusterLayers()
}

const setBlueLegendStatus = value => {
  if (blueHeatmapStatus.value === value) return
  blueHeatmapStatus.value = value
}

// Heatmap functions
const fetchHeatmapData = async () => {
  console.log('fetchHeatmapData called, menu:', props.menu, 'mode:', mapViewMode.value)
  
  // Only fetch if in heatmap mode or both mode
  if (mapViewMode.value !== 'heatmap' && mapViewMode.value !== 'both') {
    console.log('Not in heatmap/both mode, skipping')
    return
  }
  
  heatmapLoading.value = true
  try {
    const filter = dateFilterState.value || {}
    const province = provinceFilterState.value || {}
    const violationType = violationTypeFilterState.value || {}
    let response
    if (isBlueMenu.value) {
      const params = {
        status: blueHeatmapStatus.value,
        limit: BLUE_HEATMAP_DEFAULT_LIMIT
      }
      if (filter.start) params.start = filter.start
      if (filter.end) params.end = filter.end
      if (province.value) params.prov = province.value
      console.log('Blue heatmap params:', params)
      response = await httpClient.get('/blue/heatmap', { params })
    } else {
      const params = {
        type: selectedHeatmapType.value,
        start: filter.start,
        end: filter.end
      }
      if (province.value) params.prov = province.value
      if (violationType.value) params.jenis = violationType.value
      const dataSourceValue = dataSourceFilterState.value?.value
      if (dataSourceValue === 'blue') {
        params.blue_registered = 1
      } else if (dataSourceValue === 'non_blue') {
        params.blue_registered = 0
      }
      console.log('ODOL heatmap params:', params)
      response = await httpClient.get('/header/heatmap', { params })
    }

    const payload = response?.data?.data ?? response?.data ?? []
    heatmapData.value = Array.isArray(payload) ? payload : []
    
    await updateHeatmapLayer()
  } catch (error) {
    console.error('Error fetching heatmap data:', error)
    heatmapData.value = []
    resetBlueChoroplethState()
  } finally {
    heatmapLoading.value = false
  }
}

const updateHeatmapLayer = () => {
  if (!mapInstance) return

  if (isBlueMenu.value) {
    if (heatmapLayer && mapInstance) {
      mapInstance.removeLayer(heatmapLayer)
      heatmapLayer = null
    }
    updateBlueProvinceLayer()
    return
  }

  resetBlueChoroplethState()

  if (!heatmapData.value.length) {
    if (heatmapLayer && mapInstance) {
      mapInstance.removeLayer(heatmapLayer)
      heatmapLayer = null
    }
    return
  }
  
  // Remove existing heatmap layer
  if (heatmapLayer) {
    mapInstance.removeLayer(heatmapLayer)
  }
  
  // Transform data for leaflet.heat: [[lat, lon, intensity], ...]
  const heatData = heatmapData.value
    .map(item => {
      let lat = parseCoordinate(
        item?.lat ??
        item?.latitude ??
        item?.lat_pos ??
        item?.koord_latitude ??
        item?.latPos ??
        null
      )
      let lon = parseCoordinate(
        item?.lon ??
        item?.longitude ??
        item?.lon_pos ??
        item?.koord_longitude ??
        item?.lonPos ??
        null
      )

      if ((lat === null || lon === null) && isBlueMenu.value) {
        const fallback = resolveProvinceCentroid(item?.province, item?.province_id)
        if (fallback) {
          lat = fallback.lat
          lon = fallback.lon
        }
      }

      if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
        return null
      }

      const intensity = Number(item?.jumlah ?? item?.total ?? item?.value ?? 0)
      return [lat, lon, Math.max(intensity, 0)]
    })
    .filter(Boolean)
  
  if (heatData.length === 0) {
    console.warn('No valid heatmap data after filtering')
    return
  }
  
  console.log('Creating heatmap with', heatData.length, 'points')
  console.log('Sample heatmap point:', heatData[0])
  
  // Find max intensity for normalization
  const maxIntensity = Math.max(...heatData.map(point => point[2]))
  console.log('Max intensity:', maxIntensity)
  
  // Create heatmap layer
  // @ts-ignore - leaflet.heat will be loaded dynamically
  if (Leaflet && Leaflet.heatLayer) {
    heatmapLayer = Leaflet.heatLayer(heatData, {
      radius: 15,
      blur: 10,
      maxZoom: 17,
      max: maxIntensity || 1.0,
      minOpacity: 0.5,
      gradient: {
        0.0: 'blue',
        0.5: 'cyan',
        0.7: 'yellow',
        0.9: 'orange',
        1.0: 'red'
      }
    })
    heatmapLayer.addTo(mapInstance)
    console.log('Heatmap layer added to map successfully')
  } else {
    console.error('Leaflet.heatLayer not available. Leaflet:', Leaflet)
  }
}

const rootClass = computed(() =>
  props.fullscreen
    ? 'relative h-full w-full'
    : 'relative flex h-full flex-col overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-[#0a1423]/95 via-[#0c1a2e]/95 to-[#08111d]/95 p-6 shadow-[0_20px_45px_rgba(6,182,212,0.18)]'
)

const mapClass = computed(() =>
  [
    props.fullscreen ? 'absolute inset-0' : 'relative flex-1 w-full overflow-hidden rounded-xl min-h-[240px]',
    'leaflet-surface'
  ].join(' ')
)

onMounted(async () => {
  try {
    const [{ default: L }, { default: markerIcon2x }, { default: markerIcon }, { default: markerShadow }] = await Promise.all([
      import('leaflet'),
      import('leaflet/dist/images/marker-icon-2x.png'),
      import('leaflet/dist/images/marker-icon.png'),
      import('leaflet/dist/images/marker-shadow.png')
    ])

    L.Icon.Default.mergeOptions({
      iconRetinaUrl: markerIcon2x,
      iconUrl: markerIcon,
      shadowUrl: markerShadow
    })

    Leaflet = L

    mapInstance = L.map(mapRoot.value, {
      zoomControl: false,
      attributionControl: false,
      center: props.center,
      zoom: props.zoom,
      minZoom: props.minZoom,
      maxZoom: props.maxZoom,
      preferCanvas: true,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: true,
      worldCopyJump: false
    })

    // Use CartoDB Positron - Clean, minimal, professional (free)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '© OpenStreetMap © CartoDB',
      subdomains: 'abcd',
      minZoom: 0,
      maxZoom: 20
    }).addTo(mapInstance)

    L.control.zoom({ position: 'topright' }).addTo(mapInstance)
    L.control.scale({ position: 'bottomright', imperial: false, metric: true }).addTo(mapInstance)

    // Load leaflet.heat for heatmap support
    try {
      await import('leaflet.heat')
      console.log('leaflet.heat loaded successfully')
      console.log('L.heatLayer available:', typeof L.heatLayer)
    } catch (error) {
      console.error('Failed to load leaflet.heat:', error)
    }

    await refreshMapData({ fitBounds: true })

    if (mapViewMode.value === 'heatmap' || mapViewMode.value === 'both') {
      await fetchHeatmapData()
    }

    mapInstance.on('moveend', updateAllClusterLayers)
    mapInstance.on('zoomend', updateAllClusterLayers)

    requestAnimationFrame(() => {
      mapInstance?.invalidateSize()
    })
  } catch (error) {
    console.error('Failed to initialize map:', error)
    isLoading.value = false
  }
})

watch(statusFilter, () => {
  refreshMapData({ fitBounds: false }).catch(error => {
    console.error('Failed to refresh map data after status filter change', error)
  })
})

// Watch for menu changes - no special handling needed, let mode toggle control it
watch(() => props.menu, (newMenu, oldMenu) => {
  console.log('Menu changed from', oldMenu, 'to', newMenu)
  showViewModeFilters.value = false
  // Just refresh map data, mode toggle will handle heatmap
  refreshMapData({ fitBounds: false })
})

// Watch for map view mode changes (markers/heatmap/both toggle)
watch(mapViewMode, async (newMode) => {
  console.log('Map view mode changed to:', newMode)
  
  if (newMode === 'heatmap') {
    // Hide regular markers, show only heatmap
    setMarkerLayersVisibility(false)
    await fetchHeatmapData()
  } else if (newMode === 'both') {
    // Show both markers and heatmap
    setMarkerLayersVisibility(true)
    await fetchHeatmapData()
  } else {
    // markers mode: Clear heatmap, show only markers
    if (heatmapLayer && mapInstance) {
      mapInstance.removeLayer(heatmapLayer)
      heatmapLayer = null
    }
    resetBlueChoroplethState()
    // Restore regular markers
    setMarkerLayersVisibility(true)
    if (!uppkbClusterLayer && !wimPuClusterLayer) {
      await refreshMapData({ fitBounds: false })
    }
  }
})

// Watch for heatmap type changes
watch(selectedHeatmapType, async () => {
  if (mapViewMode.value === 'heatmap' || mapViewMode.value === 'both') {
    await fetchHeatmapData()
  }
})

watch(blueHeatmapStatus, async () => {
  if (isBlueMenu.value && (mapViewMode.value === 'heatmap' || mapViewMode.value === 'both')) {
    await fetchHeatmapData()
  }
})

// Watch for date filter changes
watch(
  dateFilterState,
  async () => {
    if (mapViewMode.value === 'heatmap' || mapViewMode.value === 'both') {
      await fetchHeatmapData()
    } else {
      refreshMapData({ fitBounds: true }).catch(error => {
        console.error('Failed to refresh map data', error)
      })
    }
  },
  { deep: true }
)

watch(
  provinceFilterState,
  async () => {
    const shouldFocusProvince = Boolean(provinceFilterState.value?.value)
    try {
      if (mapViewMode.value === 'heatmap' || mapViewMode.value === 'both') {
        await fetchHeatmapData()
      }
      if (mapViewMode.value !== 'heatmap' || !isBlueMenu.value) {
        await refreshMapData({ fitBounds: true }).catch(error => {
          console.error('Failed to refresh map data after province change', error)
        })
      }
    } finally {
      if (shouldFocusProvince) {
        focusOnSelectedProvinceFilter()
      } else {
        resetMapView()
      }
    }
  },
  { deep: true }
)

watch(
  locationFilterState,
  async () => {
    if (mapViewMode.value === 'heatmap' && isBlueMenu.value) {
      // Heatmap doesn't use location filter, so only refresh markers if visible
      if (mapViewMode.value === 'both') {
        await refreshMapData({ fitBounds: true }).catch(error => {
          console.error('Failed to refresh map data after location change', error)
        })
      }
      return
    }

    await refreshMapData({ fitBounds: true }).catch(error => {
      console.error('Failed to refresh map data after location change', error)
    })
  },
  { deep: true }
)

watch(
  violationTypeFilterState,
  async () => {
    // Only apply violation type filter for ODOL, not Blue
    if (!isBlueMenu.value && (mapViewMode.value === 'heatmap' || mapViewMode.value === 'both')) {
      await fetchHeatmapData()
    }
  },
  { deep: true }
)

watch(
  dataSourceFilterState,
  async () => {
    if (!isBlueMenu.value && (mapViewMode.value === 'heatmap' || mapViewMode.value === 'both')) {
      await fetchHeatmapData()
    }
  },
  { deep: true }
)

onBeforeUnmount(() => {
  // Clear debounce timer
  if (debounceRefreshTimer) {
    clearTimeout(debounceRefreshTimer)
    debounceRefreshTimer = null
  }
  
  if (uppkbClusterLayer && mapInstance) {
    uppkbClusterLayer.clearLayers()
    mapInstance.removeLayer(uppkbClusterLayer)
  }
  if (wimPuClusterLayer && mapInstance) {
    wimPuClusterLayer.clearLayers()
    mapInstance.removeLayer(wimPuClusterLayer)
  }
  resetBlueChoroplethState()

  uppkbClusterLayer = null
  wimPuClusterLayer = null
  uppkbIconCache = {}
  wimPuIconCache = {}
  wimUppkbIconCache = {}

  if (mapInstance) {
    mapInstance.off('moveend', updateAllClusterLayers)
    mapInstance.off('zoomend', updateAllClusterLayers)
    mapInstance.remove()
    mapInstance = null
  }

  Leaflet = null
  uppkbClusterIndex = null
  wimPuClusterIndex = null
})
</script>

<template>
  <div :class="rootClass">
    <div ref="mapRoot" :class="mapClass" />
    
    <!-- Loading Overlay -->
    <Transition name="fade">
      <div v-if="isLoading || heatmapLoading" class="map-loading-overlay">
        <div class="loading-content">
          <div class="loading-spinner"></div>
          <p class="loading-text">{{ isLoading ? 'Memuat peta...' : 'Memuat data heatmap...' }}</p>
          <div class="loading-bar" v-if="isLoading">
            <div class="loading-progress" :style="{ width: `${loadingProgress}%` }"></div>
          </div>
        </div>
      </div>
    </Transition>
    
    <!-- Control Toggle Button -->
    <Transition name="slide-fade">
      <button 
        v-if="layerControlsEnabled && !isLoading && !isBlueMenu"
        @click="showControls = !showControls"
        class="controls-toggle"
        :title="showControls ? 'Hide Controls' : 'Show Controls'"
      >
        <div class="controls-toggle__content">
          <svg v-if="showControls" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M12 1v6m0 6v6m0-12a3 3 0 0 0 0 6m0-6a3 3 0 0 1 0 6"></path>
            <line x1="2" y1="12" x2="6" y2="12"></line>
            <line x1="18" y1="12" x2="22" y2="12"></line>
          </svg>
        </div>
      </button>
    </Transition>
    
    <!-- Layer Controls Panel -->
    <Transition name="slide-left">
      <div v-if="layerControlsEnabled && !isLoading && showControls && !isBlueMenu" class="control-panel">
        <div class="control-panel__header">
          <h3 class="control-panel__title">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
              <line x1="12" y1="22.08" x2="12" y2="12"></line>
            </svg>
            Layer Controls
          </h3>
          <button 
            @click="showControls = false"
            class="control-panel__close"
            title="Close Panel"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        
        <!-- Map View Mode Selector / Blue Heatmap Filters -->
        <template v-if="!isBlueMenu">
          <div class="control-panel__section">
            <h4 class="control-panel__section-title">Mode Tampilan</h4>
            <div class="heatmap-filter">
              <select 
                v-model="mapViewMode" 
                class="heatmap-select"
              >
                <option 
                  v-for="option in mapViewOptions" 
                  :key="option.value" 
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
            </div>
          </div>
          
          <!-- Heatmap Type Filter (only visible when heatmap mode is selected) -->
          <template v-if="mapViewMode === 'heatmap' || mapViewMode === 'both'">
            <div class="control-panel__section">
              <h4 class="control-panel__section-title">Filter Tipe Heatmap</h4>
              <div class="heatmap-filter">
                <select 
                  v-model="selectedHeatmapType" 
                  class="heatmap-select"
                  :disabled="heatmapLoading"
                >
                  <option 
                    v-for="option in heatmapTypeOptions" 
                    :key="option.value" 
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select>
                <div v-if="heatmapLoading" class="heatmap-loading">
                  <div class="loading-spinner-small"></div>
                  <span>Loading heatmap...</span>
                </div>
              </div>
            </div>
          </template>
          
          <div class="control-panel__divider"></div>
        </template>
        <template v-else>
          <div class="control-panel__section">
            <h4 class="control-panel__section-title">Status Heatmap</h4>
            <div class="heatmap-filter">
              <select 
                v-model="blueHeatmapStatus" 
                class="heatmap-select"
                :disabled="heatmapLoading"
              >
                <option 
                  v-for="option in blueHeatmapStatusOptions" 
                  :key="option.value" 
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
              <div v-if="heatmapLoading" class="heatmap-loading">
                <div class="loading-spinner-small"></div>
                <span>Memuat heatmap...</span>
              </div>
            </div>
          </div>
          
          <div class="control-panel__divider"></div>
        </template>

        <!-- Regular controls (shown in markers mode or both mode) -->
        <template v-if="mapViewMode === 'markers' || mapViewMode === 'both'">
        <div class="control-panel__section">
          <h4 class="control-panel__section-title">Status Operasional</h4>
          <div class="status-filter">
            <button
              v-for="option in statusFilterOptions"
              :key="option.value"
              type="button"
              @click="statusFilter = option.value"
              :class="['status-filter__button', { active: statusFilter === option.value }]"
            >
              <span class="status-filter__label">{{ option.label }}</span>
              <span class="status-filter__count">{{ getStatusCount(option.value) }}</span>
            </button>
          </div>
          <!-- <div class="status-filter__legend">
            <div class="legend-pair">
              <span class="status-dot status-on"></span>
              <span class="legend-text">Beroperasi</span>
            </div>
            <div class="legend-pair">
              <span class="status-dot status-off"></span>
              <span class="legend-text">Tidak beroperasi</span>
            </div>
          </div> -->
        </div>

        <div class="control-panel__divider"></div>

        <div class="control-panel__section">
          <h4 class="control-panel__section-title">Marker Layers</h4>
          <div class="layer-controls">
            <button
              @click="toggleLayer('uppkb')"
              :class="['layer-toggle', { active: layerVisibility.uppkb }]"
              title="Toggle JTO UPPKB & WIM UPPKB markers"
            >
              <div class="layer-toggle__header">
                <span class="layer-indicator uppkb">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="3" width="18" height="14" rx="2"></rect>
                    <line x1="7" y1="7" x2="17" y2="7"></line>
                    <line x1="7" y1="11" x2="17" y2="11"></line>
                  </svg>
                </span>
                <div class="layer-text">
                  <span class="layer-label">JTO UPPKB & WIM UPPKB</span>
                  <span class="layer-desc">{{ markerStats.uppkb }} lokasi</span>
                </div>
              </div>
              <div class="layer-toggle__stats">
                <span class="status-chip on">Aktif {{ getLayerStats('uppkb').operational }}</span>
                <span class="status-chip off">Off {{ getLayerStats('uppkb').nonOperational }}</span>
              </div>
            </button>
            
            <button
              @click="toggleLayer('wimPu')"
              :class="['layer-toggle', { active: layerVisibility.wimPu }]"
            title="Toggle WIM PU & BUJT markers"
            >
              <div class="layer-toggle__header">
                <span class="layer-indicator wim-pu">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="3"></circle>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.65 1.65 0 0 0 15 19.4"></path>
                    <path d="M4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6"></path>
                    <path d="M15 4.6a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9"></path>
                    <path d="M9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15"></path>
                  </svg>
                </span>
                <div class="layer-text">
                  <span class="layer-label">WIM PU & BUJT</span>
                  <span class="layer-desc">{{ markerStats.wimPu }} lokasi</span>
                </div>
              </div>
              <div class="layer-toggle__stats">
                <span class="status-chip on">Aktif {{ getLayerStats('wimPu').operational }}</span>
                <span class="status-chip off">Off {{ getLayerStats('wimPu').nonOperational }}</span>
              </div>
            </button>
          </div>
        </div>

        <div class="control-panel__divider"></div>

        <div class="control-panel__section">
          <h4 class="control-panel__section-title">Map Actions</h4>
          <div class="action-buttons">
            <button 
              @click="fitAllMarkers"
              class="action-button"
              title="Fit all markers in view"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
              </svg>
              Fit to Markers
            </button>
            
            <button 
              @click="resetMapView"
              class="action-button"
              title="Reset to default view"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="1 4 1 10 7 10"></polyline>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
              </svg>
              Reset View
            </button>

            <button 
              v-if="isBlueMenu"
              @click="showLegend = !showLegend"
              class="action-button"
              :title="showLegend ? 'Sembunyikan Legend' : 'Tampilkan Legend'"
            >
              <svg v-if="showLegend" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                <line x1="1" y1="1" x2="23" y2="23"></line>
              </svg>
              <svg v-else xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
              {{ showLegend ? 'Sembunyikan' : 'Tampilkan' }} Legend
            </button>
          </div>
        </div>
        </template>

        <!-- <Transition name="expand">
          <div v-if="showLegend" class="control-panel__section">
            <h4 class="control-panel__section-title">Map Legend</h4>
            <div class="legend">
              <div class="legend-item">
                <div class="legend-icon uppkb"></div>
                <div class="legend-text">
                  <span class="legend-label">JTO UPPKB</span>
                  <span class="legend-desc">Unit Penimbangan Kendaraan Bermotor</span>
                </div>
              </div>
              
              <div class="legend-item">
                <div class="legend-icon wim-pu"></div>
                <div class="legend-text">
                  <span class="legend-label">WIM PU & BUJT</span>
                  <span class="legend-desc">Weigh-In-Motion Kementerian PUPR</span>
                </div>
              </div>
              
              <div class="legend-item">
                <div class="legend-icon wim-uppkb"></div>
                <div class="legend-text">
                  <span class="legend-label">WIM UPPKB</span>
                  <span class="legend-desc">WIM Terintegrasi UPPKB</span>
                </div>
              </div>

              <div class="legend-item">
                <div class="legend-icon cluster"></div>
                <div class="legend-text">
                  <span class="legend-label">Cluster</span>
                  <span class="legend-desc">Klik untuk memperbesar area</span>
                </div>
              </div>
            </div>
          </div>
        </Transition> -->

     
      </div>
    </Transition>

    <!-- Layer Toggles Bar (Bottom Horizontal) for non-Blue menu -->
    <Transition name="slide-up">
      <div v-if="!isLoading && !isBlueMenu" class="layer-toggles-bar">
        <div v-if="mapViewOptions.length" class="view-mode-controls">
          <button
            type="button"
            class="view-mode-toggle-btn"
            :class="{ active: showViewModeFilters }"
            @click="showViewModeFilters = !showViewModeFilters"
            :title="showViewModeFilters ? 'Sembunyikan mode tampilan' : 'Tampilkan mode tampilan'"
          >
            <svg v-if="showViewModeFilters" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
            <svg v-else xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="18 15 12 9 6 15"></polyline>
            </svg>
            <span>{{ showViewModeFilters ? 'Sembunyikan Mode' : 'Tampilkan Mode' }}</span>
          </button>

          <Transition name="fade">
            <div v-if="showViewModeFilters" class="toggle-group view-mode-toggle-group">
              <button
                v-for="option in mapViewOptions"
                :key="option.value"
                @click="mapViewMode = option.value"
                :class="['view-mode-chip', { active: mapViewMode === option.value }]"
                :title="option.label"
              >
                <svg
                  v-if="option.value === 'markers'"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
                <svg
                  v-else-if="option.value === 'heatmap'"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <rect x="3" y="3" width="7" height="7"></rect>
                  <rect x="14" y="3" width="7" height="7"></rect>
                  <rect x="14" y="14" width="7" height="7"></rect>
                  <rect x="3" y="14" width="7" height="7"></rect>
                </svg>
                <svg
                  v-else
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <circle cx="12" cy="12" r="10"></circle>
                  <circle cx="12" cy="12" r="6"></circle>
                  <circle cx="12" cy="12" r="2"></circle>
                </svg>
                <span>{{ option.label }}</span>
              </button>
            </div>
          </Transition>
        </div>

        <div v-if="mapViewOptions.length" class="toggles-divider"></div>

        <!-- Layer Toggles -->
        <div class="toggle-group">
          <button
            @click="toggleLayer('uppkb')"
            :class="['layer-toggle-chip', { active: layerVisibility.uppkb }]"
            title="Toggle JTO UPPKB & WIM UPPKB"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="14" rx="2"></rect>
              <line x1="7" y1="7" x2="17" y2="7"></line>
              <line x1="7" y1="11" x2="17" y2="11"></line>
            </svg>
            <span>JTO UPPKB & WIM UPPKB</span>
            <span class="badge">{{ markerStats.uppkb }}</span>
          </button>
          
          <button
            @click="toggleLayer('wimPu')"
            :class="['layer-toggle-chip', { active: layerVisibility.wimPu }]"
            title="Toggle WIM PU & BUJT"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3"></circle>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.65 1.65 0 0 0 15 19.4"></path>
              <path d="M4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6"></path>
              <path d="M15 4.6a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9"></path>
              <path d="M9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15"></path>
            </svg>
            <span>WIM PU & BUJT</span>
            <span class="badge">{{ markerStats.wimPu }}</span>
          </button>
        </div>
      </div>
    </Transition>

    <!-- Blue Legend Card with Toggle -->
    <Transition name="fade">
      <div v-if="isBlueMenu && heatmapLegendStats" class="heatmap-legend-card">
        <div class="heatmap-legend-card__header">
          <h4 class="heatmap-legend-card__title">Legend</h4>
          <button 
            @click="showLegend = !showLegend"
            class="legend-toggle-btn"
            :title="showLegend ? 'Sembunyikan' : 'Tampilkan'"
          >
            <svg v-if="showLegend" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
              <line x1="1" y1="1" x2="23" y2="23"></line>
            </svg>
            <svg v-else xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
        </div>
        
        <Transition name="expand">
          <div v-if="showLegend" class="heatmap-legend-card__content">
            <div class="heatmap-legend-card__filter" v-if="blueLegendFilterOptions.length">
              <button
                v-for="option in blueLegendFilterOptions"
                :key="option.value"
                type="button"
                class="legend-filter__btn"
                :class="{ active: blueHeatmapStatus === option.value, loading: heatmapLoading }"
                @click="setBlueLegendStatus(option.value)"
              >
                {{ option.label }}
              </button>
            </div>
            <div v-if="blueLegendBuckets.length" class="heatmap-legend-card__list">
              <div
                v-for="bucket in blueLegendBuckets"
                :key="bucket.label"
                class="heatmap-legend-item"
              >
                <span
                  class="heatmap-legend-item__color"
                  :style="{ backgroundColor: bucket.color }"
                ></span>
                <span class="heatmap-legend-item__label">{{ bucket.percentageLabel || bucket.label }}</span>
              </div>
              <div class="heatmap-legend-item heatmap-legend-item--muted">
                <span
                  class="heatmap-legend-item__color heatmap-legend-item__color--muted"
                  :style="{ backgroundColor: BLUE_NO_DATA_COLOR }"
                ></span>
                <span class="heatmap-legend-item__label">Belum ada data BLU-E</span>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>

    <!-- Detail Sidebar -->
    <Transition name="slide-right">
      <div v-if="showDetailSidebar" class="detail-sidebar">
        <div class="detail-sidebar__header">
          <h3 class="detail-sidebar__title">Detail Lokasi</h3>
          <button 
            @click="showDetailSidebar = false"
            class="detail-sidebar__close"
            title="Close Details"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div class="detail-sidebar__content" v-if="selectedMarkerData">
          <!-- UPPKB Details -->
          <div v-if="selectedMarkerType === 'uppkb'" class="detail-data">
            <h4 class="data-title">{{ selectedMarkerData.nama || 'UPPKB' }}</h4>
            
            <div class="data-list">
              <div class="data-item" v-if="selectedMarkerData.kode">
                <span class="data-key">Kode UPPKB</span>
                <span class="data-value">{{ selectedMarkerData.kode }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.provinsi_nama">
                <span class="data-key">Provinsi</span>
                <span class="data-value">{{ selectedMarkerData.provinsi_nama }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.kota_kab_nama">
                <span class="data-key">Kota/Kabupaten</span>
                <span class="data-value">{{ selectedMarkerData.kota_kab_nama }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.alamat || selectedMarkerData.alamat_uppkb">
                <span class="data-key">Alamat</span>
                <span class="data-value">{{ selectedMarkerData.alamat || selectedMarkerData.alamat_uppkb }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.is_operasi != null">
                <span class="data-key">Status Operasional</span>
                <span class="data-value">{{ selectedMarkerData.is_operasi == 1 ? 'Beroperasi' : 'Tidak Beroperasi' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.tahun_diresmikan">
                <span class="data-key">Tahun Diresmikan</span>
                <span class="data-value">{{ selectedMarkerData.tahun_diresmikan }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.kapasitas_timbangan">
                <span class="data-key">Kapasitas Timbangan</span>
                <span class="data-value">{{ selectedMarkerData.kapasitas_timbangan }} ton</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.is_wim != null">
                <span class="data-key">Integrasi WIM</span>
                <span class="data-value">{{ selectedMarkerData.is_wim == 1 ? 'Terintegrasi' : 'Belum Terintegrasi' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.is_lhr != null">
                <span class="data-key">Integrasi LHR</span>
                <span class="data-value">{{ selectedMarkerData.is_lhr == 1 ? 'Terintegrasi' : 'Belum Terintegrasi' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.has_cctv != null">
                <span class="data-key">CCTV</span>
                <span class="data-value">{{ selectedMarkerData.has_cctv ? 'Tersedia' : 'Tidak Tersedia' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.last_date_sync">
                <span class="data-key">Terakhir Sync</span>
                <span class="data-value">{{ formatDate(selectedMarkerData.last_date_sync) }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.sync_at">
                <span class="data-key">Update Sistem</span>
                <span class="data-value">{{ formatDate(selectedMarkerData.sync_at) }}</span>
              </div>
            </div>
          </div>

          <!-- WIM PU Details -->
          <div v-else-if="selectedMarkerType === 'wimPu'" class="detail-data">
            <h4 class="data-title">{{ selectedMarkerData.nama_lokasi || 'Lokasi WIM' }}</h4>
            
            <div class="data-list">
              <div class="data-item" v-if="selectedMarkerData.ruas">
                <span class="data-key">Ruas Jalan</span>
                <span class="data-value">{{ selectedMarkerData.ruas }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.tipe">
                <span class="data-key">Tipe WIM</span>
                <span class="data-value">{{ formatWimType(selectedMarkerData.tipe) }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.status_operasional || selectedMarkerData.status">
                <span class="data-key">Status Operasional</span>
                <span class="data-value">{{ formatWimStatus(selectedMarkerData.status_operasional || selectedMarkerData.status) }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.latitude">
                <span class="data-key">Latitude</span>
                <span class="data-value">{{ selectedMarkerData.latitude }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.longitude">
                <span class="data-key">Longitude</span>
                <span class="data-value">{{ selectedMarkerData.longitude }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.link_cctv">
                <span class="data-key">Link CCTV</span>
                <span class="data-value">
                  <a :href="selectedMarkerData.link_cctv" target="_blank" class="cctv-link">Lihat CCTV</a>
                </span>
              </div>
            </div>
          </div>

          <!-- WIM UPPKB Details -->
          <div v-else-if="selectedMarkerType === 'wimUppkb'" class="detail-data">
            <h4 class="data-title">{{ selectedMarkerData.nama || selectedMarkerData.nama_lokasi || 'Lokasi WIM UPPKB' }}</h4>
            
            <div class="data-list">
              <div class="data-item" v-if="selectedMarkerData.kode">
                <span class="data-key">Kode</span>
                <span class="data-value">{{ selectedMarkerData.kode }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.provinsi_nama">
                <span class="data-key">Provinsi</span>
                <span class="data-value">{{ selectedMarkerData.provinsi_nama }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.kota_kab_nama">
                <span class="data-key">Kota/Kabupaten</span>
                <span class="data-value">{{ selectedMarkerData.kota_kab_nama }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.alamat">
                <span class="data-key">Alamat</span>
                <span class="data-value">{{ selectedMarkerData.alamat }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.is_operasi != null">
                <span class="data-key">Status Operasional</span>
                <span class="data-value">{{ selectedMarkerData.is_operasi == 1 ? 'Beroperasi' : 'Tidak Beroperasi' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.has_wim != null">
                <span class="data-key">WIM</span>
                <span class="data-value">{{ selectedMarkerData.has_wim ? 'Tersedia' : 'Tidak Tersedia' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.has_lhr != null">
                <span class="data-key">LHR</span>
                <span class="data-value">{{ selectedMarkerData.has_lhr ? 'Tersedia' : 'Tidak Tersedia' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.has_cctv != null">
                <span class="data-key">CCTV</span>
                <span class="data-value">{{ selectedMarkerData.has_cctv ? 'Tersedia' : 'Tidak Tersedia' }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.last_date_sync">
                <span class="data-key">Terakhir Sync</span>
                <span class="data-value">{{ formatDate(selectedMarkerData.last_date_sync) }}</span>
              </div>
              <div class="data-item" v-if="selectedMarkerData.sync_at">
                <span class="data-key">Update Sistem</span>
                <span class="data-value">{{ formatDate(selectedMarkerData.sync_at) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* Transitions */
.slide-fade-enter-active,
.slide-fade-leave-active {
  transition: all 0.3s ease;
}

.slide-fade-enter-from,
.slide-fade-leave-to {
  opacity: 0;
  transform: translateX(-10px);
}

.slide-left-enter-active,
.slide-left-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.slide-left-enter-from,
.slide-left-leave-to {
  opacity: 0;
  transform: translateX(-100%);
}

.slide-right-enter-active,
.slide-right-leave-active {
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.slide-right-enter-from,
.slide-right-leave-to {
  opacity: 0;
  transform: translateX(100%);
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.slide-up-enter-from,
.slide-up-leave-to {
  opacity: 0;
  transform: translateY(20px);
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.3s ease;
  overflow: hidden;
}

.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  max-height: 0;
}

.expand-enter-to,
.expand-leave-from {
  opacity: 1;
  max-height: 500px;
}

/* Loading Overlay */
.map-loading-overlay {
  position: absolute;
  inset: 0;
  background: rgba(3, 7, 18, 0.85);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  border-radius: inherit;
}

.loading-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.loading-spinner {
  width: 48px;
  height: 48px;
  border: 4px solid rgba(56, 189, 248, 0.2);
  border-top-color: #38bdf8;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.loading-text {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: rgba(241, 245, 249, 0.9);
  letter-spacing: 0.05em;
}

.loading-bar {
  width: 200px;
  height: 4px;
  background: rgba(56, 189, 248, 0.15);
  border-radius: 999px;
  overflow: hidden;
}

.loading-progress {
  height: 100%;
  background: linear-gradient(90deg, #0ea5e9, #38bdf8, #22d3ee);
  border-radius: 999px;
  transition: width 0.3s ease;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Control Toggle Button */
.controls-toggle {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 600;
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(8, 23, 39, 0.95), rgba(5, 15, 28, 0.95));
  border: 1.5px solid rgba(56, 189, 248, 0.35);
  border-radius: 10px;
  color: rgba(125, 211, 252, 0.95);
  cursor: pointer;
  transition: all 0.25s ease;
  backdrop-filter: blur(12px);
  box-shadow: 0 4px 16px rgba(6, 182, 212, 0.25);
}

.controls-toggle:hover {
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(6, 182, 212, 0.15));
  border-color: rgba(56, 189, 248, 0.55);
  color: rgba(186, 230, 253, 0.98);
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(6, 182, 212, 0.35);
}

.controls-toggle:active {
  transform: translateY(0);
  box-shadow: 0 2px 8px rgba(6, 182, 212, 0.3);
}

.controls-toggle__content {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  z-index: 1;
}

.controls-toggle svg {
  transition: transform 0.25s ease;
}

.controls-toggle:hover svg {
  transform: scale(1.1);
}

.heatmap-legend-card {
  position: absolute;
  left: 20px;
  bottom: 24px;
  z-index: 450;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid rgba(56, 189, 248, 0.35);
  background: linear-gradient(135deg, rgba(9, 20, 40, 0.97), rgba(15, 23, 42, 0.97));
  box-shadow: 0 14px 35px rgba(2, 6, 23, 0.6);
  min-width: 240px;
  pointer-events: auto;
}

.heatmap-legend-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-bottom: 0;
}

.heatmap-legend-card__title {
  font-size: 0.8rem;
  font-weight: 700;
  color: #e0f2fe;
  letter-spacing: 0.02em;
  margin: 0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  text-transform: uppercase;
}

.heatmap-legend-card__content {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(56, 189, 248, 0.15);
}

.legend-toggle-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid rgba(56, 189, 248, 0.25);
  background: rgba(14, 165, 233, 0.1);
  cursor: pointer;
  transition: all 0.2s ease;
  color: #38bdf8;
  flex-shrink: 0;
}

.legend-toggle-btn:hover {
  border-color: rgba(56, 189, 248, 0.5);
  background: rgba(14, 165, 233, 0.2);
  transform: scale(1.08);
  color: #7dd3fc;
  box-shadow: 0 2px 8px rgba(56, 189, 248, 0.2);
}

.legend-toggle-btn:active {
  transform: scale(0.95);
}

.legend-toggle-btn svg {
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.2));
}

.heatmap-legend-card__subtitle {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: rgba(226, 232, 240, 0.75);
}

.heatmap-legend-card__status {
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(96, 165, 250, 0.35);
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(14, 116, 144, 0.25));
  color: #bae6fd;
  font-weight: 600;
}

.heatmap-legend-card__list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.heatmap-legend-card__filter {
  margin-bottom: 12px;
  display: flex;
  gap: 6px;
  padding: 4px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.5);
  border: 1px solid rgba(59, 130, 246, 0.12);
}

.legend-filter__btn {
  flex: 1;
  padding: 5px 6px;
  border-radius: 6px;
  border: 1px solid rgba(59, 130, 246, 0.15);
  background: transparent;
  color: rgba(226, 232, 240, 0.8);
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  transition: all 0.2s ease;
  cursor: pointer;
}

.legend-filter__btn:hover:not(:disabled) {
  border-color: rgba(59, 130, 246, 0.4);
  color: #f8fafc;
  background: rgba(59, 130, 246, 0.08);
}

.legend-filter__btn.active {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.25), rgba(14, 165, 233, 0.2));
  border-color: rgba(59, 130, 246, 0.6);
  color: #fff;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.3);
}

.legend-filter__btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.heatmap-legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.72rem;
  color: rgba(226, 232, 240, 0.92);
  padding: 2px 0;
}

.heatmap-legend-item--muted {
  color: rgba(148, 163, 184, 0.85);
}

.heatmap-legend-item__color {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border: 1px solid rgba(15, 23, 42, 0.3);
  box-shadow: 0 2px 6px rgba(2, 6, 23, 0.3);
  flex-shrink: 0;
}

.heatmap-legend-item__color--muted {
  border-color: rgba(148, 163, 184, 0.45);
  box-shadow: none;
}

.heatmap-legend-item__label {
  flex: 1;
}

.heatmap-legend-card__bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  font-size: 0.78rem;
  color: rgba(226, 232, 240, 0.9);
}

.heatmap-legend-card__bar span {
  min-width: 48px;
  text-align: center;
}

.heatmap-legend-card__gradient {
  flex: 1;
  height: 8px;
  border-radius: 8px;
  background: linear-gradient(90deg, #cfe5ff 0%, #6eb0ff 25%, #3d7fe0 50%, #1d4bb8 75%, #102a70 100%);
  border: 1px solid rgba(148, 163, 184, 0.35);
}

.heatmap-legend-card__notes {
  margin-top: 12px;
  display: flex;
  gap: 16px;
  font-size: 0.75rem;
  color: rgba(203, 213, 225, 0.85);
}

.heatmap-legend-note {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.heatmap-legend-note strong {
  font-size: 0.95rem;
  font-weight: 600;
  color: #f8fafc;
}

/* Control Panel */
.control-panel {
  position: absolute;
  top: 16px;
  left: 68px;
  z-index: 500;
  width: 320px;
  max-height: calc(100% - 32px);
  background: linear-gradient(135deg, rgba(8, 23, 39, 0.97), rgba(5, 15, 28, 0.97));
  border: 1px solid rgba(56, 189, 248, 0.25);
  border-radius: 16px;
  box-shadow: 0 8px 32px rgba(6, 182, 212, 0.2);
  backdrop-filter: blur(12px);
  overflow-y: auto;
  overflow-x: hidden;
}

.control-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid rgba(56, 189, 248, 0.15);
  position: sticky;
  top: 0;
  background: rgba(8, 23, 39, 0.98);
  backdrop-filter: blur(8px);
  z-index: 10;
}

.control-panel__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: rgba(165, 243, 252, 0.95);
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.control-panel__close {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: 6px;
  color: rgba(226, 232, 240, 0.8);
  cursor: pointer;
  transition: all 0.2s ease;
}

.control-panel__close:hover {
  background: rgba(239, 68, 68, 0.15);
  border-color: rgba(248, 113, 113, 0.4);
  color: rgba(252, 165, 165, 0.95);
}

.control-panel__section {
  padding: 16px;
}

.control-panel__section-title {
  margin: 0 0 12px 0;
  font-size: 11px;
  font-weight: 600;
  color: rgba(148, 163, 184, 0.9);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.control-panel__divider {
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(56, 189, 248, 0.2), transparent);
  margin: 0 16px;
}

.control-panel__footer {
  padding: 12px 16px;
  border-top: 1px solid rgba(56, 189, 248, 0.15);
  background: rgba(5, 15, 28, 0.6);
}

.status-filter {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.status-filter__button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 14px 8px;
  border-radius: 12px;
  border: 1.5px solid rgba(56, 189, 248, 0.2);
  background: rgba(15, 23, 42, 0.6);
  color: rgba(226, 232, 240, 0.9);
  cursor: pointer;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  gap: 6px;
  position: relative;
  overflow: hidden;
}

.status-filter__button::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.1), rgba(6, 182, 212, 0.05));
  opacity: 0;
  transition: opacity 0.25s ease;
}

.status-filter__button:hover::before {
  opacity: 1;
}

.status-filter__button.active {
  border-color: rgba(56, 189, 248, 0.6);
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.25), rgba(6, 182, 212, 0.15));
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  transform: translateY(-2px);
}

.status-filter__button:hover {
  border-color: rgba(56, 189, 248, 0.4);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.15);
}

.status-filter__button.active:hover {
  transform: translateY(-2px);
}

.status-filter__label {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  color: rgba(148, 163, 184, 0.85);
  letter-spacing: 0.08em;
  position: relative;
  z-index: 1;
}

.status-filter__button.active .status-filter__label {
  color: rgba(186, 230, 253, 0.95);
}

.status-filter__count {
  font-size: 22px;
  font-weight: 700;
  color: rgba(241, 245, 249, 0.95);
  line-height: 1;
  position: relative;
  z-index: 1;
}

.status-filter__button.active .status-filter__count {
  color: rgba(255, 255, 255, 0.98);
}

.status-filter__legend {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(56, 189, 248, 0.1);
}

.legend-pair {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.legend-text {
  font-size: 11px;
  color: rgba(148, 163, 184, 0.9);
  font-weight: 500;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
}

.status-dot.status-on {
  background: #22c55e;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.5);
}

.status-dot.status-off {
  background: #ef4444;
  box-shadow: 0 0 8px rgba(239, 68, 68, 0.4);
}

/* Layer Controls */
.layer-controls {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.layer-toggle {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 14px;
  background: rgba(8, 23, 39, 0.5);
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: 10px;
  color: rgba(226, 232, 240, 0.9);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  width: 100%;
}

.layer-toggle:hover {
  background: rgba(14, 165, 233, 0.1);
  border-color: rgba(56, 189, 248, 0.35);
  transform: translateX(2px);
}

.layer-toggle.active {
  background: rgba(14, 165, 233, 0.18);
  border-color: rgba(56, 189, 248, 0.45);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12);
}

.layer-toggle:not(.active) {
  opacity: 0.6;
}

.layer-toggle:not(.active):hover {
  opacity: 0.85;
}

.layer-toggle__header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.layer-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.layer-desc {
  font-size: 11px;
  text-transform: none;
  color: rgba(148, 163, 184, 0.95);
  letter-spacing: 0.01em;
  text-align: left;
}

.layer-toggle__stats {
  display: flex;
  gap: 8px;
}

.status-chip {
  flex: 1;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  padding: 6px 8px;
  border-radius: 999px;
  border: 1px solid transparent;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.status-chip.on {
  background: rgba(34, 197, 94, 0.12);
  border-color: rgba(34, 197, 94, 0.35);
  color: rgba(187, 247, 208, 0.95);
}

.status-chip.off {
  background: rgba(248, 113, 113, 0.12);
  border-color: rgba(248, 113, 113, 0.35);
  color: rgba(254, 205, 211, 0.95);
}

.layer-indicator {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid currentColor;
  flex-shrink: 0;
}

.layer-indicator.uppkb {
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.9), rgba(56, 189, 248, 0.7));
  border-color: rgba(56, 189, 248, 0.8);
}

.layer-indicator.wim-pu {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.9), rgba(251, 191, 36, 0.7));
  border-color: rgba(251, 191, 36, 0.8);
}

.layer-indicator.wim-uppkb {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.9), rgba(45, 212, 191, 0.7));
  border-color: rgba(45, 212, 191, 0.8);
}

.layer-label {
  flex: 1;
  text-align: left;
  letter-spacing: 0.02em;
}

.layer-count {
  padding: 3px 10px;
  background: rgba(56, 189, 248, 0.15);
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: rgba(165, 243, 252, 0.95);
  margin-left: auto;
}

/* Action Buttons */
.action-buttons {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.action-button {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: rgba(14, 165, 233, 0.08);
  border: 1px solid rgba(56, 189, 248, 0.25);
  border-radius: 10px;
  color: rgba(165, 243, 252, 0.95);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  width: 100%;
}

.action-button:hover {
  background: rgba(14, 165, 233, 0.15);
  border-color: rgba(56, 189, 248, 0.4);
  transform: translateX(2px);
}

.action-button svg {
  flex-shrink: 0;
}

/* Legend */
.legend {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.legend-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.legend-icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid rgba(148, 163, 184, 0.3);
}

.legend-icon.uppkb {
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.3), rgba(56, 189, 248, 0.2));
  border-color: rgba(56, 189, 248, 0.5);
}

.legend-icon.wim-pu {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.3), rgba(251, 191, 36, 0.2));
  border-color: rgba(251, 191, 36, 0.5);
}

.legend-icon.wim-uppkb {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.3), rgba(45, 212, 191, 0.2));
  border-color: rgba(45, 212, 191, 0.5);
}

.legend-icon.cluster {
  background: radial-gradient(circle at 30% 30%, rgba(148, 163, 184, 0.4), rgba(100, 116, 139, 0.2));
  border-color: rgba(148, 163, 184, 0.5);
  font-size: 11px;
  font-weight: 800;
  color: rgba(241, 245, 249, 0.9);
}

.legend-icon.cluster::after {
  content: '15';
}

.legend-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.legend-label {
  font-size: 13px;
  font-weight: 700;
  color: rgba(226, 232, 240, 0.95);
}

.legend-desc {
  font-size: 11px;
  font-weight: 500;
  color: rgba(148, 163, 184, 0.85);
  line-height: 1.4;
}

/* Stats Summary */
.stats-summary {
  display: flex;
  gap: 12px;
}

.stat-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px;
  background: rgba(14, 165, 233, 0.08);
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: 10px;
}

.stat-label {
  font-size: 10px;
  font-weight: 600;
  color: rgba(148, 163, 184, 0.9);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.stat-value {
  font-size: 20px;
  font-weight: 800;
  color: rgba(56, 189, 248, 0.95);
  letter-spacing: -0.02em;
}

/* Scrollbar for control panel */
.control-panel::-webkit-scrollbar {
  width: 6px;
}

.control-panel::-webkit-scrollbar-track {
  background: rgba(8, 23, 39, 0.5);
  border-radius: 10px;
}

.control-panel::-webkit-scrollbar-thumb {
  background: rgba(56, 189, 248, 0.3);
  border-radius: 10px;
}

.control-panel::-webkit-scrollbar-thumb:hover {
  background: rgba(56, 189, 248, 0.5);
}

.leaflet-surface {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
}

.leaflet-surface::before,
.leaflet-surface::after {
  content: '';
  position: absolute;
  inset: -18%;
  pointer-events: none;
  mix-blend-mode: screen;
  opacity: 0.42;
  transition: opacity 0.6s ease;
}

.leaflet-surface::before {
  background:
    radial-gradient(circle at 25% 18%, rgba(34, 211, 238, 0.24) 0%, transparent 48%),
    radial-gradient(circle at 80% 22%, rgba(14, 165, 233, 0.2) 0%, transparent 44%),
    radial-gradient(circle at center, rgba(6, 182, 212, 0.16) 0%, transparent 58%);
}

.leaflet-surface::after {
  background:
    conic-gradient(from 110deg, rgba(6, 182, 212, 0.2), rgba(14, 165, 233, 0.12), transparent 55%, rgba(14, 165, 233, 0.16)),
    radial-gradient(circle at bottom, rgba(34, 211, 238, 0.14) 0%, transparent 60%);
  filter: blur(30px);
}

.leaflet-surface:hover::before,
.leaflet-surface:hover::after {
  opacity: 0.55;
}

:global(.leaflet-control-zoom a) {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.22), rgba(14, 165, 233, 0.16));
  border: 1px solid rgba(34, 211, 238, 0.32);
  color: rgba(255, 255, 255, 0.9);
  box-shadow: 0 4px 12px rgba(6, 182, 212, 0.18);
  transition: all 0.25s ease;
}

:global(.leaflet-control-zoom a:hover) {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.32), rgba(14, 165, 233, 0.22));
  color: #fff;
}

:global(.leaflet-container) {
  background: transparent;
  width: 100% !important;
  height: 100% !important;
}

:global(.leaflet-tile-pane) {
  filter: saturate(0.7) brightness(0.94) hue-rotate(-8deg);
}

:global(.leaflet-control-scale-line) {
  background: rgba(8, 23, 39, 0.85);
  color: rgba(255, 255, 255, 0.75);
  border: 1px solid rgba(34, 211, 238, 0.25);
  padding: 2px 8px;
  border-radius: 999px;
  box-shadow: 0 6px 20px rgba(6, 182, 212, 0.12);
}

:global(.uppkb-marker-icon) {
  transition: transform 0.2s ease, filter 0.2s ease;
}

:global(.uppkb-marker-icon.status-on) {
  filter: drop-shadow(0 8px 20px rgba(14, 165, 233, 0.45));
}

:global(.uppkb-marker-icon.status-off) {
  filter: grayscale(1) opacity(0.55) drop-shadow(0 6px 16px rgba(14, 165, 233, 0.25));
}

:global(.uppkb-marker-icon:hover) {
  transform: scale(1.15);
  filter: drop-shadow(0 12px 30px rgba(14, 165, 233, 0.65));
}

:global(.uppkb-marker__tooltip) {
  background: linear-gradient(135deg, rgba(8, 23, 39, 0.98), rgba(5, 15, 28, 0.98));
  border: 2px solid rgba(56, 189, 248, 0.5);
  color: rgba(240, 249, 255, 0.95);
  border-radius: 12px;
  padding: 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  box-shadow: 0 12px 32px rgba(14, 165, 233, 0.35), 0 0 0 1px rgba(56, 189, 248, 0.1);
  backdrop-filter: blur(12px);
}

:global(.uppkb-marker__tooltip .leaflet-tooltip-content) {
  margin: 0;
  padding: 0;
}

:global(.leaflet-tooltip.uppkb-marker__tooltip::before) {
  border-top-color: rgba(56, 189, 248, 0.5);
  border-width: 8px 8px 0;
}

:global(.leaflet-popup.uppkb-marker__popup .leaflet-popup-content-wrapper) {
  background: linear-gradient(135deg, rgba(7, 14, 24, 0.98), rgba(5, 10, 18, 0.98));
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(8, 47, 73, 0.5), 0 0 0 1px rgba(56, 189, 248, 0.1);
  padding: 0;
  backdrop-filter: blur(16px);
}

:global(.leaflet-popup.uppkb-marker__popup .leaflet-popup-content) {
  margin: 0;
  min-width: 320px;
}

:global(.leaflet-popup.uppkb-marker__popup .leaflet-popup-tip) {
  background: linear-gradient(135deg, rgba(7, 14, 24, 0.98), rgba(5, 10, 18, 0.98));
  border: 1px solid rgba(56, 189, 248, 0.3);
}

:global(.leaflet-popup.uppkb-marker__popup .leaflet-popup-close-button) {
  color: rgba(226, 232, 240, 0.8);
  font-size: 24px;
  padding: 8px 12px;
  transition: all 0.2s ease;
}

:global(.leaflet-popup.uppkb-marker__popup .leaflet-popup-close-button:hover) {
  color: rgba(248, 113, 113, 0.95);
}

/* Marker Popup Styles */
:global(.marker-popup) {
  color: rgba(226, 232, 240, 0.95);
}

:global(.marker-popup .popup-header) {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 18px 20px 16px;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.12), rgba(6, 182, 212, 0.08));
  border-bottom: 1px solid rgba(56, 189, 248, 0.15);
}

:global(.marker-popup .popup-icon) {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(6, 182, 212, 0.15));
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: rgba(165, 243, 252, 0.95);
}

:global(.marker-popup .popup-icon.uppkb) {
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.25), rgba(6, 182, 212, 0.15));
  border-color: rgba(56, 189, 248, 0.4);
}

:global(.marker-popup .popup-icon.wim-pu) {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.25), rgba(251, 191, 36, 0.15));
  border-color: rgba(251, 191, 36, 0.4);
  color: rgba(253, 224, 71, 0.95);
}

:global(.marker-popup .popup-icon.wim-uppkb) {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.25), rgba(45, 212, 191, 0.15));
  border-color: rgba(45, 212, 191, 0.4);
  color: rgba(167, 243, 208, 0.95);
}

:global(.marker-popup .popup-header-text) {
  flex: 1;
  min-width: 0;
}

:global(.marker-popup .popup-title) {
  margin: 0 0 6px 0;
  font-size: 16px;
  font-weight: 700;
  color: rgba(244, 250, 255, 0.98);
  line-height: 1.3;
}

:global(.marker-popup .popup-location) {
  margin: 0;
  font-size: 12px;
  color: rgba(165, 243, 252, 0.85);
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
}

:global(.marker-popup .popup-status) {
  margin: 16px 20px;
  padding: 10px 14px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

:global(.marker-popup .popup-status.operational) {
  background: rgba(34, 197, 94, 0.15);
  border: 1px solid rgba(34, 197, 94, 0.3);
  color: rgba(187, 247, 208, 0.95);
}

:global(.marker-popup .popup-status.non-operational) {
  background: rgba(239, 68, 68, 0.15);
  border: 1px solid rgba(248, 113, 113, 0.3);
  color: rgba(254, 202, 202, 0.95);
}

:global(.marker-popup .popup-address) {
  margin: 0 20px 16px;
  padding: 12px;
  background: rgba(8, 23, 39, 0.4);
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.6;
  color: rgba(203, 213, 225, 0.9);
  display: flex;
  align-items: flex-start;
  gap: 10px;
  border: 1px solid rgba(56, 189, 248, 0.1);
}

:global(.marker-popup .popup-address svg) {
  flex-shrink: 0;
  margin-top: 2px;
  color: rgba(56, 189, 248, 0.6);
}

:global(.marker-popup .popup-divider) {
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(56, 189, 248, 0.2), transparent);
  margin: 0 20px 16px;
}

:global(.marker-popup .popup-grid) {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 20px 16px;
}

:global(.marker-popup .popup-item) {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 12px;
  background: rgba(8, 23, 39, 0.3);
  border-radius: 10px;
  border: 1px solid rgba(56, 189, 248, 0.1);
  transition: all 0.2s ease;
}

:global(.marker-popup .popup-item:hover) {
  background: rgba(14, 165, 233, 0.08);
  border-color: rgba(56, 189, 248, 0.2);
}

:global(.marker-popup .popup-item .item-icon) {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: rgba(14, 165, 233, 0.15);
  border: 1px solid rgba(56, 189, 248, 0.25);
  color: rgba(165, 243, 252, 0.9);
}

:global(.marker-popup .popup-item .item-content) {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

:global(.marker-popup .popup-item .item-label) {
  font-size: 11px;
  font-weight: 600;
  color: rgba(148, 163, 184, 0.9);
  letter-spacing: 0.02em;
}

:global(.marker-popup .popup-item .item-value) {
  font-size: 13px;
  font-weight: 700;
  color: rgba(56, 189, 248, 0.95);
}

:global(.marker-popup .popup-badges) {
  display: flex;
  gap: 8px;
  padding: 0 20px 18px;
}

:global(.marker-popup .badge-item) {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

:global(.marker-popup .badge-item.active) {
  background: rgba(34, 197, 94, 0.15);
  border: 1px solid rgba(34, 197, 94, 0.3);
  color: rgba(187, 247, 208, 0.95);
}

:global(.marker-popup .badge-item.inactive) {
  background: rgba(100, 116, 139, 0.15);
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: rgba(148, 163, 184, 0.85);
}

.uppkb-popup__wrapper {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: rgba(226, 232, 240, 0.95);
}

.uppkb-popup__title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: rgba(244, 250, 255, 0.98);
}

.uppkb-popup__subtitle {
  margin: 0;
  font-size: 12px;
  color: rgba(165, 243, 252, 0.85);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.uppkb-popup__address {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: rgba(203, 213, 225, 0.9);
}

.uppkb-popup__meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
}

.uppkb-popup__meta-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
}

.uppkb-popup__meta-row dt {
  font-weight: 500;
  color: rgba(148, 163, 184, 0.9);
}

.uppkb-popup__meta-row dd {
  margin: 0;
  font-weight: 600;
  color: rgba(56, 189, 248, 0.9);
  text-align: right;
}

:global(.wim-pu-marker-icon) {
  transition: transform 0.2s ease, filter 0.2s ease;
}

:global(.wim-pu-marker-icon.status-on) {
  filter: drop-shadow(0 8px 20px rgba(251, 191, 36, 0.45));
}

:global(.wim-pu-marker-icon.status-off) {
  filter: grayscale(1) opacity(0.6) drop-shadow(0 6px 16px rgba(251, 191, 36, 0.3));
}

:global(.wim-pu-marker-icon:hover) {
  transform: scale(1.15);
  filter: drop-shadow(0 12px 30px rgba(251, 191, 36, 0.65));
}

:global(.wim-pu-marker__tooltip) {
  background: linear-gradient(135deg, rgba(28, 18, 0, 0.98), rgba(18, 12, 2, 0.98));
  border: 2px solid rgba(245, 158, 11, 0.5);
  color: rgba(255, 247, 237, 0.95);
  border-radius: 12px;
  padding: 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  box-shadow: 0 12px 32px rgba(245, 158, 11, 0.35), 0 0 0 1px rgba(251, 191, 36, 0.1);
  backdrop-filter: blur(12px);
}

:global(.wim-pu-marker__tooltip .leaflet-tooltip-content) {
  margin: 0;
  padding: 0;
}

:global(.leaflet-tooltip.wim-pu-marker__tooltip::before) {
  border-top-color: rgba(245, 158, 11, 0.5);
  border-width: 8px 8px 0;
}

:global(.leaflet-popup.wim-pu-marker__popup .leaflet-popup-content-wrapper) {
  background: linear-gradient(135deg, rgba(18, 12, 2, 0.98), rgba(12, 8, 1, 0.98));
  border: 1px solid rgba(245, 158, 11, 0.4);
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(120, 53, 15, 0.5), 0 0 0 1px rgba(251, 191, 36, 0.1);
  padding: 0;
  backdrop-filter: blur(16px);
}

:global(.leaflet-popup.wim-pu-marker__popup .leaflet-popup-content) {
  margin: 0;
  min-width: 320px;
}

:global(.leaflet-popup.wim-pu-marker__popup .leaflet-popup-tip) {
  background: linear-gradient(135deg, rgba(18, 12, 2, 0.98), rgba(12, 8, 1, 0.98));
  border: 1px solid rgba(245, 158, 11, 0.4);
}

:global(.leaflet-popup.wim-pu-marker__popup .leaflet-popup-close-button) {
  color: rgba(254, 215, 170, 0.8);
  font-size: 24px;
  padding: 8px 12px;
  transition: all 0.2s ease;
}

:global(.leaflet-popup.wim-pu-marker__popup .leaflet-popup-close-button:hover) {
  color: rgba(248, 113, 113, 0.95);
}

:global(.wim-pu-popup .popup-header) {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(251, 191, 36, 0.08));
  border-bottom-color: rgba(251, 191, 36, 0.15);
}

:global(.leaflet-popup.wim-uppkb-marker__popup .leaflet-popup-content-wrapper) {
  background: linear-gradient(135deg, rgba(2, 30, 29, 0.98), rgba(1, 20, 19, 0.98));
  border: 1px solid rgba(45, 212, 191, 0.4);
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(15, 118, 110, 0.5), 0 0 0 1px rgba(45, 212, 191, 0.1);
  padding: 0;
  backdrop-filter: blur(16px);
}

:global(.leaflet-popup.wim-uppkb-marker__popup .leaflet-popup-content) {
  margin: 0;
  min-width: 320px;
}

:global(.leaflet-popup.wim-uppkb-marker__popup .leaflet-popup-tip) {
  background: linear-gradient(135deg, rgba(2, 30, 29, 0.98), rgba(1, 20, 19, 0.98));
  border: 1px solid rgba(45, 212, 191, 0.4);
}

:global(.leaflet-popup.wim-uppkb-marker__popup .leaflet-popup-close-button) {
  color: rgba(204, 251, 241, 0.8);
  font-size: 24px;
  padding: 8px 12px;
  transition: all 0.2s ease;
}

:global(.leaflet-popup.wim-uppkb-marker__popup .leaflet-popup-close-button:hover) {
  color: rgba(248, 113, 113, 0.95);
}

:global(.wim-uppkb-popup .popup-header) {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(45, 212, 191, 0.08));
  border-bottom-color: rgba(45, 212, 191, 0.15);
}

:global(.wim-pu-marker-icon),
:global(.wim-uppkb-marker-icon) {
  transition: transform 0.2s ease, filter 0.2s ease;
}

:global(.wim-uppkb-marker-icon.status-on) {
  filter: drop-shadow(0 8px 20px rgba(16, 185, 129, 0.48));
}

:global(.wim-uppkb-marker-icon.status-off) {
  filter: grayscale(1) opacity(0.6) drop-shadow(0 6px 16px rgba(16, 185, 129, 0.3));
}

:global(.wim-uppkb-marker-icon:hover) {
  transform: scale(1.15);
  filter: drop-shadow(0 12px 30px rgba(16, 185, 129, 0.68));
}

:global(.wim-uppkb-marker__tooltip) {
  background: linear-gradient(135deg, rgba(4, 47, 46, 0.98), rgba(2, 30, 29, 0.98));
  border: 2px solid rgba(45, 212, 191, 0.5);
  color: rgba(214, 254, 242, 0.96);
  border-radius: 12px;
  padding: 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  box-shadow: 0 12px 32px rgba(16, 185, 129, 0.35), 0 0 0 1px rgba(45, 212, 191, 0.1);
  backdrop-filter: blur(12px);
}

:global(.wim-uppkb-marker__tooltip .leaflet-tooltip-content) {
  margin: 0;
  padding: 0;
}

:global(.leaflet-tooltip.wim-uppkb-marker__tooltip::before) {
  border-top-color: rgba(45, 212, 191, 0.5);
  border-width: 8px 8px 0;
}

/* Custom Tooltip Content */
:global(.custom-tooltip) {
  padding: 10px 12px;
  min-width: 180px;
}

:global(.custom-tooltip .tooltip-title) {
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.15);
  color: inherit;
}

:global(.custom-tooltip .tooltip-info) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 4px;
  font-size: 11px;
}

:global(.custom-tooltip .tooltip-label) {
  color: rgba(255, 255, 255, 0.7);
  font-weight: 500;
}

:global(.custom-tooltip .tooltip-value) {
  color: rgba(255, 255, 255, 0.95);
  font-weight: 700;
  text-align: right;
  flex-shrink: 0;
}

:global(.cluster-icon) {
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #f8fafc;
  font-weight: 700;
  font-size: 13px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.45);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

:global(.cluster-icon:hover) {
  transform: scale(1.1);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.65);
}

:global(.cluster-icon__inner) {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: inherit;
  border: 2px solid rgba(148, 163, 184, 0.35);
  font-weight: 800;
  letter-spacing: -0.02em;
}

:global(.cluster-icon--uppkb) {
  background: radial-gradient(circle at 30% 30%, rgba(14, 165, 233, 0.9), rgba(14, 116, 233, 0.52));
  border: 1px solid rgba(56, 189, 248, 0.55);
}

:global(.cluster-icon--uppkb .cluster-icon__inner) {
  border-color: rgba(165, 243, 252, 0.55);
}

:global(.cluster-icon--wim-pu) {
  background: radial-gradient(circle at 30% 30%, rgba(245, 158, 11, 0.9), rgba(217, 119, 6, 0.52));
  border: 1px solid rgba(251, 191, 36, 0.55);
}

:global(.cluster-icon--wim-pu .cluster-icon__inner) {
  border-color: rgba(251, 191, 36, 0.65);
}

:global(.cluster-icon--wim-uppkb) {
  background: radial-gradient(circle at 30% 30%, rgba(167, 243, 208, 0.95), rgba(20, 184, 166, 0.55));
  border: 1px solid rgba(94, 234, 212, 0.6);
}

:global(.cluster-icon--wim-uppkb .cluster-icon__inner) {
  border-color: rgba(153, 246, 228, 0.65);
}

:global(.cluster-icon--mixed) {
  background: radial-gradient(circle at 30% 30%, rgba(56, 189, 248, 0.9), rgba(14, 165, 233, 0.6));
  border: 1px solid rgba(56, 189, 248, 0.7);
}

:global(.cluster-icon--mixed .cluster-icon__inner) {
  border-color: rgba(165, 243, 252, 0.6);
  color: #ffffff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  font-weight: 800;
}

:global(.cluster-icon--inactive) {
  background: radial-gradient(circle at 30% 30%, rgba(148, 163, 184, 0.7), rgba(100, 116, 139, 0.5));
  border: 1px solid rgba(148, 163, 184, 0.6);
  opacity: 0.7;
}

:global(.cluster-icon--inactive .cluster-icon__inner) {
  border-color: rgba(203, 213, 225, 0.5);
  color: #ffffff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  font-weight: 800;
}

.wim-uppkb-popup__wrapper {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: rgba(209, 250, 229, 0.95);
}

.wim-uppkb-popup__title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: rgba(240, 253, 244, 0.98);
}

.wim-uppkb-popup__subtitle {
  margin: 0;
  font-size: 12px;
  color: rgba(167, 243, 208, 0.9);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.wim-uppkb-popup__address {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: rgba(204, 251, 241, 0.9);
}

.wim-uppkb-popup__meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
}

.wim-uppkb-popup__meta-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
}

.wim-uppkb-popup__meta-row dt {
  font-weight: 500;
  color: rgba(94, 234, 212, 0.9);
}

.wim-uppkb-popup__meta-row dd {
  margin: 0;
  font-weight: 600;
  color: rgba(52, 211, 153, 0.92);
  text-align: right;
}

.wim-pu-popup__wrapper {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: rgba(252, 250, 245, 0.95);
}

.wim-pu-popup__title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: rgba(255, 247, 237, 0.98);
}

.wim-pu-popup__subtitle {
  margin: 0;
  font-size: 12px;
  color: rgba(253, 230, 138, 0.9);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.wim-pu-popup__meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
}

.wim-pu-popup__meta-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
}

.wim-pu-popup__meta-row dt {
  font-weight: 500;
  color: rgba(254, 215, 102, 0.9);
}

.wim-pu-popup__meta-row dd {
  margin: 0;
  font-weight: 600;
  color: rgba(251, 191, 36, 0.9);
  text-align: right;
}

/* Detail Sidebar */
.detail-sidebar {
  position: absolute;
  top: 0;
  right: 0;
  width: 400px;
  max-width: 90vw;
  height: 100%;
  background: rgba(3, 7, 18, 0.98);
  backdrop-filter: blur(20px);
  border-left: 2px solid rgba(56, 189, 248, 0.4);
  box-shadow: -10px 0 60px rgba(0, 0, 0, 0.5);
  z-index: 1001;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: auto;
}

.detail-sidebar__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  background: rgba(15, 23, 42, 0.8);
  border-bottom: 1px solid rgba(56, 189, 248, 0.15);
  flex-shrink: 0;
}

.detail-sidebar__title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: rgba(241, 245, 249, 0.95);
  letter-spacing: 0.02em;
}

.detail-sidebar__close {
  background: rgba(56, 189, 248, 0.1);
  border: 1px solid rgba(56, 189, 248, 0.2);
  color: rgba(125, 211, 252, 0.95);
  width: 32px;
  height: 32px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.detail-sidebar__close:hover {
  background: rgba(56, 189, 248, 0.2);
  border-color: rgba(56, 189, 248, 0.4);
  transform: scale(1.05);
}

.detail-sidebar__content {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
}

.detail-sidebar__content::-webkit-scrollbar {
  width: 6px;
}

.detail-sidebar__content::-webkit-scrollbar-track {
  background: rgba(15, 23, 42, 0.5);
}

.detail-sidebar__content::-webkit-scrollbar-thumb {
  background: rgba(56, 189, 248, 0.3);
  border-radius: 3px;
}

.detail-sidebar__content::-webkit-scrollbar-thumb:hover {
  background: rgba(56, 189, 248, 0.5);
}

.detail-data {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.data-title {
  margin: 0 0 8px 0;
  padding-bottom: 12px;
  font-size: 18px;
  font-weight: 700;
  color: rgba(241, 245, 249, 0.95);
  border-bottom: 1px solid rgba(56, 189, 248, 0.15);
}

.data-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  background: rgba(56, 189, 248, 0.08);
  border-radius: 8px;
  overflow: hidden;
}

.data-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 12px 16px;
  background: rgba(15, 23, 42, 0.6);
  transition: background 0.2s ease;
}

.data-item:hover {
  background: rgba(15, 23, 42, 0.8);
}

.data-key {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: rgba(148, 163, 184, 0.9);
  text-transform: capitalize;
  min-width: 140px;
}

.data-value {
  flex: 1;
  font-size: 13px;
  font-weight: 500;
  color: rgba(226, 232, 240, 0.95);
  text-align: right;
  word-break: break-word;
}

.cctv-link {
  color: rgba(56, 189, 248, 0.95);
  text-decoration: none;
  font-weight: 600;
  transition: all 0.2s ease;
  border-bottom: 1px solid rgba(56, 189, 248, 0.3);
}

.cctv-link:hover {
  color: rgba(125, 211, 252, 0.95);
  border-bottom-color: rgba(125, 211, 252, 0.6);
}

.detail-card {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.detail-card__header {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.detail-icon {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.detail-card.uppkb .detail-icon {
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(56, 189, 248, 0.1));
  border: 1.5px solid rgba(14, 165, 233, 0.3);
  box-shadow: 0 8px 20px rgba(14, 165, 233, 0.15);
}

.detail-card.wim-pu .detail-icon {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(251, 191, 36, 0.1));
  border: 1.5px solid rgba(245, 158, 11, 0.3);
  box-shadow: 0 8px 20px rgba(245, 158, 11, 0.15);
}

.detail-card.wim-uppkb .detail-icon {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(20, 184, 166, 0.1));
  border: 1.5px solid rgba(16, 185, 129, 0.3);
  box-shadow: 0 8px 20px rgba(16, 185, 129, 0.15);
}

.detail-icon img {
  width: 36px;
  height: 36px;
  object-fit: contain;
}

.detail-title-group {
  flex: 1;
  min-width: 0;
}

.detail-name {
  margin: 0 0 6px 0;
  font-size: 18px;
  font-weight: 700;
  color: rgba(241, 245, 249, 0.95);
  line-height: 1.3;
  word-wrap: break-word;
}

.detail-location {
  margin: 0;
  font-size: 13px;
  color: rgba(148, 163, 184, 0.9);
  font-weight: 500;
}

.detail-status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  transition: all 0.2s ease;
}

.status-badge.operational {
  background: rgba(16, 185, 129, 0.15);
  color: rgba(52, 211, 153, 0.95);
  border: 1px solid rgba(16, 185, 129, 0.3);
}

.status-badge.non-operational {
  background: rgba(239, 68, 68, 0.15);
  color: rgba(248, 113, 113, 0.95);
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.detail-section {
  display: flex;
  gap: 14px;
  padding: 16px;
  background: rgba(15, 23, 42, 0.6);
  border-radius: 10px;
  border: 1px solid rgba(56, 189, 248, 0.1);
}

.section-icon {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(125, 211, 252, 0.9);
}

.detail-card.uppkb .section-icon {
  background: rgba(14, 165, 233, 0.15);
}

.detail-card.wim-pu .section-icon {
  background: rgba(245, 158, 11, 0.15);
}

.detail-card.wim-uppkb .section-icon {
  background: rgba(16, 185, 129, 0.15);
}

.section-content {
  flex: 1;
  min-width: 0;
}

.section-label {
  margin: 0 0 4px 0;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(148, 163, 184, 0.8);
}

.section-value {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: rgba(226, 232, 240, 0.95);
  line-height: 1.5;
  word-wrap: break-word;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.grid-item {
  display: flex;
  gap: 12px;
  padding: 14px;
  background: rgba(15, 23, 42, 0.4);
  border-radius: 8px;
  border: 1px solid rgba(56, 189, 248, 0.08);
  transition: all 0.2s ease;
}

.grid-item:hover {
  background: rgba(15, 23, 42, 0.6);
  border-color: rgba(56, 189, 248, 0.15);
  transform: translateY(-1px);
}

.grid-icon {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.detail-card.uppkb .grid-icon {
  background: rgba(14, 165, 233, 0.12);
  color: rgba(125, 211, 252, 0.85);
}

.detail-card.wim-pu .grid-icon {
  background: rgba(245, 158, 11, 0.12);
  color: rgba(251, 191, 36, 0.85);
}

.detail-card.wim-uppkb .grid-icon {
  background: rgba(16, 185, 129, 0.12);
  color: rgba(110, 231, 183, 0.85);
}

.grid-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.grid-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(148, 163, 184, 0.75);
  margin-bottom: 2px;
}

.grid-value {
  font-size: 13px;
  font-weight: 600;
  color: rgba(226, 232, 240, 0.95);
  word-wrap: break-word;
}

.detail-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 8px;
}

.badge-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  transition: all 0.2s ease;
}

.badge-item.active {
  background: rgba(16, 185, 129, 0.15);
  color: rgba(52, 211, 153, 0.95);
  border: 1px solid rgba(16, 185, 129, 0.3);
}

.badge-item.inactive {
  background: rgba(71, 85, 105, 0.15);
  color: rgba(148, 163, 184, 0.75);
  border: 1px solid rgba(71, 85, 105, 0.2);
}

/* Heatmap Controls */
.heatmap-filter {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.heatmap-select {
  width: 100%;
  padding: 0.625rem 0.875rem;
  background: rgba(6, 182, 212, 0.05);
  border: 1px solid rgba(6, 182, 212, 0.2);
  border-radius: 0.5rem;
  color: #e0f2fe;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s ease;
  outline: none;
}

.heatmap-select:hover:not(:disabled) {
  background: rgba(6, 182, 212, 0.1);
  border-color: rgba(6, 182, 212, 0.3);
}

.heatmap-select:focus {
  border-color: #06b6d4;
  box-shadow: 0 0 0 2px rgba(6, 182, 212, 0.1);
}

.heatmap-select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.heatmap-select option {
  background: #0a1423;
  color: #e0f2fe;
}

.heatmap-loading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem;
  background: rgba(6, 182, 212, 0.05);
  border-radius: 0.375rem;
  font-size: 0.8125rem;
  color: #67e8f9;
}

.loading-spinner-small {
  width: 14px;
  height: 14px;
  border: 2px solid rgba(6, 182, 212, 0.2);
  border-top-color: #06b6d4;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

/* Override Leaflet's default tooltip styles for blue province tooltip */
:global(.leaflet-tooltip.blue-province-tooltip-wrapper) {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
  margin: 0 !important;
}

:global(.leaflet-tooltip.blue-province-tooltip-wrapper::before) {
  display: none !important;
}

:global(.blue-province-tooltip-inner) {
  position: relative;
  background: rgba(15, 23, 42, 0.95) !important;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(56, 189, 248, 0.4) !important;
  color: #ffffff;
  padding: 10px 12px;
  border-radius: 8px !important;
  text-align: left;
  font-size: 0.75rem;
  line-height: 1.4;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5) !important;
  min-width: 180px;
  max-width: 220px;
}

:global(.blue-province-tooltip__title) {
  font-size: 0.875rem;
  font-weight: 700;
  margin-bottom: 8px;
  color: #ffffff;
  border-bottom: 1px solid rgba(56, 189, 248, 0.2);
  padding-bottom: 6px;
}

:global(.blue-province-tooltip__stat) {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 4px;
}

:global(.blue-province-tooltip__stat:last-child) {
  margin-bottom: 0;
}

:global(.blue-province-tooltip__label) {
  font-size: 0.7rem;
  color: rgba(148, 163, 184, 0.9);
  font-weight: 500;
}

:global(.blue-province-tooltip__value) {
  font-size: 0.75rem;
  font-weight: 600;
  color: #38bdf8;
  text-align: right;
}

:global(.blue-province-tooltip__header) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  gap: 8px;
}

/* Layer Toggles Bar (Bottom Horizontal) */
.layer-toggles-bar {
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 450;
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 10px 16px;
  border-radius: 14px;
  border: 1px solid rgba(59, 130, 246, 0.25);
  background: linear-gradient(135deg, rgba(9, 20, 40, 0.97), rgba(15, 23, 42, 0.97));
  box-shadow: 0 10px 30px rgba(2, 6, 23, 0.6);
  backdrop-filter: blur(10px);
  pointer-events: auto;
}

.toggle-group {
  display: flex;
  gap: 8px;
  align-items: center;
}

.view-mode-controls {
  display: flex;
  align-items: center;
  gap: 10px;
}

.view-mode-toggle-group {
  display: flex;
  gap: 8px;
}

.view-mode-toggle-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(59, 130, 246, 0.25);
  background: rgba(15, 23, 42, 0.8);
  color: rgba(226, 232, 240, 0.8);
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.view-mode-toggle-btn:hover {
  border-color: rgba(59, 130, 246, 0.5);
  color: #ffffff;
  background: rgba(59, 130, 246, 0.15);
}

.view-mode-toggle-btn.active {
  border-color: rgba(59, 130, 246, 0.6);
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.25), rgba(14, 165, 233, 0.2));
  color: #f8fafc;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.5);
}

.toggles-divider {
  width: 1px;
  height: 32px;
  background: linear-gradient(to bottom, transparent, rgba(59, 130, 246, 0.3), transparent);
}

.view-mode-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(59, 130, 246, 0.15);
  background: rgba(15, 23, 42, 0.5);
  color: rgba(226, 232, 240, 0.7);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.view-mode-chip svg {
  flex-shrink: 0;
  opacity: 0.6;
  transition: all 0.2s ease;
}

.view-mode-chip:hover {
  border-color: rgba(59, 130, 246, 0.3);
  background: rgba(59, 130, 246, 0.08);
  color: #e2e8f0;
}

.view-mode-chip:hover svg {
  opacity: 0.9;
}

.view-mode-chip.active {
  border-color: rgba(59, 130, 246, 0.5);
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(14, 165, 233, 0.15));
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.25);
}

.view-mode-chip.active svg {
  opacity: 1;
  color: #60a5fa;
}

.layer-toggle-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid rgba(59, 130, 246, 0.2);
  background: rgba(15, 23, 42, 0.6);
  color: rgba(226, 232, 240, 0.8);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.layer-toggle-chip svg {
  flex-shrink: 0;
  opacity: 0.7;
  transition: all 0.25s ease;
}

.layer-toggle-chip .badge {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 20px;
  padding: 0 6px;
  border-radius: 6px;
  background: rgba(59, 130, 246, 0.15);
  color: #93c5fd;
  font-size: 0.7rem;
  font-weight: 700;
  border: 1px solid rgba(59, 130, 246, 0.25);
}

.layer-toggle-chip:hover {
  border-color: rgba(59, 130, 246, 0.4);
  background: rgba(59, 130, 246, 0.1);
  color: #f8fafc;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.25);
}

.layer-toggle-chip:hover svg {
  opacity: 1;
}

.layer-toggle-chip.active {
  border-color: rgba(59, 130, 246, 0.6);
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.25), rgba(14, 165, 233, 0.2));
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(59, 130, 246, 0.35);
}

.layer-toggle-chip.active svg {
  opacity: 1;
  color: #60a5fa;
}

.layer-toggle-chip.active .badge {
  background: rgba(59, 130, 246, 0.3);
  color: #ffffff;
  border-color: rgba(59, 130, 246, 0.5);
}

.layer-toggle-chip:active {
  transform: translateY(0);
}

@media (max-width: 768px) {
  .layer-toggles-bar {
    left: 12px;
    right: 12px;
    transform: none;
    bottom: 12px;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    padding: 10px 12px;
  }

  .toggle-group {
    flex-wrap: wrap;
    justify-content: center;
    width: 100%;
  }

  .layer-toggle-chip {
    padding: 8px 12px;
    font-size: 0.78rem;
    flex: 1 1 100%;
    min-width: 0;
    justify-content: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .layer-toggle-chip .badge {
    min-width: 22px;
    height: 18px;
    font-size: 0.65rem;
  }

  .detail-sidebar {
    width: 100%;
    max-width: 100%;
  }
}
</style>
