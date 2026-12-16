<script setup lang="ts">
import { Clock, Users } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { SLOT_TIMES } from '~/utils/schedule'

const store = useClinicStore()
const slotsFor = ref('')

const rows = computed(() => store.doctors.map((d) => {
  const states = SLOT_TIMES.map((t) => store.slotState(d.id, store.today, t))
  const capacity = states.filter((s) => s !== 'no-office').length
  const booked = states.filter((s) => s === 'booked').length
  return { d, capacity, booked, pct: capacity ? Math.round((booked / capacity) * 100) : 0 }
}))
</script>

<template>
  <div>
    <PageHeader eyebrow="ADMINISTRATION" title="Doctor schedules" subtitle="Review clinic coverage, shift hours, availability, and assigned patient load." />
    <div class="row-list">
      <article v-for="r in rows" :key="r.d.id" class="row-card" :class="`tone-${r.d.tone}`">
        <span class="avatar">{{ r.d.initials }}</span>
        <div class="row-name"><strong>{{ r.d.name }}</strong><small class="muted">{{ r.d.specialty }}</small></div>
        <div class="row-meta"><Clock :size="14" aria-hidden="true" /><span><small class="muted">Clinic shift</small>{{ r.d.shiftStart }} – {{ r.d.shiftEnd }}</span></div>
        <div class="row-meta">
          <Users :size="14" aria-hidden="true" />
          <span><small class="muted">Patient load today</small>{{ r.capacity ? `${r.booked} of ${r.capacity} slots` : 'No office today' }}</span>
        </div>
        <div class="progress" role="progressbar" :aria-valuenow="r.pct" aria-valuemin="0" aria-valuemax="100" :aria-label="`${r.d.name} load`"><span :style="{ width: r.pct + '%' }"></span></div>
        <button type="button" class="btn btn-secondary btn-sm" @click="slotsFor = r.d.id">View slots</button>
      </article>
    </div>
    <DoctorSlotsModal :open="!!slotsFor" :doctor-id="slotsFor" @close="slotsFor = ''" />
  </div>
</template>
