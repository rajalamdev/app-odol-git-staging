<template>
  <section class="w-full relative">
    <div :class="gridClasses">
      <article
        v-for="card in cards"
        :key="card.id"
        class="stat-card relative overflow-visible rounded-xl sm:rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl group cursor-pointer"
        :class="[card.gradient, card.border, { 'mobile-active': activeCardId === card.id }]"
        @click.stop="card.detail ? toggleCardDetail(card.id) : null"
      >
        <!-- Tooltip Desktop (hover) & Mobile (toggle) -->
        <div 
          v-if="card.detail"
          class="card-tooltip absolute top-full left-1/2 transform -translate-x-1/2 mt-2 transition-all duration-200 pointer-events-none z-[9999]"
          :class="activeCardId === card.id ? 'opacity-100 scale-100' : 'opacity-0 scale-95 sm:group-hover:opacity-100 sm:group-hover:scale-100'"
          @click.stop
        >
          <div class="bg-gray-900/95 backdrop-blur-sm border border-cyan-400/40 rounded-lg px-3 py-2 text-xs text-white shadow-xl min-w-[200px]">
            <div class="text-cyan-300 font-semibold text-center mb-2">
              Detail
            </div>
            <div class="space-y-1">
              <div v-for="info in card.detail" :key="info.label" class="flex justify-between gap-2" :class="{ 'mt-3 pt-3 border-t border-cyan-500/20': info.isHeader }">
                <span 
                  :class="info.isHeader 
                    ? 'text-cyan-400 font-semibold text-xs tracking-wide break-words mx-auto mb-2' 
                    : 'text-gray-300 break-words flex-shrink-0 max-w-[60%]'"
                >
                  {{ info.label }}<template v-if="!info.isHeader">:</template>
                </span>
                <span v-if="!info.isHeader" class="text-white font-medium text-right break-words">{{ info.value }}</span>
              </div>
            </div>
          </div>
          <!-- Arrow -->
          <div class="absolute bottom-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-b-4 border-transparent border-b-gray-900/95 z-[9999]"></div>
      </div>

      <!-- Content -->
      <div class="relative flex flex-col gap-2 sm:gap-2">
        <div class="flex items-center justify-between gap-2">
            <!-- Title -->
            <p class="text-[0.65rem] sm:text-xs uppercase tracking-wide text-slate-100/80 font-medium leading-tight flex-1">{{ card.title }}</p>
            
            <!-- Tap indicator for mobile (only if has detail) -->
            <svg v-if="card.detail" class="tap-indicator sm:hidden w-3.5 h-3.5 text-cyan-400/70 transition-transform duration-200 flex-shrink-0" :class="{ 'rotate-180': activeCardId === card.id }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M19 9l-7 7-7-7" />
            </svg>
        </div>

        <!-- Value -->
        <div class="flex items-baseline gap-1">
          <div v-if="isLoading" class="flex items-center gap-1.5">
            <div class="loading-shimmer h-6 w-16 sm:h-7 sm:w-20 rounded"></div>
          </div>
          <template v-else-if="shouldShowErrorState">
            <p class="text-xs sm:text-sm text-rose-200/80 font-medium">Gagal memuat data</p>
            <button
              type="button"
              class="text-[0.65rem] sm:text-xs text-cyan-300 hover:text-cyan-200 underline underline-offset-2 transition-colors"
              @click.stop="retryFetch"
            >
              Coba lagi
            </button>
          </template>
          <template v-else>
            <p class="text-lg sm:text-lg md:text-xl font-bold text-white tabular-nums">{{ card.value }}</p>
            <span class="text-[0.65rem] sm:text-xs text-slate-100/60" v-if="card.unit">{{ card.unit }}</span>
          </template>
        </div>
      </div>

      <!-- Glow Effect -->
        <div class="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
             :class="card.glowEffect"></div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { getMainHeaderStats, getBlueHeaderStats } from '~/services/odolService'

const props = defineProps({
  menu: {
    type: String,
    default: 'beranda'
  }
})

