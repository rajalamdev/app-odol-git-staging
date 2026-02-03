<script setup>
import { ref, computed, onMounted, onUnmounted, watch, shallowRef } from 'vue'
import { getProvinces, getFiltersByProvince, getViolationTypes } from '~/services/odolService'

const props = defineProps({
  modelValue: {
    type: String,
    default: 'beranda'
  }
})

const emit = defineEmits(['update:modelValue', 'menu-change'])

const normalizeDate = date => {
  const normalized = new Date(date)
  normalized.setHours(0, 0, 0, 0)
  return normalized
}

const formatDateParam = date => {
  if (!date) return null
  const normalized = normalizeDate(date)
  const year = normalized.getFullYear()
  const month = String(normalized.getMonth() + 1).padStart(2, '0')
  const day = String(normalized.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const formatDateDisplay = date => {
  if (!date) return ''
  return normalizeDate(date).toLocaleDateString('id-ID')
}

const todayNormalized = normalizeDate(new Date())
const defaultStartOfYear = normalizeDate(new Date(todayNormalized.getFullYear(), 0, 1))

const dateFilterState = useState('map-last-sync-filter', () => ({
  preset: 'Tahun Ini',
  start: formatDateParam(defaultStartOfYear),
  end: formatDateParam(todayNormalized)
}))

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

const activeMenu = ref(props.modelValue)
const activeMenuLabel = computed(() => menus.find(menu => menu.id === activeMenu.value)?.label || 'Pilih Menu')

watch(
  () => props.modelValue,
  value => {
    if (value !== activeMenu.value) {
      activeMenu.value = value
    }
  }
)

const menus = [
  { id: 'beranda', label: 'ODOL', link: '#' },
  { id: 'blu-e', label: 'BLU-E', link: '#' },
  // { id: 'odol', label: 'ODOL', link: '#' },
  { id: 'e-manifest', label: 'e-Manifest', link: '#' }
]

const setActiveMenu = (id) => {
  if (activeMenu.value === id) return
  activeMenu.value = id
  emit('update:modelValue', id)
  emit('menu-change', id)
}

// Dropdown states
const showDaerahDropdown = ref(false)
const showPeriodeDropdown = ref(false)
const showDatePicker = ref(false)
const showMonthYearPicker = ref(false)
const showLocationDropdown = ref(false)
const showMobileMenuDropdown = ref(false)
const showWilayahDropdown = ref(false)
const showLocationList = ref(false)
const showProvinceList = ref(false)
const showViolationTypeDropdown = ref(false)
const showDataSourceDropdown = ref(false)

// Dropdown positioning
const daerahButtonRef = ref(null)
const periodeButtonRef = ref(null)
const lokasiButtonRef = ref(null)
const mobileDaerahButtonRef = ref(null)
const mobilePeriodeButtonRef = ref(null)
const mobileLokasiButtonRef = ref(null)
const wilayahButtonRef = ref(null)
const mobileWilayahButtonRef = ref(null)
const violationTypeButtonRef = ref(null)
const daerahDropdownPosition = ref({ top: 0, left: 0 })
const periodeDropdownPosition = ref({ top: 0, left: 0 })
const locationDropdownPosition = ref({ top: 0, right: 0 })
const wilayahDropdownPosition = ref({ top: 0, right: 0 })
const isDesktop = computed(() => {
  if (typeof window !== 'undefined') {
    return window.innerWidth >= 640
  }
  return false
})

// Filter states
const selectedDaerah = ref('Semua Provinsi')
const selectedDaerahValue = ref(null) // Value untuk kd_bps
const selectedLocationLabel = computed(() => locationFilterState.value?.label || 'Semua Lokasi')
const hasProvinceSelection = computed(() => Boolean(selectedDaerahValue.value))
const shouldShowLocationFilter = computed(() => activeMenu.value === 'beranda' && hasProvinceSelection.value)
const isOdolTab = computed(() => activeMenu.value === 'beranda')
const selectedPeriode = ref('Tahun Ini')
const daerahSearch = ref('')
const daerahSearchDebounced = ref('')
const locationSearch = ref('')
const locationSearchDebounced = ref('')

// Flag untuk track apakah input ditutup via klik (jangan tampilkan value langsung)
const provinceClosedByClick = ref(false)
const locationClosedByClick = ref(false)

// Computed untuk input value provinsi (menampilkan value terpilih atau search query)
const provinceInputValue = computed({
  get() {
    // Jika dropdown terbuka, tampilkan search query (bisa kosong)
    if (showProvinceList.value) {
      return daerahSearch.value
    }
    // Jika baru ditutup via klik input, tampilkan kosong
    if (provinceClosedByClick.value) {
      return ''
    }
    // Jika dropdown tertutup, tampilkan provinsi yang dipilih
    return selectedDaerah.value
  },
  set(value) {
    daerahSearch.value = value
  }
})

// Computed untuk input value lokasi (menampilkan value terpilih atau search query)
const locationInputValue = computed({
  get() {
    // Jika dropdown terbuka, tampilkan search query (bisa kosong)
    if (showLocationList.value) {
      return locationSearch.value
    }
    // Jika baru ditutup via klik input, tampilkan kosong
    if (locationClosedByClick.value) {
      return ''
    }
    // Jika dropdown tertutup, tampilkan lokasi yang dipilih
    return selectedLocationLabel.value
  },
  set(value) {
    locationSearch.value = value
  }
})

// Computed untuk label tombol Wilayah gabungan
const selectedWilayahLabel = computed(() => {
  const prov = selectedDaerah.value
  const loc = locationFilterState.value?.label
  
  // Prioritas: Lokasi yang dipilih (selain "Semua Lokasi")
  if (loc && loc !== 'Semua Lokasi') {
    return loc
  }
  
  // Jika tidak ada lokasi spesifik, tampilkan provinsi atau "Semua Wilayah"
  if (prov === 'Semua Provinsi') {
    return 'Semua Wilayah'
  }
  
  return prov
})

// Province data from API
const provinces = shallowRef([]) // Use shallowRef for better performance
const isLoadingProvinces = ref(false)
const provinceLocations = shallowRef([])
const isLoadingLocations = ref(false)

// Violation type data from API
const violationTypes = shallowRef([])
const isLoadingViolationTypes = ref(false)
const selectedViolationType = ref(null) // { kode: null, label: 'Semua Pelanggaran' }
const violationTypeFilterState = useState('violation-type-filter-v2', () => ({
  label: 'Semua Pelanggaran',
  value: null
}))

const dataSourceFilterState = useState('data-source-filter', () => ({
  label: 'Semua Data',
  value: 'all'
}))

const selectedViolationTypeLabel = computed(() => violationTypeFilterState.value?.label || 'Semua Pelanggaran')
const selectedDataSourceLabel = computed(() => dataSourceFilterState.value?.label || 'Semua Data')

// Debounce timer
let searchDebounceTimer = null
let fetchProvincesTimer = null
let locationSearchDebounceTimer = null

// Calendar states
const currentMonth = ref(new Date())
const selectedRange = ref({ start: null, end: null })
selectedRange.value = {
  start: new Date(defaultStartOfYear),
  end: new Date(todayNormalized)
}
const isSelectingRange = ref(false)
const selectedQuickYear = ref(todayNormalized.getFullYear())

const quickYearOptions = computed(() => {
  const currentYear = todayNormalized.getFullYear()
  return Array.from({ length: 6 }, (_, index) => currentYear - index)
})

const quickMonthOptions = [
  { label: 'Jan', value: 0 },
  { label: 'Feb', value: 1 },
  { label: 'Mar', value: 2 },
  { label: 'Apr', value: 3 },
  { label: 'Mei', value: 4 },
  { label: 'Jun', value: 5 },
  { label: 'Jul', value: 6 },
  { label: 'Agu', value: 7 },
  { label: 'Sep', value: 8 },
  { label: 'Okt', value: 9 },
  { label: 'Nov', value: 10 },
  { label: 'Des', value: 11 }
]

const updateDateFilterState = (preset, start, end) => {
  dateFilterState.value = {
    preset,
    start: start ? formatDateParam(start) : null,
    end: end ? formatDateParam(end) : null
  }
}

const setPresetRange = (preset) => {
  const now = normalizeDate(new Date())
  let start = null
  let end = null

  switch (preset) {
    case 'Hari ini': {
      start = normalizeDate(now)
      end = normalizeDate(now)
      break
    }
    case 'Kemarin': {
      const yesterday = normalizeDate(new Date(now))
      yesterday.setDate(yesterday.getDate() - 1)
      start = normalizeDate(yesterday)
      end = normalizeDate(yesterday)
      break
    }
    case '7 Hari terakhir': {
      const startDate = normalizeDate(new Date(now))
      startDate.setDate(startDate.getDate() - 6)
      start = normalizeDate(startDate)
      end = normalizeDate(now)
      break
    }
    case '30 Hari terakhir': {
      const startDate = normalizeDate(new Date(now))
      startDate.setDate(startDate.getDate() - 29)
      start = normalizeDate(startDate)
      end = normalizeDate(now)
      break
    }
    case '3 Bulan terakhir': {
      const startDate = normalizeDate(new Date(now))
      startDate.setMonth(startDate.getMonth() - 3)
      start = normalizeDate(startDate)
      end = normalizeDate(now)
      break
    }
    case 'Tahun Ini': {
      start = normalizeDate(new Date(now.getFullYear(), 0, 1))
      end = normalizeDate(now)
      break
    }
    case 'Tahun lalu': {
      start = normalizeDate(new Date(now.getFullYear() - 1, 0, 1))
      end = normalizeDate(new Date(now.getFullYear() - 1, 11, 31))
      break
    }
    case 'Semua': {
      start = null
      end = null
      break
    }
    default:
      start = null
      end = null
  }

  selectedPeriode.value = preset
  selectedRange.value = {
    start: start ? new Date(start) : null,
    end: end ? new Date(end) : null
  }
  if (start) {
    selectedQuickYear.value = start.getFullYear()
    currentMonth.value = new Date(start)
  }
  updateDateFilterState(preset, start, end)
  isSelectingRange.value = false
  showDatePicker.value = false
  showPeriodeDropdown.value = false
}

// Fetch provinces from API - with debounce to prevent multiple calls
const fetchProvinces = async () => {
  // Debounce untuk mencegah multiple API calls
  if (fetchProvincesTimer) {
    return
  }
  
  // Skip jika sudah ada data
  if (provinces.value && provinces.value.length > 0) {
    return
  }
  
  try {
    isLoadingProvinces.value = true
    fetchProvincesTimer = setTimeout(() => {
      fetchProvincesTimer = null
    }, 1000)
    
    const response = await getProvinces()
    // httpClient sudah return response.data, jadi langsung akses data
    if (response && response.data) {
      provinces.value = response.data
    }
  } catch (error) {
    console.error('Error fetching provinces:', error)
    fetchProvincesTimer = null
  } finally {
    isLoadingProvinces.value = false
  }
}

// Fetch violation types from API
const fetchViolationTypes = async () => {
  // Skip jika sudah ada data
  if (violationTypes.value && violationTypes.value.length > 0) {
    return
  }
  
  try {
    isLoadingViolationTypes.value = true
    const response = await getViolationTypes()
    if (response && response.data) {
      violationTypes.value = response.data
    }
  } catch (error) {
    console.error('Error fetching violation types:', error)
  } finally {
    isLoadingViolationTypes.value = false
  }
}

// Violation type options for dropdown
const violationTypeOptions = computed(() => {
  return [
    { label: 'Semua Pelanggaran', value: null },
    ...violationTypes.value.map(item => ({
      label: item.jenis_pelanggaran,
      value: item.kode_jenis_pelanggaran
    }))
  ]
})

const dataSourceOptions = [
  { label: 'Semua Data', value: 'all' },
  { label: 'Data BLU-E', value: 'blue' },
  { label: 'Data Non BLU-E', value: 'non_blue' }
]

// Select violation type
const selectViolationType = (option) => {
  violationTypeFilterState.value = {
    label: option.label,
    value: option.value
  }
  showViolationTypeDropdown.value = false
}

const selectDataSource = (option) => {
  dataSourceFilterState.value = {
    label: option.label,
    value: option.value
  }
  showDataSourceDropdown.value = false
}

// Toggle violation type dropdown
const toggleViolationTypeDropdown = () => {
  showViolationTypeDropdown.value = !showViolationTypeDropdown.value
  if (showViolationTypeDropdown.value) {
    // Tutup dropdown lain
    showWilayahDropdown.value = false
    showDatePicker.value = false
    showPeriodeDropdown.value = false
    showDataSourceDropdown.value = false
  }
}

const toggleDataSourceDropdown = () => {
  showDataSourceDropdown.value = !showDataSourceDropdown.value
  if (showDataSourceDropdown.value) {
    showWilayahDropdown.value = false
    showDatePicker.value = false
    showPeriodeDropdown.value = false
    showViolationTypeDropdown.value = false
  }
}

const defaultLocationFilter = {
  label: 'Semua Lokasi',
  value: null,
  type: null,
  province: null
}

const resetLocationFilter = (provinceValue = null) => {
  locationFilterState.value = {
    ...defaultLocationFilter,
    province: provinceValue || null
  }
}

const normalizeLocationList = data => {
  if (!data) return []

  const uppkbList = Array.isArray(data.uppkb) ? data.uppkb : []
  const wimList = Array.isArray(data.wim) ? data.wim : []

  const resolveLabel = (item) =>
    item?.nama_lokasi || item?.nama || item?.kode || item?.wim_id || 'Lokasi'

  const resolveValue = (item) =>
    item?.kode || item?.wim_id || item?.nama || item?.nama_lokasi || null

  const resolveType = (item) => {
    if (Array.isArray(item?.types) && item.types.length) return item.types[0]
    if (item?.type) return item.type
    return null
  }

  const resolveKabupaten = (item) =>
    item?.kab_nama ||
    item?.kabupaten ||
    item?.kabupaten_nama ||
    item?.kab_name ||
    null

  return [...uppkbList, ...wimList].map(item => ({
    label: resolveLabel(item),
    value: resolveValue(item),
    type: resolveType(item),
    kabupaten: resolveKabupaten(item),
    raw: item
  }))
}

const fetchProvinceLocations = async (provinceCode = null) => {
  provinceLocations.value = []

  try {
    isLoadingLocations.value = true
    // Fetch dengan atau tanpa filter provinsi
    const params = provinceCode ? { prov: provinceCode } : {}
    const response = await getFiltersByProvince(params)
    const locations = normalizeLocationList(response?.data)
    provinceLocations.value = locations
  } catch (error) {
    console.error('Error fetching locations:', error)
    provinceLocations.value = []
  } finally {
    isLoadingLocations.value = false
  }
}

const locationOptions = computed(() => [
  { ...defaultLocationFilter },
  ...provinceLocations.value
])

// Pre-compute lowercase labels untuk filter yang lebih cepat
const locationOptionsWithLower = computed(() => {
  return provinceLocations.value.map(loc => ({
    ...loc,
    labelLower: (loc.label || '').toLowerCase()
  }))
})

// Location search filter
watch(locationSearch, (newValue) => {
  if (locationSearchDebounceTimer) {
    clearTimeout(locationSearchDebounceTimer)
  }
  locationSearchDebounceTimer = setTimeout(() => {
    locationSearchDebounced.value = newValue
  }, 150) // 150ms debounce untuk response cepat
})

const filteredLocationOptions = computed(() => {
  const term = locationSearchDebounced.value.trim().toLowerCase()
  if (!term) return locationOptions.value

  // Filter menggunakan pre-computed lowercase - limit 30 results
  const filtered = []
  const cached = locationOptionsWithLower.value
  for (let i = 0; i < cached.length && filtered.length < 30; i++) {
    if (cached[i].labelLower.includes(term)) {
      filtered.push(cached[i])
    }
  }

  return [defaultLocationFilter, ...filtered]
})

const allDaerahOptions = [
  'Semua Provinsi',
  'DKI Jakarta',
  'Jawa Barat',
  'Jawa Tengah',
  'Jawa Timur',
  'Sumatera Utara',
  'Sumatera Barat',
  'Sumatera Selatan',
  'Kalimantan Timur',
  'Kalimantan Selatan',
  'Sulawesi Selatan',
  'Bali',
  'Papua',
  'Nusa Tenggara Barat',
  'Nusa Tenggara Timur',
  'Maluku',
  'Riau',
  'Jambi',
  'Bengkulu',
  'Lampung',
  'Bangka Belitung',
  'Kepulauan Riau',
  'Gorontalo',
  'Sulawesi Utara',
  'Sulawesi Tengah',
  'Sulawesi Barat',
  'Sulawesi Tenggara',
  'Maluku Utara',
  'Papua Barat',
  'Kalimantan Utara',
  'Kalimantan Tengah',
  'Kalimantan Barat',
  'Aceh',
  'Yogyakarta'
]

    const periodeOptions = [
      'Hari ini',
      'Kemarin', 
      '7 Hari terakhir',
      '30 Hari terakhir',
      '3 Bulan terakhir',
      'Tahun Ini',
      'Tahun lalu',
      'Semua',
      'Pilih Tanggal'
    ]

// Watch for search input with debounce
watch(daerahSearch, (newValue) => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }
  searchDebounceTimer = setTimeout(() => {
    daerahSearchDebounced.value = newValue
  }, 150) // 150ms debounce untuk response cepat
})

