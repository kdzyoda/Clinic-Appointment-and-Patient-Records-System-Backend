<script setup lang="ts">
import { Activity, CalendarClock, CalendarDays, ChevronRight, ClipboardList, Plus, ScrollText, Search, Stethoscope, Users } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { BASELINE } from '~/data/clinic'
import { addDays, formatDay, formatHeader, initialsOf, toMinutes } from '~/utils/schedule'

const store = useClinicStore()
const isDoctor = computed(() => store.role === 'Doctor')

const greeting = computed(() => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
})
const todays = computed(() => store.appointmentsOn(store.today))

const stats = computed(() => [
  { cls: 'tone-coral', icon: CalendarDays, value: isDoctor.value ? todays.value.length : BASELINE.appointments + todays.value.length, label: 'Appointments today', note: isDoctor.value ? 'Assigned to selected doctor' : '+12% from last week' },
  { cls: 'tone-mint', icon: Users, value: BASELINE.patients + store.patients.length, label: 'Registered patients', note: '+9 this month' },
  { cls: 'tone-gold', icon: Stethoscope, value: BASELINE.doctorsOnDuty, label: 'Doctors on duty', note: 'All shifts covered' },
  { cls: 'tone-sky', icon: ScrollText, value: BASELINE.audits + store.audits.length, label: 'Audit activities', note: '+17% this week' }
])

/** In-week visits: the next few open bookings over the coming 7 days. */
const week = computed(() =>
  store.visibleAppointments
    .filter((a) => a.date >= store.today && a.date <= addDays(store.today, 7) && (a.status === 'Confirmed' || a.status === 'Pending'))
    .sort((a, b) => (a.date === b.date ? toMinutes(a.time) - toMinutes(b.time) : a.date < b.date ? -1 : 1))
    .slice(0, 4)
)
const ON_TIME = 92
const CIRC = 2 * Math.PI * 52
</script>

<template>
  <div>
    <PageHeader :eyebrow="formatHeader(store.today).toUpperCase()" :title="`${greeting}, ${store.displayName}.`" :subtitle="isDoctor ? `Showing only ${store.displayName}’s appointments and clinical workload.` : 'Here’s what’s happening at CliniQ today.'">
      <template v-if="!isDoctor" #actions>
        <button type="button" class="btn btn-primary" @click="store.openBooking()"><Plus :size="16" aria-hidden="true" /> New appointment</button>
      </template>
    </PageHeader>

    <div class="stat-grid">
      <article v-for="s in stats" :key="s.label" class="stat" :class="s.cls">
        <span class="stat-icon"><component :is="s.icon" :size="20" aria-hidden="true" /></span>
        <strong class="stat-value">{{ s.value }}</strong>
        <span class="stat-label">{{ s.label }}</span>
        <small>{{ s.note }}</small>
      </article>
    </div>

    <div class="dash-grid">
      <section class="card">
        <header class="card-head">
          <div><h2>Today’s schedule</h2><p class="muted">Every visit for today, with its current status.</p></div>
          <NuxtLink to="/appointments" class="link">View all <ChevronRight :size="14" aria-hidden="true" /></NuxtLink>
        </header>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Specialty</th><th>Status</th></tr></thead>
            <tbody>
              <tr v-for="a in todays" :key="a.id">
                <td>{{ a.time }}</td>
                <td><span class="person"><PatientAvatar :name="a.patientName" :photo="store.patientById(a.patientId)?.photo" />{{ a.patientName }}</span></td>
                <td>{{ store.doctorById(a.doctorId)?.name }}</td>
                <td>{{ a.specialty }}</td>
                <td><StatusBadge :status="a.status" /></td>
              </tr>
              <tr v-if="!todays.length"><td colspan="5" class="empty">No appointments today. Book one to get started.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <aside class="card pulse">
        <div class="ring-wrap">
          <svg class="ring" viewBox="0 0 120 120" role="img" :aria-label="`${ON_TIME}% of appointments on time`">
            <circle class="ring-bg" cx="60" cy="60" r="52" />
            <circle class="ring-fg" cx="60" cy="60" r="52" transform="rotate(-90 60 60)" :style="{ strokeDasharray: `${CIRC * ON_TIME / 100} ${CIRC}` }" />
            <text x="60" y="68" text-anchor="middle">{{ ON_TIME }}%</text>
          </svg>
        </div>
        <p class="eyebrow"><Activity :size="13" aria-hidden="true" /> Clinic pulse</p>
        <h2>Healthy flow today</h2>
        <p class="muted">{{ ON_TIME }}% of appointments are running on time.</p>
      </aside>
    </div>

    <section>
      <header class="section-head">
        <h2>In-week visits</h2>
        <NuxtLink to="/appointments" class="link">Open scheduler <ChevronRight :size="14" aria-hidden="true" /></NuxtLink>
      </header>
      <div class="visit-grid">
        <NuxtLink v-for="a in week" :key="a.id" to="/appointments" class="visit-card" :class="`tone-${store.doctorById(a.doctorId)?.tone ?? 'mint'}`">
          <span class="visit-ico"><CalendarClock :size="18" aria-hidden="true" /></span>
          <small class="visit-date">{{ formatDay(a.date) }} · {{ a.time }}</small>
          <strong>{{ a.purpose }}</strong>
          <span class="muted">{{ a.patientName }}</span>
          <span class="visit-doc"><span class="avatar sm">{{ store.doctorById(a.doctorId)?.initials }}</span>{{ store.doctorById(a.doctorId)?.name }}</span>
        </NuxtLink>
        <p v-if="!week.length" class="card empty">No upcoming visits in the next 7 days.</p>
      </div>
    </section>

    <section class="quick-row">
      <template v-if="!isDoctor">
        <button type="button" class="quick-btn" @click="store.openBooking()"><CalendarDays :size="17" aria-hidden="true" /> Book appointment</button>
        <NuxtLink to="/patients" class="quick-btn"><Search :size="17" aria-hidden="true" /> Find patient</NuxtLink>
        <NuxtLink to="/schedules" class="quick-btn"><CalendarClock :size="17" aria-hidden="true" /> Doctor availability</NuxtLink>
      </template>
      <template v-else>
        <NuxtLink to="/appointments" class="quick-btn"><CalendarDays :size="17" aria-hidden="true" /> My appointments</NuxtLink>
        <NuxtLink to="/records" class="quick-btn"><ClipboardList :size="17" aria-hidden="true" /> Medical records</NuxtLink>
        <NuxtLink to="/patients" class="quick-btn"><Search :size="17" aria-hidden="true" /> Find patient</NuxtLink>
      </template>
    </section>
  </div>
</template>