// State untuk toggle detail di mobile
const activeCardId = ref(null)

const toggleCardDetail = (cardId) => {
  if (activeCardId.value === cardId) {
    activeCardId.value = null
  } else {
    activeCardId.value = cardId
  }
}

const baseStyle = {
  gradient: 'bg-gradient-to-br from-[#0a1929]/95 via-[#0d1f35]/95 to-[#112640]/95',
  border: 'border border-cyan-400/40 shadow-[0_0px_0px_rgba(59,130,246,0.25)]',
  glowEffect: 'bg-gradient-to-r from-blue-400/10 via-transparent to-blue-400/10'
}

const dangerStyle = {
  gradient: 'bg-gradient-to-br from-[#2a1419]/95 via-[#351a24]/95 to-[#40202f]/95',
  border: 'border border-rose-400/40 shadow-[0_0px_0px_rgba(244,63,94,0.25)]',
  glowEffect: 'bg-gradient-to-r from-rose-400/10 via-transparent to-rose-400/10'
}

const warningStyle = {
  gradient: 'bg-gradient-to-br from-[#2a1f0a]/95 via-[#352612]/95 to-[#402d1a]/95',
  border: 'border border-yellow-400/40 shadow-[0_0px_0px_rgba(234,179,8,0.25)]',
  glowEffect: 'bg-gradient-to-r from-yellow-400/10 via-transparent to-yellow-400/10'
}

const successStyle = {
  gradient: 'bg-gradient-to-br from-[#0a2a1f]/95 via-[#0d3526]/95 to-[#10402d]/95',
  border: 'border border-emerald-400/40 shadow-[0_0px_0px_rgba(16,185,129,0.25)]',
  glowEffect: 'bg-gradient-to-r from-emerald-400/10 via-transparent to-emerald-400/10'
}

const purpleStyle = {
  gradient: 'bg-gradient-to-br from-[#1a0a2a]/95 via-[#241035]/95 to-[#2e1540]/95',
  border: 'border border-purple-400/40 shadow-[0_0px_0px_rgba(168,85,247,0.25)]',
  glowEffect: 'bg-gradient-to-r from-purple-400/10 via-transparent to-purple-400/10'
}

const createCard = (config, style = baseStyle) => ({
  id: config.id,
  title: config.title,
  value: config.value ?? '-',
  unit: config.unit,
  detail: config.detail,
  ...style
})

const numberFormatter = new Intl.NumberFormat('id-ID')
const percentFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

const isNumber = value => typeof value === 'number' && !Number.isNaN(value)

const formatNumber = value => (isNumber(value) ? numberFormatter.format(value) : '-')
const formatPercent = value => (isNumber(value) ? percentFormatter.format(value) : '-')
const formatUnitDetail = value => (isNumber(value) ? `${formatNumber(value)} unit` : '-')
const sumNumbers = values => {
  const hasNumber = values.some(isNumber)
  if (!hasNumber) return null
  return values.reduce((sum, value) => (isNumber(value) ? sum + value : sum), 0)
}

const formatActiveTotal = (active, total) => {
  const hasActive = isNumber(active)
  const hasTotal = isNumber(total)

  if (hasActive && hasTotal) {
    return `${formatNumber(active)} / ${formatNumber(total)} unit`
  }

  if (hasActive) {
    return `${formatNumber(active)} unit`
  }

  if (hasTotal) {
    return `${formatNumber(total)} unit total`
  }

  return '-'
}

const getPenimbanganValue = (segment, dataSourceValue) => {
  if (!segment) return null

  if (dataSourceValue === 'blue') {
    return isNumber(segment.total_penimbangan_blue)
      ? segment.total_penimbangan_blue
      : segment.total_penimbangan
  }

  if (dataSourceValue === 'non_blue') {
    return isNumber(segment.total_penimbangan_non_blue)
      ? segment.total_penimbangan_non_blue
      : segment.total_penimbangan
  }

  return segment.total_penimbangan
}

