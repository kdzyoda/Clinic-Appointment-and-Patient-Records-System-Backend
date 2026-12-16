<script setup lang="ts">
import { Plus, Tag } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import type { Specialty } from '~/types/clinic'

const store = useClinicStore()
const newName = ref('')
const addError = ref('')
const editing = ref<Specialty | null>(null)
const editName = ref('')
const editCount = ref<string | number>(0)
const error = ref('')
const tones = ['sage', 'sky', 'lav', 'coral', 'gold']

function add() {
  const r = store.addSpecialty(newName.value)
  if (!r.ok) { addError.value = r.message; return }
  addError.value = ''
  newName.value = ''
}
function openManage(s: Specialty) {
  editing.value = s
  editName.value = s.name
  editCount.value = s.doctorCount
  error.value = ''
}
function close() { editing.value = null }
function save() {
  if (!editing.value) return
  const r = store.updateSpecialty(editing.value.id, editName.value, editCount.value)
  if (!r.ok) { error.value = r.message; return }
  close()
}
</script>

<template>
  <div>
    <PageHeader eyebrow="ADMINISTRATION" title="Specialty management" subtitle="Organize clinical departments and their assigned doctors." />

    <form class="toolbar card" novalidate @submit.prevent="add">
      <label class="field grow"><span>New specialty</span><input v-model="newName" class="input" placeholder="e.g. Ophthalmology" /></label>
      <button type="submit" class="btn btn-primary"><Plus :size="16" aria-hidden="true" /> Add specialty</button>
      <p v-if="addError" class="notice notice-error full" role="alert">{{ addError }}</p>
    </form>

    <div class="card-grid">
      <article v-for="(s, i) in store.specialties" :key="s.id" class="mini-card" :class="`tone-${tones[i % tones.length]}`">
        <span class="mini-icon"><Tag :size="18" aria-hidden="true" /></span>
        <h2>{{ s.name }}</h2>
        <p class="muted">{{ s.doctorCount }} assigned {{ s.doctorCount === 1 ? 'doctor' : 'doctors' }}</p>
        <button type="button" class="btn btn-secondary btn-sm" @click="openManage(s)">Manage department</button>
      </article>
    </div>

    <ModalShell :open="!!editing" guide="department" title="Manage department" subtitle="Update the specialty name and assigned doctor capacity." @close="close">
      <form id="spec-form" class="form-grid" novalidate @submit.prevent="save">
        <label class="field"><span>Department / specialty name <b class="req" aria-hidden="true">*</b></span><input v-model="editName" class="input" required /></label>
        <label class="field"><span>Assigned doctor count</span><input v-model="editCount" class="input" type="number" min="0" max="50" inputmode="numeric" /></label>
        <p v-if="error" class="notice notice-error span-2" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="close">Cancel</button>
        <button type="submit" form="spec-form" class="btn btn-primary">Save department</button>
      </template>
    </ModalShell>
  </div>
</template>
