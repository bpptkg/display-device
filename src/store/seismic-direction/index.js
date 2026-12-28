import { createDirectionStore } from '../thermal-direction'

export const NAMESPACE = 'seismicDirection'

// Autoclass direction -> class suffix and rose sector. Results before December
// 2026 say kiri/kanan instead of barat/selatan.
const WEST = { suffix: '1 (Barat)', sector: 6 }
const SOUTH = { suffix: '2 (Selatan)', sector: 4 }
const DIRECTIONS = { barat: WEST, kiri: WEST, selatan: SOUTH, kanan: SOUTH }

export default createDirectionStore({
  // shortcut: downloads the whole autoclass JSON (~1 KB per event), add a
  // class-only field to the bulletin API when long periods get slow.
  params: { fields: 'eventdate,eventtype,autoclass' },
  // Built from jenis + arah_model because older results have no kelas_10.
  directionOf: ({ autoclass }) => {
    const { jenis, arah_model: direction } = autoclass || {}
    return ['RF', 'APG'].includes(jenis) && DIRECTIONS[direction]
      ? `${jenis}_${DIRECTIONS[direction].suffix}`
      : null
  },
  sectorOf: (name) => [WEST, SOUTH].find((d) => name.endsWith(d.suffix)).sector,
})