const getPelanggaranValue = (segment, dataSourceValue) => {
  if (!segment) return null

  if (dataSourceValue === 'blue') {
    return isNumber(segment.total_pelanggaran_blue)
      ? segment.total_pelanggaran_blue
      : segment.total_pelanggaran
  }

  if (dataSourceValue === 'non_blue') {
    return isNumber(segment.total_pelanggaran_non_blue)
      ? segment.total_pelanggaran_non_blue
      : segment.total_pelanggaran
  }

  return segment.total_pelanggaran
}

const dateFilterState = useState('map-last-sync-filter')
const provinceFilterState = useState('province-filter')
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

const DEFAULT_DATE_RANGE = {
  start: '2025-09-01',
  end: '2025-10-18'
}

const berandaStats = ref(null)
const isBerandaLoading = ref(false)
const berandaError = ref(null)
const blueStats = ref(null)
const isBlueLoading = ref(false)
const blueError = ref(null)
let statsCache = new Map()
let fetchDebounceTimer = null

const buildQueryParams = ({ includeDataSource = true } = {}) => {
  const params = {}
  
  // Add date filter
  if (dateFilterState.value?.start) {
    params.start = dateFilterState.value.start
  }
  if (dateFilterState.value?.end) {
    params.end = dateFilterState.value.end
  }
  
  // Add province filter
  if (provinceFilterState.value?.value) {
    params.prov = provinceFilterState.value.value
  }

  // Add location filter
  const location = locationFilterState.value || {}
  if (location.value) {
    const isWim = String(location.type || '').toLowerCase().includes('wim')
    params[isWim ? 'wim' : 'uppkb'] = location.value
  }
  
  // Add violation type filter
  if (violationTypeFilterState.value?.value) {
    params.jenis = violationTypeFilterState.value.value
  }

  // Add data source filter
  if (includeDataSource) {
    const dataSourceValue = dataSourceFilterState.value?.value
    if (dataSourceValue === 'blue') {
      params.blue_registered = 1
    } else if (dataSourceValue === 'non_blue') {
      params.blue_registered = 0
    }
  }
  
  return params
}

const getCacheKey = (params) => {
  return JSON.stringify(params)
}

const fetchBerandaStats = async () => {
  // Debounce untuk mencegah multiple API calls
  if (fetchDebounceTimer) {
    clearTimeout(fetchDebounceTimer)
  }

  isBerandaLoading.value = true
  berandaError.value = null

  return new Promise((resolve) => {
    fetchDebounceTimer = setTimeout(async () => {
      try {
        const params = buildQueryParams()
        const cacheKey = getCacheKey(params)
        
        // Check cache first
        if (statsCache.has(cacheKey)) {
          berandaStats.value = statsCache.get(cacheKey)
          isBerandaLoading.value = false
          resolve()
          return
        }
        
        console.log('Fetching beranda stats with params:', params)
        const response = await getMainHeaderStats(params)
        berandaStats.value = response?.data ?? null
        
        // Cache the result (limit cache size)
        if (statsCache.size > 10) {
          const firstKey = statsCache.keys().next().value
          statsCache.delete(firstKey)
        }
        statsCache.set(cacheKey, berandaStats.value)
      } catch (error) {
        berandaError.value = error
        console.error('Failed to fetch Beranda stats', error)
      } finally {
        isBerandaLoading.value = false
        resolve()
      }
    }, 300) // 300ms debounce
  })
}

const fetchBlueStats = async () => {
  isBlueLoading.value = true
  blueError.value = null

  try {
    const params = buildQueryParams({ includeDataSource: false })
    const cacheKey = `blue_${getCacheKey(params)}`
    
    // Check cache first
    if (statsCache.has(cacheKey)) {
      blueStats.value = statsCache.get(cacheKey)
      isBlueLoading.value = false
      return
    }
    
    console.log('Fetching blue stats with params:', params)
    const response = await getBlueHeaderStats(params)
    blueStats.value = response?.data ?? null
    
    // Cache the result (limit cache size)
    if (statsCache.size > 10) {
      const firstKey = statsCache.keys().next().value
      statsCache.delete(firstKey)
    }
    statsCache.set(cacheKey, blueStats.value)
  } catch (error) {
    blueError.value = error
    console.error('Failed to fetch Blue stats', error)
  } finally {
    isBlueLoading.value = false
  }
}