// Memoized province options - transform sekali saja
const provinceOptionsCache = computed(() => {
  return provinces.value.map(prov => ({
    label: prov.nama_bps,
    value: prov.kd_bps,
    labelLower: prov.nama_bps.toLowerCase() // Pre-compute lowercase untuk filter
  }))
})

// Computed untuk autocomplete - optimized dengan memoization
const filteredDaerahOptions = computed(() => {
  const searchTerm = daerahSearchDebounced.value.toLowerCase().trim()
  const cachedOptions = provinceOptionsCache.value
  
  if (!searchTerm) {
    // Limit initial display for better performance - max 20 items
    return [
      { label: 'Semua Provinsi', value: null },
      ...cachedOptions.slice(0, 19)
    ]
  }
  
  // Filter dengan early return untuk performance
  const options = []
  
  // Check if "Semua Provinsi" matches
  if ('semua provinsi'.includes(searchTerm)) {
    options.push({ label: 'Semua Provinsi', value: null })
  }
  
  // Filter provinces dengan limit 20 results - menggunakan pre-computed lowercase
  for (let i = 0; i < cachedOptions.length && options.length < 20; i++) {
    const prov = cachedOptions[i]
    if (prov.labelLower.includes(searchTerm)) {
      options.push(prov)
    }
  }
  
  return options
})

// Watch province selection to load related locations
watch(
  () => selectedDaerahValue.value,
  (provinceCode) => {
    showLocationDropdown.value = false
    showLocationList.value = false
    locationSearch.value = ''
    provinceLocations.value = []
    resetLocationFilter(provinceCode)
    // Fetch lokasi berdasarkan provinsi, atau semua jika tidak ada provinsi
    fetchProvinceLocations(provinceCode)
  }
)

watch(
  () => provinceFilterState.value,
  (value) => {
    const label = value?.label ?? 'Semua Provinsi'
    const provValue = value?.value ?? null
    if (selectedDaerah.value !== label) {
      selectedDaerah.value = label
    }
    if (selectedDaerahValue.value !== provValue) {
      selectedDaerahValue.value = provValue
    }
  },
  { deep: true }
)

// Calendar computed properties - optimized
const calendarDaysCache = new Map()

const calendarDays = computed(() => {
  const year = currentMonth.value.getFullYear()
  const month = currentMonth.value.getMonth()
  const cacheKey = `${year}-${month}`
  
  // Check cache first
  if (calendarDaysCache.has(cacheKey)) {
    return calendarDaysCache.get(cacheKey)
  }
  
  const firstDay = new Date(year, month, 1)
  const startDate = new Date(firstDay)
  startDate.setDate(startDate.getDate() - firstDay.getDay())
  
  const days = []
  const current = new Date(startDate)
  
  for (let i = 0; i < 42; i++) {
    days.push(new Date(current))
    current.setDate(current.getDate() + 1)
  }
  
  // Cache the result (limit cache size)
  if (calendarDaysCache.size > 12) {
    const firstKey = calendarDaysCache.keys().next().value
    calendarDaysCache.delete(firstKey)
  }
  calendarDaysCache.set(cacheKey, days)
  
  return days
})

const monthName = computed(() => {
  return currentMonth.value.toLocaleDateString('id-ID', { 
    month: 'long', 
    year: 'numeric' 
  })
})

const toggleDaerahDropdown = (event) => {
  if (event) {
    event.stopPropagation()
    event.preventDefault()
  }
  
  // Jika sudah terbuka, tutup
  if (showDaerahDropdown.value) {
    showDaerahDropdown.value = false
    return
  }
  
  // Calculate position based on screen size
  if (window.innerWidth >= 640) {
    // Desktop: position below button
    if (daerahButtonRef.value) {
      const rect = daerahButtonRef.value.getBoundingClientRect()
      daerahDropdownPosition.value = {
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right
      }
    }
  } else {
    // Mobile: position below the mobile icon button using ref
    if (mobileDaerahButtonRef.value) {
      const buttonRect = mobileDaerahButtonRef.value.getBoundingClientRect()
      daerahDropdownPosition.value = {
        top: buttonRect.bottom + 12,
        right: window.innerWidth - buttonRect.right
      }
    } else {
      daerahDropdownPosition.value = { top: 68, right: 12 }
    }
  }
  
  // Jika belum terbuka, buka dan tutup yang lain
  showDaerahDropdown.value = true
  showLocationDropdown.value = false
  showPeriodeDropdown.value = false
  showDatePicker.value = false
  showDataSourceDropdown.value = false
  daerahSearch.value = ''
}

const toggleLokasiDropdown = (event) => {
  if (event) {
    event.stopPropagation()
    event.preventDefault()
  }

  if (!hasProvinceSelection.value) {
    return
  }

  if (showLocationDropdown.value) {
    showLocationDropdown.value = false
    return
  }

  if (typeof window !== 'undefined' && window.innerWidth >= 640) {
    if (lokasiButtonRef.value) {
      const rect = lokasiButtonRef.value.getBoundingClientRect()
      locationDropdownPosition.value = {
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right
      }
    }
  } else if (typeof window !== 'undefined') {
    if (mobileLokasiButtonRef.value) {
      const buttonRect = mobileLokasiButtonRef.value.getBoundingClientRect()
      locationDropdownPosition.value = {
        top: buttonRect.bottom + 12,
        right: 12,
        left: 12
      }
    } else {
      locationDropdownPosition.value = { top: 76, right: 12, left: 12 }
    }
  }

  showLocationDropdown.value = true
  showDaerahDropdown.value = false
  showPeriodeDropdown.value = false
  showDatePicker.value = false
  showDataSourceDropdown.value = false
}

