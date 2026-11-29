<template>
  <div class="gas-dorha-view">
    <BCard v-if="error">
      <ErrorMessage>
        <p>Unable to load Gas Dorha data.</p>
        <p>Error: {{ error }}</p>
        <p>
          <BLink @click="fetchAllData"> Try again </BLink>
        </p>
      </ErrorMessage>
    </BCard>

    <BCard v-show="!error" class="chart-container">
      <div
        class="d-flex justify-content-between align-items-center flex-wrap mb-3"
      >
        <div class="d-flex align-items-center flex-wrap">
          <RangeSelector
            ref="range-selector"
            size="sm"
            custom-enabled
            :selected="period"
            :items="rangeSelectorItems"
            :max-custom-duration="maxCustomDuration"
            @period-selected="onPeriodChange"
          />
          <span v-if="loading" class="ml-3 text-muted small">
            Memuat data penerbangan ({{ loadedCount }}/{{ totalMissions }}
            misi)...
          </span>
          <span v-else class="ml-3 text-muted small">
            Periode {{ startDateLabel }} s/d {{ endDateLabel }} &bull;
            {{ dailyStats.length }} tanggal,
            {{ filteredFlights.length }} penerbangan
          </span>
        </div>

        <div class="d-flex align-items-center mt-2 mt-sm-0">
          <BButtonGroup size="sm" class="mr-2">
            <BButton
              :variant="activeTab === 'stats' ? 'primary' : 'outline-primary'"
              @click="activeTab = 'stats'"
            >
              Stats
            </BButton>
            <BButton
              :variant="activeTab === 'map' ? 'primary' : 'outline-primary'"
              @click="switchToMap"
            >
              Map
            </BButton>
          </BButtonGroup>

          <MoreMenu right>
            <template v-if="activeTab === 'stats'">
              <BDropdownItem
                :disabled="!dailyStats.length"
                @click="downloadChartPNG"
              >
                Download Chart PNG
              </BDropdownItem>
              <BDropdownItem
                :disabled="!dailyStats.length"
                @click="downloadCSV"
              >
                Download Daily Summary CSV
              </BDropdownItem>
            </template>
            <template v-else>
              <BDropdownItem
                :disabled="!activeFlightMeta || !gridCells.length"
                @click="downloadMapPNG"
              >
                Download Map PNG
              </BDropdownItem>
            </template>
          </MoreMenu>
        </div>
      </div>

      <!-- MODE STATS (DEFAULT) -->
      <div v-if="activeTab === 'stats'" class="chart-wrapper">
        <DChart ref="chart" :options="chartOptions" class="chart" />
      </div>

      <!-- MODE MAP (GRID PIXEL / SEL + NILAI + LINTASAN) -->
      <div v-else class="map-view-wrapper">
        <div
          class="d-flex justify-content-between align-items-center flex-wrap mb-2 map-toolbar"
        >
          <div class="d-flex align-items-center flex-wrap">
            <label for="flight-select" class="small font-weight-bold mr-2 mb-1">
              Penerbangan:
            </label>
            <BFormSelect
              id="flight-select"
              v-model="selectedFlightKey"
              :options="flightSelectOptions"
              size="sm"
              class="flight-select mr-3 mb-1"
            />

            <label
              for="grid-size-select"
              class="small font-weight-bold mr-2 mb-1"
            >
              Sel:
            </label>
            <BFormSelect
              id="grid-size-select"
              v-model="gridSizeMeters"
              :options="gridSizeOptions"
              size="sm"
              class="grid-select mr-3 mb-1"
            />

            <BFormCheckbox v-model="showCellLabels" size="sm" class="mr-3 mb-1">
              Nilai sel
            </BFormCheckbox>
            <BFormCheckbox v-model="showTrackLine" size="sm" class="mr-3 mb-1">
              Garis lintasan
            </BFormCheckbox>

            <BFormSelect
              v-model="selectedBasemap"
              :options="basemapOptions"
              size="sm"
              class="basemap-select mb-1"
            />
          </div>

          <div v-if="activeFlightMeta" class="small text-muted mb-1">
            {{ activeFlightMeta.dateFormatted }} &bull; Penerbangan
            {{ activeFlightMeta.flightNo }} ({{ activeFlightMeta.startTime }} -
            {{ activeFlightMeta.endTime }}) &bull; {{ gridCells.length }} sel
          </div>
        </div>

        <div ref="mapStage" class="map-stage">
          <div v-if="mapLoading" class="map-status-overlay">
            Memuat pustaka peta...
          </div>
          <div v-else-if="mapError" class="map-status-overlay text-danger">
            {{ mapError }}
          </div>
          <div
            v-else-if="!activeFlightMeta || !gridCells.length"
            class="map-status-overlay text-muted"
          >
            Tidak ada titik koordinat valid pada penerbangan ini.
          </div>

          <div ref="leafletMap" class="leaflet-map-canvas" />

          <!-- Color Bar Hijau -> Merah -->
          <div v-if="activeFlightMeta && gridCells.length" class="map-legend">
            <div class="legend-title">
              {{ activeGasMeta.key }} ({{ activeGasMeta.unit }})
            </div>
            <div class="legend-bar" />
            <div class="legend-labels">
              <span>{{ formatCellValue(legendRange.min) }}</span>
              <span>
                {{ formatCellValue((legendRange.min + legendRange.max) / 2) }}
              </span>
              <span>{{ formatCellValue(legendRange.max) }}</span>
            </div>
          </div>
        </div>
      </div>
    </BCard>

    <!-- Tabel Ringkasan Harian (Hanya pada tab Stats) -->
    <BCard
      v-if="!error && activeTab === 'stats'"
      class="mt-3"
      title="Statistik Harian per Tanggal Pengukuran"
      title-tag="h6"
    >
      <StatsPanelTable
        :fields="tableFields"
        :items="dailyStats"
        scrollable
        show-no-data-label
      />
    </BCard>

    <!-- Panel Kanan: Pilihan Statistik & Parameter Gas -->
    <SidepanelTabs sidepanel-class="secondary-nav">
      <SidepanelTab title="Parameters" :icon="TimelineIcon" active no-body>
        <template v-if="activeTab === 'stats'">
          <SidepanelListHeader> Nilai per penerbangan </SidepanelListHeader>
          <div class="px-3 py-1">
            <BFormRadioGroup
              v-model="selectedStat"
              :options="statOptions"
              size="sm"
              class="dorha-radio-group"
              stacked
            />
          </div>

          <SidepanelListDivider />
        </template>

        <SidepanelListHeader> Parameter </SidepanelListHeader>
        <div class="px-3 py-1">
          <BFormRadioGroup
            v-model="selectedGas"
            :options="gasRadioOptions"
            size="sm"
            class="dorha-radio-group"
            stacked
          />
        </div>
      </SidepanelTab>
    </SidepanelTabs>
  </div>
