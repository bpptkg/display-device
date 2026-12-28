<template>
  <ThermalDirectionView :namespace="namespace" title="Seismic Direction">
    <template #note="{ undetectedCount }">
      &mdash; Class is the autoclass prediction from the seismic waveform, not
      the operator's: APG_1 and RF_1 = W [Barat]; APG_2 and RF_2 = S [Selatan].
      <br />
      &mdash; Bar colors (RF, AP) are the event type in the seismic bulletin, so
      an APG class with an RF color means the two disagree. <br />
      &mdash; {{ undetectedCount }} RF &amp; AP events in this period have no
      RF/APG class from autoclass (not processed, or classified as another type)
      and are not shown. Autoclass results start on 21 Oct 2026.
    </template>
  </ThermalDirectionView>
</template>

<script>
import ThermalDirectionView from './ThermalDirectionView'
import { NAMESPACE } from '@/store/seismic-direction'

export default {
  name: 'SeismicDirectionView',
  components: { ThermalDirectionView },
  data() {
    return { namespace: NAMESPACE }
  },
}
</script>