const toggleMobileMenuDropdown = (event) => {
  if (event) {
    event.stopPropagation()
    event.preventDefault()
  }
  showMobileMenuDropdown.value = !showMobileMenuDropdown.value
  if (showMobileMenuDropdown.value) {
    showDaerahDropdown.value = false
    showLocationDropdown.value = false
    showPeriodeDropdown.value = false
    showDatePicker.value = false
    showDataSourceDropdown.value = false
  }
}

const togglePeriodeDropdown = (event) => {
  if (event) {
    event.stopPropagation()
    event.preventDefault()
  }
  
  // Jika sudah terbuka, tutup
  if (showDatePicker.value) {
    showDatePicker.value = false
    showPeriodeDropdown.value = false
    return
  }
  
  // Calculate position based on screen size
  if (window.innerWidth >= 640) {
    // Desktop: position below button
    if (periodeButtonRef.value) {
      const rect = periodeButtonRef.value.getBoundingClientRect()
      periodeDropdownPosition.value = {
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right
      }
    }
  } else {
    // Mobile: position below the mobile icon button using ref
    if (mobilePeriodeButtonRef.value) {
      const buttonRect = mobilePeriodeButtonRef.value.getBoundingClientRect()
      periodeDropdownPosition.value = {
        top: buttonRect.bottom + 12,
        right: window.innerWidth - buttonRect.right
      }
    } else {
      periodeDropdownPosition.value = { top: 68, right: 12 }
    }
  }
  
  // Jika belum terbuka, buka dan tutup yang lain
  showDaerahDropdown.value = false
  showMonthYearPicker.value = false
  showLocationDropdown.value = false
  showWilayahDropdown.value = false
  showViolationTypeDropdown.value = false
  showDataSourceDropdown.value = false
  
  // Jika membuka date picker dan preset adalah "Tahun Ini", set ke bulan dan tahun saat ini
  if (selectedPeriode.value === 'Tahun Ini') {
    currentMonth.value = new Date()
  }
  
  // Buka date picker
  showDatePicker.value = true
  showPeriodeDropdown.value = false
}

    const closeAllDropdowns = () => {
      showDaerahDropdown.value = false
      showLocationDropdown.value = false
      showPeriodeDropdown.value = false
      showDatePicker.value = false
      showMonthYearPicker.value = false
      showMobileMenuDropdown.value = false
      showWilayahDropdown.value = false
      showLocationList.value = false
      showProvinceList.value = false
      showViolationTypeDropdown.value = false
      showDataSourceDropdown.value = false
    }

    const toggleWilayahDropdown = (event) => {
      if (event) {
        event.stopPropagation()
        event.preventDefault()
      }
      
      // Jika sudah terbuka, tutup
      if (showWilayahDropdown.value) {
        showWilayahDropdown.value = false
        return
      }
      
      // Calculate position based on screen size
      if (typeof window !== 'undefined' && window.innerWidth >= 640) {
        // Desktop: position below button
        if (wilayahButtonRef.value) {
          const rect = wilayahButtonRef.value.getBoundingClientRect()
          wilayahDropdownPosition.value = {
            top: rect.bottom + 8,
            right: window.innerWidth - rect.right
          }
        }
      } else if (typeof window !== 'undefined') {
        // Mobile: position below the mobile icon button using ref
        if (mobileWilayahButtonRef.value) {
          const buttonRect = mobileWilayahButtonRef.value.getBoundingClientRect()
          wilayahDropdownPosition.value = {
            top: buttonRect.bottom + 12,
            right: 12,
            left: 12
          }
        } else {
          wilayahDropdownPosition.value = { top: 68, right: 12, left: 12 }
        }
      }
      
      // Jika belum terbuka, buka dan tutup yang lain
      showWilayahDropdown.value = true
      showDaerahDropdown.value = false
      showLocationDropdown.value = false
      showPeriodeDropdown.value = false
      showDatePicker.value = false
      showMobileMenuDropdown.value = false
      showViolationTypeDropdown.value = false
      showDataSourceDropdown.value = false
      daerahSearch.value = ''
      locationSearch.value = ''
    }

    const toggleMonthYearPicker = () => {
      showMonthYearPicker.value = !showMonthYearPicker.value
    }

    const closeMonthYearPicker = () => {
      showMonthYearPicker.value = false
    }

    const jumpToYear = (year) => {
      const newMonth = new Date(currentMonth.value)
      newMonth.setFullYear(year)
      currentMonth.value = newMonth
    }

    const jumpToMonth = (monthIndex) => {
      const newMonth = new Date(currentMonth.value)
      newMonth.setMonth(monthIndex)
      currentMonth.value = newMonth
    }

    const applyMonthYearSelection = () => {
      showMonthYearPicker.value = false
    }

    // Global click handler untuk menutup dropdown ketika klik di luar
    const handleGlobalClick = (event) => {
      // Cek apakah ada dropdown yang terbuka
      if (!showDaerahDropdown.value && !showPeriodeDropdown.value && !showDatePicker.value && !showLocationDropdown.value && !showMobileMenuDropdown.value && !showWilayahDropdown.value && !showViolationTypeDropdown.value && !showDataSourceDropdown.value) {
        return
      }

      // Cek apakah click berada di dalam komponen yang terkait dropdown
      const filterContainer = event.target.closest('.filter-container')
      const dropdown = event.target.closest('.filter-dropdown-menu, .date-picker-menu, .wilayah-dropdown-menu, .violation-type-menu, .data-source-menu')
      const filterButton = event.target.closest('.filter-button')
      const searchInput = event.target.closest('.search-input')
      const calendarDay = event.target.closest('.calendar-day')
      
      // Jika click di dalam area yang relevan, jangan tutup dropdown
      if (filterContainer || dropdown || filterButton || searchInput || calendarDay) {
        return
      }
      
      // Tutup semua dropdown
      closeAllDropdowns()
    }

    // Mount/unmount event listeners
    onMounted(() => {
      document.addEventListener('click', handleGlobalClick)
      setPresetRange(selectedPeriode.value)
      fetchProvinces()
      // Fetch semua lokasi saat mount (tanpa filter provinsi)
      fetchProvinceLocations(null)
      // Fetch violation types
      fetchViolationTypes()
    })

    onUnmounted(() => {
      document.removeEventListener('click', handleGlobalClick)
      // Cleanup debounce timer
      if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer)
        searchDebounceTimer = null
      }
      if (locationSearchDebounceTimer) {
        clearTimeout(locationSearchDebounceTimer)
        locationSearchDebounceTimer = null
      }
      // Clear calendar cache
      calendarDaysCache.clear()
    })

const selectDaerah = (option) => {
  selectedDaerah.value = option.label
  selectedDaerahValue.value = option.value
  provinceFilterState.value = {
    label: option.label,
        value: option.value
      }
      showDaerahDropdown.value = false
      daerahSearch.value = ''
    }

const selectDaerahAndClose = (option) => {
  selectDaerah(option)
  showProvinceList.value = false
  daerahSearch.value = ''
  // Reset flag karena sudah pilih item - tampilkan value
  provinceClosedByClick.value = false
}

const onProvinceInputClick = (event) => {
  // Toggle dropdown provinsi
  if (showProvinceList.value) {
    showProvinceList.value = false
    provinceClosedByClick.value = true
    return
  }
  // Buka dropdown provinsi
  showProvinceList.value = true
  provinceClosedByClick.value = false
  // Tutup dropdown lokasi jika terbuka
  showLocationList.value = false
  locationSearch.value = ''
  // Kosongkan input saat klik agar user bisa langsung mengetik
  daerahSearch.value = ''
}

const onProvinceInputType = () => {
  // Pastikan dropdown terbuka saat user mengetik
  if (!showProvinceList.value) {
    showProvinceList.value = true
  }
}

const onLocationInputClick = (event) => {
  // Toggle dropdown lokasi
  if (showLocationList.value) {
    showLocationList.value = false
    locationClosedByClick.value = true
    return
  }
  // Buka dropdown lokasi
  showLocationList.value = true
  locationClosedByClick.value = false
  // Tutup dropdown provinsi jika terbuka
  showProvinceList.value = false
  daerahSearch.value = ''
  // Kosongkan input saat klik agar user bisa langsung mengetik
  locationSearch.value = ''
}

const onLocationInputType = () => {
  // Pastikan dropdown terbuka saat user mengetik
  if (!showLocationList.value) {
    showLocationList.value = true
  }
}

// Toggle functions untuk chevron click
const toggleProvinceList = () => {
  if (showProvinceList.value) {
    showProvinceList.value = false
    provinceClosedByClick.value = true
  } else {
    showProvinceList.value = true
    provinceClosedByClick.value = false
    // Saat membuka, tutup dropdown lain dan reset search
    showLocationList.value = false
    locationSearch.value = ''
    daerahSearch.value = ''
  }
}

const toggleLocationList = () => {
  if (showLocationList.value) {
    showLocationList.value = false
    locationClosedByClick.value = true
  } else {
    showLocationList.value = true
    locationClosedByClick.value = false
    // Saat membuka, tutup dropdown lain dan reset search
    showProvinceList.value = false
    daerahSearch.value = ''
    locationSearch.value = ''
  }
}

const selectLocation = (option) => {
  locationFilterState.value = {
    label: option?.label || 'Semua Lokasi',
    value: option?.value || null,
    type: option?.type || null,
    province: selectedDaerahValue.value
  }
  showLocationDropdown.value = false
}

const selectLocationAndClose = (option) => {
  selectLocation(option)
  showLocationList.value = false
  locationSearch.value = ''
  // Reset flag karena sudah pilih item - tampilkan value
  locationClosedByClick.value = false
}

const selectPeriode = (periode) => {
  setPresetRange(periode)
}

const selectMobileMenu = (menuId) => {
  setActiveMenu(menuId)
  showMobileMenuDropdown.value = false
}

const isYearSelectionActive = year => {
  if (!selectedRange.value.start || !selectedRange.value.end) return false
  const start = selectedRange.value.start
  const end = selectedRange.value.end
  return (
    start.getFullYear() === year &&
    start.getMonth() === 0 &&
    start.getDate() === 1 &&
    end.getFullYear() === year &&
    end.getMonth() === 11 &&
    end.getDate() === 31
  )
}

const isMonthSelectionActive = monthIndex => {
  if (!selectedRange.value.start || !selectedRange.value.end) return false
  const start = selectedRange.value.start
  const end = selectedRange.value.end
  const referenceYear = selectedQuickYear.value
  const firstDay = new Date(referenceYear, monthIndex, 1)
  const lastDay = new Date(referenceYear, monthIndex + 1, 0)

  return (
    start.getFullYear() === referenceYear &&
    end.getFullYear() === referenceYear &&
    start.getMonth() === monthIndex &&
    start.getDate() === firstDay.getDate() &&
    end.getMonth() === monthIndex &&
    end.getDate() === lastDay.getDate()
  )
}

const finalizeQuickSelection = (label, startDate, endDate) => {
  const start = normalizeDate(startDate)
  const end = normalizeDate(endDate)

  selectedRange.value = {
    start: new Date(start),
    end: new Date(end)
  }
  selectedPeriode.value = label
  selectedQuickYear.value = start.getFullYear()
  currentMonth.value = new Date(start)
  updateDateFilterState(label, start, end)
  isSelectingRange.value = false
  showDatePicker.value = false
  showPeriodeDropdown.value = false
}

