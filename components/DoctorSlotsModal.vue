<script setup lang="ts">
import { useClinicStore } from '~/stores/clinic'

const props = defineProps<{ open: boolean; doctorId: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useClinicStore()
const doctor = computed(() => store.doctorById(props.doctorId))
const date = ref('')
const time = ref('')
const canBook = computed(() => store.role === 'Admin' || store.role === 'Receptionist')

watch(() => props.open, (v) => { if (v) { date.value = ''; time.value = '' } })

function onPick(p: { date: string; time: string }) {
  if (!canBook.value) return
  emit('close')
  store.openBooking({ doctorId: props.doctorId, date: p.date, time: p.time })
}
</script>

<template>
  <ModalShell :open="open" size="lg" guide="slots" :title="`${doctor?.name ?? 'Doctor'} — available slots`" :subtitle="`${doctor?.specialty ?? ''}. Select a date and an available appointment time.`" @close="emit('close')">
    <AvailabilityCalendar v-if="open && doctor" :key="doctorId" v-model:date="date" v-model:time="time" :doctor-id="doctorId" mode="view" @pick="onPick" />
  </ModalShell>
</template>
