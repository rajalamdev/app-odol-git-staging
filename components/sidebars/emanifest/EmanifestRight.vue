<script setup>
import { ref, computed, onMounted } from 'vue'

// Dummy data untuk Top Kategori Barang
const topKategoriBarangData = ref([
  { kategori: 'BARANG UMUM', total: 35420 },
  { kategori: 'ELEKTRONIK', total: 28150 },
  { kategori: 'MAKANAN & MINUMAN', total: 22380 },
  { kategori: 'BAHAN BANGUNAN', total: 18920 },
  { kategori: 'TEKSTIL & GARMEN', total: 15640 },
  { kategori: 'FARMASI & KESEHATAN', total: 12450 },
  { kategori: 'OTOMOTIF', total: 9870 },
  { kategori: 'PERTANIAN', total: 7650 }
])

// Dummy data untuk Komposisi Rute
const komposisiRuteData = ref([
  { rute: 'Tol', total: 68420, percentage: 54.6 },
  { rute: 'Non Tol', total: 42850, percentage: 34.2 },
  { rute: 'Kombinasi Rute', total: 14160, percentage: 11.2 }
])

const numberFormatter = new Intl.NumberFormat('id-ID')
const formatNumber = value => numberFormatter.format(value)

// Chart options untuk Top Kategori Barang (Bar Chart)
const kategoriBarangChartOptions = computed(() => ({
  chart: {
    type: 'bar',
    height: 420,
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
  colors: ['#60a5fa', '#38bdf8', '#c084fc', '#f9a8d4', '#fbbf24', '#34d399', '#fb7185', '#a78bfa'],
  dataLabels: {
    enabled: true,
    textAnchor: 'start',
    style: {
      fontSize: '12px',
      fontWeight: 700,
      colors: ['#ffffff']
    },
    formatter: (val) => formatNumber(val),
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
    categories: topKategoriBarangData.value.map(d => d.kategori),
    labels: {
      show: true,
      style: {
        colors: '#cbd5e1',
        fontSize: '11px',
        fontWeight: 600
      },
      formatter: value => {
        const numeric = Number(value)
        if (numeric >= 1000) return `${(numeric / 1000).toFixed(1)}k`
        return Math.round(numeric)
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
      style: {
        colors: '#e2e8f0',
        fontSize: '12px',
        fontWeight: 600
      }
    }
  },
  tooltip: {
    theme: 'dark',
    y: {
      formatter: value => formatNumber(value)
    }
  }
}))

const kategoriBarangChartSeries = computed(() => [{
  name: 'Total Manifes',
  data: topKategoriBarangData.value.map(d => d.total)
}])

// Chart options untuk Komposisi Rute (Pie Chart)
const komposisiRuteChartOptions = computed(() => ({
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
  labels: komposisiRuteData.value.map(d => d.rute),
  colors: ['#3b82f6', '#8b5cf6', '#f59e0b'],
  legend: {
    show: true,
    position: 'bottom',
    horizontalAlign: 'center',
    fontSize: '11.5px',
    fontWeight: 600,
    offsetY: 5,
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
            label: 'Total Manifes',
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
      formatter: (value, { seriesIndex }) => {
        const percentage = komposisiRuteData.value[seriesIndex]?.percentage || 0
        return `${formatNumber(value)} (${percentage}%)`
      }
    }
  }
}))

const komposisiRuteChartSeries = computed(() => 
  komposisiRuteData.value.map(d => d.total)
)

const totalRute = computed(() => 
  komposisiRuteData.value.reduce((sum, item) => sum + item.total, 0)
)
</script>

<template>
  <aside class="sidebar-card">
    <!-- Panel Header -->
    <div class="panel-header">
      <div>
        <h2 class="panel-title">Kode Barang & Rute</h2>
        <p class="panel-subtitle">Analisis Distribusi Data</p>
      </div>
      <div class="panel-total">
        <span>Total Kode Barang</span>
        <strong>{{ formatNumber(topKategoriBarangData?.length) }}</strong>
      </div>
    </div>

    <!-- Top Kategori Barang Chart -->
    <div class="chart-card">
      <div class="title-wrapper">
        <div class="title-icon">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
          </svg>
        </div>
        <h3 class="chart-title">Top Kode Barang</h3>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
      <ClientOnly>
        <apexchart
          type="bar"
          width="100%"
          height="420"
          :options="kategoriBarangChartOptions"
          :series="kategoriBarangChartSeries"
          class="w-full"
        />
      </ClientOnly>
    </div>

    <!-- Komposisi Rute (Pie Chart) -->
    <div class="chart-card">
      <div class="title-wrapper">
        <div class="title-icon">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z" />
          </svg>
        </div>
        <h3 class="chart-title">Komposisi Rute</h3>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
      <ClientOnly>
        <apexchart
          type="donut"
          width="100%"
          height="340"
          :options="komposisiRuteChartOptions"
          :series="komposisiRuteChartSeries"
          class="w-full"
        />
      </ClientOnly>
      
      <!-- Summary Cards -->
      <div class="rute-summary">
        <div 
          v-for="(item, index) in komposisiRuteData" 
          :key="index"
          class="rute-card"
          :class="`rute-card-${index}`"
        >
          <div class="rute-name">{{ item.rute }}</div>
          <div class="rute-stats">
            <span class="rute-count">{{ formatNumber(item.total) }}</span>
            <span class="rute-percentage">{{ item.percentage }}%</span>
          </div>
        </div>
      </div>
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

.rute-summary {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.625rem;
  margin-top: 1rem;
}

.rute-card {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(37, 99, 235, 0.08) 100%);
  border: 1.5px solid rgba(59, 130, 246, 0.25);
  border-radius: 10px;
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  transition: all 0.3s ease;
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.rute-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.rute-card-0 {
  background: linear-gradient(135deg, rgba(96, 165, 250, 0.12) 0%, rgba(59, 130, 246, 0.08) 100%);
  border-color: rgba(96, 165, 250, 0.3);
}

.rute-card-0:hover {
  background: linear-gradient(135deg, rgba(96, 165, 250, 0.18) 0%, rgba(59, 130, 246, 0.12) 100%);
  border-color: rgba(96, 165, 250, 0.5);
}

.rute-card-1 {
  background: linear-gradient(135deg, rgba(192, 132, 252, 0.12) 0%, rgba(168, 85, 247, 0.08) 100%);
  border-color: rgba(192, 132, 252, 0.3);
}

.rute-card-1:hover {
  background: linear-gradient(135deg, rgba(192, 132, 252, 0.18) 0%, rgba(168, 85, 247, 0.12) 100%);
  border-color: rgba(192, 132, 252, 0.5);
}

.rute-card-2 {
  background: linear-gradient(135deg, rgba(251, 191, 36, 0.12) 0%, rgba(245, 158, 11, 0.08) 100%);
  border-color: rgba(251, 191, 36, 0.3);
}

.rute-card-2:hover {
  background: linear-gradient(135deg, rgba(251, 191, 36, 0.18) 0%, rgba(245, 158, 11, 0.12) 100%);
  border-color: rgba(251, 191, 36, 0.5);
}

.rute-name {
  font-size: 0.68rem;
  color: rgba(203, 213, 225, 0.85);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  line-height: 1.25;
}

.rute-stats {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.rute-count {
  font-size: 1.25rem;
  font-weight: 800;
  color: #60a5fa;
  line-height: 1;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
}

.rute-card-1 .rute-count {
  color: #c084fc;
}

.rute-card-2 .rute-count {
  color: #fbbf24;
}

.rute-percentage {
  font-size: 0.875rem;
  font-weight: 700;
  color: rgba(148, 163, 184, 0.9);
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

:deep(.apexcharts-legend) {
  padding: 4px 0 8px 0 !important;
}

:deep(.apexcharts-legend-series) {
  margin: 2px 6px !important;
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
</style>