const selectQuickYear = year => {
  const start = new Date(year, 0, 1)
  const end = new Date(year, 11, 31)
  finalizeQuickSelection(`Tahun ${year}`, start, end)
}

const selectQuickMonth = monthIndex => {
  const year = selectedQuickYear.value
  const start = new Date(year, monthIndex, 1)
  const end = new Date(year, monthIndex + 1, 0)
  const monthLabel = start.toLocaleDateString('id-ID', { month: 'long' })
  finalizeQuickSelection(`${monthLabel} ${year}`, start, end)
}

// Calendar functions
const previousMonth = () => {
  const newDate = new Date(currentMonth.value)
  newDate.setMonth(newDate.getMonth() - 1)
  currentMonth.value = newDate
}

const nextMonth = () => {
  const newDate = new Date(currentMonth.value)
  newDate.setMonth(newDate.getMonth() + 1)
  currentMonth.value = newDate
}

const selectDate = (date) => {
  const normalizedDate = normalizeDate(date)

  if (!isSelectingRange.value) {
    selectedRange.value = { start: normalizedDate, end: null }
    isSelectingRange.value = true
    return
  }

  const currentStart = selectedRange.value.start ? normalizeDate(selectedRange.value.start) : null

  if (currentStart && normalizedDate < currentStart) {
    selectedRange.value = { start: normalizedDate, end: currentStart }
  } else {
    selectedRange.value = {
      start: currentStart || normalizedDate,
      end: normalizedDate
    }
  }

  isSelectingRange.value = false
}

// Optimized date checking functions with cached timestamps
const rangeStartTime = computed(() => selectedRange.value.start?.getTime() ?? null)
const rangeEndTime = computed(() => selectedRange.value.end?.getTime() ?? null)

const isDateInRange = (date) => {
  const startTime = rangeStartTime.value
  if (!startTime) return false
  
  const dateTime = date.getTime()
  const endTime = rangeEndTime.value
  
  if (!endTime) return dateTime === startTime
  return dateTime >= startTime && dateTime <= endTime
}

const isDateRangeStart = (date) => {
  const startTime = rangeStartTime.value
  return startTime !== null && date.getTime() === startTime
}

const isDateRangeEnd = (date) => {
  const endTime = rangeEndTime.value
  return endTime !== null && date.getTime() === endTime
}

const isCurrentMonth = (date) => {
  return date.getMonth() === currentMonth.value.getMonth()
}

const applyDateRange = () => {
  if (selectedRange.value.start && selectedRange.value.end) {
    const start = normalizeDate(selectedRange.value.start)
    const end = normalizeDate(selectedRange.value.end)

    selectedRange.value = {
      start: new Date(start),
      end: new Date(end)
    }

    selectedQuickYear.value = start.getFullYear()
    currentMonth.value = new Date(start)
    selectedPeriode.value = `${formatDateDisplay(start)} - ${formatDateDisplay(end)}`
    updateDateFilterState('Rentang Tanggal', start, end)
    showDatePicker.value = false
    showPeriodeDropdown.value = false
    isSelectingRange.value = false
  }
}

const canApplyRange = computed(() => {
  return selectedRange.value.start && selectedRange.value.end
})

const clearDateRange = () => {
  isSelectingRange.value = false
  setPresetRange('Tahun Ini')
}

const cancelAndCloseCalendar = () => {
  showDatePicker.value = false
  showPeriodeDropdown.value = false
  isSelectingRange.value = false
}

const resetCalendarToThisYear = () => {
  const today = new Date()
  const startOfYear = new Date(today.getFullYear(), 0, 1)
  const endOfToday = normalizeDate(today)
  
  selectedRange.value = {
    start: new Date(startOfYear),
    end: new Date(endOfToday)
  }
  
  // Langsung apply dan tutup calendar
  selectedQuickYear.value = startOfYear.getFullYear()
  currentMonth.value = new Date(startOfYear)
  selectedPeriode.value = 'Tahun Ini'
  updateDateFilterState('Tahun Ini', startOfYear, endOfToday)
  showDatePicker.value = false
  showPeriodeDropdown.value = false
  isSelectingRange.value = false
}

// Debug: Log data saat component mounted
</script>