const buildBerandaCards = data => {
  const dataSourceValue = dataSourceFilterState.value?.value
  const totalKbwu = data?.total_jumlah_kbwu
  const blueAktif = data?.blue_aktif

  const hasKbwuOrBlue = [totalKbwu, blueAktif].some(isNumber)
  const aggregatedKbwuBlue = hasKbwuOrBlue ? sumNumbers([totalKbwu, blueAktif]) : null

  const uppkbActive = data?.uppkb?.active
  const uppkbTotal = data?.uppkb?.total

  const wimUppkbActive = data?.wim_uppkb?.active
  const wimUppkbTotal = data?.wim_uppkb?.total
  const wimPuActive = data?.wim_pu?.active
  const wimPuTotal = data?.wim_pu?.total
  const wimPuBujtActive = data?.wim_pu_bujt?.active
  const wimPuBujtTotal = data?.wim_pu_bujt?.total

  const totalWimActive = sumNumbers([wimUppkbActive, wimPuActive, wimPuBujtActive])
  const totalWimCount = sumNumbers([wimUppkbTotal, wimPuTotal, wimPuBujtTotal])

  const totalInfrastrukturActive = sumNumbers([uppkbActive, wimUppkbActive, wimPuActive, wimPuBujtActive])
  const totalInfrastrukturCount = sumNumbers([uppkbTotal, wimUppkbTotal, wimPuTotal, wimPuBujtTotal])
  const hasInfrastrukturDetail = [
    uppkbActive,
    uppkbTotal,
    wimUppkbActive,
    wimUppkbTotal,
    wimPuActive,
    wimPuTotal,
    wimPuBujtActive,
    wimPuBujtTotal,
    totalWimActive,
    totalWimCount
  ].some(isNumber)

  const uppkbPenimbangan = getPenimbanganValue(data?.uppkb, dataSourceValue)
  const wimUppkbPenimbangan = getPenimbanganValue(data?.wim_uppkb, dataSourceValue)
  const wimPuPenimbangan = getPenimbanganValue(data?.wim_pu, dataSourceValue)
  const wimPuBujtPenimbangan = getPenimbanganValue(data?.wim_pu_bujt, dataSourceValue)

  const totalPenimbanganValues = [
    uppkbPenimbangan,
    wimUppkbPenimbangan,
    wimPuPenimbangan,
    wimPuBujtPenimbangan
  ]
  const totalPenindakanValues = [
    data?.uppkb?.total_penindakan,
    data?.wim_uppkb?.total_penindakan,
    data?.wim_pu?.total_penindakan,
    data?.wim_pu_bujt?.total_penindakan
  ]

  const hasPenimbanganData = totalPenimbanganValues.some(isNumber)
  const totalPenimbangan = hasPenimbanganData
    ? totalPenimbanganValues.reduce(
        (sum, value) => (isNumber(value) ? sum + value : sum),
        0
      )
    : null
  const hasPenindakanData = totalPenindakanValues.some(isNumber)
  const totalPenindakan = isNumber(data?.total_penindakan)
    ? data.total_penindakan
    : hasPenindakanData
      ? totalPenindakanValues.reduce(
          (sum, value) => (isNumber(value) ? sum + value : sum),
          0
        )
      : null

  const uppkbPelanggaran = getPelanggaranValue(data?.uppkb, dataSourceValue)
  const wimUppkbPelanggaran = getPelanggaranValue(data?.wim_uppkb, dataSourceValue)
  const wimPuPelanggaran = getPelanggaranValue(data?.wim_pu, dataSourceValue)
  const wimPuBujtPelanggaran = getPelanggaranValue(data?.wim_pu_bujt, dataSourceValue)

  const totalPelanggaranValues = [
    uppkbPelanggaran,
    wimUppkbPelanggaran,
    wimPuPelanggaran,
    wimPuBujtPelanggaran
  ]
  const hasPelanggaranDetail = totalPelanggaranValues.some(isNumber)

  const totalPelanggaranFromData = dataSourceValue === 'blue'
    ? data?.total_pelanggaran_blue
    : dataSourceValue === 'non_blue'
      ? data?.total_pelanggaran_non_blue
      : data?.total_pelanggaran
  const totalPelanggaran = isNumber(totalPelanggaranFromData)
    ? totalPelanggaranFromData
    : sumNumbers(totalPelanggaranValues)

  const penindakanDetail = []
  const uppkbPenindakan = data?.uppkb?.total_penindakan
  const wimUppkbPenindakan = data?.wim_uppkb?.total_penindakan
  const wimPuPenindakan = data?.wim_pu?.total_penindakan
  const wimPuBujtPenindakan = data?.wim_pu_bujt?.total_penindakan

  if (isNumber(uppkbPenindakan)) {
    penindakanDetail.push({ label: 'JTO UPPKB', value: formatNumber(uppkbPenindakan) })
  }
  if (isNumber(wimUppkbPenindakan)) {
    penindakanDetail.push({ label: 'WIM UPPKB', value: formatNumber(wimUppkbPenindakan) })
  }
  if (isNumber(wimPuPenindakan)) {
    penindakanDetail.push({ label: 'WIM PU', value: formatNumber(wimPuPenindakan) })
  }
  if (isNumber(wimPuBujtPenindakan)) {
    penindakanDetail.push({ label: 'WIM BUJT', value: formatNumber(wimPuBujtPenindakan) })
  }
  if (isNumber(totalPenindakan)) {
    penindakanDetail.push({ label: 'Total', value: formatNumber(totalPenindakan) })
  }
  
  // Add penindakan by jenis if available
  if (Array.isArray(data?.uppkb_penindakan_by_jenis) && data.uppkb_penindakan_by_jenis.length > 0) {
    // Add section header for jenis penindakan
    penindakanDetail.push({ 
      label: 'Jenis Penindakan JTO UPPKB', 
      value: '', 
      isHeader: true 
    })
    
    // Add each jenis penindakan
    data.uppkb_penindakan_by_jenis.forEach(jenis => {
      if (isNumber(jenis.total_penindakan)) {
        penindakanDetail.push({ 
          label: jenis.jenis_penindakan_nama || `Jenis ${jenis.jenis_penindakan_id}`, 
          value: formatNumber(jenis.total_penindakan) 
        })
      }
    })
  }

  // Build violation rate detail
  const violationRateDetail = []
  console.log('Building violation rate detail, data:', {
    uppkb: data?.uppkb?.violation_rate,
    wim_uppkb: data?.wim_uppkb?.violation_rate,
    wim_pu: data?.wim_pu?.violation_rate,
    wim_pu_bujt: data?.wim_pu_bujt?.violation_rate,
    total: data?.violation_rate
  })
  if (isNumber(data?.uppkb?.violation_rate)) {
    violationRateDetail.push({ label: 'JTO UPPKB', value: `${formatPercent(data?.uppkb?.violation_rate)}%` })
  }
  if (isNumber(data?.wim_uppkb?.violation_rate)) {
    violationRateDetail.push({ label: 'WIM UPPKB', value: `${formatPercent(data?.wim_uppkb?.violation_rate)}%` })
  }
  if (isNumber(data?.wim_pu?.violation_rate)) {
    violationRateDetail.push({ label: 'WIM PU', value: `${formatPercent(data?.wim_pu?.violation_rate)}%` })
  }
  if (isNumber(data?.wim_pu_bujt?.violation_rate)) {
    violationRateDetail.push({ label: 'WIM BUJT', value: `${formatPercent(data?.wim_pu_bujt?.violation_rate)}%` })
  }
  if (isNumber(data?.violation_rate)) {
    violationRateDetail.push({ label: 'Total', value: `${formatPercent(data?.violation_rate)}%` })
  }
  console.log('Violation rate detail:', violationRateDetail)

  return [
    createCard(
      {
        id: 'total-infrastruktur',
        title: 'Titik Deteksi',
        value: isNumber(totalInfrastrukturActive) ? formatNumber(totalInfrastrukturActive) : '-',
        unit: isNumber(totalInfrastrukturCount) ? `/ ${formatNumber(totalInfrastrukturCount)} unit` : undefined,
        detail: hasInfrastrukturDetail
          ? [
              { label: 'JTO UPPKB', value: formatActiveTotal(uppkbActive, uppkbTotal) },
              { label: 'WIM UPPKB', value: formatActiveTotal(wimUppkbActive, wimUppkbTotal) },
              { label: 'WIM PU', value: formatActiveTotal(wimPuActive, wimPuTotal) },
              { label: 'WIM BUJT', value: formatActiveTotal(wimPuBujtActive, wimPuBujtTotal) },
              { label: 'Total', value: formatActiveTotal(totalInfrastrukturActive, totalInfrastrukturCount) }
            ]
          : undefined
      }
    ),
    createCard(
      {
        id: 'total-penimbangan',
        title: 'Deteksi Penimbangan',
        value: isNumber(totalPenimbangan) ? formatNumber(totalPenimbangan) : '-',
        unit: 'kendaraan',
        detail: hasPenimbanganData
          ? [
              { label: 'JTO UPPKB', value: formatNumber(uppkbPenimbangan) },
              { label: 'WIM UPPKB', value: formatNumber(wimUppkbPenimbangan) },
              { label: 'WIM PU', value: formatNumber(wimPuPenimbangan) },
              { label: 'WIM BUJT', value: formatNumber(wimPuBujtPenimbangan) },
              { label: 'Total', value: formatNumber(totalPenimbangan) }
            ]
          : undefined
      }
    ),
    createCard(
      {
        id: 'total-pelanggaran',
        title: 'Deteksi Pelanggaran',
        value: isNumber(totalPelanggaran) ? formatNumber(totalPelanggaran) : '-',
        unit: 'kasus',
        detail: hasPelanggaranDetail
          ? [
              { label: 'JTO UPPKB', value: formatNumber(uppkbPelanggaran) },
              { label: 'WIM UPPKB', value: formatNumber(wimUppkbPelanggaran) },
              { label: 'WIM PU', value: formatNumber(wimPuPelanggaran) },
              { label: 'WIM BUJT', value: formatNumber(wimPuBujtPelanggaran) },
              { label: 'Total', value: formatNumber(totalPelanggaran) }
            ]
          : undefined
      },
      dangerStyle
    ),
    createCard(
      {
        id: 'total-penindakan',
        title: 'Total Penindakan',
        value: isNumber(totalPenindakan) ? formatNumber(totalPenindakan) : '-',
        unit: 'kasus',
        detail: penindakanDetail.length ? penindakanDetail : undefined
      },
      successStyle
    ),
    createCard(
      {
        id: 'violation-rate',
        title: 'Tingkat Pelanggaran',
        value: isNumber(data?.violation_rate) ? formatPercent(data?.violation_rate) : '-',
        unit: '%',
        detail: violationRateDetail.length > 0 ? violationRateDetail : undefined
      },
      warningStyle
    )
  ]
}