</template>

<script>
import moment from 'moment'
import {
  BButton,
  BButtonGroup,
  BCard,
  BDropdownItem,
  BFormCheckbox,
  BFormRadioGroup,
  BFormSelect,
  BLink,
} from 'bootstrap-vue'
import client from '@/utils/client'
import { saveAs } from '@/lib/file-saver'
import { TimelineIcon } from '@/components/icons/content'
import MoreMenu from '@/components/more-menu'
import ErrorMessage from '@/components/error-message'
import RangeSelector from '@/components/range-selector'
import {
  SidepanelListDivider,
  SidepanelListHeader,
  SidepanelTab,
  SidepanelTabs,
} from '@/components/sidepanel'
import { StatsPanelTable } from '@/components/sidepanel/panel/stats'
import DChart from '@/components/echarts/chart/DChart'

const GAP_THRESHOLD_SEC = 60
const BAR_COLOR = '#ff3333'
const BAR_PEAK_COLOR = '#c40000'
const TREND_COLOR = '#3a9ad9'

const LEAFLET_CSS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
const LEAFLET_JS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'

// Gradasi Hijau -> Kuning/Oranye -> Merah
const GREEN_TO_RED_STOPS = [
  [0.0, [26, 152, 80]],
  [0.25, [145, 207, 96]],
  [0.5, [254, 224, 139]],
  [0.75, [252, 141, 89]],
  [1.0, [215, 25, 28]],
]

const GAS_META = {
  so2: { key: 'SO2', label: 'SO2 (μg/m³)', unit: 'μg/m³' },
  co: { key: 'CO', label: 'CO (mg/m³)', unit: 'mg/m³' },
  h2s: { key: 'H2S', label: 'H2S (μg/m³)', unit: 'μg/m³' },
  hcl: { key: 'HCL', label: 'HCL (mg/m³)', unit: 'mg/m³' },
  co2: { key: 'CO2', label: 'CO2 (mg/m³)', unit: 'mg/m³' },
}

const GRID_SIZE_OPTIONS = [
  { value: 15, text: '15 m' },
  { value: 25, text: '25 m' },
  { value: 50, text: '50 m' },
  { value: 100, text: '100 m' },
]

const PERIOD_ITEMS = [
  { count: 3, type: 'day', text: '3 days' },
  { count: 7, type: 'day', text: '7 days' },
  { count: 1, type: 'month', text: '1 month' },
  { count: 2, type: 'month', text: '2 months' },
  { count: 3, type: 'month', text: '3 months' },
  { count: 6, type: 'month', text: '6 months' },
  { count: 1, type: 'year', text: '1 year' },
]

function interpolateGreenToRed(ratio) {
  const t = Math.max(0, Math.min(1, ratio))
  for (let i = 0; i < GREEN_TO_RED_STOPS.length - 1; i += 1) {
    const [t0, c0] = GREEN_TO_RED_STOPS[i]
    const [t1, c1] = GREEN_TO_RED_STOPS[i + 1]
    if (t >= t0 && t <= t1) {
      const local = t1 === t0 ? 0 : (t - t0) / (t1 - t0)
      const r = Math.round(c0[0] + local * (c1[0] - c0[0]))
      const g = Math.round(c0[1] + local * (c1[1] - c0[1]))
      const b = Math.round(c0[2] + local * (c1[2] - c0[2]))
      return `rgb(${r}, ${g}, ${b})`
    }
  }
  const last = GREEN_TO_RED_STOPS[GREEN_TO_RED_STOPS.length - 1][1]
  return `rgb(${last[0]}, ${last[1]}, ${last[2]})`
}

function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',')
  const mimeMatch = header.match(/:(.*?);/)
  const mime = mimeMatch ? mimeMatch[1] : 'image/png'
  const binary = atob(base64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function pchipInterpolate(x, y, subSteps = 16) {
  const n = x.length
  if (n === 0) return []
  if (n === 1) return [[x[0], y[0]]]
  if (n === 2) {
    const out = [[x[0], y[0]]]
    for (let s = 1; s <= subSteps; s += 1) {
      const t = s / subSteps
      out.push([x[0] + t * (x[1] - x[0]), y[0] + t * (y[1] - y[0])])
    }
    return out
  }

  const h = []
  const d = []
  for (let i = 0; i < n - 1; i += 1) {
    h.push(x[i + 1] - x[i])
    d.push((y[i + 1] - y[i]) / h[i])
  }

  const m = new Array(n).fill(0)
  for (let k = 1; k < n - 1; k += 1) {
    if (d[k - 1] * d[k] > 0) {
      const w1 = 2 * h[k] + h[k - 1]
      const w2 = h[k] + 2 * h[k - 1]
      m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k])
    }
  }

  const calcEndSlope = (dd, hh, dn, hn) => {
    let e = ((2 * hh + hn) * dd - hh * dn) / (hh + hn)
    if (Math.sign(e) !== Math.sign(dd)) {
      e = 0
    } else if (
      Math.sign(dd) !== Math.sign(dn) &&
      Math.abs(e) > Math.abs(3 * dd)
    ) {
      e = 3 * dd
    }
    return e
  }
  m[0] = calcEndSlope(d[0], h[0], d[1], h[1])
  m[n - 1] = calcEndSlope(d[n - 1], h[n - 1], d[n - 2], h[n - 2])

  const out = [[x[0], y[0]]]
  for (let i = 0; i < n - 1; i += 1) {
    for (let s = 1; s <= subSteps; s += 1) {
      if (s === subSteps) {
        out.push([x[i + 1], y[i + 1]])
      } else {
        const t = s / subSteps
        const h00 = 2 * t ** 3 - 3 * t ** 2 + 1
        const h10 = t ** 3 - 2 * t ** 2 + t
        const h01 = -2 * t ** 3 + 3 * t ** 2
        const h11 = t ** 3 - t ** 2
        const xs = x[i] + t * h[i]
        const ys =
          h00 * y[i] +
          h10 * h[i] * m[i] +
          h01 * y[i + 1] +
          h11 * h[i] * m[i + 1]
        out.push([xs, ys])
      }
    }
  }
  return out
}