<template>
  <header class="header-container">
    <!-- Subtle top border glow -->
    <div class="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent"></div>
    
    <!-- Desktop & Tablet Layout -->
    <div class="hidden sm:flex relative h-full w-full items-center justify-between gap-2">
      <!-- Left Section: Logo & Title -->
      <div class="flex items-center gap-2 flex-shrink-0">
        <div class="logo-icon">
          <svg class="icon-svg text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
        </div>
        <h1 class="dashboard-title">
          DASHBOARD ODOL
        </h1>
      </div>

      <!-- Center Section: Navigation Menu -->
      <div class="flex-1 flex items-center justify-center min-w-0 px-2">
        <nav class="flex items-center gap-1 md:gap-2">
          <button
            v-for="menu in menus"
            :key="menu.id"
            class="menu-item"
            :class="{ active: activeMenu === menu.id }"
            @click="setActiveMenu(menu.id)"
          >
            {{ menu.label }}
          </button>
        </nav>
      </div>

      <!-- Right Section: Filter Controls -->
      <div class="flex items-center gap-2 relative z-[60] flex-shrink-0" @click.stop>
        <!-- Jenis Pelanggaran Filter (ODOL only) -->
        <div v-if="isOdolTab" class="relative filter-container">
          <button 
            ref="violationTypeButtonRef"
            class="filter-button"
            :class="{ 'opacity-70': isLoadingViolationTypes }"
            @click="toggleViolationTypeDropdown"
          >
            <svg class="filter-icon text-cyan-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span class="filter-text hidden min-[500px]:inline">{{ selectedViolationTypeLabel }}</span>
            <svg 
              class="filter-chevron text-white/50 transition-transform duration-200 flex-shrink-0 hidden min-[500px]:block"
              :class="{ 'rotate-180': showViolationTypeDropdown }"
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          
          <!-- Violation Type Dropdown -->
          <div 
            v-if="showViolationTypeDropdown" 
            class="filter-dropdown-menu violation-type-menu"
            @click.stop
          >
            <div class="dropdown-items">
              <div v-if="isLoadingViolationTypes" class="filter-dropdown-item disabled">
                Memuat data...
              </div>
              <button 
                v-else
                v-for="(option, index) in violationTypeOptions" 
                :key="`violation-type-${option.value || 'all'}-${index}`"
                class="filter-dropdown-item"
                :class="{ active: violationTypeFilterState?.value === option.value }"
                @click="selectViolationType(option)"
                type="button"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- Data Source Filter (ODOL only) -->
        <div v-if="isOdolTab" class="relative filter-container">
          <button
            class="filter-button"
            @click="toggleDataSourceDropdown"
          >
            <svg class="filter-icon text-cyan-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M7 12h10M9 18h6" />
            </svg>
            <span class="filter-text hidden min-[500px]:inline">{{ selectedDataSourceLabel }}</span>
            <svg 
              class="filter-chevron text-white/50 transition-transform duration-200 flex-shrink-0 hidden min-[500px]:block"
              :class="{ 'rotate-180': showDataSourceDropdown }"
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          
          <div 
            v-if="showDataSourceDropdown" 
            class="filter-dropdown-menu data-source-menu"
            @click.stop
          >
            <div class="dropdown-items">
              <button 
                v-for="(option, index) in dataSourceOptions" 
                :key="`data-source-${option.value}-${index}`"
                class="filter-dropdown-item"
                :class="{ active: dataSourceFilterState?.value === option.value }"
                @click="selectDataSource(option)"
                type="button"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- Wilayah Filter (Provinsi untuk semua, Lokasi hanya ODOL) -->
        <div class="relative filter-container">
          <button 
            ref="wilayahButtonRef"
            class="filter-button"
            @click.prevent.stop="toggleWilayahDropdown"
            :class="{ 'opacity-70': isLoadingLocations || isLoadingProvinces }"
          >
            <svg class="filter-icon text-cyan-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span class="filter-text hidden min-[500px]:inline">{{ selectedWilayahLabel }}</span>
            <svg 
              class="filter-chevron text-white/50 transition-transform duration-200 flex-shrink-0 hidden min-[500px]:block"
              :class="{ 'rotate-180': showWilayahDropdown }"
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>

        <!-- Wilayah Dropdown Gabungan - Teleport to body -->
        <Teleport to="body">
          <div 
            v-if="showWilayahDropdown" 
            class="wilayah-dropdown-menu"
            :style="wilayahDropdownPosition.top > 0 ? { 
              top: `${wilayahDropdownPosition.top}px !important`,
              right: wilayahDropdownPosition.right !== undefined ? `${wilayahDropdownPosition.right}px !important` : undefined,
              left: wilayahDropdownPosition.left !== undefined ? `${wilayahDropdownPosition.left}px !important` : undefined
            } : {}"
            @click.stop
          >
            <!-- Section Provinsi -->
            <div class="wilayah-section">
              <div class="wilayah-section-header">
                <svg class="w-3.5 h-3.5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span>Provinsi</span>
              </div>
              <!-- Input provinsi selalu muncul -->
              <div class="autocomplete-search provinsi-input-wrapper">
                <div class="relative">
                  <input
                    v-model="provinceInputValue"
                    type="text"
                    placeholder="Cari provinsi..."
                    class="search-input provinsi-search-input"
                    @click.stop="onProvinceInputClick"
                    @input="onProvinceInputType"
                  />
                  <!-- Indicator/chevron - bisa diklik untuk toggle -->
                  <div 
                    class="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 -m-1 hover:bg-white/10 rounded transition-colors"
                    @click.stop="toggleProvinceList"
                  >
                    <svg 
                      class="w-3.5 h-3.5 text-white/40 transition-transform duration-200" 
                      :class="{ 'rotate-180': showProvinceList }"
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              </div>
              <!-- Dropdown list provinsi (hanya muncul saat input diklik) -->
              <div v-show="showProvinceList" class="dropdown-items wilayah-items provinsi-dropdown-list">
                <div v-if="isLoadingProvinces" class="filter-dropdown-item disabled">
                  Memuat data provinsi...
                </div>
                <div v-else-if="filteredDaerahOptions.length === 0" class="filter-dropdown-item disabled">
                  Tidak ditemukan "{{ daerahSearch }}"
                </div>
                <button 
                  v-for="(option, index) in filteredDaerahOptions" 
                  :key="`daerah-${option.value || 'all'}-${index}`"
                  class="filter-dropdown-item"
                  :class="{ active: selectedDaerah === option.label }"
                  @click="selectDaerahAndClose(option)"
                  type="button"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <!-- Section Lokasi (hanya untuk ODOL tab) -->
            <div v-if="isOdolTab" class="wilayah-section wilayah-section-lokasi">
              <div class="wilayah-section-header">
                <svg class="w-3.5 h-3.5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 11c1.657 0 3-1.343 3-3S13.657 5 12 5 9 6.343 9 8s1.343 3 3 3z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.5 10.5A7.5 7.5 0 1112 3a7.5 7.5 0 017.5 7.5zM12 22s6-4.5 6-10.5S12 1 12 1 6 6.5 6 12.5 12 22 12 22z" />
                </svg>
                <span>Lokasi<template v-if="hasProvinceSelection"> ({{ selectedDaerah }})</template><template v-else> (Semua)</template></span>
              </div>
              <!-- Input lokasi selalu muncul -->
              <div class="autocomplete-search lokasi-input-wrapper">
                <div class="relative">
                  <input
                    v-model="locationInputValue"
                    type="text"
                    placeholder="Cari lokasi..."
                    class="search-input lokasi-search-input"
                    @click.stop="onLocationInputClick"
                    @input="onLocationInputType"
                  />
                  <!-- Indicator/chevron - bisa diklik untuk toggle -->
                  <div 
                    class="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 -m-1 hover:bg-white/10 rounded transition-colors"
                    @click.stop="toggleLocationList"
                  >
                    <svg 
                      class="w-3.5 h-3.5 text-white/40 transition-transform duration-200" 
                      :class="{ 'rotate-180': showLocationList }"
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              </div>
              <!-- Dropdown list lokasi -->
              <div v-show="showLocationList" class="dropdown-items wilayah-items lokasi-dropdown-list">
                <div v-if="isLoadingLocations" class="filter-dropdown-item disabled">
                  Memuat lokasi...
                </div>
                <template v-else>
                  <button 
                    class="filter-dropdown-item"
                    :class="{ active: locationFilterState?.value === null }"
                    type="button"
                    @click="selectLocationAndClose(locationOptions[0])"
                  >
                    Semua Lokasi
                  </button>
                  <div v-if="filteredLocationOptions.length <= 1 && locationSearch" class="filter-dropdown-item disabled">
                    Tidak ada lokasi yang cocok
                  </div>
                  <button
                    v-for="(option, index) in filteredLocationOptions.slice(1)"
                    :key="`lokasi-${option.value || 'all'}-${index}`"
                    class="filter-dropdown-item"
                    :class="{ active: locationFilterState?.value === option.value }"
                    type="button"
                    @click="selectLocationAndClose(option)"
                  >
                    <div class="flex items-start justify-between gap-3">
                      <div class="flex flex-col text-left">
                        <span class="font-semibold leading-tight text-white">{{ option.label }}</span>
                      </div>
                      <span 
                        v-if="option.type" 
                        class="inline-flex items-center justify-center text-[0.6rem] uppercase tracking-wide px-2 py-1 rounded border border-white/10 bg-white/5 text-amber-200 leading-none"
                      >
                        {{ option.type.toUpperCase() }}
                      </span>
                    </div>
                  </button>
                </template>
              </div>
            </div>
          </div>
        </Teleport>

        <!-- Periode Filter -->
        <div class="relative filter-container">
          <button 
            ref="periodeButtonRef"
            class="filter-button"
            @click="togglePeriodeDropdown"
          >
            <svg class="filter-icon text-cyan-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span class="filter-text hidden min-[500px]:inline">{{ selectedPeriode }}</span>
            <svg 
              class="filter-chevron text-white/50 transition-transform duration-200 flex-shrink-0 hidden min-[500px]:block"
              :class="{ 'rotate-180': showPeriodeDropdown }"
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>

        <!-- Date Picker Menu with Sidebar Layout - Teleport to body for mobile -->
        <Teleport to="body">
          <div 
            v-if="showDatePicker" 
            class="date-picker-menu"
            :style="periodeDropdownPosition.top > 0 ? { 
              top: `${periodeDropdownPosition.top}px !important`,
              right: `${periodeDropdownPosition.right}px !important`
            } : {}"
            @click.stop
          >
            <div class="date-picker-content">
              <!-- Left Sidebar: Period Options -->
              <div class="period-sidebar">
                <div class="period-title">Pilih Periode</div>
                <div class="period-options">
                  <button 
                    v-for="(periode, index) in periodeOptions.slice(0, -1)" 
                    :key="`sidebar-periode-${index}`"
                    class="period-option"
                    :class="{ active: selectedPeriode === periode }"
                    @click="selectPeriode(periode)"
                  >
                    {{ periode }}
                  </button>
                </div>
              </div>

              <!-- Right Panel: Calendar -->
              <div class="calendar-panel">
                <div class="calendar-header">
                  <button class="nav-button" @click="previousMonth">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <div class="month-year-selector">
                    <button class="month-year-button" @click.stop="toggleMonthYearPicker">
                      {{ monthName }}
                      <svg class="w-3 h-3 ml-1 transition-transform" :class="{ 'rotate-180': showMonthYearPicker }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    
                    <!-- Month & Year Picker Popup -->
                    <div v-if="showMonthYearPicker" class="month-year-picker" @click.stop>
                      <div class="picker-section">
                        <label class="picker-label">Tahun</label>
                        <div class="year-grid">
                          <button
                            v-for="year in quickYearOptions"
                            :key="`picker-year-${year}`"
                            class="year-option"
                            :class="{ active: currentMonth.getFullYear() === year }"
                            @click.stop="jumpToYear(year)"
                          >
                            {{ year }}
                          </button>
                        </div>
                      </div>
                      <div class="picker-section">
                        <label class="picker-label">Bulan</label>
                        <div class="month-grid">
                          <button
                            v-for="month in quickMonthOptions"
                            :key="`picker-month-${month.value}`"
                            class="month-option"
                            :class="{ active: currentMonth.getMonth() === month.value }"
                            @click.stop="jumpToMonth(month.value)"
                          >
                            {{ month.label }}
                          </button>
                        </div>
                      </div>
                      <div class="picker-actions">
                        <button class="picker-btn picker-btn-primary" @click.stop="applyMonthYearSelection">
                          Terapkan
                        </button>
                        <button class="picker-btn picker-btn-cancel" @click.stop="closeMonthYearPicker">
                          Batal
                        </button>
                      </div>
                    </div>
                  </div>
                  <button class="nav-button" @click="nextMonth">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>

                <div class="days-header">
                  <div class="day-header">Min</div>
                  <div class="day-header">Sen</div>
                  <div class="day-header">Sel</div>
                  <div class="day-header">Rab</div>
                  <div class="day-header">Kam</div>
                  <div class="day-header">Jum</div>
                  <div class="day-header">Sab</div>
                </div>

                <div class="calendar-grid">
                  <button
                    v-for="(day, index) in calendarDays"
                    :key="index"
                    class="calendar-day"
                    :class="{
                      'other-month': !isCurrentMonth(day),
                      'in-range': isDateInRange(day),
                      'range-start': isDateRangeStart(day),
                      'range-end': isDateRangeEnd(day)
                    }"
                    @click="selectDate(day)"
                  >
                    {{ day.getDate() }}
                  </button>
                </div>

                <div class="calendar-actions">
                  <button class="date-btn date-btn-reset" @click="resetCalendarToThisYear">
                    Reset
                  </button>
                  <button class="date-btn date-btn-cancel" @click="cancelAndCloseCalendar">
                    Batal
                  </button>
                  <button class="date-btn date-btn-apply" @click="applyDateRange" :disabled="!canApplyRange">
                    Terapkan
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Teleport>
      </div>
    </div>

    <!-- Mobile Layout -->
    <div class="sm:hidden flex items-center justify-between h-full w-full relative z-20">
      <!-- Left: Navigation Dropdown -->
      <div class="relative z-20 w-36">
        <button
          class="mobile-menu-button"
          @click.stop="toggleMobileMenuDropdown"
          :class="{ open: showMobileMenuDropdown }"
        >
          <span class="mobile-menu-label">{{ activeMenuLabel }}</span>
          <svg class="w-3.5 h-3.5 text-white/70 transition-transform" :class="{ 'rotate-180': showMobileMenuDropdown }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        <div v-if="showMobileMenuDropdown" class="mobile-menu-dropdown">
          <button
            v-for="menu in menus"
            :key="`mobile-dropdown-${menu.id}`"
            class="mobile-menu-item"
            :class="{ active: activeMenu === menu.id }"
            @click.stop="selectMobileMenu(menu.id)"
          >
            {{ menu.label }}
          </button>
        </div>
      </div>

      <!-- Right: Filter Icons -->
      <div class="flex items-center gap-2.5 relative z-[60]">
        <!-- Violation Type Filter (ODOL only) -->
        <div v-if="isOdolTab" class="relative filter-container">
          <button
            class="mobile-icon-btn"
            @click.stop="toggleViolationTypeDropdown"
            :class="{ active: showViolationTypeDropdown }"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </button>
          <div
            v-if="showViolationTypeDropdown"
            class="filter-dropdown-menu violation-type-menu"
            @click.stop
          >
            <div class="dropdown-items">
              <div v-if="isLoadingViolationTypes" class="filter-dropdown-item disabled">
                Memuat data...
              </div>
              <button
                v-else
                v-for="(option, index) in violationTypeOptions"
                :key="`mobile-violation-type-${option.value || 'all'}-${index}`"
                class="filter-dropdown-item"
                :class="{ active: violationTypeFilterState?.value === option.value }"
                @click="selectViolationType(option)"
                type="button"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- Data Source Filter (ODOL only) -->
        <div v-if="isOdolTab" class="relative filter-container">
          <button
            class="mobile-icon-btn"
            @click.stop="toggleDataSourceDropdown"
            :class="{ active: showDataSourceDropdown }"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M7 12h10M9 18h6" />
            </svg>
          </button>
          <div
            v-if="showDataSourceDropdown"
            class="filter-dropdown-menu data-source-menu"
            @click.stop
          >
            <div class="dropdown-items">
              <button
                v-for="(option, index) in dataSourceOptions"
                :key="`mobile-data-source-${option.value}-${index}`"
                class="filter-dropdown-item"
                :class="{ active: dataSourceFilterState?.value === option.value }"
                @click="selectDataSource(option)"
                type="button"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- Wilayah Filter -->
        <button 
          ref="mobileWilayahButtonRef"
          class="mobile-icon-btn" 
          @click.stop="toggleWilayahDropdown" 
          :class="{ active: showWilayahDropdown }"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
        <button 
          ref="mobilePeriodeButtonRef"
          class="mobile-icon-btn" 
          @click.stop="togglePeriodeDropdown" 
          :class="{ active: showDatePicker }"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
/* Clean Header Container */
.header-container {
  position: relative;
  height: auto;
  min-height: 3.75rem;
  padding: 0.625rem 0.75rem;
  overflow: visible;
  background: linear-gradient(135deg, 
    rgba(15, 39, 65, 0.5) 0%, 
    rgba(10, 28, 48, 0.6) 100%);
  backdrop-filter: blur(20px);
  border-bottom: 1px solid rgba(6, 182, 212, 0.15);
  box-shadow: 
    0 4px 12px rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
  z-index: 50;
  pointer-events: auto;
}

@media (min-width: 640px) {
  .header-container {
    height: 3.5rem;
    min-height: auto;
    padding: 0 1rem;
  }
}

@media (min-width: 768px) {
  .header-container {
    height: 3.75rem;
    padding: 0 1.5rem;
  }
}

@media (min-width: 1024px) {
  .header-container {
    height: 4rem;
    padding: 0 2rem;
  }
}

/* Logo Icon */
.logo-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  background: linear-gradient(135deg, 
    rgba(6, 182, 212, 0.15) 0%, 
    rgba(14, 165, 233, 0.1) 100%);
  border: 1px solid rgba(34, 211, 238, 0.25);
  box-shadow: 0 2px 8px rgba(6, 182, 212, 0.15);
  flex-shrink: 0;
}

.icon-svg {
  width: 12px;
  height: 12px;
}

@media (min-width: 640px) {
  .logo-icon {
    width: 24px;
    height: 24px;
  }
  
  .icon-svg {
    width: 13px;
    height: 13px;
  }
}

