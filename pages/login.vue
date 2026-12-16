<script setup lang="ts">
import { CalendarOff, Check, Lock, ShieldCheck } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'

definePageMeta({ layout: false })

const store = useClinicStore()
const email = ref('')
const password = ref('')
const submitting = ref(false)
const error = ref('')
const info = ref('')

async function submit() {
  if (submitting.value) return
  info.value = ''
  error.value = ''
  submitting.value = true
  try {
    const r = await store.login(email.value, password.value)
    if (!r.ok) {
      error.value = r.message
      return
    }
    await navigateTo('/integration-checkpoint')
  } finally {
    submitting.value = false
  }
}

function forgot() {
  error.value = ''
  info.value = 'Contact your clinic administrator to reset your account password.'
}
</script>

<template>
  <div class="login">
    <section class="login-hero">
      <AppLogo />
      <div class="login-copy">
        <p class="eyebrow">Clinic care, connected</p>
        <h1>Better care begins with better records.</h1>
        <p>A calm, secure workspace for every appointment and every patient story.</p>
      </div>
      <div class="float-stack" aria-hidden="true">
        <div class="float-card f1"><span class="mark mark-ok"><Check :size="14" :stroke-width="3" /></span><div><strong>9:00 AM</strong><small>Slot available</small></div></div>
        <div class="float-card f2"><span class="mark mark-booked"><Lock :size="13" /></span><div><strong>10:30 AM</strong><small>Booked</small></div></div>
        <div class="float-card f3"><span class="mark mark-off"><CalendarOff :size="13" /></span><div><strong>6:00 PM</strong><small>No office</small></div></div>
        <PulseLine class="login-pulse" />
      </div>
    </section>

    <section class="login-panel">
      <form class="login-card" novalidate @submit.prevent="submit">
        <AppLogo class="only-mobile" />
        <p class="eyebrow">Welcome to CliniQ</p>
        <h2>Welcome back</h2>
        <p class="muted">Sign in to manage your clinic workspace.</p>

        <label class="field">
          <span>Email address</span>
          <input v-model="email" class="input" type="email" autocomplete="username" placeholder="name@clinic.example" required />
        </label>
        <label class="field">
          <span>Password</span>
          <input v-model="password" class="input" type="password" autocomplete="current-password" required />
        </label>
        <div class="login-row">
          <span class="muted small">Session kept in memory only (15 min JWT)</span>
          <button type="button" class="link" @click="forgot">Forgot password?</button>
        </div>

        <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
        <p v-if="info" class="notice notice-ok" role="status">{{ info }}</p>

        <button type="submit" class="btn btn-primary btn-block" :disabled="submitting">
          <ShieldCheck :size="16" aria-hidden="true" />
          {{ submitting ? 'Signing in...' : 'Sign in securely' }}
        </button>
        <p class="muted center small">Need access? Contact your clinic administrator.</p>
        <ScreenGuide id="login" />
      </form>
    </section>
  </div>
</template>
