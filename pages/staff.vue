<script setup lang="ts">
import { Info, Plus, ShieldCheck } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import type { StaffAccount, StaffForm } from '~/types/clinic'
import { initialsOf } from '~/utils/schedule'

const store = useClinicStore()
const mode = ref<'create' | 'edit' | null>(null)
const editing = ref<StaffAccount | null>(null)
const error = ref('')
const form = reactive<StaffForm>({ name: '', email: '', role: 'Receptionist', status: 'Active' })

function openCreate() {
  editing.value = null
  Object.assign(form, { name: '', email: '', role: 'Receptionist', status: 'Active' })
  error.value = ''
  mode.value = 'create'
}
function openEdit(s: StaffAccount) {
  editing.value = s
  Object.assign(form, { name: s.name, email: s.email, role: s.role, status: s.status })
  error.value = ''
  mode.value = 'edit'
}
function close() { mode.value = null }
function submit() {
  const r = mode.value === 'edit' && editing.value ? store.updateStaff(editing.value.id, form) : store.addStaff(form)
  if (!r.ok) { error.value = r.message; return }
  close()
}
</script>

<template>
  <div>
    <PageHeader eyebrow="ADMINISTRATION" title="Staff account management" subtitle="Create and oversee role-based access for authorized clinic personnel.">
      <template #actions>
        <button type="button" class="btn btn-primary" @click="openCreate"><Plus :size="16" aria-hidden="true" /> Add staff account</button>
      </template>
    </PageHeader>

    <section class="card">
      <header class="card-head">
        <div><h2>Authorized staff</h2><p class="muted">{{ store.staff.length }} clinic accounts</p></div>
        <span class="tag"><ShieldCheck :size="13" aria-hidden="true" /> Role-protected workspaces</span>
      </header>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Staff member</th><th>Staff ID</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            <tr v-for="s in store.staff" :key="s.id">
              <td><span class="person"><span class="avatar sm">{{ initialsOf(s.name) }}</span>{{ s.name }}</span></td>
              <td>{{ s.id }}</td><td>{{ s.email }}</td><td>{{ s.role }}</td>
              <td><StatusBadge :status="s.status" /></td>
              <td><button type="button" class="btn btn-secondary btn-sm" @click="openEdit(s)">Manage</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <ModalShell :open="mode !== null" guide="staff-manage" :title="mode === 'edit' ? 'Manage staff account' : 'Add staff account'" :subtitle="mode === 'edit' ? `${editing?.id} · Update access details and account status.` : 'Create a role-based account for clinic personnel.'" @close="close">
      <form id="staff-form" class="form-grid" novalidate @submit.prevent="submit">
        <label class="field"><span>Full name <b class="req" aria-hidden="true">*</b></span><input v-model="form.name" class="input" required /></label>
        <label class="field"><span>Email address <b class="req" aria-hidden="true">*</b></span><input v-model="form.email" class="input" type="email" required /></label>
        <label class="field"><span>Access role</span><select v-model="form.role" class="input"><option>Admin</option><option>Receptionist</option><option>Doctor</option></select></label>
        <label class="field"><span>Account status</span><select v-model="form.status" class="input"><option>Active</option><option>Suspended</option></select></label>
        <p class="notice notice-ok span-2"><Info :size="15" aria-hidden="true" /> Changing a role immediately changes which clinic workspaces this account can access.</p>
        <p v-if="error" class="notice notice-error span-2" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="close">Cancel</button>
        <button type="submit" form="staff-form" class="btn btn-primary">{{ mode === 'edit' ? 'Save account changes' : 'Create account' }}</button>
      </template>
    </ModalShell>
  </div>
</template>