export default {
  name: 'GasDorhaView',
  components: {
    BButton,
    BButtonGroup,
    BCard,
    BDropdownItem,
    BFormCheckbox,
    BFormRadioGroup,
    BFormSelect,
    BLink,
    DChart,
    ErrorMessage,
    MoreMenu,
    RangeSelector,
    SidepanelListDivider,
    SidepanelListHeader,
    SidepanelTab,
    SidepanelTabs,
    StatsPanelTable,
  },
  data() {
    return {
      TimelineIcon,
      activeTab: 'stats',

      rangeSelectorItems: PERIOD_ITEMS,
      maxCustomDuration: { count: 2, type: 'year' },
      period: PERIOD_ITEMS[6],
      customStart: null,
      customEnd: null,

      selectedStat: 'max',
      statOptions: [
        { text: 'Max', value: 'max' },
        { text: 'Average', value: 'mean' },
        { text: 'Min', value: 'min' },
      ],

      selectedGas: 'so2',
      gasRadioOptions: Object.entries(GAS_META).map(([val, meta]) => ({
        text: meta.label,
        value: val,
      })),

      selectedFlightKey: null,
      gridSizeMeters: 25,
      gridSizeOptions: GRID_SIZE_OPTIONS,
      showCellLabels: true,
      showTrackLine: true,
      selectedBasemap: 'satellite',
      basemapOptions: [
        { text: 'Satellite (Esri)', value: 'satellite' },
        { text: 'Topo (OpenTopoMap)', value: 'topo' },
      ],

      mapInstance: null,
      mapLayerGroup: null,
      baseTileLayer: null,
      mapLoading: false,
      mapError: null,
      hasFittedBoundsForFlight: null,

      missions: [],
      allFlights: [],
      loading: false,
      loadedCount: 0,
      totalMissions: 0,
      error: null,
    }
  },
  computed: {
    activeGasMeta() {
      return GAS_META[this.selectedGas] || GAS_META.so2
    },
    latestDate() {
      if (!this.allFlights.length) return moment().format('YYYY-MM-DD')
      return this.allFlights[this.allFlights.length - 1].date
    },
    dateRange() {
      if (this.customStart && this.customEnd) {
        return {
          start: moment(this.customStart).format('YYYY-MM-DD'),
          end: moment(this.customEnd).format('YYYY-MM-DD'),
        }
      }
      const end = moment(this.latestDate)
      const count = this.period?.count || 365
      const type =
        this.period?.type && this.period.type !== 'custom'
          ? this.period.type
          : 'day'
      const start = end.clone().subtract(count, type).add(1, 'day')
      return {
        start: start.format('YYYY-MM-DD'),
        end: end.format('YYYY-MM-DD'),
      }
    },
    startDateLabel() {
      return moment(this.dateRange.start).format('DD-MM-YYYY')
    },
    endDateLabel() {
      return moment(this.dateRange.end).format('DD-MM-YYYY')
    },
    filteredFlights() {
      const { start, end } = this.dateRange
      return this.allFlights.filter((f) => {
        const d = String(f.date || '').slice(0, 10)
        return d >= start && d <= end
      })
    },
    flightSelectOptions() {
      if (!this.filteredFlights.length) {
        return [{ value: null, text: 'Tidak ada penerbangan' }]
      }
      return this.filteredFlights.map((f) => ({
        value: f.key,
        text: `${moment(f.date).format('DD/MM/YYYY')} — Penerbangan ${
          f.flightNo
        } (${f.startTime}-${f.endTime})`,
      }))
    },
    activeFlightMeta() {
      if (!this.filteredFlights.length) return null
      return (
        this.filteredFlights.find((f) => f.key === this.selectedFlightKey) ||
        this.filteredFlights[this.filteredFlights.length - 1]
      )
    },
    gridCells() {
      const pts = this.activeFlightMeta?.points || []
      if (!pts.length) return []

      const gasKey = this.selectedGas
      const meters = Number(this.gridSizeMeters) || 25
      const refLat = pts.reduce((acc, p) => acc + p.lat, 0) / pts.length
      const dLat = meters / 111320
      const cosLat = Math.max(Math.cos((refLat * Math.PI) / 180), 0.1)
      const dLon = meters / (111320 * cosLat)

      const buckets = new Map()
      pts.forEach((pt) => {
        const ix = Math.floor(pt.lon / dLon)
        const iy = Math.floor(pt.lat / dLat)
        const key = `${iy}:${ix}`
        const raw = pt[gasKey]
        const num =
          raw !== null && raw !== undefined && !Number.isNaN(Number(raw))
            ? Number(raw)
            : null

        if (!buckets.has(key)) {
          buckets.set(key, {
            key,
            ix,
            iy,
            lat0: iy * dLat,
            lat1: (iy + 1) * dLat,
            lon0: ix * dLon,
            lon1: (ix + 1) * dLon,
            centerLat: (iy + 0.5) * dLat,
            centerLon: (ix + 0.5) * dLon,
            sum: 0,
            count: 0,
            firstTime: pt.timeLabel,
            lastTime: pt.timeLabel,
          })
        }

        const b = buckets.get(key)
        b.lastTime = pt.timeLabel
        if (num !== null) {
          b.sum += num
          b.count += 1
        }
      })

      return Array.from(buckets.values()).map((b) => ({
        ...b,
        value: b.count > 0 ? b.sum / b.count : null,
      }))
    },
    legendRange() {
      const vals = this.gridCells
        .map((c) => c.value)
        .filter((v) => v !== null && !Number.isNaN(v))
      if (!vals.length) return { min: 0, max: 0 }
      return {
        min: Math.min(...vals),
        max: Math.max(...vals),
      }
    },
    dailyStats() {
      const byDate = {}
      this.filteredFlights.forEach((f) => {
        const g = f.stats[this.selectedGas]
        if (!g || g.count === 0) return
        if (!byDate[f.date]) {
          byDate[f.date] = {
            rawDate: f.date,
            date: moment(f.date).format('DD/MM/YYYY'),
            maxVal: -Infinity,
            minVal: Infinity,
            sumVal: 0,
            totalPoints: 0,
            flights: 0,
          }
        }
        const entry = byDate[f.date]
        entry.maxVal = Math.max(entry.maxVal, g.max)
        entry.minVal = Math.min(entry.minVal, g.min)
        entry.sumVal += g.sum
        entry.totalPoints += g.count
        entry.flights += 1
      })

      return Object.values(byDate)
        .sort((a, b) => a.rawDate.localeCompare(b.rawDate))
        .map((d) => ({
          rawDate: d.rawDate,
          date: d.date,
          max: Number.isFinite(d.maxVal) ? d.maxVal.toFixed(2) : '-',
          mean: d.totalPoints > 0 ? (d.sumVal / d.totalPoints).toFixed(2) : '-',
          min: Number.isFinite(d.minVal) ? d.minVal.toFixed(2) : '-',
          flights: d.flights,
        }))
    },
    tableFields() {
      const gasKey = GAS_META[this.selectedGas].key
      return [
        { key: 'date', label: 'Date', class: 'text-center' },
        { key: 'max', label: `Max ${gasKey}`, class: 'text-right' },
        { key: 'mean', label: `Average ${gasKey}`, class: 'text-right' },
        { key: 'min', label: `Min ${gasKey}`, class: 'text-right' },
        { key: 'flights', label: 'Penerbangan', class: 'text-center' },
      ]
    },
    chartOptions() {
      const meta = GAS_META[this.selectedGas]
      const statLabel =
        this.statOptions.find((s) => s.value === this.selectedStat)?.text ||
        'Max'

      const groups = {}
      this.filteredFlights.forEach((f) => {
        const s = f.stats[this.selectedGas]
        if (!s || s.count === 0) return
        if (!groups[f.date]) groups[f.date] = []
        groups[f.date].push(f)
      })

      const dates = Object.keys(groups).sort()
      if (!dates.length) {
        return {
          title: {
            text: 'Tidak ada data pada periode ini.\nSilakan pilih periode lain.',
            left: 'center',
            top: 'middle',
            textStyle: { color: '#888', fontSize: 13, fontWeight: 'normal' },
          },
        }
      }

      const nMax = Math.max(...dates.map((d) => groups[d].length), 1)
      const groupWidth = 0.8
      const barWidthRatio = (groupWidth / nMax) * 0.94

      const barData = []
      const peakPoints = []

      dates.forEach((d, gi) => {
        const flights = groups[d]
        const n = flights.length
        const w = groupWidth / nMax
        const vals = flights.map(
          (fl) => fl.stats[this.selectedGas][this.selectedStat]
        )
        const maxVal = Math.max(...vals)
        const ipk = vals.indexOf(maxVal)

        flights.forEach((fl, k) => {
          const v = vals[k]
          const xPos = gi - (n * w) / 2 + w / 2 + k * w
          const isPeak = k === ipk
          barData.push({
            value: [xPos, v],
            itemStyle: {
              color: isPeak ? BAR_PEAK_COLOR : BAR_COLOR,
              borderColor: '#ffffff',
              borderWidth: 1,
            },
            flightMeta: {
              isPeak,
              dateFormatted: moment(d).format('DD MMMM YYYY'),
              flightNo: fl.flightNo,
              start: fl.startTime,
              end: fl.endTime,
              points: fl.stats[this.selectedGas].count,
              val: v,
            },
          })
          if (isPeak) {
            peakPoints.push({
              value: [xPos, v],
              flightMeta: {
                isPeak: true,
                dateFormatted: moment(d).format('DD MMMM YYYY'),
                flightNo: fl.flightNo,
                start: fl.startTime,
                end: fl.endTime,
                points: fl.stats[this.selectedGas].count,
                val: v,
              },
            })
          }
        })
      })

      const px = peakPoints.map((p) => p.value[0])
      const py = peakPoints.map((p) => p.value[1])
      const trendLineData = pchipInterpolate(px, py, 16)
      const xAxisDateIndices = dates.map((_, idx) => idx)

      return {
        title: {
          text: `${statLabel} ${meta.key} per penerbangan`,
          left: 'center',
          top: 6,
          textStyle: { fontSize: 14, fontWeight: 'bold', color: '#222' },
        },
        tooltip: {
          trigger: 'item',
          backgroundColor: 'rgba(255,255,255,0.97)',
          borderColor: '#888',
          borderWidth: 1,
          textStyle: { color: '#222', fontSize: 12 },
          formatter: (params) => {
            const m = params.data?.flightMeta
            if (!m) return ''
            const header = m.isPeak
              ? '<strong>Puncak tertinggi tanggal ini</strong>'
              : '<strong>Penerbangan</strong>'
            return [
              header,
              `${statLabel} ${meta.key}: <b>${m.val.toFixed(2)} ${
                meta.unit
              }</b>`,
              `${m.dateFormatted} - Penerbangan ${m.flightNo}`,
              `${m.start} - ${m.end} (${m.points} titik)`,
            ].join('<br/>')
          },
        },
        legend: {
          top: 30,
          right: 20,
          textStyle: { fontSize: 11 },
          data: [`Tren ${statLabel.toLowerCase()} tertinggi per tanggal`],
        },
        grid: {
          left: 72,
          right: 24,
          top: 64,
          bottom: 84,
        },
        dataZoom: [
          {
            type: 'inside',
            xAxisIndex: 0,
            filterMode: 'none',
            zoomOnMouseWheel: true,
            moveOnMouseMove: true,
          },
          {
            type: 'slider',
            xAxisIndex: 0,
            filterMode: 'none',
            bottom: 10,
            height: 20,
            borderColor: '#d1d5db',
            fillerColor: 'rgba(58, 154, 217, 0.18)',
            handleStyle: {
              color: TREND_COLOR,
              borderColor: TREND_COLOR,
            },
            dataBackground: {
              lineStyle: { color: TREND_COLOR, width: 1 },
              areaStyle: { color: 'rgba(58, 154, 217, 0.12)' },
            },
            labelFormatter: (val) => {
              const idx = Math.max(
                0,
                Math.min(dates.length - 1, Math.round(val))
              )
              return dates[idx] ? moment(dates[idx]).format('DD/MM/YYYY') : ''
            },
          },
        ],
        xAxis: {
          type: 'value',
          min: -1,
          max: dates.length,
          interval: 1,
          name: 'Tanggal pengukuran (satu blok = satu penerbangan)',
          nameLocation: 'middle',
          nameGap: 36,
          nameTextStyle: { fontSize: 11, color: '#555' },
          axisLine: {
            show: true,
            onZero: false,
            lineStyle: { color: '#666' },
          },
          axisTick: {
            show: false,
          },
          splitLine: { show: false },
          axisLabel: {
            show: false,
          },
        },
        yAxis: {
          type: 'value',
          offset: 0,
          name: `${meta.key} (${meta.unit})`,
          nameLocation: 'middle',
          nameGap: 48,
          nameTextStyle: { fontSize: 11, fontWeight: 'bold' },
          axisLine: {
            show: true,
            onZero: false,
            lineStyle: { color: '#666' },
          },
          axisTick: {
            show: true,
            lineStyle: { color: '#666' },
          },
          axisLabel: { fontSize: 11, color: '#444' },
          splitLine: { lineStyle: { color: '#e5e5e5' } },
        },
        series: [
          {
            name: 'Penanda Tanggal',
            type: 'custom',
            clip: false,
            silent: true,
            z: 1,
            data: xAxisDateIndices,
            renderItem: (params, api) => {
              const idx = api.value(0)
              const xPx = api.coord([idx, 0])[0]
              const gridLeft = params.coordSys.x
              const gridRight = params.coordSys.x + params.coordSys.width

              if (xPx < gridLeft - 1 || xPx > gridRight + 1) {
                return null
              }

              // Hitung jarak piksel per 1 tanggal pada level zoom saat ini
              const unitPx = Math.max(api.size([1, 0])[0], 0.1)
              // Sisakan jarak minimal 95 px antarlabel agar selalu rapi dan tidak menumpuk
              const minLabelGapPx = 95
              const step = Math.max(1, Math.ceil(minLabelGapPx / unitPx))

              if (idx % step !== 0) {
                return null
              }

              const yAxisBottom = params.coordSys.y + params.coordSys.height

              return {
                type: 'group',
                children: [
                  {
                    type: 'line',
                    shape: {
                      x1: xPx,
                      y1: yAxisBottom,
                      x2: xPx,
                      y2: yAxisBottom + 5,
                    },
                    style: {
                      stroke: '#666',
                      lineWidth: 1,
                    },
                  },
                  {
                    type: 'text',
                    position: [xPx, yAxisBottom + 8],
                    style: {
                      x: 0,
                      y: 0,
                      text: moment(dates[idx]).format('DD/MM/YYYY'),
                      fill: '#333',
                      font: '10.5px sans-serif',
                      textAlign: 'center',
                      textVerticalAlign: 'top',
                    },
                  },
                ],
              }
            },
          },
          {
            name: 'Penerbangan',
            type: 'custom',
            clip: true,
            renderItem: (params, api) => {
              const xCenter = api.coord([api.value(0), 0])[0]
              const yTop = api.coord([api.value(0), api.value(1)])[1]
              const yZero = api.coord([api.value(0), 0])[1]
              const unitPx = api.size([1, 0])[0]
              const width = Math.max(unitPx * barWidthRatio, 4)
              return {
                type: 'rect',
                shape: {
                  x: xCenter - width / 2,
                  y: Math.min(yTop, yZero),
                  width,
                  height: Math.abs(yZero - yTop),
                },
                style: api.style(),
              }
            },
            data: barData,
            z: 2,
          },
          {
            name: `Tren ${statLabel.toLowerCase()} tertinggi per tanggal`,
            type: 'line',
            clip: true,
            showSymbol: false,
            smooth: false,
            silent: true,
            lineStyle: { color: TREND_COLOR, width: 2.0 },
            data: trendLineData,
            z: 3,
          },
          {
            name: `Tren ${statLabel.toLowerCase()} tertinggi per tanggal`,
            type: 'scatter',
            clip: true,
            symbolSize: 3,
            itemStyle: {
              color: TREND_COLOR,
              borderColor: TREND_COLOR,
              borderWidth: 2,
            },
            data: peakPoints,
            z: 5,
          },
        ],
      }
    },
  },
  watch: {
    filteredFlights: {
      immediate: true,
      handler(list) {
        if (!list.length) {
          this.selectedFlightKey = null
          return
        }
        const exists = list.some((f) => f.key === this.selectedFlightKey)
        if (!exists) {
          this.selectedFlightKey = list[list.length - 1].key
        }
      },
    },
    activeFlightMeta(newFlight) {
      if (newFlight && newFlight.key !== this.hasFittedBoundsForFlight) {
        this.hasFittedBoundsForFlight = null
      }
      this.renderMapLayers()
    },
    selectedGas() {
      this.renderMapLayers()
    },
    gridSizeMeters() {
      this.renderMapLayers()
    },
    showCellLabels() {
      this.renderMapLayers()
    },
    showTrackLine() {
      this.renderMapLayers()
    },
    selectedBasemap() {
      this.applyBasemap()
    },
  },
  mounted() {
    this.fetchAllData()
  },
  beforeDestroy() {
    if (this.mapInstance) {
      this.mapInstance.remove()
      this.mapInstance = null
      this.mapLayerGroup = null
      this.baseTileLayer = null
    }
  },
  methods: {
    extractRangeFromSource(src) {
      if (!src) return null
      if (Array.isArray(src) && src.length >= 2 && src[0] && src[1]) {
        return { start: src[0], end: src[1] }
      }
      if (typeof src !== 'object') return null

      const keyPairs = [
        ['start', 'end'],
        ['startTime', 'endTime'],
        ['start_time', 'end_time'],
        ['startDate', 'endDate'],
        ['start_date', 'end_date'],
        ['from', 'to'],
        ['begin', 'end'],
        ['customStart', 'customEnd'],
      ]

      for (let i = 0; i < keyPairs.length; i += 1) {
        const [kStart, kEnd] = keyPairs[i]
        if (src[kStart] && src[kEnd]) {
          return { start: src[kStart], end: src[kEnd] }
        }
      }

      const nestedKeys = ['range', 'dates', 'custom', 'value', 'dateRange']
      for (let i = 0; i < nestedKeys.length; i += 1) {
        const nested = src[nestedKeys[i]]
        if (nested && typeof nested === 'object') {
          const found = this.extractRangeFromSource(nested)
          if (found) return found
        }
      }

      return null
    },
    onPeriodChange(period, extraArg) {
      if (!period) return
      this.period = period

      const extracted =
        this.extractRangeFromSource(period) ||
        this.extractRangeFromSource(extraArg) ||
        (period.type === 'custom'
          ? this.extractRangeFromSource(this.$refs['range-selector'])
          : null)

      if (extracted && extracted.start && extracted.end) {
        this.customStart = extracted.start
        this.customEnd = extracted.end
      } else {
        this.customStart = null
        this.customEnd = null
      }
    },
    formatCellValue(val) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) {
        return 'N/A'
      }
      const num = Number(val)
      if (Math.abs(num) === 0) return '0'
      if (Math.abs(num) < 1) return num.toFixed(3)
      return num.toFixed(2)
    },
    async switchToMap() {
      this.activeTab = 'map'
      await this.$nextTick()
      await this.initOrRefreshMap()
    },
    ensureLeaflet() {
      if (window.L) return Promise.resolve(window.L)

      return new Promise((resolve, reject) => {
        if (!document.querySelector(`link[href="${LEAFLET_CSS_URL}"]`)) {
          const link = document.createElement('link')
          link.rel = 'stylesheet'
          link.href = LEAFLET_CSS_URL
          document.head.appendChild(link)
        }

        const existingScript = document.querySelector(
          `script[src="${LEAFLET_JS_URL}"]`
        )
        if (existingScript) {
          existingScript.addEventListener('load', () => resolve(window.L))
          existingScript.addEventListener('error', () =>
            reject(new Error('Gagal memuat skrip Leaflet.'))
          )
          return
        }

        const script = document.createElement('script')
        script.src = LEAFLET_JS_URL
        script.async = true
        script.onload = () => resolve(window.L)
        script.onerror = () => reject(new Error('Gagal memuat skrip Leaflet.'))
        document.head.appendChild(script)
      })
    },
    async initOrRefreshMap() {
      if (!this.$refs.leafletMap) return
      this.mapError = null

      if (!this.mapInstance) {
        this.mapLoading = true
        try {
          const L = await this.ensureLeaflet()
          await this.$nextTick()
          if (!this.$refs.leafletMap) return

          this.mapInstance = L.map(this.$refs.leafletMap, {
            zoomControl: true,
          })
          this.mapLayerGroup = L.layerGroup().addTo(this.mapInstance)
          this.applyBasemap()
        } catch (err) {
          this.mapError = err.message || 'Tidak dapat menginisialisasi peta.'
        } finally {
          this.mapLoading = false
        }
      }

      if (this.mapInstance) {
        this.mapInstance.invalidateSize()
        this.renderMapLayers()
      }
    },
    applyBasemap() {
      const L = window.L
      if (!L || !this.mapInstance) return

      if (this.baseTileLayer) {
        this.mapInstance.removeLayer(this.baseTileLayer)
        this.baseTileLayer = null
      }

      if (this.selectedBasemap === 'topo') {
        this.baseTileLayer = L.tileLayer(
          'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
          {
            maxZoom: 17,
            crossOrigin: 'anonymous',
            attribution: '&copy; OpenTopoMap contributors',
          }
        )
      } else {
        this.baseTileLayer = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          {
            maxZoom: 19,
            crossOrigin: 'anonymous',
            attribution: 'Tiles &copy; Esri',
          }
        )
      }
      this.baseTileLayer.addTo(this.mapInstance)
    },
    renderMapLayers() {
      const L = window.L
      if (
        this.activeTab !== 'map' ||
        !L ||
        !this.mapInstance ||
        !this.mapLayerGroup
      ) {
        return
      }

      this.mapLayerGroup.clearLayers()
      const flight = this.activeFlightMeta
      const cells = this.gridCells
      if (!flight || !cells.length) return

      const gasMeta = this.activeGasMeta
      const { min, max } = this.legendRange
      const span = max - min

      const latLngs = flight.points.map((p) => [p.lat, p.lon])

      if (this.showTrackLine && latLngs.length > 1) {
        L.polyline(latLngs, {
          color: '#ffffff',
          weight: 2,
          opacity: 0.85,
          dashArray: '4, 4',
        }).addTo(this.mapLayerGroup)
      }

      cells.forEach((cell) => {
        const hasVal = cell.value !== null && !Number.isNaN(cell.value)
        const ratio = hasVal && span > 0 ? (cell.value - min) / span : 0.5
        const fillColor = hasVal ? interpolateGreenToRed(ratio) : '#6b7280'

        const rect = L.rectangle(
          [
            [cell.lat0, cell.lon0],
            [cell.lat1, cell.lon1],
          ],
          {
            color: 'rgba(255, 255, 255, 0.55)',
            weight: 1,
            fillColor,
            fillOpacity: 0.82,
          }
        )

        rect.bindPopup(
          [
            `<strong>Sel Grid (${this.gridSizeMeters} m)</strong>`,
            `${gasMeta.key}: <b>${this.formatCellValue(cell.value)} ${
              gasMeta.unit
            }</b>`,
            `Jumlah sampel: ${cell.count}`,
            `Waktu: ${cell.firstTime} - ${cell.lastTime}`,
          ].join('<br/>')
        )

        rect.addTo(this.mapLayerGroup)

        if (this.showCellLabels) {
          const labelText = this.formatCellValue(cell.value)
          const labelIcon = L.divIcon({
            className: 'gas-cell-label-icon',
            html: `<span class="gas-cell-label">${labelText}</span>`,
            iconSize: [44, 18],
            iconAnchor: [22, 9],
          })

          L.marker([cell.centerLat, cell.centerLon], {
            icon: labelIcon,
            interactive: false,
          }).addTo(this.mapLayerGroup)
        }
      })

      if (this.hasFittedBoundsForFlight !== flight.key && latLngs.length) {
        const bounds = L.latLngBounds(latLngs)
        this.mapInstance.fitBounds(bounds, { padding: [32, 32], maxZoom: 17 })
        this.hasFittedBoundsForFlight = flight.key
      }
    },
    segmentFlights(mission, rows) {
      const valid = rows
        .filter((r) => {
          if (
            !r.time_stamp ||
            r.latitude === null ||
            r.latitude === undefined ||
            r.longitude === null ||
            r.longitude === undefined
          ) {
            return false
          }
          const lat = Number(r.latitude)
          const lon = Number(r.longitude)
          return (
            !Number.isNaN(lat) && !Number.isNaN(lon) && lat !== 0 && lon !== 0
          )
        })
        .sort((a, b) => new Date(a.time_stamp) - new Date(b.time_stamp))

      if (!valid.length) return []

      const flights = []
      let current = [valid[0]]

      for (let i = 1; i < valid.length; i += 1) {
        const prevMs = new Date(valid[i - 1].time_stamp).getTime()
        const currMs = new Date(valid[i].time_stamp).getTime()
        const gapSec = (currMs - prevMs) / 1000
        if (gapSec > GAP_THRESHOLD_SEC) {
          flights.push(current)
          current = [valid[i]]
        } else {
          current.push(valid[i])
        }
      }
      flights.push(current)

      return flights.map((pts, idx) => {
        const stats = {}
        Object.keys(GAS_META).forEach((gKey) => {
          const nums = pts
            .map((p) => p[gKey])
            .filter(
              (v) => v !== null && v !== undefined && !Number.isNaN(Number(v))
            )
            .map(Number)
          if (!nums.length) {
            stats[gKey] = { count: 0, max: null, min: null, mean: null, sum: 0 }
          } else {
            const sum = nums.reduce((acc, v) => acc + v, 0)
            stats[gKey] = {
              count: nums.length,
              max: Math.max(...nums),
              min: Math.min(...nums),
              mean: sum / nums.length,
              sum,
            }
          }
        })

        const points = pts.map((p) => ({
          lat: Number(p.latitude),
          lon: Number(p.longitude),
          timeLabel: moment(p.time_stamp).format('HH:mm:ss'),
          so2: p.so2,
          co: p.co,
          h2s: p.h2s,
          hcl: p.hcl,
          co2: p.co2,
        }))

        return {
          key: `${mission.id}-${idx + 1}`,
          missionId: mission.id,
          date: mission.tanggal,
          dateFormatted: moment(mission.tanggal).format('DD MMMM YYYY'),
          flightNo: idx + 1,
          startTime: moment(pts[0].time_stamp).format('HH:mm'),
          endTime: moment(pts[pts.length - 1].time_stamp).format('HH:mm'),
          stats,
          points,
        }
      })
    },
    async fetchAllData() {
      this.loading = true
      this.error = null
      this.loadedCount = 0
      try {
        const res = await client.get('gas/dorha/missions/')
        const missions = (res.data.value || res.data || []).sort((a, b) =>
          a.tanggal.localeCompare(b.tanggal)
        )
        this.missions = missions
        this.totalMissions = missions.length

        const aggregatedFlights = []
        for (const m of missions) {
          const itemRes = await client.get('gas/dorha/items/', {
            params: { mission_id: m.id },
          })
          const rows = itemRes.data.value || itemRes.data || []
          aggregatedFlights.push(...this.segmentFlights(m, rows))
          this.loadedCount += 1
        }
        this.allFlights = aggregatedFlights
        if (this.activeTab === 'map') {
          this.$nextTick(() => this.initOrRefreshMap())
        }
      } catch (err) {
        this.error = err.response?.data?.detail || err.message
      } finally {
        this.loading = false
      }
    },
    downloadChartPNG() {
      if (!this.dailyStats.length || !this.$refs.chart) return
      const gasKey = GAS_META[this.selectedGas].key.toLowerCase()
      const filename = `gas-dorha-${gasKey}-${this.selectedStat}-chart.png`

      const chartComp = this.$refs.chart
      const echartsInstance = chartComp.chart || chartComp
      let dataUrl = null

      if (echartsInstance && typeof echartsInstance.getDataURL === 'function') {
        dataUrl = echartsInstance.getDataURL({
          type: 'png',
          pixelRatio: 2,
          backgroundColor: '#ffffff',
        })
      } else {
        const canvas = chartComp.$el?.querySelector('canvas')
        if (canvas) {
          dataUrl = canvas.toDataURL('image/png')
        }
      }

      if (!dataUrl) return
      saveAs(dataUrlToBlob(dataUrl), filename)
    },
    drawMapVectorAndLegend(ctx, width, height) {
      const flight = this.activeFlightMeta
      const cells = this.gridCells
      const gasMeta = this.activeGasMeta
      const { min, max } = this.legendRange
      const span = max - min

      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, width, height)
      ctx.clip()

      // 1. Sel grid warna
      cells.forEach((cell) => {
        const pTL = this.mapInstance.latLngToContainerPoint([
          cell.lat1,
          cell.lon0,
        ])
        const pBR = this.mapInstance.latLngToContainerPoint([
          cell.lat0,
          cell.lon1,
        ])
        const x = Math.min(pTL.x, pBR.x)
        const y = Math.min(pTL.y, pBR.y)
        const w = Math.abs(pBR.x - pTL.x)
        const h = Math.abs(pBR.y - pTL.y)

        const hasVal = cell.value !== null && !Number.isNaN(cell.value)
        const ratio = hasVal && span > 0 ? (cell.value - min) / span : 0.5
        const fillColor = hasVal ? interpolateGreenToRed(ratio) : '#6b7280'

        ctx.save()
        ctx.globalAlpha = 0.82
        ctx.fillStyle = fillColor
        ctx.fillRect(x, y, w, h)
        ctx.restore()

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'
        ctx.lineWidth = 1
        ctx.strokeRect(x, y, w, h)
      })

      // 2. Garis lintasan penerbangan
      const latLngs = flight.points.map((p) => [p.lat, p.lon])
      if (this.showTrackLine && latLngs.length > 1) {
        ctx.save()
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.lineWidth = 2
        ctx.setLineDash([4, 4])
        ctx.beginPath()
        latLngs.forEach((ll, idx) => {
          const pt = this.mapInstance.latLngToContainerPoint(ll)
          if (idx === 0) ctx.moveTo(pt.x, pt.y)
          else ctx.lineTo(pt.x, pt.y)
        })
        ctx.stroke()
        ctx.restore()
      }

      // 3. Label nilai pada setiap sel
      if (this.showCellLabels) {
        ctx.save()
        ctx.font = 'bold 10px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineJoin = 'round'
        cells.forEach((cell) => {
          const pt = this.mapInstance.latLngToContainerPoint([
            cell.centerLat,
            cell.centerLon,
          ])
          const labelText = this.formatCellValue(cell.value)
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
          ctx.lineWidth = 2.5
          ctx.strokeText(labelText, pt.x, pt.y)
          ctx.fillStyle = '#ffffff'
          ctx.fillText(labelText, pt.x, pt.y)
        })
        ctx.restore()
      }

      // 4. Legenda Color Bar di pojok kanan bawah
      const legendW = 175
      const legendH = 58
      const margin = 14
      const lx = width - legendW - margin
      const ly = height - legendH - margin

      ctx.save()
      drawRoundedRect(ctx, lx, ly, legendW, legendH, 4)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)'
      ctx.lineWidth = 1
      ctx.stroke()

      ctx.fillStyle = '#1f2937'
      ctx.font = '600 12px sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText(`${gasMeta.key} (${gasMeta.unit})`, lx + 10, ly + 8)

      const barX = lx + 10
      const barY = ly + 26
      const barW = legendW - 20
      const barH = 10
      const grad = ctx.createLinearGradient(barX, barY, barX + barW, barY)
      GREEN_TO_RED_STOPS.forEach(([stop, rgb]) => {
        grad.addColorStop(stop, `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`)
      })
      ctx.fillStyle = grad
      ctx.fillRect(barX, barY, barW, barH)
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)'
      ctx.strokeRect(barX, barY, barW, barH)

      ctx.fillStyle = '#4b5563'
      ctx.font = '11px sans-serif'
      ctx.textBaseline = 'top'
      const labelY = barY + barH + 4
      ctx.textAlign = 'left'
      ctx.fillText(this.formatCellValue(min), barX, labelY)
      ctx.textAlign = 'center'
      ctx.fillText(
        this.formatCellValue((min + max) / 2),
        barX + barW / 2,
        labelY
      )
      ctx.textAlign = 'right'
      ctx.fillText(this.formatCellValue(max), barX + barW, labelY)
      ctx.restore()

      ctx.restore()
    },
    downloadMapPNG() {
      const stageEl = this.$refs.mapStage
      const flight = this.activeFlightMeta
      if (!stageEl || !this.mapInstance || !flight || !this.gridCells.length) {
        return
      }

      const stageRect = stageEl.getBoundingClientRect()
      const width = Math.round(stageRect.width)
      const height = Math.round(stageRect.height)
      if (!width || !height) return

      const dpr = 2
      const canvas = document.createElement('canvas')
      canvas.width = width * dpr
      canvas.height = height * dpr
      const ctx = canvas.getContext('2d')

      ctx.fillStyle = '#e5e7eb'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      // Gambar seluruh tile peta yang tampil pada kotak map
      const tileImgs = Array.from(
        stageEl.querySelectorAll('.leaflet-tile-pane img.leaflet-tile')
      )
      tileImgs.forEach((img) => {
        if (!img.complete || img.naturalWidth === 0) return
        const r = img.getBoundingClientRect()
        const x = (r.left - stageRect.left) * dpr
        const y = (r.top - stageRect.top) * dpr
        const w = r.width * dpr
        const h = r.height * dpr
        try {
          ctx.drawImage(img, x, y, w, h)
        } catch (e) {
          // Lewati tile apabila terblokir kebijakan CORS
        }
      })

      ctx.save()
      ctx.scale(dpr, dpr)
      this.drawMapVectorAndLegend(ctx, width, height)
      ctx.restore()

      let dataUrl
      try {
        dataUrl = canvas.toDataURL('image/png')
      } catch (e) {
        // Fallback bersih tanpa tile apabila browser menandai kanvas tainted
        const fallbackCanvas = document.createElement('canvas')
        fallbackCanvas.width = width * dpr
        fallbackCanvas.height = height * dpr
        const fCtx = fallbackCanvas.getContext('2d')
        fCtx.fillStyle = '#e5e7eb'
        fCtx.fillRect(0, 0, fallbackCanvas.width, fallbackCanvas.height)
        fCtx.save()
        fCtx.scale(dpr, dpr)
        this.drawMapVectorAndLegend(fCtx, width, height)
        fCtx.restore()
        dataUrl = fallbackCanvas.toDataURL('image/png')
      }

      const gasKey = this.activeGasMeta.key.toLowerCase()
      const filename = `gas-dorha-${gasKey}-${flight.date}-flight-${flight.flightNo}-map.png`
      saveAs(dataUrlToBlob(dataUrl), filename)
    },
    downloadCSV() {
      if (!this.dailyStats.length) return
      const gasKey = GAS_META[this.selectedGas].key
      const headers = [
        'Date',
        `Max_${gasKey}`,
        `Average_${gasKey}`,
        `Min_${gasKey}`,
        'Penerbangan',
      ]
      const lines = [
        headers.join(','),
        ...this.dailyStats.map((r) =>
          [r.date, r.max, r.mean, r.min, r.flights].join(',')
        ),
      ]
      const blob = new Blob([lines.join('\n')], {
        type: 'text/csv;charset=utf-8;',
      })
      saveAs(blob, `gas-dorha-${gasKey.toLowerCase()}-stats.csv`)
    },
  },
}
</script>

