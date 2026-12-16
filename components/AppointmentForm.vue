<script setup lang="ts">
// Global booking dialog: one screen, form fields on top, calendar + slots below.
import { CalendarDays, Check, X } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { formatShort } from '~/utils/schedule'

const store = useClinicStore()
const PURPOSES = ['Consultation', 'Follow-up check-up', 'Laboratory results review', 'Vaccination', 'Other']
const error = ref('')
const form = reactive({ department: '', doctorId: '', patientId: '', purpose: 'Consultation', date: '', time: '' })

const doctorsInDept = computed(() => store.doctors.filter((d) => d.specialty === form.department))
const doctor = computed(() => store.doctorById(form.doctorId))
const summary = computed(() => (form.date && form.time ? `${formatShort(form.date)} at ${form.time}` : ''))

watch(() => store.booking.open, (isOpen) => {
  if (!isOpen) return
  error.value = ''
  Object.assign(form, { department: '', doctorId: '', patientId: '', purpose: 'Consultation', date: '', time: '' })
  const p = store.booking.preset
  const d = p?.doctorId ? store.doctorById(p.doctorId) : undefined
  if (d) Object.assign(form, { department: d.specialty, doctorId: d.id, date: p?.date ?? '', time: p?.time ?? '' })
}, { immediate: true })

function onDepartment() { form.doctorId = ''; form.date = ''; form.time = '' }
function onDoctor() { form.date = ''; form.time = '' }

function confirm() {
  error.value = ''
  if (!form.department || !form.doctorId) { error.value = 'Select a department and a doctor.'; return }
  if (!form.patientId) { error.value = 'Select the patient for this appointment.'; return }
  if (!form.date || !form.time) { error.value = 'Choose an available date and time.'; return }
  const r = store.addAppointment({
    patientId: form.patientId, doctorId: form.doctorId, specialty: form.department,
    date: form.date, time: form.time, purpose: form.purpose
  })
  if (r.ok) store.closeBooking()
  else error.value = r.message
}
</script>

<template>
  <ModalShell :open="store.booking.open" size="xl" guide="booking" title="Book an appointment" subtitle="Pick the doctor, then choose a day and time marked as available." @close="store.closeBooking()">
    <div class="book-fields">
      <label class="field">
        <span>Department <b class="req" aria-hidden="true">*</b></span>
        <select v-model="form.department" class="input" required @change="onDepartment">
          <option value="" disabled>Select department</option>
          <option v-for="s in store.specialties" :key="s.id" :value="s.name">{{ s.name }}</option>
        </select>
      </label>
      <label class="field">
        <span>Doctor <b class="req" aria-hidden="true">*</b></span>
        <select v-model="form.doctorId" class="input" required :disabled="!form.department" @change="onDoctor">
          <option value="" disabled>{{ form.department ? 'Select doctor' : 'Choose a department first' }}</option>
          <option v-for="d in doctorsInDept" :key="d.id" :value="d.id">{{ d.name }}</option>
        </select>
      </label>
      <label class="field">
        <span>Patient <b class="req" aria-hidden="true">*</b></span>
        <select v-model="form.patientId" class="input" required>
          <option value="" disabled>Select patient</option>
          <option v-for="p in store.patients" :key="p.id" :value="p.id">{{ p.name }} ({{ p.id }})</option>
        </select>
      </label>
      <label class="field">
        <span>Purpose of visit <b class="req" aria-hidden="true">*</b></span>
        <select v-model="form.purpose" class="input" required><option v-for="p in PURPOSES" :key="p" :value="p">{{ p }}</option></select>
      </label>
    </div>

    <AvailabilityCalendar v-if="doctor" :key="form.doctorId" v-model:date="form.date" v-model:time="form.time" :doctor-id="form.doctorId" />
    <p v-else class="book-empty"><CalendarDays :size="22" aria-hidden="true" /> Choose a department and a doctor to open their calendar.</p>

    <p v-if="summary && !error" class="notice notice-ok" role="status"><Check :size="15" aria-hidden="true" /> {{ doctor?.name }} · {{ summary }}. CliniQ verifies the doctor, department, date, and time before saving.</p>
    <p v-if="error" class="notice notice-error" role="alert"><X :size="15" aria-hidden="true" /> {{ error }}</p>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="store.closeBooking()">Cancel</button>
      <button type="button" class="btn btn-primary" :disabled="!form.time" @click="confirm">Confirm appointment</button>
    </template>
  </ModalShell>
</template>