const blueCardDefinitions = [
  { id: 'blue-total-kbwu', title: 'Kendaraan Wajib Uji (KBWU) Terdata', key: 'total_kbwu', unit: 'unit' },
  { id: 'blue-aktif', title: 'BLU-E Aktif', key: 'total_blue_aktif', unit: 'unit', style: successStyle },
  { id: 'blue-tidak-aktif', title: 'BLU-E Kadaluarsa', key: 'total_blue_tidak_aktif', unit: 'unit', style: dangerStyle },
  { id: 'blue-total-regident', title: 'Total Regident', key: 'total_regident', unit: 'unit', style: purpleStyle }
]

const buildBlueCards = data => {
  // Hitung total KBWU dari blue aktif + blue kadaluarsa
  const blueAktif = data?.total_blue_aktif
  const blueKadaluarsa = data?.total_blue_tidak_aktif
  const totalKbwu = isNumber(blueAktif) || isNumber(blueKadaluarsa) 
    ? sumNumbers([blueAktif, blueKadaluarsa]) 
    : null

  return blueCardDefinitions.map(def => {
    // Gunakan total yang sudah dihitung untuk KBWU Terdata
    const value = def.id === 'blue-total-kbwu' 
      ? (totalKbwu !== null ? formatNumber(totalKbwu) : '-')
      : (isNumber(data?.[def.key]) ? formatNumber(data?.[def.key]) : '-')
    
    return createCard(
      {
        id: def.id,
        title: def.title,
        value: value,
        unit: def.unit
      },
      def.style
    )
  })
}

