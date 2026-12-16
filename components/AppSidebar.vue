<script setup lang="ts">
import {
  CalendarClock, CalendarDays, ClipboardList, LayoutDashboard, ScrollText, Settings, ShieldCheck, Stethoscope, Tag, UserCog, Users, X
} from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { NAV } from '~/utils/permissions'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const store = useClinicStore()
const icons: Record<string, any> = {
  dashboard: LayoutDashboard, appointments: CalendarDays, patients: Users, staff: UserCog, specialties: Tag,
  doctors: Stethoscope, schedules: CalendarClock, audits: ScrollText, records: ClipboardList
}
const items = computed(() => (store.role ? NAV[store.role] : []))
</script>

<template>
  <aside class="sidebar" :class="{ open }" aria-label="Sidebar">
    <div class="sidebar-top">
      <AppLogo />
      <button type="button" class="icon-btn only-mobile" aria-label="Close navigation" @click="emit('close')"><X :size="18" /></button>
    </div>
    <nav aria-label="Main navigation">
      <ul class="nav-list">
        <li v-for="item in items" :key="item.path">
          <NuxtLink :to="item.path" class="nav-link" active-class="" exact-active-class="active">
            <component :is="icons[item.icon]" :size="18" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </NuxtLink>
        </li>
      </ul>
    </nav>
    <div class="sidebar-foot">
      <div class="protect">
        <ShieldCheck :size="18" aria-hidden="true" />
        <div><strong>Clinic data protected</strong><small>Encrypted workspace</small></div>
      </div>
      <button type="button" class="nav-link" @click="store.notify('info', 'Account settings are managed by your clinic administrator.')">
        <Settings :size="18" aria-hidden="true" /><span>Settings</span>
      </button>
    </div>
  </aside>
</template>
