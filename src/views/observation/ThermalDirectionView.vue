<template>
  <div class="dirview">
    <div
      class="d-flex justify-content-between align-items-end flex-wrap toolbar-sticky mb-3"
    >
      <div class="d-flex align-items-center flex-wrap">
        <RangeSelector
          size="sm"
          custom-enabled
          :selected="period"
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
      &mdash; Direction is the river where the thermal camera first detected a
      temperature rise after an RF or AP event (Arah kubah termal in the seismic
      bulletin). <br />
      &mdash; Direction group: W [Barat] (Sat, Sat_1, Sat_2, Bebeng); S
      [Selatan] (Krasak, Boyong). <br />
      &mdash; {{ undetectedCount }} RF &amp; AP events in this period had no
      thermal direction detected (Tidak terdeteksi) and are not shown.
    </DNote>
  </div>
</template>

<script>
import { BRow, BCol, BLink } from 'bootstrap-vue'
import { mapState, mapGetters } from 'vuex'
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
  data() {
    return {
      maxCustomDuration,
      rangeSelector,
    }
  },
  computed: {
    ...mapState(NAMESPACE, ['error', 'period', 'startTime', 'endTime']),
    ...mapGetters(NAMESPACE, ['rose', 'roseGroup', 'daily', 'undetectedCount']),

    subtext() {
      return createPeriodText(this.startTime, this.endTime)
    },

    chartOptions() {
      return {
        baseOption: {
          ...baseChartOptions({
            title: { text: 'Thermal Direction Group', subtext: this.subtext },
          }),
          series: createSeries(this.roseGroup),
        },
        media: mediaQuery(),
      }
    },

    chartOptionsBar() {
      return {
        baseOption: {
          ...baseChartOptionsBar(this.rose, {
            title: { text: 'Thermal Direction', subtext: this.subtext },
          }),
          // Thermal direction has no distance, so drop it from the tooltip.
          tooltip: {
            formatter: (p) =>
              `${createCircleTemplate(p.color)} ${p.value[1]}<br />
              ${p.seriesName} count: ${p.value[0]}`,
          },
        },
        media: [
          { query: { maxWidth: 575.98 }, option: { grid: { left: 90 } } },
        ],
      }
    },

    chartOptionsStack() {
      const rivers = Object.keys(this.daily).sort()
      return {
        baseOption: {
          ...baseChartOptionsStack({
            title: { text: 'Thermal Direction Stack' },
          }),
          yAxis: {
            name: 'RF & AP Count',
            nameGap: 40,
            nameLocation: 'center',
            splitLine: { show: false },
            type: 'value',
          },
          xAxis: createXAxis(
            toUnixMiliSeconds(this.startTime),
            toUnixMiliSeconds(this.endTime)
          ),
          series: rivers.map((river, index) => ({
            data: this.daily[river],
            itemStyle: {
              color:
                colorMap[smartIndex(index, rivers.length, colorMap.length)],
            },
            name: river,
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
    update() {
      const charts = ['chart', 'chartbar', 'chartstack'].map(
        (ref) => this.$refs[ref].$refs.chart
      )
      charts.forEach((chart) => {
        chart.clear()
        chart.showLoading()
      })

      this.$store.dispatch(`${NAMESPACE}/${UPDATE_DATA}`).finally(() => {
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
      this.$store.commit(`${NAMESPACE}/${SET_PERIOD}`, period)
      if (period.type === DateRangeTypes.CUSTOM) {
        this.$store.commit(`${NAMESPACE}/${SET_START_TIME}`, startTime)
        this.$store.commit(`${NAMESPACE}/${SET_END_TIME}`, endTime)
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
