import _ from 'lodash'
import moment from 'moment'
import axios from 'axios'

import client from '@/utils/client'
import { DATETIME_FORMAT, DateRangeTypes } from '@/constants/date'
import { calculatePeriod } from '@/utils/datetime'

import {
  SET_DATA,
  SET_END_TIME,
  SET_ERROR,
  SET_LAST_UPDATED,
  SET_START_TIME,
  SET_CANCEL_TOKEN,
} from '../base/mutations'
import { baseState, baseMutations, baseActions } from '../base'
import { FETCH_DATA, UPDATE_DATA } from '../base/actions'

import rangeSelector from '../rfap-direction/range-selector'

export const NAMESPACE = 'thermalDirection'

export const UNDETECTED = 'Tidak terdeteksi'

// Same river -> direction rule as autoclass (cek_arah_termal.py): index into
// the 8 rose sectors N, NE, E, SE, S, SW, W, NW.
export const RIVER_SECTOR = Object.freeze({
  sat: 6,
  sat_1: 6,
  sat_2: 6,
  bebeng: 6,
  krasak: 4,
  boyong: 4,
})
export const SECTOR_COUNT = 8

const initState = (period) => {
  const { startTime, endTime } = calculatePeriod(period)
  return { ...baseState, endTime, startTime, period }
}

/**
 * Store for the direction charts of RF & AP events in the bulletin.
 *
 * - params: extra /bulletin/ query params, `fields` included.
 * - directionOf: bulletin row -> direction name, or null if undetected.
 * - sectorOf: direction name -> rose sector index, or undefined.
 */
export const createDirectionStore = ({ params, directionOf, sectorOf }) => {
  const getters = {
    /**
     * Count per direction in the same shape as the /rfap-rose/ API so the RF &
     * AP direction bar chart can be reused.
     */
    rose(state) {
      const groups = _.groupBy(_.filter(state.data, 'direction'), 'direction')
      return Object.entries(groups).map(([direction, rows]) => {
        const apCount = rows.filter((r) => r.eventtype === 'AWANPANAS').length
        return {
          direction,
          count: rows.length,
          rf_count: rows.length - apCount,
          ap_count: apCount,
        }
      })
    },
    /**
     * Rose bins per direction: [{ binData: [count per sector], direction }].
     */
    roseGroup(state, getters) {
      // Same directions in the same order as the stack chart so colors match; a
      // direction without a sector keeps all-zero bins.
      return _.sortBy(getters.rose, 'direction').map((d) => {
        const binData = new Array(SECTOR_COUNT).fill(0)
        const sector = sectorOf(d.direction)
        if (sector !== undefined) binData[sector] = d.count
        return { binData, direction: d.direction }
      })
    },
    /**
     * Daily count per direction: { direction: [[unixMs, count], ...] }.
     */
    daily(state) {
      const groups = _.groupBy(_.filter(state.data, 'direction'), 'direction')
      return _.mapValues(groups, (rows) =>
        Object.entries(_.countBy(rows, (r) => r.eventdate.slice(0, 10))).map(
          ([day, count]) => [moment(day).valueOf(), count]
        )
      )
    },
    undetectedCount(state) {
      return state.data.filter((r) => !r.direction).length
    },
  }

  const actions = {
    ...baseActions,
    async [FETCH_DATA]({ commit, state }) {
      if (state.cancelToken !== null) {
        state.cancelToken.cancel('Operation canceled due to new request')
      }

      commit(SET_CANCEL_TOKEN, axios.CancelToken.source())

      if (state.error) {
        commit(SET_ERROR, null)
      }

      const data = await client
        .get('/bulletin/', {
          params: {
            eventtype__in: 'ROCKFALL,AWANPANAS',
            eventdate__gte: state.startTime.format(DATETIME_FORMAT),
            eventdate__lt: state.endTime.format(DATETIME_FORMAT),
            nolimit: true,
            ...params,
          },
          cancelToken: state.cancelToken.token,
        })
        .then((response) =>
          response.data.map((row) => ({
            eventdate: row.eventdate,
            eventtype: row.eventtype,
            direction: directionOf(row),
          }))
        )
        .catch((error) => {
          commit(SET_ERROR, error)
          return []
        })

      commit(SET_DATA, data)
      commit(SET_LAST_UPDATED, moment())
    },

    async [UPDATE_DATA]({ dispatch, commit, state }) {
      if (state.period.type !== DateRangeTypes.CUSTOM) {
        const { startTime, endTime } = calculatePeriod(state.period)
        commit(SET_START_TIME, startTime)
        commit(SET_END_TIME, endTime)
      }
      return dispatch(FETCH_DATA)
    },
  }

  return {
    namespaced: true,
    state: initState(rangeSelector[2]),
    getters,
    mutations: { ...baseMutations },
    actions,
  }
}

export default createDirectionStore({
  params: {
    arah_kubah_termal__isnull: false,
    fields: 'eventdate,eventtype,arah_kubah_termal',
  },
  directionOf: ({ arah_kubah_termal: river }) =>
    river && river !== UNDETECTED ? river : null,
  sectorOf: (river) => RIVER_SECTOR[river.toLowerCase()],
})
