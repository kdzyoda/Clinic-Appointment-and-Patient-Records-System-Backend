<script setup lang="ts">
import { Eye, Pencil, Plus, RefreshCw } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { useLiveClinicStore } from '~/stores/liveClinic'
import type { BackendPatient } from '~/types/clinic'

const clinic = useClinicStore()
const live = useLiveClinicStore()
const error = ref('')
const modalOpen = ref(false)
const detailOpen = ref(false)
const editingId = ref<number | null>(null)
const saving = ref(false)
const searchQuery = ref('')

const filteredPatients = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return live.patients
  return live.patients.filter((p) =>
    `${p.first_name} ${p.last_name} ${p.patient_number}`.toLowerCase().includes(q)
  )
})

const form = reactive({
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  gender: 'Female',
  phone: '',
  address: ''
})

async function load() {
  error.value = ''
  const res = await live.fetchPatients()
  if (!res.ok) error.value = res.message
}

function openCreate() {
  editingId.value = null
  form.firstName = ''
  form.lastName = ''
  form.dateOfBirth = ''
  form.gender = 'Female'
  form.phone = ''
  form.address = ''
  error.value = ''
  modalOpen.value = true
}

async function openEdit(p: BackendPatient) {
  error.value = ''
  const res = await live.fetchPatientDetail(p.patient_id)
  if (!res.ok || !live.selectedPatient) {
    error.value = res.message
    return
  }
  const d = live.selectedPatient
  editingId.value = d.patient_id
  form.firstName = d.first_name
  form.lastName = d.last_name
  form.dateOfBirth = String(d.date_of_birth).slice(0, 10)
  form.gender = d.gender
  form.phone = d.phone ?? ''
  form.address = d.address ?? ''
  modalOpen.value = true
}

async function openDetail(p: BackendPatient) {
  error.value = ''
  const res = await live.fetchPatientDetail(p.patient_id)
  if (!res.ok) {
    error.value = res.message
    return
  }
  detailOpen.value = true
}

async function submitForm() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    const payload = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      dateOfBirth: form.dateOfBirth,
      gender: form.gender.trim(),
      phone: form.phone.trim() || null,
      address: form.address.trim() || null
    }
    const res = editingId.value
      ? await live.updatePatient(editingId.value, payload)
      : await live.createPatient(payload)

    if (!res.ok) {
      error.value = res.message
      return
    }
    clinic.notify('success', editingId.value ? 'Patient record updated.' : 'Patient registered.')
    modalOpen.value = false
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="PATIENT REGISTRY"
      title="Patients"
      subtitle="Manage registered patient profiles, demographics, and contact details."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="live.loading" @click="load">
          <RefreshCw :size="16" aria-hidden="true" /> Refresh
        </button>
        <button type="button" class="btn btn-primary" @click="openCreate">
          <Plus :size="16" aria-hidden="true" /> Register patient
        </button>
      </template>
    </PageHeader>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
        <input v-model="searchQuery" class="input" style="max-width: 320px;" type="search" placeholder="Search by patient name or ID..." />
        <span class="muted small">{{ filteredPatients.length }} of {{ live.patients.length }} patients</span>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>Patient #</th>
              <th>Name</th>
              <th>Date of Birth</th>
              <th>Gender</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in filteredPatients" :key="p.patient_id">
              <td><code>{{ p.patient_number }}</code></td>
              <td><strong>{{ p.last_name }}, {{ p.first_name }}</strong></td>
              <td>{{ String(p.date_of_birth).slice(0, 10) }}</td>
              <td>{{ p.gender }}</td>
              <td style="display: flex; gap: 0.5rem;">
                <button type="button" class="btn btn-ghost" @click="openDetail(p)">
                  <Eye :size="14" aria-hidden="true" /> View
                </button>
                <button type="button" class="btn btn-ghost" @click="openEdit(p)">
                  <Pencil :size="14" aria-hidden="true" /> Edit
                </button>
              </td>
            </tr>
            <tr v-if="!live.loading && filteredPatients.length === 0">
              <td colspan="5" class="muted center">{{ searchQuery ? 'No matching patients found.' : 'No patients registered yet.' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <ModalShell :open="modalOpen" :title="editingId ? 'Edit Patient' : 'Register Patient'" @close="modalOpen = false">
      <form class="stack" @submit.prevent="submitForm">
        <label class="field">
          <span>First name</span>
          <input v-model="form.firstName" class="input" required maxlength="100" />
        </label>
        <label class="field">
          <span>Last name</span>
          <input v-model="form.lastName" class="input" required maxlength="100" />
        </label>
        <label class="field">
          <span>Date of birth</span>
          <input v-model="form.dateOfBirth" class="input" type="date" required />
        </label>
        <label class="field">
          <span>Gender</span>
          <select v-model="form.gender" class="input" required>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Other">Other</option>
          </select>
        </label>
        <label class="field">
          <span>Phone (optional)</span>
          <input v-model="form.phone" class="input" placeholder="+63 917 123 4567" maxlength="30" />
        </label>
        <label class="field">
          <span>Address (optional)</span>
          <input v-model="form.address" class="input" maxlength="500" />
        </label>
        <div style="display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.5rem;">
          <button type="button" class="btn btn-ghost" @click="modalOpen = false">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="saving">
            {{ saving ? 'Saving...' : 'Save patient' }}
          </button>
        </div>
      </form>
    </ModalShell>

    <ModalShell :open="Boolean(detailOpen && live.selectedPatient)" title="Patient Details" @close="detailOpen = false">
      <div v-if="live.selectedPatient" class="stack">
        <p><strong>Patient #:</strong> <code>{{ live.selectedPatient.patient_number }}</code></p>
        <p><strong>Name:</strong> {{ live.selectedPatient.first_name }} {{ live.selectedPatient.last_name }}</p>
        <p><strong>Date of Birth:</strong> {{ String(live.selectedPatient.date_of_birth).slice(0, 10) }}</p>
        <p><strong>Gender:</strong> {{ live.selectedPatient.gender }}</p>
        <p><strong>Phone:</strong> {{ live.selectedPatient.phone || '—' }}</p>
        <p><strong>Address:</strong> {{ live.selectedPatient.address || '—' }}</p>
      </div>
    </ModalShell>
  </div>
</template>
