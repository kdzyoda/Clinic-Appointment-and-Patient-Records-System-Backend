<script setup lang="ts">
import { X } from '@lucide/vue'

const props = withDefaults(defineProps<{ open: boolean; title: string; subtitle?: string; size?: 'md' | 'lg' | 'xl'; guide?: string }>(), { size: 'md' })
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLElement | null>(null)
const titleId = useId()

watch(() => props.open, async (v) => {
  if (v) {
    await nextTick()
    dialog.value?.focus()
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = ''
  }
}, { immediate: true })
onBeforeUnmount(() => { document.body.style.overflow = '' })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop" @mousedown.self="emit('close')" @keydown.esc="emit('close')">
      <section ref="dialog" class="modal" :class="`modal-${size}`" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
        <header class="modal-head">
          <div>
            <p class="eyebrow">CliniQ workspace</p>
            <h2 :id="titleId">{{ title }}</h2>
            <p v-if="subtitle" class="muted">{{ subtitle }}</p>
          </div>
          <button type="button" class="icon-btn" aria-label="Close dialog" @click="emit('close')"><X :size="18" /></button>
        </header>
        <div class="modal-body">
          <ScreenGuide v-if="guide" :id="guide" />
          <slot />
        </div>
        <footer v-if="$slots.footer" class="modal-foot"><slot name="footer" /></footer>
      </section>
    </div>
  </Teleport>
</template>
