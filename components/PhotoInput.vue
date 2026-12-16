<script setup lang="ts">
// Patient photo: upload a file or capture with the camera. Result is a square JPEG data URL.
import { Camera, ImagePlus, Trash2 } from '@lucide/vue'

const photo = defineModel<string | null>({ default: null })
const error = ref('')
const camera = ref(false)
const video = ref<HTMLVideoElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
let stream: MediaStream | null = null
const SIZE = 360

function stop() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  camera.value = false
}
onBeforeUnmount(stop)

function toSquare(source: CanvasImageSource, w: number, h: number): string {
  const side = Math.min(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  canvas.getContext('2d')!.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE)
  return canvas.toDataURL('image/jpeg', 0.85)
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = ''
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { error.value = 'Use a JPG, PNG, or WebP image.'; return }
  if (file.size > 5 * 1024 * 1024) { error.value = 'The photo must be 5 MB or smaller.'; return }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    photo.value = toSquare(img, img.naturalWidth, img.naturalHeight)
  } catch {
    error.value = 'That image could not be read. Try another photo.'
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function openCamera() {
  error.value = ''
  if (!navigator.mediaDevices?.getUserMedia) { error.value = 'This browser cannot open the camera. Upload a photo instead.'; return }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
    camera.value = true
    await nextTick()
    if (video.value) { video.value.srcObject = stream; await video.value.play() }
  } catch {
    stop()
    error.value = 'Camera access was blocked. Allow it in the browser or upload a photo instead.'
  }
}
function snap() {
  const v = video.value
  if (!v || !v.videoWidth) return
  photo.value = toSquare(v, v.videoWidth, v.videoHeight)
  stop()
}
</script>

<template>
  <div class="photo-field">
    <div class="photo-preview">
      <video v-show="camera" ref="video" playsinline muted></video>
      <img v-if="!camera && photo" :src="photo" alt="Selected patient photo" />
      <span v-else-if="!camera" class="photo-empty"><Camera :size="28" aria-hidden="true" /></span>
    </div>
    <div class="photo-actions">
      <strong>Patient photo</strong>
      <small class="muted">Optional. Helps staff pick the right patient. JPG, PNG, or WebP, up to 5 MB.</small>
      <div v-if="!camera" class="photo-btns">
        <button type="button" class="btn btn-secondary btn-sm" @click="fileInput?.click()"><ImagePlus :size="15" aria-hidden="true" /> Upload photo</button>
        <button type="button" class="btn btn-secondary btn-sm" @click="openCamera"><Camera :size="15" aria-hidden="true" /> Take photo</button>
        <button v-if="photo" type="button" class="btn btn-ghost btn-sm" @click="photo = null"><Trash2 :size="15" aria-hidden="true" /> Remove</button>
      </div>
      <div v-else class="photo-btns">
        <button type="button" class="btn btn-primary btn-sm" @click="snap">Capture photo</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="stop">Cancel</button>
      </div>
      <input ref="fileInput" type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" tabindex="-1" aria-label="Upload patient photo" @change="onFile" />
      <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>
