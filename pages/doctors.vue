<script setup lang="ts">
import { Clock, Users } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'

const store = useClinicStore()
const slotsFor = ref('')
const todayCount = (id: string) => store.appointments.filter((a) => a.doctorId === id && a.date === store.today && a.status !== 'Cancelled').length
const working = (id: string) => store.hasOffice(id, store.today)
</script>

<template>
  <div>
    <PageHeader eyebrow="CLINICAL TEAM" title="Doctors & staff" subtitle="View today’s coverage, specialties, and patient load." />
    <div class="card-grid four">
      <article v-for="d in store.doctors" :key="d.id" class="doc-card" :class="`tone-${d.tone}`">
        <span class="avatar lg">{{ d.initials }}<i class="presence" :class="working(d.id) ? 'on' : 'off'" aria-hidden="true"></i></span>
        <h2>{{ d.name }}</h2>
        <p class="muted">{{ d.specialty }}</p>
        <StatusBadge :status="working(d.id) ? 'Available' : 'No office'" />
        <ul class="doc-meta">
          <li><Clock :size="14" aria-hidden="true" /> {{ d.shiftStart }} – {{ d.shiftEnd }}</li>
          <li><Users :size="14" aria-hidden="true" /> {{ todayCount(d.id) }} patients today</li>
        </ul>
        <button type="button" class="btn btn-secondary btn-block" @click="slotsFor = d.id">View availability</button>
      </article>
    </div>
    <DoctorSlotsModal :open="!!slotsFor" :doctor-id="slotsFor" @close="slotsFor = ''" />
  </div>
</template>
