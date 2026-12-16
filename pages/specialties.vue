<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import { useLiveClinicStore } from '~/stores/liveClinic'

const live = useLiveClinicStore()
const error = ref('')

async function load() {
  error.value = ''
  const res = await live.fetchSpecialties()
  if (!res.ok) error.value = res.message
}

onMounted(load)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="CLINIC CATALOG"
      title="Medical Specialties"
      subtitle="Clinical departments and specialty services available at the clinic."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="live.loading" @click="load">
          <RefreshCw :size="16" aria-hidden="true" /> Refresh
        </button>
      </template>
    </PageHeader>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section class="card">
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>ID</th>
              <th>Specialty</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in live.specialties" :key="s.specialty_id">
              <td>#{{ s.specialty_id }}</td>
              <td><strong>{{ s.name }}</strong></td>
              <td class="muted">{{ s.description || '—' }}</td>
            </tr>
            <tr v-if="!live.loading && live.specialties.length === 0">
              <td colspan="3" class="muted center">No specialties found.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
