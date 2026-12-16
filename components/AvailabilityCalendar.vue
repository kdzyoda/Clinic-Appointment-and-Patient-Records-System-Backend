<script setup lang="ts">
// Doctor availability: full month calendar + time slots, each with a clear mark.
//   Available = ✓ (mint)   Booked = lock (gray)   No office = slashed calendar (hatched gray)
import { CalendarOff, Check, Lock } from '@lucide/vue'
import type { CellInfo, SlotState } from '~/types/clinic'
import { useClinicStore } from '~/stores/clinic'
import { SLOT_TIMES, addDays, formatShort } from '~/utils/schedule'

const props = withDefaults(defineProps<{ doctorId: string; mode?: 'book' | 'view' }>(), { mode: 'book' })
const emit = defineEmits<{ pick: [payload: { date: string; time: string }] }>()
const date = defineModel<string>('date', { default: '' })
const time = defineModel<string>('time', { default: '' })

const store = useClinicStore()
const today = store.today
const MAX_DAYS = 90
const lastBookable = addDays(today, MAX_DAYS)
const doctor = computed(() => store.doctorById(props.doctorId))

function info(iso: string): CellInfo {
  const s = store.dateStatus(props.doctorId, iso)
  if (s === 'available') return { status: 'available', label: 'slots available' }
  if (s === 'full') return { status: 'full', label: 'fully booked' }
  if (s === 'no-office') return { status: 'closed', label: 'no office' }
  return { status: 'past', label: 'not open for booking' }
}
function firstAvailable(): string {
  for (let i = 0; i <= MAX_DAYS; i++) {
    const iso = addDays(today, i)
    if (store.dateStatus(props.doctorId, iso) === 'available') return iso
  }
  return ''
}
function ensureDate(force: boolean) {
  if (force || !date.value || store.dateStatus(props.doctorId, date.value) === 'past') {
    date.value = firstAvailable() || today
    time.value = ''
  }
}
ensureDate(false)
watch(() => props.doctorId, () => ensureDate(true))

function selectDate(iso: string) {
  date.value = iso
  time.value = ''
}

const shownDate = computed(() => date.value || today)
const slots = computed(() => SLOT_TIMES.map((t) => ({ time: t, state: store.slotState(props.doctorId, shownDate.value, t) })))
const counts = computed(() => ({
  open: slots.value.filter((s) => s.state === 'available').length,
  booked: slots.value.filter((s) => s.state === 'booked').length
}))
const status = computed(() => store.dateStatus(props.doctorId, shownDate.value))
const notice = computed(() => {
  if (status.value === 'no-office') return `${doctor.value?.name ?? 'The doctor'} has no office on this date. Pick a date marked with a ✓.`
  if (status.value === 'full') return 'Every slot is booked on this date. Pick a date marked with a ✓.'
  return ''
})

const slotIcon: Record<SlotState, any> = { available: Check, booked: Lock, 'no-office': CalendarOff }
const slotText: Record<SlotState, string> = { available: 'Available', booked: 'Booked', 'no-office': 'No office' }

function pickSlot(t: string) {
  if (props.mode === 'book') time.value = t
  emit('pick', { date: shownDate.value, time: t })
}
</script>

<template>
  <div class="avail">
    <div class="avail-grid">
      <MonthCalendar :date="date" :info="info" :min="today" :max="lastBookable" @update:date="selectDate">
        <template #legend>
          <ul class="legend" aria-label="Calendar legend">
            <li><span class="swatch sw-available"><Check :size="11" :stroke-width="3" /></span> Slots available</li>
            <li><span class="swatch sw-booked"><Lock :size="10" /></span> Fully booked</li>
            <li><span class="swatch sw-closed"><CalendarOff :size="10" /></span> No office</li>
          </ul>
        </template>
      </MonthCalendar>

      <div class="slots-panel">
        <h3 aria-live="polite">Slots for {{ formatShort(shownDate) }}</h3>
        <p class="muted">
          {{ doctor?.name }} · {{ doctor?.specialty }}<template v-if="status === 'available' || status === 'full'"> · {{ counts.open }} open, {{ counts.booked }} booked</template>
        </p>
        <p v-if="notice" class="notice notice-warn" role="status">{{ notice }}</p>
        <p v-else class="muted">{{ mode === 'book' ? 'Select a time to continue.' : 'Select an available slot to start a booking.' }}</p>
        <div class="slot-grid">
          <button
            v-for="s in slots" :key="s.time" type="button" class="slot"
            :class="[`slot-${s.state}`, { 'is-selected': s.time === time && mode === 'book' }]"
            :disabled="s.state !== 'available'" :aria-pressed="s.time === time && mode === 'book'"
            :aria-label="`${s.time}, ${slotText[s.state]}`" @click="pickSlot(s.time)"
          >
            <span class="slot-badge"><component :is="slotIcon[s.state]" :size="13" :stroke-width="3" aria-hidden="true" /></span>
            <strong>{{ s.time }}</strong>
            <small>{{ slotText[s.state] }}</small>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
