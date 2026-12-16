<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import { useLiveClinicStore } from '~/stores/liveClinic'

const live = useLiveClinicStore()
const error = ref('')

async function load() {
  error.value = ''
  const res = await live.fetchDoctors()
  if (!res.ok) error.value = res.message
}

onMounted(load)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="CLINIC DIRECTORY"
      title="Doctors"
      subtitle="Active clinic physicians and their medical specialties."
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
              <th>Doctor</th>
              <th>Specialty</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in live.doctors" :key="d.doctor_id">
              <td>#{{ d.doctor_id }}</td>
              <td><strong>Dr. {{ d.first_name }} {{ d.last_name }}</strong></td>
              <td>{{ d.specialty_name }}</td>
              <td>
                <NuxtLink :to="`/schedules?doctorId=${d.doctor_id}`" class="link">
                  View schedules
                </NuxtLink>
              </td>
            </tr>
            <tr v-if="!live.loading && live.doctors.length === 0">
              <td colspan="4" class="muted center">No doctors found.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
