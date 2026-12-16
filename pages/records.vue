<script setup lang="ts">
import { Check, FileText, FlaskConical, Lock, Pencil, Plus, RefreshCw, Stethoscope, Trash2 } from '@lucide/vue'
import { ApiError, useClinicApi } from '~/services/clinic-api'
import { useClinicStore } from '~/stores/clinic'
import { useLiveClinicStore } from '~/stores/liveClinic'
import type { BackendMedicalRecord, BackendPrescription } from '~/types/clinic'

const route = useRoute()
const clinic = useClinicStore()
const live = useLiveClinicStore()
const selectedAppointmentId = ref<number>(0)
const record = ref<BackendMedicalRecord | null>(null)
const prescriptions = ref<BackendPrescription[]>([])
const loadingRecord = ref(false)
const saving = ref(false)
const error = ref('')
const signedDocId = ref('')
const editingRxId = ref<number | null>(null)
const noMedicationNeeded = ref(false)
const selectedLabTest = ref('CBC (Complete Blood Count)')

const LAB_TESTS = [
  'CBC (Complete Blood Count)',
  'Urinalysis',
  'Drug Test',
  'Fasting Blood Sugar (FBS)',
  'Lipid Profile',
  'Chest X-Ray'
]

const recordForm = reactive({
  diagnosis: '',
  treatment: '',
  notes: '',
  knownAllergies: '',
  prescriptionNotes: ''
})

const rxForm = reactive({
  medicationName: '',
  dosage: '',
  frequency: '',
  duration: '',
  instructions: '',
  quantity: ''
})

const isFinalized = computed(() => Boolean(record.value?.finalized_at))
const currentAppointment = computed(() =>
  live.appointments.find((a) => a.appointment_id === selectedAppointmentId.value) ?? null
)
const isAppointmentCompleted = computed(() => currentAppointment.value?.status_code === 'completed')
const canPreviewPrescriptionPdf = computed(
  () => isFinalized.value && isAppointmentCompleted.value && prescriptions.value.length > 0
)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function applyVisitPreset(type: 'consultation' | 'lab' | 'checkup') {
  if (isFinalized.value) return
  if (type === 'lab') {
    noMedicationNeeded.value = true
    recordForm.diagnosis = `N/A — Diagnostic / Lab Test (${selectedLabTest.value})`
    recordForm.treatment = 'N/A (Diagnostic evaluation only)'
    recordForm.notes = `Requested laboratory/diagnostic test: ${selectedLabTest.value}.`
    recordForm.knownAllergies = recordForm.knownAllergies.trim() || 'N/A'
    recordForm.prescriptionNotes = 'No medication prescribed (diagnostic test only).'
  } else if (type === 'checkup') {
    noMedicationNeeded.value = true
    recordForm.diagnosis = 'N/A — Healthy / Routine Check-up'
    recordForm.treatment = 'N/A (Routine wellness check-up)'
    recordForm.notes = 'Routine check-up completed; vitals and findings within normal limits.'
    recordForm.knownAllergies = recordForm.knownAllergies.trim() || 'N/A'
    recordForm.prescriptionNotes = 'N/A (No medication required).'
  } else {
    noMedicationNeeded.value = false
    if (recordForm.diagnosis.startsWith('N/A')) recordForm.diagnosis = ''
    if (recordForm.treatment.startsWith('N/A')) recordForm.treatment = ''
    if (recordForm.prescriptionNotes.startsWith('N/A') || recordForm.prescriptionNotes.startsWith('No medication')) {
      recordForm.prescriptionNotes = ''
    }
  }
}

function syncForm(r: BackendMedicalRecord | null) {
  recordForm.diagnosis = r?.diagnosis ?? ''
  recordForm.treatment = r?.treatment ?? ''
  recordForm.notes = r?.notes ?? ''
  recordForm.knownAllergies = r?.known_allergies ?? ''
  recordForm.prescriptionNotes = r?.prescription_notes ?? ''
}