const statsRegistry = {
  odol: [
    createCard({ id: 'odol-lalin-harian', title: 'Total Lalu-Lintas Harian', value: '124.870', unit: 'kendaraan' }),
    createCard({ id: 'odol-terdeteksi', title: 'Titik Deteksi', value: '11.430', unit: 'kendaraan' }),
    createCard(
      { id: 'odol-pelanggaran', title: 'Total Pelanggaran', value: '8.215', unit: 'kasus' },
      dangerStyle
    ),
    createCard({ id: 'odol-penindakan', title: 'Total Penindakan', value: '2.964', unit: 'kasus' }),
    createCard(
      { id: 'odol-kepatuhan', title: 'Tilang Terbayar', value: '93,4', unit: '%' },
      successStyle
    )
  ],
  'e-manifest': [
    createCard({ 
      id: 'eman-total-manifes', 
      title: 'Total Manifes Terbit', 
      value: '125.430', 
      unit: 'manifes',
      detail: [
        { label: 'Detail Penerbitan Manifes', isHeader: true },
        { label: 'Antar Provinsi', value: '68.420' },
        { label: 'Antar Kota', value: '42.850' },
        { label: 'Dalam Kota', value: '14.160' }
      ]
    }),
    createCard({ 
      id: 'eman-transporter-perorangan', 
      title: 'Transporter Perorangan', 
      value: '8.542', 
      unit: 'entitas',
      style: baseStyle
    }),
    createCard({ 
      id: 'eman-transporter-perusahaan', 
      title: 'Transporter Perusahaan', 
      value: '3.251', 
      unit: 'entitas',
      style: successStyle
    }),
    createCard(
      { 
        id: 'eman-pengemudi-terverifikasi', 
        title: 'Pengemudi Terverifikasi', 
        value: '15.623', 
        unit: 'pengemudi',
        detail: [
          { label: 'Status Verifikasi', isHeader: true },
          { label: 'Terverifikasi Aktif', value: '15.623' },
          { label: 'Menunggu Verifikasi', value: '2.847' },
          { label: 'Tidak Aktif', value: '1.120' }
        ]
      },
      purpleStyle
    ),
    createCard(
      { 
        id: 'eman-kategori-barang', 
        title: 'Kategori Barang', 
        value: '47', 
        unit: 'kategori',
        detail: [
          { label: 'Top 5 Kategori', isHeader: true },
          { label: 'Barang Umum', value: '35.420' },
          { label: 'Elektronik', value: '28.150' },
          { label: 'Makanan & Minuman', value: '22.380' },
          { label: 'Bahan Bangunan', value: '18.920' },
          { label: 'Tekstil & Garmen', value: '15.640' }
        ]
      },
      warningStyle
    )
  ]
}

