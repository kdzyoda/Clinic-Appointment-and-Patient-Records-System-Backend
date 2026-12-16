<script setup lang="ts">
import { Check, Info, X } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'

const store = useClinicStore()
const route = useRoute()
const drawer = ref(false)
watch(() => route.path, () => { drawer.value = false })
const toastIcon = { success: Check, error: X, info: Info }
</script>

<template>
  <div class="shell">
    <a class="skip-link" href="#main">Skip to main content</a>
    <AppSidebar :open="drawer" @close="drawer = false" />
    <div v-if="drawer" class="scrim" @click="drawer = false"></div>
    <div class="main-col">
      <AppHeader @menu="drawer = true" />
      <main id="main" class="content" tabindex="-1">
        <div class="page"><slot /></div>
      </main>
    </div>
    <AppointmentForm />
    <div class="toasts" role="status" aria-live="polite">
      <div v-for="t in store.toasts" :key="t.id" class="toast" :class="`toast-${t.type}`">
        <component :is="toastIcon[t.type]" :size="16" aria-hidden="true" />
        <span>{{ t.message }}</span>
        <button type="button" class="icon-btn" aria-label="Dismiss message" @click="store.dismiss(t.id)"><X :size="14" /></button>
      </div>
    </div>
  </div>
</template>
