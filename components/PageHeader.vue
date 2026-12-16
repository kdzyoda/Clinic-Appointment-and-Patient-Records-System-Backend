<script setup lang="ts">
defineProps<{ eyebrow?: string; title: string; subtitle?: string }>()
const route = useRoute()
</script>

<template>
  <header class="head-wrap">
    <section class="page-head">
      <PulseLine class="head-pulse" />
      <div class="page-head-text">
        <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
        <h1>{{ title }}</h1>
        <p v-if="subtitle" class="muted">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.actions" class="page-head-actions"><slot name="actions" /></div>
    </section>
    <ScreenGuide :id="route.path" />
  </header>
</template>
