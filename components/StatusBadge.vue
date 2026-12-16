<script setup lang="ts">
// Always a text label plus a semantic color, never color alone.
const props = defineProps<{ status: string }>()
const cls = computed(() => 'badge-' + props.status.toLowerCase().replace(/[^a-z]+/g, '-'))
</script>

<template>
  <span class="badge" :class="cls">{{ status }}</span>
</template>
