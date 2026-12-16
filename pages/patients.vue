<script setup lang="ts">
import { Plus, Search } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import type { Patient, PatientForm } from '~/types/clinic'
import { formatShort, initialsOf } from '~/utils/schedule'

const store = useClinicStore()
const canEdit = computed(() => store.role !== 'Doctor')
const q = ref('')
const mode = ref<'create' | 'edit' | 'view' | null>(null)
const selected = ref<Patient | null>(null)
const error = ref('')
const form = reactive<PatientForm>({ name: '', age: '', gender: '', phone: '', photo: null, consent: false })

const rows = computed(() => {
  const term = q.value.trim().toLowerCase()
  return store.patients.filter((p) => !term || [p.name, p.id, p.phone].some((v) => v.toLowerCase().includes(term)))
})

function fill(p?: Patient) {
  Object.assign(form, p ? { name: p.name, age: p.age, gender: p.gender, phone: p.phone, photo: p.photo ?? null, consent: false } : { name: '', age: '', gender: '', phone: '', photo: null, consent: false })
  error.value = ''
}
function openCreate() { selected.value = null; fill(); mode.value = 'create' }
function openView(p: Patient) { selected.value = p; store.logPatientView(p.id); mode.value = 'view' }
function openEdit() { if (selected.value) { fill(selected.value); mode.value = 'edit' } }
function close() { mode.value = null }
function submit() {
  const r = mode.value === 'edit' && selected.value ? store.updatePatient(selected.value.id, form) : store.addPatient(form)
  if (!r.ok) { error.value = r.message; return }
  close()
}
const title = computed(() => (mode.value === 'create' ? 'Register a patient' : mode.value === 'edit' ? 'Edit patient' : selected.value?.name ?? 'Patient record'))
</script>

<template>
  <div>
    <PageHeader eyebrow="PATIENT RECORDS" :title="canEdit ? 'Patient management' : 'Patient directory'" subtitle="Search, review, and securely manage patient information.">
      <template v-if="canEdit" #actions>
        <button type="button" class="btn btn-primary" @click="openCreate"><Plus :size="16" aria-hidden="true" /> Register patient</button>
      </template>
    </PageHeader>

    <div class="toolbar card">
      <label class="search">
        <Search :size="16" aria-hidden="true" />
        <input v-model="q" type="search" placeholder="Search by patient name, ID, or phone…" aria-label="Search patients" />
      </label>
      <span class="tag">{{ rows.length }} {{ rows.length === 1 ? 'record' : 'records' }} shown</span>
    </div>

    <section class="card">
      <header class="card-head"><div><h2>Patient directory</h2><p class="muted">Clinic-wide master patient index</p></div></header>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Patient</th><th>ID</th><th>Age</th><th>Gender</th><th>Phone</th><th>Last visit</th><th><span class="sr-only">Action</span></th></tr></thead>
          <tbody>
            <tr v-for="p in rows" :key="p.id">
              <td><span class="person"><PatientAvatar :name="p.name" :photo="p.photo" />{{ p.name }}</span></td>
              <td>{{ p.id }}</td><td>{{ p.age }}</td><td>{{ p.gender }}</td><td>{{ p.phone }}</td>
              <td>{{ p.lastVisit ? formatShort(p.lastVisit) : 'No visits yet' }}</td>
              <td><button type="button" class="btn btn-secondary btn-sm" @click="openView(p)">View record</button></td>
            </tr>
            <tr v-if="!rows.length"><td colspan="7" class="empty">No patient matches your search. Check the spelling or register a new patient.</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <ModalShell :open="mode !== null" :guide="mode === 'view' ? 'patient-view' : 'register'" :title="title" :subtitle="mode === 'create' ? 'Create a secure patient profile for future visits.' : mode === 'edit' ? `${selected?.id} · Update demographic details.` : `${selected?.id} · Demographic profile`" @close="close">
      <template v-if="mode === 'view' && selected">
        <div class="patient-strip">
          <PatientAvatar :name="selected.name" :photo="selected.photo" size="xl" />
          <div><strong>{{ selected.name }}</strong><small class="muted">{{ selected.age }} years · {{ selected.gender }}</small></div>
        </div>
        <dl class="detail">
          <div><dt>Patient ID</dt><dd>{{ selected.id }}</dd></div>
          <div><dt>Age</dt><dd>{{ selected.age }} years</dd></div>
          <div><dt>Gender</dt><dd>{{ selected.gender }}</dd></div>
          <div><dt>Phone</dt><dd>{{ selected.phone }}</dd></div>
          <div><dt>Last visit</dt><dd>{{ selected.lastVisit ? formatShort(selected.lastVisit) : 'No visits yet' }}</dd></div>
          <div><dt>Record status</dt><dd><StatusBadge :status="selected.recordStatus" /></dd></div>
        </dl>
        <p v-if="!canEdit" class="notice notice-ok">Clinical notes, history, and prescriptions are in the Medical Records workspace.</p>
      </template>
      <form v-else id="patient-form" class="form-grid" novalidate @submit.prevent="submit">
        <PhotoInput v-model="form.photo" class="span-2" />
        <label v-if="form.photo && form.photo !== selected?.photo" class="check span-2">
          <input v-model="form.consent" type="checkbox" /> The patient agreed to have their photo recorded for identification.
        </label>
        <label class="field span-2"><span>Full name <b class="req" aria-hidden="true">*</b></span><input v-model="form.name" class="input" required /></label>
        <label class="field"><span>Age <b class="req" aria-hidden="true">*</b></span><input v-model="form.age" class="input" type="number" min="0" max="120" inputmode="numeric" required /></label>
        <label class="field">
          <span>Gender <b class="req" aria-hidden="true">*</b></span>
          <select v-model="form.gender" class="input" required><option value="" disabled>Select gender</option><option>Female</option><option>Male</option><option>Other</option></select>
        </label>
        <label class="field span-2"><span>Phone number <b class="req" aria-hidden="true">*</b></span><input v-model="form.phone" class="input" type="tel" placeholder="0912 345 6789" required /></label>
        <p v-if="error" class="notice notice-error span-2" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <template v-if="mode === 'view'">
          <button type="button" class="btn btn-ghost" @click="close">Close</button>
          <button v-if="canEdit" type="button" class="btn btn-primary" @click="openEdit">Edit patient</button>
        </template>
        <template v-else>
          <button type="button" class="btn btn-ghost" @click="close">Cancel</button>
          <button type="submit" form="patient-form" class="btn btn-primary">{{ mode === 'edit' ? 'Save patient changes' : 'Create patient record' }}</button>
        </template>
      </template>
    </ModalShell>
  </div>
</template>
