<script setup lang="ts">
import { FileText, Lock, Pencil, Plus, RefreshCw, Trash2 } from '@lucide/vue'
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
    diagnosis: recordForm.diagnosis.trim() || null,
    treatment: recordForm.treatment.trim() || null,
    notes: recordForm.notes.trim() || null,
    knownAllergies: recordForm.knownAllergies.trim() || null,
    prescriptionNotes: recordForm.prescriptionNotes.trim() || null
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
    clinic.notify('success', 'Medical record finalized and locked.')
    await loadRecord()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to finalize medical record.'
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
  error.value = ''
  try {
    const blob = await useClinicApi().documents.prescriptionPreview(record.value.medical_record_id)
    openPdfBlob(blob)
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to generate prescription preview.'
  }
}

async function downloadSignedPdf() {
  if (!signedDocId.value.trim()) return
  error.value = ''
  try {
    const blob = await useClinicApi().documents.signedPrescription(signedDocId.value.trim())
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
      subtitle="Assigned-doctor consultation documentation, finalization, and prescription PDFs."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="live.loading || loadingRecord" @click="loadAppointments">
          <RefreshCw :size="16" aria-hidden="true" /> Refresh
        </button>
      </template>
    </PageHeader>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section class="card" style="margin-bottom: 1rem;">
      <label class="field" style="max-width: 480px;">
        <span>Assigned Appointment</span>
        <select v-model.number="selectedAppointmentId" class="input">
          <option v-for="a in live.appointments" :key="a.appointment_id" :value="a.appointment_id">
            #{{ a.appointment_id }} · {{ a.patient_last_name }}, {{ a.patient_first_name }} ({{ a.status_name }})
          </option>
        </select>
      </label>
    </section>

    <section v-if="selectedAppointmentId && !loadingRecord && !record" class="card">
      <header class="card-head">
        <div>
          <h2>No Medical Record Yet</h2>
          <p class="muted">Create a draft medical record for appointment #{{ selectedAppointmentId }}.</p>
        </div>
      </header>
      <form class="stack" @submit.prevent="createDraft">
        <label class="field"><span>Diagnosis</span><textarea v-model="recordForm.diagnosis" class="input" rows="2" /></label>
        <label class="field"><span>Treatment</span><textarea v-model="recordForm.treatment" class="input" rows="2" /></label>
        <label class="field"><span>Clinical Notes</span><textarea v-model="recordForm.notes" class="input" rows="2" /></label>
        <label class="field"><span>Known Allergies</span><input v-model="recordForm.knownAllergies" class="input" /></label>
        <label class="field"><span>Prescription Notes</span><input v-model="recordForm.prescriptionNotes" class="input" /></label>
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
              Status: <strong>{{ isFinalized ? 'Finalized (locked)' : 'Draft' }}</strong>
            </p>
          </div>
          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
            <button type="button" class="btn btn-ghost" @click="previewPrescriptionPdf">
              <FileText :size="16" aria-hidden="true" /> Preview Prescription PDF
            </button>
            <button v-if="!isFinalized" type="button" class="btn btn-primary" :disabled="saving" @click="finalizeRecord">
              <Lock :size="16" aria-hidden="true" /> Finalize & Lock
            </button>
          </div>
        </header>

        <form class="stack" @submit.prevent="saveDraft">
          <label class="field"><span>Diagnosis</span><textarea v-model="recordForm.diagnosis" class="input" rows="2" :disabled="isFinalized" /></label>
          <label class="field"><span>Treatment</span><textarea v-model="recordForm.treatment" class="input" rows="2" :disabled="isFinalized" /></label>
          <label class="field"><span>Clinical Notes</span><textarea v-model="recordForm.notes" class="input" rows="2" :disabled="isFinalized" /></label>
          <label class="field"><span>Known Allergies</span><input v-model="recordForm.knownAllergies" class="input" :disabled="isFinalized" /></label>
          <label class="field"><span>Prescription Notes</span><input v-model="recordForm.prescriptionNotes" class="input" :disabled="isFinalized" /></label>
          <div v-if="!isFinalized">
            <button type="submit" class="btn btn-primary" :disabled="saving">
              {{ saving ? 'Saving...' : 'Save draft changes' }}
            </button>
          </div>
        </form>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2>Prescription Items ({{ prescriptions.length }})</h2>
            <p class="muted">Managed via /clinical/medical-records/{{ record.medical_record_id }}/prescriptions</p>
          </div>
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
                <td colspan="6" class="muted center">No prescription items added yet.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="!isFinalized" class="stack" style="margin-top: 1rem;" @submit.prevent="savePrescription">
          <h3>{{ editingRxId ? `Edit Prescription #${editingRxId}` : 'Add Prescription Item' }}</h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem;">
            <label class="field"><span>Medication</span><input v-model="rxForm.medicationName" class="input" required maxlength="255" /></label>
            <label class="field"><span>Dosage</span><input v-model="rxForm.dosage" class="input" required maxlength="255" /></label>
            <label class="field"><span>Frequency</span><input v-model="rxForm.frequency" class="input" required maxlength="255" /></label>
            <label class="field"><span>Duration</span><input v-model="rxForm.duration" class="input" required maxlength="255" /></label>
            <label class="field"><span>Quantity (opt.)</span><input v-model="rxForm.quantity" class="input" maxlength="100" /></label>
            <label class="field"><span>Instructions (opt.)</span><input v-model="rxForm.instructions" class="input" maxlength="2000" /></label>
          </div>
          <div style="display: flex; gap: 0.5rem;">
            <button type="submit" class="btn btn-primary" :disabled="saving">
              <Plus :size="16" aria-hidden="true" /> {{ editingRxId ? 'Save changes' : 'Add prescription' }}
            </button>
            <button v-if="editingRxId" type="button" class="btn btn-ghost" @click="cancelEditRx">Cancel</button>
          </div>
        </form>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2>Signed Prescription Retrieval</h2>
            <p class="muted">Retrieve a stored signed PDF via GET /documents/prescriptions/:documentId/download</p>
          </div>
        </header>
        <form style="display: flex; gap: 0.5rem; flex-wrap: wrap;" @submit.prevent="downloadSignedPdf">
          <input v-model="signedDocId" class="input" style="max-width: 380px;" placeholder="Enter signed document UUID" />
          <button type="submit" class="btn btn-ghost">Download Signed PDF</button>
        </form>
      </section>
    </div>
  </div>
</template>