@media (min-width: 1024px) {
  .logo-icon {
    width: 28px;
    height: 28px;
    border-radius: 6px;
  }
  
  .icon-svg {
    width: 16px;
    height: 16px;
  }
}

/* Dashboard Title */
.dashboard-title {
  font-size: 0.625rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #ffffff;
  text-shadow: 0 2px 10px rgba(34, 211, 238, 0.2);
  white-space: nowrap;
}

@media (min-width: 640px) {
  .dashboard-title {
    font-size: 0.7rem;
    letter-spacing: 0.12em;
  }
}

@media (min-width: 768px) {
  .dashboard-title {
    font-size: 0.75rem;
    letter-spacing: 0.15em;
  }
}

@media (min-width: 1024px) {
  .dashboard-title {
    font-size: 0.8125rem;
    letter-spacing: 0.18em;
  }
}

/* Mobile Navigation Pills */
.mobile-nav-pill {
  position: relative;
  z-index: 20;
  font-size: 0.6875rem;
  padding: 0.5rem 1rem;
  border-radius: 24px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: rgba(255, 255, 255, 0.6);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

.mobile-nav-pill.active {
  color: white;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.3), rgba(14, 165, 233, 0.25));
  border-color: rgba(6, 182, 212, 0.5);
  font-weight: 600;
  box-shadow: 
    0 0 16px rgba(6, 182, 212, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.mobile-nav-pill:not(.active):active {
  background: rgba(255, 255, 255, 0.08);
  transform: scale(0.96);
}

.mobile-nav-pill:active {
  transform: scale(0.96);
}

.mobile-menu-button {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
  padding: 0.55rem 0.75rem;
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.9);
  font-weight: 600;
  letter-spacing: 0.01em;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: all 0.2s ease;
}

.mobile-menu-button.open {
  border-color: rgba(6, 182, 212, 0.5);
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2), rgba(14, 165, 233, 0.15));
  box-shadow: 0 0 12px rgba(6, 182, 212, 0.25);
}

.mobile-menu-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-menu-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  width: 100%;
  background: rgba(8, 22, 40, 0.98);
  border: 1px solid rgba(34, 211, 238, 0.3);
  border-radius: 0.75rem;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
  overflow: hidden;
  z-index: 70;
  backdrop-filter: blur(16px);
}

.mobile-menu-item {
  width: 100%;
  text-align: left;
  padding: 0.65rem 0.85rem;
  color: rgba(255, 255, 255, 0.85);
  background: transparent;
  border: none;
  cursor: pointer;
  font-weight: 600;
  letter-spacing: 0.01em;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.mobile-menu-item:hover,
.mobile-menu-item.active {
  background: rgba(34, 211, 238, 0.12);
  color: rgba(255, 255, 255, 0.95);
}

/* Mobile Icon Buttons */
.mobile-icon-btn {
  position: relative;
  z-index: 60;
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 11px;
  backdrop-filter: blur(12px);
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  color: rgba(255, 255, 255, 0.65);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.mobile-icon-btn.active {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.25), rgba(14, 165, 233, 0.2));
  border-color: rgba(6, 182, 212, 0.5);
  color: rgb(6, 182, 212);
  box-shadow: 
    0 0 16px rgba(6, 182, 212, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.mobile-icon-btn:not(.active):active {
  background: rgba(255, 255, 255, 0.12);
}

.mobile-icon-btn:active {
  transform: scale(0.92);
}

/* Navigation Menu Styles - Unified */
.menu-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.3rem 0.4rem;
  font-size: 0.6rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: rgba(255, 255, 255, 0.7);
  background: transparent;
  border: none;
  border-radius: 5px;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
  white-space: nowrap;
}

@media (min-width: 480px) {
  .menu-item {
    padding: 0.35rem 0.5rem;
    font-size: 0.625rem;
  }
}

@media (min-width: 640px) {
  .menu-item {
    padding: 0.4rem 0.65rem;
    font-size: 0.7rem;
    letter-spacing: 0.03em;
  }
}

@media (min-width: 768px) {
  .menu-item {
    padding: 0.45rem 0.8rem;
    font-size: 0.75rem;
    letter-spacing: 0.04em;
    border-radius: 6px;
  }
}

@media (min-width: 1024px) {
  .menu-item {
    padding: 0.5rem 1rem;
    font-size: 0.8125rem;
    letter-spacing: 0.05em;
  }
}

/* Subtle glow effect on hover */
.menu-item::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at center, rgba(6, 182, 212, 0.15) 0%, transparent 70%);
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}

.menu-item:hover::before {
  opacity: 1;
}

/* Hover state */
.menu-item:hover {
  color: rgba(255, 255, 255, 0.9);
  background: rgba(6, 182, 212, 0.05);
  transform: translateY(-1px);
}

/* Active state with enhanced visual feedback */
.menu-item.active {
  color: #ffffff;
  font-weight: 600;
  background: linear-gradient(135deg, 
    rgba(6, 182, 212, 0.15) 0%, 
    rgba(14, 165, 233, 0.12) 100%);
  box-shadow: 
    0 3px 8px rgba(6, 182, 212, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.1),
    inset 0 -1px 0 rgba(6, 182, 212, 0.3);
  transform: translateY(0);
}

/* Bottom indicator bar for active state */
.menu-item.active::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 50%;
  transform: translateX(-50%);
  width: 60%;
  height: 2px;
  background: linear-gradient(90deg, 
    transparent 0%, 
    rgba(34, 211, 238, 0.8) 20%,
    rgba(6, 182, 212, 1) 50%,
    rgba(34, 211, 238, 0.8) 80%,
    transparent 100%);
  box-shadow: 0 0 8px rgba(6, 182, 212, 0.6);
  animation: glowLine 2s ease-in-out infinite;
}

@keyframes glowLine {
  0%, 100% {
    opacity: 0.6;
    box-shadow: 0 0 8px rgba(6, 182, 212, 0.6);
  }
  50% {
    opacity: 1;
    box-shadow: 0 0 12px rgba(6, 182, 212, 0.8);
  }
}

/* Active state hover enhancement */
.menu-item.active:hover {
  background: linear-gradient(135deg, 
    rgba(6, 182, 212, 0.18) 0%, 
    rgba(14, 165, 233, 0.15) 100%);
  box-shadow: 
    0 4px 12px rgba(6, 182, 212, 0.25),
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    inset 0 -1px 0 rgba(6, 182, 212, 0.4);
}

/* Filter Container */
.filter-container {
  position: relative;
  z-index: 10000;
}

/* Filter Button */
.filter-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  padding: 0.375rem 0.375rem;
  background: linear-gradient(135deg, rgba(8, 22, 40, 0.8), rgba(15, 39, 65, 0.6));
  border: 1px solid rgba(34, 211, 238, 0.4);
  border-radius: 5px;
  cursor: pointer;
  transition: all 0.3s ease;
  min-width: auto;
  position: relative;
  z-index: 11;
  backdrop-filter: blur(12px);
  box-shadow: 
    0 4px 8px rgba(0, 0, 0, 0.2),
    0 0 0 1px rgba(34, 211, 238, 0.1) inset,
    0 2px 4px rgba(34, 211, 238, 0.1);
}

@media (min-width: 480px) {
  .filter-button {
    padding: 0.4rem 0.4rem;
  }
}

@media (min-width: 640px) {
  .filter-button {
    gap: 0.3rem;
    padding: 0.425rem 0.5rem;
  }
}

@media (min-width: 768px) {
  .filter-button {
    gap: 0.375rem;
    padding: 0.5rem 0.625rem;
    border-radius: 6px;
  }
}

@media (min-width: 1024px) {
  .filter-button {
    gap: 0.5rem;
    padding: 0.5rem 0.875rem;
    border-radius: 7px;
  }
}

.filter-button::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(135deg, 
    rgba(34, 211, 238, 0.1) 0%, 
    transparent 30%, 
    transparent 70%, 
    rgba(6, 182, 212, 0.1) 100%
  );
  border-radius: 8px;
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}

.filter-button:hover {
  background: linear-gradient(135deg, rgba(15, 39, 65, 0.9), rgba(8, 22, 40, 0.8));
  border-color: rgba(34, 211, 238, 0.6);
  box-shadow: 
    0 6px 16px rgba(0, 0, 0, 0.3),
    0 0 0 1px rgba(34, 211, 238, 0.2) inset,
    0 4px 8px rgba(34, 211, 238, 0.2),
    0 0 20px rgba(34, 211, 238, 0.1);
  transform: translateY(-1px);
}

.filter-button:hover::before {
  opacity: 1;
}

.filter-button:active {
  transform: translateY(0);
  box-shadow: 
    0 2px 8px rgba(0, 0, 0, 0.2),
    0 0 0 1px rgba(34, 211, 238, 0.3) inset,
    0 1px 4px rgba(34, 211, 238, 0.2);
}

.filter-text {
  font-size: 0.65rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
  white-space: nowrap;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.3s ease;
  max-width: 70px;
}

@media (min-width: 640px) {
  .filter-text {
    font-size: 0.7rem;
    max-width: 80px;
  }
}

@media (min-width: 768px) {
  .filter-text {
    font-size: 0.725rem;
    max-width: 90px;
  }
}

@media (min-width: 1024px) {
  .filter-text {
    font-size: 0.75rem;
    max-width: 100px;
  }
}

@media (min-width: 1280px) {
  .filter-text {
    font-size: 0.8125rem;
    max-width: 120px;
  }
}

.filter-button:hover .filter-text {
  color: rgba(34, 211, 238, 0.95);
}

/* Filter Icons */
.filter-icon {
  width: 13px;
  height: 13px;
}

.filter-chevron {
  width: 11px;
  height: 11px;
}

@media (min-width: 640px) {
  .filter-icon {
    width: 14px;
    height: 14px;
  }
  
  .filter-chevron {
    width: 12px;
    height: 12px;
  }
}

@media (min-width: 768px) {
  .filter-icon {
    width: 15px;
    height: 15px;
  }
  
  .filter-chevron {
    width: 13px;
    height: 13px;
  }
}

@media (min-width: 1024px) {
  .filter-icon {
    width: 16px;
    height: 16px;
  }
  
  .filter-chevron {
    width: 14px;
    height: 14px;
  }
}

/* Filter Dropdown Menu */
.filter-dropdown-menu {
  position: fixed;
  z-index: 999999 !important;
  background: rgba(8, 22, 40, 0.98) !important;
  backdrop-filter: blur(24px);
  border: 1px solid rgba(34, 211, 238, 0.3);
  border-radius: 8px;
  box-shadow: 
    0 16px 40px rgba(0, 0, 0, 0.6),
    0 8px 16px rgba(6, 182, 212, 0.2);
  overflow: visible !important;
  max-height: 260px;
  transform: translateZ(0);
  will-change: transform;
  pointer-events: auto !important;
  touch-action: auto !important;
  /* Mobile positioning - right below header */
  top: calc(3.75rem + 8px);
  right: 0.75rem;
  left: auto;
  min-width: 200px;
  max-width: calc(100vw - 1.5rem);
  width: 240px;
}

.location-menu {
  box-sizing: border-box;
  max-height: min(70vh, 420px) !important;
  max-width: min(92vw, 360px) !important;
  width: min(92vw, 340px) !important;
  overflow: hidden !important;
}

.location-menu .dropdown-items {
  max-height: min(65vh, 360px) !important;
  overflow-y: auto !important;
  padding-right: 0.5rem;
}