async function loadAppointments() {
  error.value = ''
  const res = await live.fetchAppointments()
  if (!res.ok) {
    error.value = res.message
    return
  }
  const qId = Number(route.query.appointmentId)
  if (Number.isSafeInteger(qId) && live.appointments.some((a) => a.appointment_id === qId)) {
    selectedAppointmentId.value = qId
  } else if (!selectedAppointmentId.value && live.appointments.length > 0) {
    selectedAppointmentId.value = live.appointments[0].appointment_id
  }
}

async function loadRecord() {
  if (!selectedAppointmentId.value) return
  loadingRecord.value = true
  error.value = ''
  record.value = null
  prescriptions.value = []
  noMedicationNeeded.value = false
  try {
    const api = useClinicApi()
    const r = await api.clinical.getMedicalRecord(selectedAppointmentId.value)
    record.value = r
    syncForm(r)
    const rxRes = await api.clinical.listPrescriptions(r.medical_record_id)
    prescriptions.value = rxRes.data
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      syncForm(null)
    } else {
      error.value = err instanceof ApiError ? err.message : 'Unable to load medical record.'
    }
  } finally {
    loadingRecord.value = false
  }
}

function buildRecordPayload() {
  return {
    diagnosis: recordForm.diagnosis.trim() || 'N/A',
    treatment: recordForm.treatment.trim() || 'N/A',
    notes: recordForm.notes.trim() || null,
    knownAllergies: recordForm.knownAllergies.trim() || 'N/A',
    prescriptionNotes: recordForm.prescriptionNotes.trim() || 'N/A'
  }
}

async function createDraft() {
  if (!selectedAppointmentId.value || saving.value) return
  saving.value = true
  error.value = ''
  try {
    await useClinicApi().clinical.createMedicalRecord(selectedAppointmentId.value, buildRecordPayload())
    clinic.notify('success', 'Draft medical record created.')
    await loadRecord()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to create medical record.'
  } finally {
    saving.value = false
  }
}

async function saveDraft() {
  if (!record.value || saving.value || isFinalized.value) return
  saving.value = true
  error.value = ''
  try {
    await useClinicApi().clinical.updateMedicalRecord(record.value.medical_record_id, buildRecordPayload())
    clinic.notify('success', 'Medical record draft updated.')
    await loadRecord()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to update medical record.'
  } finally {
    saving.value = false
  }
}

async function finalizeRecord() {
  if (!record.value || saving.value || isFinalized.value) return
  saving.value = true
  error.value = ''
  try {
    await useClinicApi().clinical.finalizeMedicalRecord(record.value.medical_record_id)
    clinic.notify('success', 'Medical record finalized and locked. You may now Complete the appointment.')
    await loadRecord()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to finalize medical record.'
  } finally {
    saving.value = false
  }
}

async function completeCurrentAppointment() {
  if (!selectedAppointmentId.value || saving.value || isAppointmentCompleted.value) return
  saving.value = true
  error.value = ''
  try {
    await useClinicApi().clinic.completeAppointment(selectedAppointmentId.value)
    await live.fetchAppointments()
    clinic.notify('success', 'Appointment marked as Completed. You can now preview the Prescription PDF.')
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to complete appointment.'
  } finally {
    saving.value = false
  }
}

function startEditRx(rx: BackendPrescription) {
  editingRxId.value = rx.prescription_id
  rxForm.medicationName = rx.medication_name
  rxForm.dosage = rx.dosage
  rxForm.frequency = rx.frequency
  rxForm.duration = rx.duration
  rxForm.instructions = rx.instructions ?? ''
  rxForm.quantity = rx.quantity ?? ''
}

function cancelEditRx() {
  editingRxId.value = null
  rxForm.medicationName = ''
  rxForm.dosage = ''
  rxForm.frequency = ''
  rxForm.duration = ''
  rxForm.instructions = ''
  rxForm.quantity = ''
}

