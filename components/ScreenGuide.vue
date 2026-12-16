<script setup lang="ts">
import { Info } from '@lucide/vue'
import { GUIDES } from '~/data/help'

const props = defineProps<{ id: string }>()
const guide = computed(() => GUIDES[props.id])
</script>

<template>
  <details v-if="guide" class="guide">
    <summary><Info :size="15" aria-hidden="true" /> About this screen: {{ guide.title }}</summary>
    <div class="guide-body">
      <p>{{ guide.purpose }}</p>
      <dl>
        <div><dt>Who uses it</dt><dd>{{ guide.who }}</dd></div>
        <div><dt>How to use it</dt><dd><ol><li v-for="s in guide.steps" :key="s">{{ s }}</li></ol></dd></div>
        <div><dt>Rules and feedback</dt><dd><ul><li v-for="r in guide.rules" :key="r">{{ r }}</li></ul></dd></div>
      </dl>
    </div>
  </details>
</template>