.location-menu .filter-dropdown-item {
  white-space: normal;
  line-height: 1.2;
  padding-top: 0.55rem;
  padding-bottom: 0.55rem;
  word-break: break-word;
  max-width: 100%;
}

.location-menu .filter-dropdown-item.active {
  white-space: normal;
}

@media (max-width: 640px) {
  .location-menu {
    width: calc(100vw - 1.5rem) !important;
    max-width: calc(100vw - 1.5rem) !important;
  }
}

/* Violation Type Menu */
.violation-type-menu {
  position: absolute !important;
  top: calc(100% + 8px) !important;
  right: 0 !important;
  left: auto !important;
  min-width: 200px;
  max-width: 280px;
  width: auto;
}

.violation-type-menu .dropdown-items {
  max-height: 280px;
  overflow-y: auto;
}

/* Data Source Menu */
.data-source-menu {
  position: absolute !important;
  top: calc(100% + 8px) !important;
  right: 0 !important;
  left: auto !important;
  min-width: 200px;
  max-width: 260px;
  width: auto;
}


@media (min-width: 640px) {
  .filter-dropdown-menu {
    position: fixed;
    /* top and right will be set via inline style from JS */
    left: auto;
    width: auto;
    min-width: 220px;
    max-width: 260px;
  }
}

@media (min-width: 768px) {
  .filter-dropdown-menu {
    min-width: 240px;
    max-width: 280px;
    max-height: 280px;
  }
}

@media (min-width: 1024px) {
  .filter-dropdown-menu {
    min-width: 260px;
    max-width: 300px;
    max-height: 300px;
    border-radius: 9px;
  }
}

/* Wilayah Dropdown Menu (Gabungan Provinsi & Lokasi) */
.wilayah-dropdown-menu {
  position: fixed;
  z-index: 999999 !important;
  background: rgba(8, 22, 40, 0.98) !important;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(34, 211, 238, 0.3);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  max-height: min(80vh, 520px);
  transform: translateZ(0);
  will-change: opacity;
  contain: layout style paint;
  pointer-events: auto !important;
  touch-action: auto !important;
  top: calc(3.75rem + 8px);
  right: 0.75rem;
  left: auto;
  min-width: 280px;
  max-width: calc(100vw - 1.5rem);
  width: 320px;
}

@media (min-width: 640px) {
  .wilayah-dropdown-menu {
    position: fixed;
    left: auto;
    width: 340px;
    min-width: 320px;
    max-width: 380px;
  }
}

@media (min-width: 768px) {
  .wilayah-dropdown-menu {
    min-width: 340px;
    max-width: 400px;
  }
}

@media (min-width: 1024px) {
  .wilayah-dropdown-menu {
    min-width: 360px;
    max-width: 420px;
    border-radius: 12px;
  }
}

.wilayah-section {
  border-bottom: 1px solid rgba(34, 211, 238, 0.15);
}

.wilayah-section:last-child {
  border-bottom: none;
}

.wilayah-section-lokasi {
  border-top: 1px solid rgba(251, 191, 36, 0.2);
  background: rgba(251, 191, 36, 0.03);
}

.wilayah-section-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem 0.375rem;
  font-size: 0.65rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(255, 255, 255, 0.7);
  background: rgba(15, 39, 65, 0.4);
}

.wilayah-items {
  max-height: 220px !important;
  overflow-y: auto !important;
}

.wilayah-section-lokasi .wilayah-items {
  max-height: 240px !important;
}

/* Lokasi Input Wrapper */
.lokasi-input-wrapper {
  border-bottom: none;
  padding-bottom: 0.375rem;
}

.lokasi-search-input {
  padding-right: 1.75rem !important;
}

.lokasi-dropdown-list {
  border-top: 1px solid rgba(251, 191, 36, 0.15);
  margin-top: 0.25rem;
  max-height: 280px !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  contain: layout style;
}

/* Provinsi Input Wrapper */
.provinsi-input-wrapper {
  border-bottom: none;
  padding-bottom: 0.375rem;
}

.provinsi-search-input {
  padding-right: 1.75rem !important;
}

.provinsi-dropdown-list {
  border-top: 1px solid rgba(34, 211, 238, 0.15);
  margin-top: 0.25rem;
  max-height: 280px !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  contain: layout style;
}

/* Custom scrollbar untuk dropdown list */
.lokasi-dropdown-list::-webkit-scrollbar,
.provinsi-dropdown-list::-webkit-scrollbar,
.wilayah-items::-webkit-scrollbar {
  width: 4px;
}

.lokasi-dropdown-list::-webkit-scrollbar-track,
.provinsi-dropdown-list::-webkit-scrollbar-track,
.wilayah-items::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 2px;
}

.lokasi-dropdown-list::-webkit-scrollbar-thumb,
.provinsi-dropdown-list::-webkit-scrollbar-thumb,
.wilayah-items::-webkit-scrollbar-thumb {
  background: rgba(34, 211, 238, 0.3);
  border-radius: 2px;
}

.lokasi-dropdown-list::-webkit-scrollbar-thumb:hover,
.provinsi-dropdown-list::-webkit-scrollbar-thumb:hover,
.wilayah-items::-webkit-scrollbar-thumb:hover {
  background: rgba(34, 211, 238, 0.5);
}

/* Hide scrollbar for Firefox */
.lokasi-dropdown-list,
.provinsi-dropdown-list,
.wilayah-items {
  scrollbar-width: thin;
  scrollbar-color: rgba(34, 211, 238, 0.3) transparent;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Autocomplete Search */
.autocomplete-search {
  padding: 0.5rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  pointer-events: auto;
}

@media (min-width: 1024px) {
  .autocomplete-search {
    padding: 0.625rem;
  }
}

.search-input {
  width: 100%;
  padding: 0.4rem 0.5rem;
  background: rgba(15, 39, 65, 0.5);
  border: 1px solid rgba(34, 211, 238, 0.2);
  border-radius: 5px;
  color: rgba(255, 255, 255, 0.9);
  font-size: 0.725rem;
  outline: none;
  transition: all 0.2s ease;
  pointer-events: auto;
  touch-action: manipulation;
}

@media (min-width: 1024px) {
  .search-input {
    padding: 0.45rem 0.625rem;
    font-size: 0.75rem;
    border-radius: 6px;
  }
}

.search-input:focus {
  border-color: rgba(34, 211, 238, 0.5);
  box-shadow: 0 0 0 2px rgba(34, 211, 238, 0.1);
}

.search-input::placeholder {
  color: rgba(255, 255, 255, 0.5);
}

/* Dropdown Items Container */
.dropdown-items {
  max-height: 190px;
  overflow-y: auto;
  padding: 0.375rem;
  pointer-events: auto;
  touch-action: pan-y;
}

@media (min-width: 768px) {
  .dropdown-items {
    max-height: 210px;
  }
}

@media (min-width: 1024px) {
  .dropdown-items {
    max-height: 230px;
    padding: 0.4rem;
  }
}

/* Custom scrollbar */
.dropdown-items::-webkit-scrollbar {
  width: 4px;
}

.dropdown-items::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 2px;
}

.dropdown-items::-webkit-scrollbar-thumb {
  background: rgba(34, 211, 238, 0.3);
  border-radius: 2px;
}

.dropdown-items::-webkit-scrollbar-thumb:hover {
  background: rgba(34, 211, 238, 0.5);
}

.filter-dropdown-item {
  display: block;
  width: 100%;
  padding: 0.5rem 0.625rem;
  font-size: 0.725rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.85);
  background: transparent;
  border: none;
  border-radius: 5px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
  text-align: left;
  white-space: normal;
  word-wrap: break-word;
  overflow-wrap: break-word;
  pointer-events: auto;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

@media (min-width: 1024px) {
  .filter-dropdown-item {
    padding: 0.625rem 0.75rem;
    font-size: 0.75rem;
    border-radius: 6px;
  }
}

.filter-dropdown-item:hover {
  background: rgba(34, 211, 238, 0.1);
  color: rgba(255, 255, 255, 0.95);
}

.filter-dropdown-item.active {
  background: rgba(34, 211, 238, 0.15);
  color: rgba(34, 211, 238, 0.95);
  font-weight: 600;
}

.filter-dropdown-item.disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

/* Date Inputs Section - Simplified version if needed later */
.date-inputs-section {
  margin-bottom: 2rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  color: #111827;
  margin-bottom: 1rem;
}

