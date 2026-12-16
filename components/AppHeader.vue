<script setup lang="ts">
import { ChevronDown, Clock, LogOut, Menu } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { formatHeader, initialsOf } from '~/utils/schedule'

const emit = defineEmits<{ menu: [] }>()
const store = useClinicStore()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const dateLabel = computed(() => formatHeader(store.today))
const initials = computed(() => initialsOf(store.displayName))
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
const timeLabel = computed(() => now.value.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))

function onDocClick(e: MouseEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  timer = setInterval(() => { now.value = new Date() }, 15000)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  if (timer) clearInterval(timer)
})

function signOut() {
  open.value = false
  store.logout()
  navigateTo('/login')
}
</script>

<template>
  <header class="topbar">
    <button type="button" class="icon-btn only-mobile" aria-label="Open navigation" @click="emit('menu')"><Menu :size="20" /></button>
    <div class="clinic-id"><small>CLINIQ MEDICAL CENTER</small><strong>Butuan City Clinic</strong></div>
    <div class="topbar-right">
      <span class="chip chip-time"><Clock :size="14" aria-hidden="true" />{{ timeLabel }}</span>
      <span class="chip hide-mobile">{{ dateLabel }}</span>
      <div ref="root" class="profile">
        <button type="button" class="profile-btn" aria-haspopup="menu" :aria-expanded="open" @click="open = !open">
          <span class="avatar sm">{{ initials }}</span>
          <span class="who hide-mobile"><strong>{{ store.displayName }}</strong><small>{{ store.role }}</small></span>
          <ChevronDown :size="16" aria-hidden="true" />
        </button>
        <div v-if="open" class="menu" role="menu">
          <p class="menu-label">{{ store.userEmail }}</p>
          <hr />
          <button type="button" role="menuitem" @click="signOut"><LogOut :size="15" aria-hidden="true" /> Sign out</button>
        </div>
      </div>
    </div>
  </header>
</template>
