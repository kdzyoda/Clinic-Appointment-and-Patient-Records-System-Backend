<script setup lang="ts">
import { ShieldCheck } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { formatLong } from '~/utils/schedule'

const store = useClinicStore()

function exportLog() {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const lines = ['Time,Actor,Action,Record', ...store.audits.map((a) => [a.time, a.actor, a.action, a.record].map(esc).join(','))]
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'cliniq-audit-log.csv'
  link.click()
  URL.revokeObjectURL(url)
  store.notify('success', 'Audit log exported as CSV.')
}
</script>

<template>
  <div>
    <PageHeader eyebrow="SECURITY & COMPLIANCE" title="Audit logs" subtitle="A traceable record of access and changes across the clinic." />
    <p class="notice notice-ok banner"><ShieldCheck :size="18" aria-hidden="true" /><span><strong>All systems secure.</strong> Every patient record access is logged and retained for clinic compliance.</span></p>
    <section class="card">
      <header class="card-head">
        <div><h2>Recent activity</h2><p class="muted">Today, {{ formatLong(store.today) }}</p></div>
        <button type="button" class="btn btn-secondary btn-sm" @click="exportLog">Export log</button>
      </header>
      <ul class="audit-list">
        <li v-for="a in store.audits" :key="a.id">
          <i class="audit-dot" aria-hidden="true"></i>
          <time>{{ a.time }}</time>
          <span><strong>{{ a.actor }}</strong> {{ a.action }}</span>
          <span class="audit-record">{{ a.record }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
