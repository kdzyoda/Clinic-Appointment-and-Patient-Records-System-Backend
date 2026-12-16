<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import { useLiveClinicStore } from '~/stores/liveClinic'

const route = useRoute()
const live = useLiveClinicStore()
const selectedDoctorId = ref<number | null>(null)
const error = ref('')

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function formatScheduleTime(raw: string): string {
  const [hStr, mStr] = String(raw).split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return raw
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`
}

const schedules = computed(() =>
  selectedDoctorId.value ? live.schedulesByDoctor[selectedDoctorId.value] ?? [] : []
)

async function loadDoctors() {
  error.value = ''
  const res = await live.fetchDoctors()
  if (!res.ok) {
    error.value = res.message
    return
  }
  const qId = Number(route.query.doctorId)
  if (Number.isSafeInteger(qId) && live.doctors.some((d) => d.doctor_id === qId)) {
    selectedDoctorId.value = qId
  } else if (live.doctors.length > 0 && !selectedDoctorId.value) {
    selectedDoctorId.value = live.doctors[0].doctor_id
  }
}

async function loadSchedules() {
  if (!selectedDoctorId.value) return
  error.value = ''
  const res = await live.fetchDoctorSchedules(selectedDoctorId.value)
  if (!res.ok) error.value = res.message
}

watch(selectedDoctorId, loadSchedules)
onMounted(loadDoctors)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="AVAILABILITY"
      title="Doctor Schedules"
      subtitle="Weekly consultation hours and clinic availability by physician."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="live.loading" @click="loadSchedules">
          <RefreshCw :size="16" aria-hidden="true" /> Refresh
        </button>
      </template>
    </PageHeader>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section class="card" style="margin-bottom: 1rem;">
      <label class="field" style="max-width: 360px;">
        <span>Select Doctor</span>
        <select v-model.number="selectedDoctorId" class="input">
          <option v-for="d in live.doctors" :key="d.doctor_id" :value="d.doctor_id">
            Dr. {{ d.first_name }} {{ d.last_name }} ({{ d.specialty_name }})
          </option>
        </select>
      </label>
    </section>

    <section class="card">
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>Day</th>
              <th>Start Time</th>
              <th>End Time</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in schedules" :key="s.schedule_id">
              <td><strong>{{ DAYS[s.day_of_week] ?? `Day ${s.day_of_week}` }}</strong></td>
              <td>{{ formatScheduleTime(s.start_time) }}</td>
              <td>{{ formatScheduleTime(s.end_time) }}</td>
              <td>
                <span class="badge" :class="s.is_available ? 'badge-ok' : 'badge-off'">
                  {{ s.is_available ? 'Available' : 'Unavailable' }}
                </span>
              </td>
            </tr>
            <tr v-if="!live.loading && schedules.length === 0">
              <td colspan="4" class="muted center">No schedules configured for this doctor.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