const cards = computed(() => {
  if (props.menu === 'beranda') {
    return buildBerandaCards(berandaStats.value)
  }
  
  if (props.menu === 'blu-e' || props.menu === 'blue') {
    return buildBlueCards(blueStats.value)
  }

  return statsRegistry[props.menu] || buildBerandaCards(berandaStats.value)
})

const currentError = computed(() => {
  if (props.menu === 'beranda') return berandaError.value
  if (props.menu === 'blu-e' || props.menu === 'blue') return blueError.value
  return null
})

const isLoading = computed(() => {
  if (props.menu === 'beranda') return isBerandaLoading.value
  if (props.menu === 'blu-e' || props.menu === 'blue') return isBlueLoading.value
  return false
})

const hasCurrentData = computed(() => {
  if (props.menu === 'beranda') return Boolean(berandaStats.value)
  if (props.menu === 'blu-e' || props.menu === 'blue') return Boolean(blueStats.value)
  return true
})

const shouldShowErrorState = computed(() => Boolean(currentError.value) && !hasCurrentData.value && !isLoading.value)

const retryFetch = () => {
  if (props.menu === 'beranda') {
    fetchBerandaStats()
  } else if (props.menu === 'blu-e' || props.menu === 'blue') {
    fetchBlueStats()
  }
}

