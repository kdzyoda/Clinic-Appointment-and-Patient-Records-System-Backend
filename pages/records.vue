<script setup lang="ts">
import { ClipboardList, FileText, Lock, Pill } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import type { AppointmentStatus, Patient } from '~/types/clinic'
import { formatShort, initialsOf } from '~/utils/schedule'

const store = useClinicStore()
const STATUSES: AppointmentStatus[] = ['Confirmed', 'Pending', 'Completed', 'Cancelled']
const active = ref<Patient | null>(null)
const tab = ref<'notes' | 'history' | 'rx'>('notes')
const noteText = ref('')
const apptStatus = ref<AppointmentStatus>('Confirmed')
const rx = reactive({ medication: '', dosage: '', instructions: '' })
const error = ref('')

const record = computed(() => (active.value ? store.ensureRecord(active.value.id) : null))
const todayAppt = computed(() =>
  store.appointments.find((a) => a.patientId === active.value?.id && a.doctorId === store.selectedDoctorId && a.date === store.today)
)
const consultsToday = computed(() => store.appointmentsOn(store.today).filter((a) => a.status !== 'Cancelled').length)
const activeRx = computed(() => Object.values(store.records).reduce((n, r) => n + r.prescriptions.filter((p) => p.active).length, 0))

function open(p: Patient) {
  active.value = p
  tab.value = 'notes'
  noteText.value = ''
  Object.assign(rx, { medication: '', dosage: '', instructions: '' })
  error.value = ''
  apptStatus.value = todayAppt.value?.status ?? 'Confirmed'
  store.logPatientView(p.id)
}
function close() { active.value = null }
function saveNote() {
  if (!active.value) return
  const r = store.saveNote(active.value.id, noteText.value)
  if (!r.ok) { error.value = r.message; return }
  error.value = ''
  noteText.value = ''
}
function addRx() {
  if (!active.value) return
  const r = store.addPrescription(active.value.id, rx.medication, rx.dosage, rx.instructions)
  if (!r.ok) { error.value = r.message; return }
  error.value = ''
  Object.assign(rx, { medication: '', dosage: '', instructions: '' })
}
function updateStatus() {
  if (todayAppt.value) store.setAppointmentStatus(todayAppt.value.id, apptStatus.value)
}
</script>