async function savePrescription() {
  if (!record.value || saving.value || isFinalized.value) return
  saving.value = true
  error.value = ''
  try {
    const payload = {
      medicationName: rxForm.medicationName.trim(),
      dosage: rxForm.dosage.trim(),
      frequency: rxForm.frequency.trim(),
      duration: rxForm.duration.trim(),
      instructions: rxForm.instructions.trim() || null,
      quantity: rxForm.quantity.trim() || null
    }
    if (editingRxId.value) {
      await useClinicApi().clinical.updatePrescription(editingRxId.value, payload)
      clinic.notify('success', 'Prescription item updated.')
    } else {
      await useClinicApi().clinical.createPrescription(record.value.medical_record_id, payload)
      clinic.notify('success', 'Prescription item added.')
    }
    cancelEditRx()
    await loadRecord()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to save prescription.'
  } finally {
    saving.value = false
  }
}

async function removePrescription(prescriptionId: number) {
  if (!record.value || saving.value || isFinalized.value) return
  saving.value = true
  error.value = ''
  try {
    await useClinicApi().clinical.deletePrescription(prescriptionId)
    clinic.notify('success', 'Prescription item removed.')
    await loadRecord()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to remove prescription.'
  } finally {
    saving.value = false
  }
}

function openPdfBlob(blob: Blob) {
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

async function previewPrescriptionPdf() {
  if (!record.value) return
  if (!canPreviewPrescriptionPdf.value) {
    error.value = 'Prescription PDF preview requires a Completed appointment, a finalized medical record, and at least 1 prescription item.'
    return
  }
  error.value = ''
  try {
    const blob = await useClinicApi().documents.prescriptionPreview(record.value.medical_record_id)
    openPdfBlob(blob)
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to generate prescription preview.'
  }
}

async function downloadSignedPdf() {
  const id = signedDocId.value.trim().toLowerCase()
  if (!UUID_RE.test(id)) {
    error.value = 'Enter a valid signed document UUID (e.g. from documents.prescription_documents.document_id).'
    return
  }
  error.value = ''
  try {
    const blob = await useClinicApi().documents.signedPrescription(id)
    openPdfBlob(blob)
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to retrieve signed prescription PDF.'
  }
}

watch(selectedAppointmentId, loadRecord)
onMounted(loadAppointments)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="CLINICAL RECORDS"
      title="Medical Records & Prescriptions"
      subtitle="Assigned-doctor consultation documentation, diagnostic test notes, finalization, and prescription PDFs."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="live.loading || loadingRecord" @click="loadAppointments">
          <RefreshCw :size="16" aria-hidden="true" /> Refresh
        </button>
      </template>
    </PageHeader>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section class="card" style="margin-bottom: 1rem;">
      <div style="display: flex; gap: 1rem; flex-wrap: wrap; align-items: flex-end; justify-content: space-between;">
        <label class="field" style="flex: 1 1 320px; max-width: 480px;">
          <span>Assigned Appointment</span>
          <select v-model.number="selectedAppointmentId" class="input">
            <option v-for="a in live.appointments" :key="a.appointment_id" :value="a.appointment_id">
              #{{ a.appointment_id }} · {{ a.patient_last_name }}, {{ a.patient_first_name }} ({{ a.status_name }})
            </option>
          </select>
        </label>

        <div v-if="selectedAppointmentId && !isFinalized" style="display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center;">
          <select v-model="selectedLabTest" class="input" style="max-width: 220px;" aria-label="Select lab or diagnostic test">
            <option v-for="t in LAB_TESTS" :key="t" :value="t">{{ t }}</option>
          </select>
          <button type="button" class="btn btn-ghost" @click="applyVisitPreset('lab')">
            <FlaskConical :size="15" aria-hidden="true" /> Lab / Test Only (N/A)
          </button>
          <button type="button" class="btn btn-ghost" @click="applyVisitPreset('checkup')">
            <Stethoscope :size="15" aria-hidden="true" /> Routine Check-up (N/A)
          </button>
          <button type="button" class="btn btn-ghost" @click="applyVisitPreset('consultation')">
            Consultation
          </button>
        </div>
      </div>
    </section>

    <section v-if="selectedAppointmentId && !loadingRecord && !record" class="card">
      <header class="card-head">
        <div>
          <h2>New Consultation / Lab Record</h2>
          <p class="muted">Create a draft medical record for appointment #{{ selectedAppointmentId }}. Blank fields default to N/A.</p>
        </div>
      </header>
      <form class="stack" style="gap: 1rem;" @submit.prevent="createDraft">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          <label class="field">
            <span>Diagnosis</span>
            <textarea v-model="recordForm.diagnosis" class="input" rows="3" placeholder="Enter diagnosis or N/A for lab test only" />
          </label>
          <label class="field">
            <span>Treatment</span>
            <textarea v-model="recordForm.treatment" class="input" rows="3" placeholder="Enter treatment plan or N/A" />
          </label>
        </div>
        <label class="field">
          <span>Clinical / Lab Notes</span>
          <textarea v-model="recordForm.notes" class="input" rows="2" placeholder="e.g. CBC Test only, Drug Test, Vitals normal" />
        </label>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          <label class="field">
            <span>Known Allergies</span>
            <input v-model="recordForm.knownAllergies" class="input" placeholder="e.g. Penicillin, or N/A" />
          </label>
          <label class="field">
            <span>Prescription Notes</span>
            <input v-model="recordForm.prescriptionNotes" class="input" placeholder="e.g. Take after meals, or No medication prescribed" />
          </label>
        </div>
        <div>
          <button type="submit" class="btn btn-primary" :disabled="saving">
            <Plus :size="16" aria-hidden="true" /> {{ saving ? 'Creating...' : 'Create draft medical record' }}
          </button>
        </div>
      </form>
    </section>

    <div v-if="record" class="stack" style="gap: 1rem;">
      <section class="card">
        <header class="card-head">
          <div>
            <h2>Medical Record #{{ record.medical_record_id }}</h2>
            <p class="muted">
              Status: <span class="badge" :class="isFinalized ? 'badge-ok' : ''">{{ isFinalized ? 'Finalized (locked)' : 'Draft' }}</span>
            </p>
          </div>
          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center;">
            <button
              v-if="isFinalized && !isAppointmentCompleted"
              type="button"
              class="btn btn-primary"
              :disabled="saving"
              @click="completeCurrentAppointment"
            >
              <Check :size="16" aria-hidden="true" /> Complete Appointment
            </button>
            <button
              v-if="prescriptions.length > 0"
              type="button"
              class="btn btn-ghost"
              :disabled="!canPreviewPrescriptionPdf"
              :title="canPreviewPrescriptionPdf ? 'Generate printable prescription PDF' : 'Complete the appointment first to enable Prescription PDF preview'"
              @click="previewPrescriptionPdf"
            >
              <FileText :size="16" aria-hidden="true" /> Preview Prescription PDF
            </button>
            <span v-else-if="isFinalized" class="badge">Lab / Check-up only (no Rx PDF)</span>
            <button v-if="!isFinalized" type="button" class="btn btn-primary" :disabled="saving" @click="finalizeRecord">
              <Lock :size="16" aria-hidden="true" /> Finalize &amp; Lock
            </button>
          </div>
        </header>

        <form class="stack" style="gap: 1rem;" @submit.prevent="saveDraft">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
            <label class="field"><span>Diagnosis</span><textarea v-model="recordForm.diagnosis" class="input" rows="3" :disabled="isFinalized" /></label>
            <label class="field"><span>Treatment</span><textarea v-model="recordForm.treatment" class="input" rows="3" :disabled="isFinalized" /></label>
          </div>
          <label class="field"><span>Clinical / Lab Notes</span><textarea v-model="recordForm.notes" class="input" rows="2" :disabled="isFinalized" /></label>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
            <label class="field"><span>Known Allergies</span><input v-model="recordForm.knownAllergies" class="input" :disabled="isFinalized" /></label>
            <label class="field"><span>Prescription Notes</span><input v-model="recordForm.prescriptionNotes" class="input" :disabled="isFinalized" /></label>
          </div>
          <div v-if="!isFinalized">
            <button type="submit" class="btn btn-primary" :disabled="saving">
              {{ saving ? 'Saving...' : 'Save draft changes' }}
            </button>
          </div>
        </form>
      </section>

      <section v-if="!isFinalized || prescriptions.length > 0" class="card">
        <header class="card-head">
          <div>
            <h2>Prescription Items ({{ prescriptions.length }})</h2>
            <p class="muted">Optional for lab/diagnostic tests; required when prescribing medication.</p>
          </div>
          <label v-if="!isFinalized && prescriptions.length === 0" class="check" style="font-size: 0.85rem;">
            <input v-model="noMedicationNeeded" type="checkbox" />
            No medication prescribed (Lab / Check-up only)
          </label>
        </header>

        <div class="table-wrap">
          <table class="data">
            <thead>
              <tr>
                <th>Medication</th>
                <th>Dosage</th>
                <th>Frequency</th>
                <th>Duration</th>
                <th>Instructions</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="rx in prescriptions" :key="rx.prescription_id">
                <td><strong>{{ rx.medication_name }}</strong></td>
                <td>{{ rx.dosage }}</td>
                <td>{{ rx.frequency }}</td>
                <td>{{ rx.duration }}</td>
                <td class="muted">{{ rx.instructions || '—' }}</td>
                <td style="display: flex; gap: 0.25rem;">
                  <button v-if="!isFinalized" type="button" class="btn btn-ghost" @click="startEditRx(rx)">
                    <Pencil :size="14" aria-hidden="true" />
                  </button>
                  <button v-if="!isFinalized" type="button" class="btn btn-ghost" @click="removePrescription(rx.prescription_id)">
                    <Trash2 :size="14" aria-hidden="true" />
                  </button>
                </td>
              </tr>
              <tr v-if="prescriptions.length === 0">
                <td colspan="6" class="muted center">
                  {{ noMedicationNeeded ? 'No medication prescribed (diagnostic test / routine check-up only).' : 'No prescription items added yet.' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="!isFinalized && !noMedicationNeeded" class="stack" style="margin-top: 1rem; gap: 0.75rem;" @submit.prevent="savePrescription">
          <h3>{{ editingRxId ? `Edit Prescription #${editingRxId}` : 'Add Prescription Item' }}</h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem;">
            <label class="field"><span>Medication</span><input v-model="rxForm.medicationName" class="input" placeholder="e.g. Amoxicillin" required maxlength="255" /></label>
            <label class="field"><span>Dosage</span><input v-model="rxForm.dosage" class="input" placeholder="e.g. 500mg" required maxlength="255" /></label>
            <label class="field"><span>Frequency</span><input v-model="rxForm.frequency" class="input" placeholder="e.g. 3x daily" required maxlength="255" /></label>
            <label class="field"><span>Duration</span><input v-model="rxForm.duration" class="input" placeholder="e.g. 7 days" required maxlength="255" /></label>
            <label class="field"><span>Quantity (opt.)</span><input v-model="rxForm.quantity" class="input" placeholder="e.g. 21 capsules" maxlength="100" /></label>
            <label class="field"><span>Instructions (opt.)</span><input v-model="rxForm.instructions" class="input" placeholder="e.g. Take after meals" maxlength="2000" /></label>
          </div>
          <div style="display: flex; gap: 0.5rem;">
            <button type="submit" class="btn btn-primary" :disabled="saving">
              <Plus :size="16" aria-hidden="true" /> {{ editingRxId ? 'Save changes' : 'Add prescription' }}
            </button>
            <button v-if="editingRxId" type="button" class="btn btn-ghost" @click="cancelEditRx">Cancel</button>
          </div>
        </form>
      </section>

      <section v-if="prescriptions.length > 0" class="card">
        <header class="card-head">
          <div>
            <h2>Signed Prescription Retrieval</h2>
            <p class="muted">
              Retrieves an internally-issued signed PDF via <code>GET /documents/prescriptions/:documentId/download</code> using its UUID.
              (Per backend architecture, PDF signing is an internal service workflow rather than a public HTTP endpoint.)
            </p>
          </div>
        </header>
        <form style="display: flex; gap: 0.5rem; flex-wrap: wrap;" @submit.prevent="downloadSignedPdf">
          <input v-model="signedDocId" class="input" style="max-width: 380px;" placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000" />
          <button type="submit" class="btn btn-ghost">Download Signed PDF</button>
        </form>
      </section>
    </div>
  </div>
</template>
