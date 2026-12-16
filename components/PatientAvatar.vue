<script setup lang="ts">
import { initialsOf } from '~/utils/schedule'

withDefaults(defineProps<{ name: string; photo?: string | null; size?: 'sm' | 'md' | 'lg' | 'xl' }>(), { size: 'sm', photo: null })
</script>

<template>
  <span class="avatar" :class="size === 'md' ? '' : size">
    <img v-if="photo" :src="photo" :alt="`Photo of ${name}`" />
    <template v-else>{{ initialsOf(name) }}</template>
  </span>
</template>