<template>
  <div>
    <PageHeader eyebrow="RESTRICTED CLINICAL WORKSPACE" title="Medical records & prescriptions" :subtitle="`Patient records permitted for ${store.displayName}. Open a record to add clinical notes or review prescriptions.`" />

    <div class="stat-row">
      <article class="mini-stat tone-sage"><span class="mini-icon"><ClipboardList :size="18" aria-hidden="true" /></span><strong>{{ store.patients.length }}</strong><small class="muted">Permitted patient records</small></article>
      <article class="mini-stat tone-sky"><span class="mini-icon"><FileText :size="18" aria-hidden="true" /></span><strong>{{ consultsToday }}</strong><small class="muted">Consultations today</small></article>
      <article class="mini-stat tone-lav"><span class="mini-icon"><Pill :size="18" aria-hidden="true" /></span><strong>{{ activeRx }}</strong><small class="muted">Active prescriptions</small></article>
    </div>

    <section class="card">
      <header class="card-head">
        <div><h2>Clinical patient list</h2><p class="muted">Access is logged for patient privacy and accountability.</p></div>
        <span class="tag"><Lock :size="13" aria-hidden="true" /> Doctor access only</span>
      </header>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Patient</th><th>Patient ID</th><th>Demographics</th><th>Last consultation</th><th>Record status</th><th>Action</th></tr></thead>
          <tbody>
            <tr v-for="p in store.patients" :key="p.id">
              <td><span class="person"><PatientAvatar :name="p.name" :photo="p.photo" />{{ p.name }}</span></td>
              <td>{{ p.id }}</td><td>{{ p.age }} years · {{ p.gender }}</td>
              <td>{{ p.lastVisit ? formatShort(p.lastVisit) : 'No visits yet' }}</td>
              <td><StatusBadge :status="p.recordStatus" /></td>
              <td><button type="button" class="btn btn-secondary btn-sm" @click="open(p)">Open record</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <ModalShell :open="!!active" size="lg" guide="consultation" title="Consultation record" :subtitle="active ? `${active.name} · ${active.id}` : ''" @close="close">
      <template v-if="active && record">
        <div class="patient-strip">
          <PatientAvatar :name="active.name" :photo="active.photo" size="lg" />
          <div><strong>{{ active.name }}</strong><small class="muted">{{ active.age }} years · {{ active.gender }} · {{ active.phone }}</small></div>
          <span class="tag"><Lock :size="13" aria-hidden="true" /> Restricted clinical record</span>
        </div>

        <div class="tabs" role="tablist" aria-label="Record sections">
          <button type="button" role="tab" :aria-selected="tab === 'notes'" :class="{ on: tab === 'notes' }" @click="tab = 'notes'">Clinical notes</button>
          <button type="button" role="tab" :aria-selected="tab === 'history'" :class="{ on: tab === 'history' }" @click="tab = 'history'">Medical history</button>
          <button type="button" role="tab" :aria-selected="tab === 'rx'" :class="{ on: tab === 'rx' }" @click="tab = 'rx'">Prescriptions</button>
        </div>

        <div v-if="tab === 'notes'" role="tabpanel">
          <label class="field">
            <span>Consultation notes</span>
            <textarea v-model="noteText" class="input" rows="5" placeholder="Record observations, diagnosis, care plan, and follow-up instructions…"></textarea>
          </label>
          <ul v-if="record.notes.length" class="history-list">
            <li v-for="n in record.notes" :key="n.id"><strong>{{ n.doctorName }}</strong> <small class="muted">{{ n.at }}</small><p>{{ n.text }}</p></li>
          </ul>
        </div>

        <ul v-else-if="tab === 'history'" class="history-list" role="tabpanel">
          <li v-for="h in record.history" :key="h.label"><strong>{{ h.label }}</strong><small class="muted">{{ h.detail }}</small></li>
          <li v-if="!record.history.length" class="empty">No medical history has been recorded yet.</li>
        </ul>

        <div v-else role="tabpanel">
          <ul class="history-list">
            <li v-for="p in record.prescriptions" :key="p.id"><strong>{{ p.medication }} · {{ p.dosage }}</strong><small class="muted">{{ p.instructions }} — {{ p.doctorName }}, {{ p.at }}</small></li>
            <li v-if="!record.prescriptions.length" class="empty">No prescriptions yet.</li>
          </ul>
          <div class="form-grid rx-form">
            <label class="field"><span>Medication</span><input v-model="rx.medication" class="input" /></label>
            <label class="field"><span>Dosage</span><input v-model="rx.dosage" class="input" placeholder="e.g. 500 mg" /></label>
            <label class="field span-2"><span>Instructions</span><input v-model="rx.instructions" class="input" placeholder="e.g. Twice daily after meals" /></label>
            <div class="span-2"><button type="button" class="btn btn-secondary btn-sm" @click="addRx">Add prescription</button></div>
          </div>
        </div>

        <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

        <div class="status-box">
          <div><strong>Appointment status</strong><small class="muted">{{ todayAppt ? 'Update the outcome after the consultation.' : 'No appointment with this patient today.' }}</small></div>
          <select v-model="apptStatus" class="input input-sm" :disabled="!todayAppt" aria-label="Appointment status"><option v-for="s in STATUSES" :key="s">{{ s }}</option></select>
          <button type="button" class="btn btn-secondary btn-sm" :disabled="!todayAppt" @click="updateStatus">Update status</button>
        </div>
      </template>
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="close">Close record</button>
        <button v-if="tab === 'notes'" type="button" class="btn btn-primary" @click="saveNote">Save clinical notes</button>
      </template>
    </ModalShell>
  </div>
</template>
