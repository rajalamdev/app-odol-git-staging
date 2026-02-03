<script setup>
import { ref, computed, onMounted } from 'vue'

// Dummy data untuk Top Provinsi
const topProvinsiData = ref([
  { provinsi: 'JAWA BARAT', total: 28450 },
  { provinsi: 'JAWA TIMUR', total: 26320 },
  { provinsi: 'JAWA TENGAH', total: 22180 },
  { provinsi: 'SUMATERA UTARA', total: 15640 },
  { provinsi: 'BANTEN', total: 12890 },
  { provinsi: 'SULAWESI SELATAN', total: 8720 },
  { provinsi: 'KALIMANTAN TIMUR', total: 6450 },
  { provinsi: 'LAMPUNG', total: 4780 }
])

// Dummy data untuk Total Penerbitan Manifes per waktu
const manifestByTimeData = ref([
  { periode: 'Jan', total: 9850 },
  { periode: 'Feb', total: 10200 },
  { periode: 'Mar', total: 11450 },
  { periode: 'Apr', total: 10850 },
  { periode: 'Mei', total: 12300 },
  { periode: 'Jun', total: 11900 },
  { periode: 'Jul', total: 10650 },
  { periode: 'Ags', total: 11200 },
  { periode: 'Sep', total: 10900 },
  { periode: 'Okt', total: 11780 },
  { periode: 'Nov', total: 12150 },
  { periode: 'Des', total: 12200 }
])

const numberFormatter = new Intl.NumberFormat('id-ID')
const formatNumber = value => numberFormatter.format(value)

const totalManifes = computed(() => 
  topProvinsiData.value.reduce((sum, item) => sum + item.total, 0)
)

// Chart options untuk Top Provinsi (Bar Chart)
const provinsiChartOptions = computed(() => ({
  chart: {
    type: 'bar',
    height: 380,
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
    categories: topProvinsiData.value.map(d => d.provinsi),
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

const provinsiChartSeries = computed(() => [{
  name: 'Total Manifes',
  data: topProvinsiData.value.map(d => d.total)
}])

// Chart options untuk Penerbitan Manifes (Line Chart)
const manifestTimeChartOptions = computed(() => ({
  chart: {
    type: 'line',
    height: 320,
    fontFamily: 'Inter, -apple-system, sans-serif',
    toolbar: { show: false },
    background: 'transparent',
    animations: {
      enabled: true,
      easing: 'easeinout',
      speed: 800
    }
  },
  stroke: {
    curve: 'smooth',
    width: 3
  },
  colors: ['#60a5fa'],
  dataLabels: {
    enabled: false
  },
  markers: {
    size: 5,
    colors: ['#60a5fa'],
    strokeColors: '#1e293b',
    strokeWidth: 2,
    hover: {
      size: 7
    }
  },
  grid: {
    show: true,
    borderColor: 'rgba(148, 163, 184, 0.15)',
    strokeDashArray: 3,
    padding: { left: 15, right: 15, top: 0, bottom: 0 }
  },
  xaxis: {
    categories: manifestByTimeData.value.map(d => d.periode),
    labels: {
      style: {
        colors: '#cbd5e1',
        fontSize: '11px',
        fontWeight: 600
      }
    },
    axisBorder: {
      show: true,
      color: 'rgba(148, 163, 184, 0.3)'
    }
  },
  yaxis: {
    labels: {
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
    }
  },
  tooltip: {
    theme: 'dark',
    y: {
      formatter: value => formatNumber(value)
    }
  }
}))

const manifestTimeChartSeries = computed(() => [{
  name: 'Total Manifes',
  data: manifestByTimeData.value.map(d => d.total)
}])
</script>

<template>
  <aside class="sidebar-card">
    <!-- Panel Header -->
    <div class="panel-header">
      <div>
        <h2 class="panel-title">Total Manifes</h2>
        <p class="panel-subtitle">01 Jan 2025 — 07 Nov 2025</p>
      </div>
      <div class="panel-total">
        <span>Total Manifes</span>
        <strong>{{ formatNumber(totalManifes) }}</strong>
      </div>
    </div>

    <!-- Total Penerbitan Manifes per Waktu -->
    <div class="chart-card">
      <div class="title-wrapper">
        <div class="title-icon">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
          </svg>
        </div>
        <h3 class="chart-title">Total Penerbitan Manifes (Per Bulan)</h3>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
      <ClientOnly>
        <apexchart
          type="line"
          width="100%"
          height="320"
          :options="manifestTimeChartOptions"
          :series="manifestTimeChartSeries"
          class="w-full"
        />
      </ClientOnly>
    </div>

    <!-- Top Provinsi Chart -->
    <div class="chart-card">
      <div class="title-wrapper">
        <div class="title-icon">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
          </svg>
        </div>
        <h3 class="chart-title">Top Provinsi - Total Penerbitan Manifes</h3>
      </div>
      <div class="divider">
        <div class="divider-line"></div>
        <div class="divider-glow"></div>
      </div>
      <ClientOnly>
        <apexchart
          type="bar"
          width="100%"
          height="380"
          :options="provinsiChartOptions"
          :series="provinsiChartSeries"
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
