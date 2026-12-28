<template>
  <div class="dirview">
    <div
      class="d-flex justify-content-between align-items-end flex-wrap toolbar-sticky mb-3"
    >
      <div class="d-flex align-items-center flex-wrap">
        <RangeSelector
          size="sm"
          custom-enabled
          :selected="dir.period"
          :items="rangeSelector"
          :max-custom-duration="maxCustomDuration"
          @period-selected="onPeriodChange"
        />
      </div>
    </div>

    <div v-if="error">
      <ErrorMessage>
        <p>Unable to load the chart.</p>
        <p>Error: {{ error.message }}</p>
        <p>
          <BLink @click="update">Try again</BLink>
        </p>
      </ErrorMessage>
    </div>

    <div v-show="!error">
      <BRow>
        <BCol md="6" class="mb-2">
          <DChart
            ref="chart"
            class="chart"
            :options="chartOptions"
            manual-update
          />
        </BCol>
        <BCol md="6">
          <DChart
            ref="chartbar"
            class="chart"
            :options="chartOptionsBar"
            manual-update
          />
        </BCol>
      </BRow>
      <BRow class="mt-3">
        <BCol>
          <DChart
            ref="chartstack"
            class="chart"
            :options="chartOptionsStack"
            manual-update
          />
        </BCol>
      </BRow>
    </div>

    <DNote class="mt-3">
      <slot name="note" :undetected-count="undetectedCount">
        &mdash; Direction is the river where the thermal camera first detected a
        temperature rise after an RF or AP event (Arah kubah termal in the
        seismic bulletin). <br />
        &mdash; Direction group: W [Barat] (Sat, Sat_1, Sat_2, Bebeng); S
        [Selatan] (Krasak, Boyong). <br />
        &mdash; {{ undetectedCount }} RF &amp; AP events in this period had no
        thermal direction detected (Tidak terdeteksi) and are not shown.
      </slot>
    </DNote>
  </div>
</template>

<script>
import { BRow, BCol, BLink } from 'bootstrap-vue'
import ErrorMessage from '@/components/error-message'
import RangeSelector from '@/components/range-selector'
import DChart from '@/components/echarts/chart/DChart'
import DNote from '@/components/base/note/DNote'

import { DateRangeTypes } from '@/constants/date'
import { createPeriodText } from '@/utils/datetime'
import { createCircleTemplate, toUnixMiliSeconds } from '@/utils/series'

import {
  SET_PERIOD,
  SET_START_TIME,
  SET_END_TIME,
} from '@/store/base/mutations'
import { UPDATE_DATA } from '@/store/base/actions'

import {
  baseChartOptions,
  createSeries,
  mediaQuery,
} from '@/components/echarts/chart-options/rfap-direction/rose'
import { baseChartOptions as baseChartOptionsBar } from '@/components/echarts/chart-options/rfap-direction/bar'
import {
  baseChartOptions as baseChartOptionsStack,
  colorMap,
  createXAxis,
  mediaQuery as mediaQueryStack,
  smartIndex,
} from '@/components/echarts/chart-options/rfap-distdir'

import { NAMESPACE } from '@/store/thermal-direction'
import rangeSelector, {
  maxCustomDuration,
} from '@/store/rfap-direction/range-selector'

export default {
  name: 'ThermalDirectionView',
  components: {
    RangeSelector,
    ErrorMessage,
    DChart,
    DNote,
    BRow,
    BCol,
    BLink,
  },
  props: {
    namespace: { type: String, default: NAMESPACE },
    title: { type: String, default: 'Thermal Direction' },
  },
  data() {
    return {
      maxCustomDuration,
      rangeSelector,
    }
  },
  computed: {
    dir() {
      return this.$store.state[this.namespace]
    },

    error() {
      return this.dir.error
    },

    undetectedCount() {
      return this.getter('undetectedCount')
    },

    subtext() {
      return createPeriodText(this.dir.startTime, this.dir.endTime)
    },

    chartOptions() {
      return {
        baseOption: {
          ...baseChartOptions({
            title: { text: `${this.title} Group`, subtext: this.subtext },
          }),
          series: createSeries(this.getter('roseGroup')),
        },
        media: mediaQuery(),
      }
    },

    chartOptionsBar() {
      return {
        baseOption: {
          ...baseChartOptionsBar(this.getter('rose'), {
            title: { text: this.title, subtext: this.subtext },
          }),
          grid: { left: 115 },
          // These directions have no distance, so drop it from the tooltip.
          tooltip: {
            formatter: (p) =>
              `${createCircleTemplate(p.color)} ${p.value[1]}<br />
              ${p.seriesName} count: ${p.value[0]}`,
          },
        },
      }
    },

    chartOptionsStack() {
      const daily = this.getter('daily')
      const directions = Object.keys(daily).sort()
      return {
        baseOption: {
          ...baseChartOptionsStack({
            title: { text: `${this.title} Stack` },
          }),
          yAxis: {
            name: 'RF & AP Count',
            nameGap: 40,
            nameLocation: 'center',
            splitLine: { show: false },
            type: 'value',
          },
          xAxis: createXAxis(
            toUnixMiliSeconds(this.dir.startTime),
            toUnixMiliSeconds(this.dir.endTime)
          ),
          series: directions.map((direction, index) => ({
            data: daily[direction],
            itemStyle: {
              color:
                colorMap[smartIndex(index, directions.length, colorMap.length)],
            },
            name: direction,
            type: 'bar',
            stack: 'one',
          })),
        },
        media: mediaQueryStack(),
      }
    },
  },

  mounted() {
    this.update()
  },

  methods: {
    getter(name) {
      return this.$store.getters[`${this.namespace}/${name}`]
    },

    update() {
      const charts = ['chart', 'chartbar', 'chartstack'].map(
        (ref) => this.$refs[ref].$refs.chart
      )
      charts.forEach((chart) => {
        chart.clear()
        chart.showLoading()
      })

      this.$store.dispatch(`${this.namespace}/${UPDATE_DATA}`).finally(() => {
        const options = [
          this.chartOptions,
          this.chartOptionsBar,
          this.chartOptionsStack,
        ]
        charts.forEach((chart, i) => {
          chart.hideLoading()
          chart.mergeOptions(options[i])
        })
      })
    },

    onPeriodChange(period, { startTime, endTime }) {
      this.$store.commit(`${this.namespace}/${SET_PERIOD}`, period)
      if (period.type === DateRangeTypes.CUSTOM) {
        this.$store.commit(`${this.namespace}/${SET_START_TIME}`, startTime)
        this.$store.commit(`${this.namespace}/${SET_END_TIME}`, endTime)
      }
      this.update()
    },
  },
}
</script>

<style lang="scss" scoped>
.dirview {
  margin-bottom: 50px;
  right: 0;
}

.toolbar-sticky {
  position: sticky;
  height: 40px;
  top: 50px;
  z-index: 999;
  background-color: #fff;
}

@media (max-width: 991.98px) {
  .dirview {
    top: 110px;
    margin-left: 10px;
    margin-right: 10px;
    position: absolute;
  }
}

@media (min-width: 992px) {
  .dirview {
    left: 200px;
    padding: 0 1.25rem 1rem 1.25rem;
    position: absolute;
    top: 50px;
  }
}
</style>
