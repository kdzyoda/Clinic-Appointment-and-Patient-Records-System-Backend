<script setup lang="ts">
// Reusable month calendar. Every date of the month is drawn; each one carries a clear mark:
//   ✓ available · lock = fully booked · slashed calendar = no office / closed · number = visits
import { CalendarOff, Check, ChevronLeft, ChevronRight, Lock } from '@lucide/vue'
import type { CellInfo } from '~/types/clinic'
import { clinicToday, fromISO, toISO } from '~/utils/schedule'

const props = defineProps<{ info: (iso: string) => CellInfo; min?: string; max?: string }>()
const date = defineModel<string>('date', { default: '' })

const today = clinicToday()
const start = fromISO(date.value || today)
const viewYear = ref(start.getFullYear())
const viewMonth = ref(start.getMonth())

// Keep the visible month in sync whenever the selected date changes (also fixes the first render).
watch(date, (v) => {
  if (!v) return
  const d = fromISO(v)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
})

const ym = (y: number, m: number) => y * 12 + m
const canPrev = computed(() => {
  if (!props.min) return true
  const d = fromISO(props.min)
  return ym(viewYear.value, viewMonth.value) > ym(d.getFullYear(), d.getMonth())
})
const canNext = computed(() => {
  if (!props.max) return true
  const d = fromISO(props.max)
  return ym(viewYear.value, viewMonth.value) < ym(d.getFullYear(), d.getMonth())
})
function shiftMonth(n: number) {
  const d = new Date(viewYear.value, viewMonth.value + n, 1)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
}
function effective(iso: string): CellInfo {
  if ((props.min && iso < props.min) || (props.max && iso > props.max)) return { status: 'past', label: 'not open for booking' }
  return props.info(iso)
}
function goToday() {
  const d = fromISO(today)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
  if (effective(today).status !== 'past') date.value = today
}

const monthLabel = computed(() => new Date(viewYear.value, viewMonth.value, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }))
const heroYear = computed(() => fromISO(date.value || today).getFullYear())
const heroDay = computed(() => (date.value ? fromISO(date.value).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'Select a date'))

interface Cell extends CellInfo { iso: string; day: number }
const cells = computed<(Cell | null)[]>(() => {
  const lead = new Date(viewYear.value, viewMonth.value, 1).getDay()
  const total = new Date(viewYear.value, viewMonth.value + 1, 0).getDate()
  const out: (Cell | null)[] = Array.from({ length: lead }, () => null)
  for (let day = 1; day <= total; day++) {
    const iso = toISO(new Date(viewYear.value, viewMonth.value, day))
    out.push({ iso, day, ...effective(iso) })
  }
  return out
})
function label(c: Cell) {
  return `${fromISO(c.iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}: ${c.label}`
}
</script>

<template>
  <div class="cal" role="group" aria-label="Calendar">
    <div class="cal-hero">
      <small>{{ heroYear }}</small>
      <strong>{{ heroDay }}</strong>
    </div>
    <div class="cal-nav">
      <button type="button" class="icon-btn" aria-label="Previous month" :disabled="!canPrev" @click="shiftMonth(-1)"><ChevronLeft :size="18" /></button>
      <div class="cal-month"><strong aria-live="polite">{{ monthLabel }}</strong><button type="button" class="link" @click="goToday">Today</button></div>
      <button type="button" class="icon-btn" aria-label="Next month" :disabled="!canNext" @click="shiftMonth(1)"><ChevronRight :size="18" /></button>
    </div>
    <div class="cal-week" aria-hidden="true"><span v-for="(d, i) in ['S', 'M', 'T', 'W', 'T', 'F', 'S']" :key="i">{{ d }}</span></div>
    <div class="cal-days">
      <template v-for="(c, i) in cells" :key="i">
        <span v-if="!c" class="cal-blank"></span>
        <button
          v-else type="button" class="cal-day"
          :class="[`is-${c.status}`, { 'is-selected': c.iso === date, 'is-today': c.iso === today }]"
          :disabled="c.status === 'past'" :aria-label="label(c)" :title="label(c)" :aria-pressed="c.iso === date"
          @click="date = c.iso"
        >
          <span class="cal-num">{{ c.day }}</span>
          <span class="cal-mark" aria-hidden="true">
            <Check v-if="c.status === 'available'" :size="12" :stroke-width="3" />
            <Lock v-else-if="c.status === 'full'" :size="11" />
            <CalendarOff v-else-if="c.status === 'closed'" :size="11" />
            <template v-else-if="c.status === 'busy'">{{ c.count }}</template>
          </span>
        </button>
      </template>
    </div>
    <div v-if="$slots.legend" class="cal-legend"><slot name="legend" /></div>
  </div>
</template>