.date-inputs-row {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.modern-date-input {
  width: 180px;
  padding: 0.75rem 1rem;
  background: white;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  color: #374151;
  font-size: 0.875rem;
  outline: none;
  transition: all 0.15s ease;
}

.modern-date-input:focus {
  border-color: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.date-separator {
  color: #9ca3af;
  font-weight: 500;
}

/* Date Picker Menu */
.date-picker-menu {
  position: fixed;
  top: calc(3.75rem + 8px);
  right: 0.75rem;
  left: 0.75rem;
  width: auto;
  max-width: calc(100vw - 1.5rem);
  background: rgba(8, 22, 40, 0.98) !important;
  border: 1px solid rgba(34, 211, 238, 0.3);
  border-radius: 8px;
  box-shadow: 
    0 16px 40px rgba(0, 0, 0, 0.6),
    0 8px 16px rgba(6, 182, 212, 0.2);
  overflow: visible !important;
  z-index: 999999 !important;
  transform: translateZ(0);
  will-change: transform;
  pointer-events: auto !important;
  touch-action: auto !important;
}

@media (min-width: 640px) {
  .date-picker-menu {
    position: fixed;
    /* top and right will be set via inline style from JS */
    left: auto;
    width: 480px;
    max-width: none;
  }
}

@media (min-width: 768px) {
  .date-picker-menu {
    width: 520px;
  }
}

@media (min-width: 1024px) {
  .date-picker-menu {
    width: 580px;
    border-radius: 9px;
  }
}

.date-picker-content {
  display: flex;
  flex-direction: column;
  min-height: 320px;
  border-radius: 8px;
  overflow: hidden;
}

@media (min-width: 640px) {
  .date-picker-content {
    flex-direction: row;
    min-height: 340px;
  }
}

@media (min-width: 1024px) {
  .date-picker-content {
    min-height: 360px;
    border-radius: 9px;
  }
}

.period-sidebar {
  width: 100%;
  padding: 0.625rem;
  background: rgba(8, 22, 40, 0.98);
  border-bottom: 1px solid rgba(34, 211, 238, 0.2);
  border-top-left-radius: 8px;
  border-top-right-radius: 8px;
}

@media (min-width: 640px) {
  .period-sidebar {
    width: 150px;
    border-right: 1px solid rgba(34, 211, 238, 0.2);
    border-bottom: none;
    border-top-right-radius: 0;
    border-bottom-left-radius: 8px;
  }
}

@media (min-width: 1024px) {
  .period-sidebar {
    width: 170px;
    padding: 0.75rem;
    border-top-left-radius: 9px;
    border-bottom-left-radius: 9px;
  }
}

.period-title {
  font-size: 0.7rem;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: 0.625rem;
  padding-bottom: 0.375rem;
  border-bottom: 1px solid rgba(34, 211, 238, 0.2);
}

@media (min-width: 1024px) {
  .period-title {
    font-size: 0.75rem;
    margin-bottom: 0.75rem;
    padding-bottom: 0.4rem;
  }
}

.period-options {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.period-option {
  display: block;
  width: 100%;
  padding: 0.5rem 0.625rem;
  font-size: 0.7rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.85);
  background: transparent;
  border: none;
  border-radius: 5px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
  text-align: left;
  white-space: nowrap;
  pointer-events: auto;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

@media (min-width: 1024px) {
  .period-option {
    padding: 0.625rem 0.75rem;
    font-size: 0.725rem;
    border-radius: 6px;
  }
}

.period-option:hover {
  background: rgba(34, 211, 238, 0.1);
  color: rgba(255, 255, 255, 0.95);
}

.period-option.active {
  background: rgba(34, 211, 238, 0.15);
  color: rgba(34, 211, 238, 0.95);
  font-weight: 600;
}

.calendar-panel {
  flex: 1;
  padding: 0.625rem;
  background: rgba(8, 22, 40, 0.98);
  border-bottom-left-radius: 8px;
  border-bottom-right-radius: 8px;
}

@media (min-width: 640px) {
  .calendar-panel {
    border-top-right-radius: 8px;
    border-bottom-left-radius: 0;
  }
}

@media (min-width: 1024px) {
  .calendar-panel {
    padding: 0.75rem;
    border-top-right-radius: 9px;
    border-bottom-right-radius: 9px;
  }
}

.calendar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
  padding-bottom: 0.625rem;
  border-bottom: 1px solid rgba(34, 211, 238, 0.2);
}

@media (min-width: 768px) {
  .calendar-header {
    margin-bottom: 1rem;
    padding-bottom: 0.75rem;
  }
}

.nav-button {
  padding: 0.375rem;
  background: transparent;
  border: 1px solid rgba(34, 211, 238, 0.2);
  border-radius: 4px;
  color: rgba(255, 255, 255, 0.85);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

@media (min-width: 768px) {
  .nav-button {
    padding: 0.5rem;
    border-radius: 6px;
  }
}

.nav-button:hover {
  background: rgba(34, 211, 238, 0.1);
  color: rgba(255, 255, 255, 0.95);
  border-color: rgba(34, 211, 238, 0.5);
}

.month-year {
  font-size: 0.875rem;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  text-align: center;
  min-width: 150px;
}

.days-header {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0;
  margin-bottom: 0.4rem;
}

@media (min-width: 768px) {
  .days-header {
    margin-bottom: 0.5rem;
  }
}

.day-header {
  padding: 0.375rem 0;
  text-align: center;
  font-size: 0.625rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.6);
  text-transform: uppercase;
}

@media (min-width: 640px) {
  .day-header {
    font-size: 0.7rem;
  }
}

@media (min-width: 768px) {
  .day-header {
    padding: 0.5rem 0;
    font-size: 0.75rem;
  }
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
  margin-bottom: 0.75rem;
}

@media (min-width: 640px) {
  .calendar-grid {
    gap: 3px;
  }
}

@media (min-width: 768px) {
  .calendar-grid {
    gap: 4px;
    margin-bottom: 1rem;
  }
}

.calendar-day {
  padding: 0;
  width: 30px;
  height: 30px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  color: rgba(255, 255, 255, 0.85);
  font-size: 0.7rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto;
  pointer-events: auto;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

@media (min-width: 640px) {
  .calendar-day {
    width: 32px;
    height: 32px;
    font-size: 0.725rem;
  }
}

@media (min-width: 1024px) {
  .calendar-day {
    width: 34px;
    height: 34px;
    font-size: 0.75rem;
    border-radius: 5px;
  }
}

.calendar-day:hover {
  background: rgba(34, 211, 238, 0.1);
  border-color: rgba(34, 211, 238, 0.2);
  color: rgba(255, 255, 255, 0.95);
}

.calendar-day.other-month {
  color: rgba(255, 255, 255, 0.3);
  pointer-events: none;
}

.calendar-day.other-month:hover {
  color: rgba(255, 255, 255, 0.3);
  background: transparent;
}

.calendar-day.in-range {
  background: rgba(34, 211, 238, 0.1) !important;
  border-color: rgba(34, 211, 238, 0.2) !important;
  color: rgba(34, 211, 238, 0.95) !important;
}

.calendar-day.range-start,
.calendar-day.range-end {
  background: rgba(34, 211, 238, 0.15) !important;
  border-color: rgba(34, 211, 238, 0.3) !important;
  color: rgba(34, 211, 238, 0.95) !important;
  font-weight: 600;
}

.calendar-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  padding-top: 1rem;
  border-top: 1px solid rgba(34, 211, 238, 0.2);
  flex-wrap: wrap;
}

@media (max-width: 768px) {
  .calendar-actions {
    gap: 0.375rem;
  }
}

.date-btn {
  padding: 0.5rem 0.875rem;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  border: 1px solid;
  white-space: nowrap;
}

@media (max-width: 480px) {
  .date-btn {
    padding: 0.4rem 0.75rem;
    font-size: 0.7rem;
  }
}

.date-btn-reset {
  background: rgba(245, 158, 11, 0.15);
  color: rgba(251, 191, 36, 0.95);
  border-color: rgba(245, 158, 11, 0.25);
}

.date-btn-reset:hover {
  background: rgba(245, 158, 11, 0.25);
  color: rgba(253, 224, 71, 1);
  border-color: rgba(245, 158, 11, 0.35);
}

.date-btn-secondary {
  background: rgba(100, 116, 139, 0.2);
  color: rgba(203, 213, 225, 0.9);
  border-color: rgba(100, 116, 139, 0.3);
}

.date-btn-secondary:hover {
  background: rgba(100, 116, 139, 0.3);
  color: rgba(241, 245, 249, 1);
  border-color: rgba(100, 116, 139, 0.4);
}

.date-btn-cancel {
  background: rgba(239, 68, 68, 0.15);
  color: rgba(252, 165, 165, 0.95);
  border-color: rgba(239, 68, 68, 0.2);
}

.date-btn-cancel:hover {
  background: rgba(239, 68, 68, 0.25);
  color: rgba(254, 202, 202, 1);
  border-color: rgba(239, 68, 68, 0.3);
}

.date-btn-apply {
  background: rgba(34, 211, 238, 0.15);
  color: rgba(34, 211, 238, 0.95);
  border-color: rgba(34, 211, 238, 0.2);
}

.date-btn-apply:hover {
  background: rgba(34, 211, 238, 0.2);
  border-color: rgba(34, 211, 238, 0.3);
}

.date-picker-actions {
  padding: 0.75rem 1.25rem 1.25rem;
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
}

.date-btn {
  padding: 0.5rem 1rem;
  font-size: 0.8125rem;
  font-weight: 500;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
  pointer-events: auto;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

.date-btn-cancel {
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.8);
}

.date-btn-cancel:hover {
  background: rgba(255, 255, 255, 0.15);
  color: rgba(255, 255, 255, 0.95);
}

.date-btn-apply {
  background: rgba(34, 211, 238, 0.2);
  color: rgba(34, 211, 238, 0.95);
}

.date-btn-apply:hover:not(:disabled) {
  background: rgba(34, 211, 238, 0.3);
  color: rgba(34, 211, 238, 1);
}

.date-btn-apply:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Custom Scrollbar */
.dropdown-items::-webkit-scrollbar {
  width: 4px;
}

.dropdown-items::-webkit-scrollbar-track {
  background: transparent;
}

.dropdown-items::-webkit-scrollbar-thumb {
  background: rgba(34, 211, 238, 0.3);
  border-radius: 2px;
}

.dropdown-items::-webkit-scrollbar-thumb:hover {
  background: rgba(34, 211, 238, 0.5);
}

/* Quick Select Styles */
.month-year-selector {
  position: relative;
  flex: 1;
  display: flex;
  justify-content: center;
}

.month-year-button {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.25rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: rgba(241, 245, 249, 0.95);
  background: transparent;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

@media (min-width: 640px) {
  .month-year-button {
    padding: 0.3rem 0.625rem;
    font-size: 0.8125rem;
  }
}

@media (min-width: 768px) {
  .month-year-button {
    padding: 0.375rem 0.75rem;
    font-size: 0.9375rem;
    border-radius: 6px;
  }
}

.month-year-button:hover {
  background: rgba(34, 211, 238, 0.1);
  border-color: rgba(34, 211, 238, 0.3);
  color: rgba(34, 211, 238, 0.95);
}

.month-year-picker {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 0.5rem;
  min-width: 280px;
  max-width: 320px;
  background: rgba(15, 23, 42, 0.98);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 8px;
  padding: 1rem;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
  z-index: 100;
}

@media (max-width: 768px) {
  .month-year-picker {
    min-width: 260px;
    max-width: 90vw;
    left: auto;
    right: 0;
    transform: none;
  }
}

.picker-section {
  margin-bottom: 1rem;
}

.picker-section:last-child {
  margin-bottom: 0;
}

.picker-label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  color: rgba(203, 213, 225, 0.9);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
}

.year-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}

@media (max-width: 480px) {
  .year-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.month-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.375rem;
}

@media (max-width: 480px) {
  .month-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.year-option,
.month-option {
  padding: 0.5rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: rgba(241, 245, 249, 0.8);
  background: rgba(30, 41, 59, 0.5);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  text-align: center;
}

.month-option {
  font-size: 0.75rem;
  padding: 0.4rem 0.25rem;
}

.year-option:hover,
.month-option:hover {
  background: rgba(34, 211, 238, 0.1);
  border-color: rgba(34, 211, 238, 0.3);
  color: rgba(34, 211, 238, 0.95);
}

.year-option.active,
.month-option.active {
  background: rgba(34, 211, 238, 0.2);
  border-color: rgba(34, 211, 238, 0.4);
  color: rgba(34, 211, 238, 1);
  font-weight: 600;
}

.picker-actions {
  margin-top: 1rem;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(148, 163, 184, 0.15);
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}

@media (max-width: 480px) {
  .picker-actions {
    flex-wrap: wrap;
  }
}

.picker-btn {
  padding: 0.5rem 0.875rem;
  font-size: 0.75rem;
  font-weight: 600;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  white-space: nowrap;
}

@media (max-width: 480px) {
  .picker-btn {
    flex: 1;
    min-width: 0;
  }
}

.picker-btn-primary {
  background: rgba(34, 211, 238, 0.2);
  color: rgba(34, 211, 238, 1);
  border-color: rgba(34, 211, 238, 0.3);
}

.picker-btn-primary:hover {
  background: rgba(34, 211, 238, 0.3);
  border-color: rgba(34, 211, 238, 0.4);
}

.picker-btn-cancel {
  background: rgba(239, 68, 68, 0.15);
  color: rgba(252, 165, 165, 0.95);
  border-color: rgba(239, 68, 68, 0.2);
}

.picker-btn-cancel:hover {
  background: rgba(239, 68, 68, 0.25);
  color: rgba(254, 202, 202, 1);
  border-color: rgba(239, 68, 68, 0.3);
}

</style>

<style>
/* Global styles for dropdown to override any stacking context issues */
.filter-dropdown-menu {
  position: absolute !important;
  top: calc(100% + 8px) !important;
  right: 0 !important;
  z-index: 2147483647 !important; /* Maximum z-index value */
  background: rgba(8, 22, 40, 0.98) !important;
  backdrop-filter: blur(24px) !important;
  border: 1px solid rgba(34, 211, 238, 0.3) !important;
  border-radius: 10px !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.6), 0 8px 16px rgba(6, 182, 212, 0.2) !important;
  overflow: visible !important;
  min-width: 280px !important;
  max-width: 320px !important;
  max-height: 320px !important;
  transform: translateZ(0) !important;
  will-change: transform !important;
  pointer-events: auto !important;
}
</style>