<style lang="scss" scoped>
@import '@/scss/layout-monkey';

.gas-dorha-view {
  padding-top: 64px;
}

.chart {
  min-width: 500px;
  height: 490px;
}

.chart-wrapper {
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

.map-view-wrapper {
  .flight-select {
    min-width: 230px;
    max-width: 320px;
  }
  .grid-select {
    width: 90px;
  }
  .basemap-select {
    width: 170px;
  }
}

.map-stage {
  position: relative;
  width: 100%;
  height: 500px;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  overflow: hidden;
  background: #f3f4f6;
}

.leaflet-map-canvas {
  width: 100%;
  height: 100%;
  z-index: 1;
}

::v-deep .gas-cell-label-icon {
  background: transparent;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

::v-deep .gas-cell-label {
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  color: #ffffff;
  text-shadow: -1px -1px 0 rgba(0, 0, 0, 0.75), 1px -1px 0 rgba(0, 0, 0, 0.75),
    -1px 1px 0 rgba(0, 0, 0, 0.75), 1px 1px 0 rgba(0, 0, 0, 0.75);
  white-space: nowrap;
  pointer-events: none;
}

.map-status-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.88);
  font-size: 0.875rem;
}

.map-legend {
  position: absolute;
  bottom: 14px;
  right: 14px;
  z-index: 400;
  min-width: 165px;
  padding: 8px 10px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(0, 0, 0, 0.15);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
  font-size: 0.75rem;
  color: #1f2937;

  .legend-title {
    font-weight: 600;
    margin-bottom: 5px;
  }

  .legend-bar {
    height: 10px;
    border-radius: 2px;
    background: linear-gradient(
      to right,
      rgb(26, 152, 80),
      rgb(145, 207, 96),
      rgb(254, 224, 139),
      rgb(252, 141, 89),
      rgb(215, 25, 28)
    );
    border: 1px solid rgba(0, 0, 0, 0.12);
  }

  .legend-labels {
    display: flex;
    justify-content: space-between;
    margin-top: 3px;
    font-size: 0.6875rem;
    color: #4b5563;
  }
}

::v-deep .dorha-radio-group .custom-control-label {
  font-size: 0.8125rem;
  line-height: 1.5;
}
</style>