const gridClasses = computed(() => {
  const count = cards.value.length
  if (count >= 7) return 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 sm:gap-3 lg:gap-4 pb-2'
  if (count === 6) return 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 lg:gap-4 pb-2'
  if (count === 5) return 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-4 pb-2'
  return 'grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 lg:gap-4 pb-2'
})

const ensureBerandaStats = () => {
  if (props.menu === 'beranda') {
    fetchBerandaStats()
  }
}

const ensureBlueStats = () => {
  if (props.menu === 'blu-e' || props.menu === 'blue') {
    fetchBlueStats()
  }
}

onMounted(() => {
  ensureBerandaStats()
  ensureBlueStats()
})

onBeforeUnmount(() => {
  // Clear cache on unmount
  if (fetchDebounceTimer) {
    clearTimeout(fetchDebounceTimer)
    fetchDebounceTimer = null
  }
  statsCache.clear()
})

watch(
  () => props.menu,
  value => {
    if (value === 'beranda') {
      ensureBerandaStats()
    } else if (value === 'blu-e' || value === 'blue') {
      ensureBlueStats()
    }
  }
)

// Watch for filter changes with debounce to prevent excessive API calls
let filterChangeTimer = null
watch(
  [dateFilterState, provinceFilterState, locationFilterState, violationTypeFilterState, dataSourceFilterState],
  () => {
    if (props.menu !== 'beranda' && props.menu !== 'blu-e' && props.menu !== 'blue') return
    
    // Debounce API calls
    if (filterChangeTimer) {
      clearTimeout(filterChangeTimer)
    }
    
    filterChangeTimer = setTimeout(() => {
      console.log('Filter changed, refetching stats...')
      if (props.menu === 'beranda') {
        fetchBerandaStats()
      } else if (props.menu === 'blu-e' || props.menu === 'blue') {
        fetchBlueStats()
      }
    }, 300) // 300ms debounce
  },
  { deep: true }
)

onUnmounted(() => {
  if (filterChangeTimer) {
    clearTimeout(filterChangeTimer)
  }
})
</script>

<style scoped>
.stat-card {
  z-index: 1;
}

.stat-card:hover,
.stat-card:focus-within {
  z-index: 2000;
}

.card-tooltip {
  pointer-events: none;
}

/* Mobile styles */
@media (max-width: 640px) {
  .stat-card {
    min-height: 4.5rem;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    border-width: 1.5px;
  }
  
  .stat-card:hover {
    transform: none;
  }
  
  .stat-card:active {
    transform: scale(0.97);
  }
  
  .stat-card.mobile-active {
    z-index: 2000;
    border-color: rgba(6, 182, 212, 0.6);
    box-shadow: 0 0 20px rgba(6, 182, 212, 0.3);
  }
  
  /* Show tooltip on mobile when active */
  .card-tooltip {
    display: block;
  }
  
  .tap-indicator {
    flex-shrink: 0;
  }
}

/* Desktop - hide tap indicator */
@media (min-width: 640px) {
  .tap-indicator {
    display: none;
  }
}

/* Loading shimmer animation */
.loading-shimmer {
  background: linear-gradient(
    90deg,
    rgba(148, 163, 184, 0.1) 0%,
    rgba(148, 163, 184, 0.3) 50%,
    rgba(148, 163, 184, 0.1) 100%
  );
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}

@keyframes shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}
</style>
