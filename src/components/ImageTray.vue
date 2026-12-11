<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { canPreviewInBrowser, formatBytes } from '../utils/jobSummary'

// The light table: every image of the next Job, as thumbnails. Images arrive
// through the picker or by dropping them anywhere on the window.

const files = defineModel<File[]>('files', { required: true })
// `processed`: these images are exactly the Job that just finished.
// `partial`: some of its outputs failed, so no image is ticked as done.
const props = defineProps<{ disabled?: boolean; processed?: boolean; partial?: boolean }>()

// Server defaults (server/src/config.ts). An operator may raise them, so
// these only warn; the server has the final word.
const DEFAULT_MAX_FILE_COUNT = 200
const DEFAULT_MAX_FILE_SIZE = 50 * 1024 * 1024

const input = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)

// --- Thumbnails --------------------------------------------------------------

const objectUrls = new Map<File, string>()

function urlFor(file: File): string {
  let url = objectUrls.get(file)
  if (!url) {
    url = URL.createObjectURL(file)
    objectUrls.set(file, url)
  }
  return url
}

function extensionOf(file: File): string {
  const match = /\.([a-z0-9]+)$/i.exec(file.name)
  return (match?.[1] ?? file.type.replace('image/', '') ?? '').toUpperCase()
}

const thumbs = computed(() =>
  files.value.map((file, index) => ({
    key: `${index}:${file.name}:${file.size}:${file.lastModified}`,
    file,
    src: canPreviewInBrowser(file) ? urlFor(file) : null,
    extension: extensionOf(file),
  })),
)

// Release the object URL of every image that left the tray.
watch(files, (current) => {
  const kept = new Set(current)
  for (const [file, url] of objectUrls) {
    if (!kept.has(file)) {
      URL.revokeObjectURL(url)
      objectUrls.delete(file)
    }
  }
})

onBeforeUnmount(() => {
  for (const url of objectUrls.values()) URL.revokeObjectURL(url)
  objectUrls.clear()
})

const totalSize = computed(() => files.value.reduce((sum, file) => sum + file.size, 0))
const countLabel = computed(
  () =>
    `${files.value.length} ${files.value.length === 1 ? 'image' : 'images'} · ${formatBytes(totalSize.value)}`,
)

const limitWarning = computed(() => {
  if (files.value.length > DEFAULT_MAX_FILE_COUNT) {
    return `More than ${DEFAULT_MAX_FILE_COUNT} images: the server rejects this by default.`
  }
  const oversized = files.value.filter((file) => file.size > DEFAULT_MAX_FILE_SIZE).length
  if (oversized > 0) {
    return `${oversized} ${oversized === 1 ? 'image is' : 'images are'} over 50 MB: the server rejects this by default.`
  }
  return null
})

// --- Adding and removing -------------------------------------------------------

const isImageFile = (file: File) =>
  file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name)

// The same file chosen twice would be processed twice; it is skipped instead.
const fileKey = (file: File) => `${file.name}\u0000${file.size}\u0000${file.lastModified}`
const duplicatesSkipped = ref(0)

function addFiles(incoming: Iterable<File>) {
  if (props.disabled) return
  const seen = new Set(files.value.map(fileKey))
  const images: File[] = []
  let skipped = 0
  for (const file of incoming) {
    if (!isImageFile(file)) continue
    const key = fileKey(file)
    if (seen.has(key)) {
      skipped++
      continue
    }
    seen.add(key)
    images.push(file)
  }
  duplicatesSkipped.value = skipped
  if (images.length > 0) cleared.value = []
  if (images.length > 0) files.value = [...files.value, ...images]
}

function openPicker() {
  if (!props.disabled) input.value?.click()
}

function onInputChange(event: Event) {
  const target = event.target as HTMLInputElement
  addFiles(target.files ?? [])
  // Let the same file be chosen again after it was removed.
  target.value = ''
}

function removeAt(index: number) {
  files.value = files.value.filter((_, i) => i !== index)
}

// The note is about the last add; once the Job starts it is old news.
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) duplicatesSkipped.value = 0
  },
)

// Clear all can be undone until new images arrive: no confirm dialog, but
// a misclick on 50 images costs one click to fix.
const cleared = ref<File[]>([])

function clearAll() {
  cleared.value = files.value
  files.value = []
  duplicatesSkipped.value = 0
}

function undoClear() {
  files.value = cleared.value
  cleared.value = []
}

// --- Window-wide drop target ---------------------------------------------------

function carriesFiles(event: DragEvent) {
  return event.dataTransfer?.types ? [...event.dataTransfer.types].includes('Files') : true
}

// Always claim a file drag, even while disabled: otherwise the browser opens
// the dropped file in this tab and the Job on screen is lost.
function onDragOver(event: DragEvent) {
  if (!carriesFiles(event)) return
  event.preventDefault()
  if (!props.disabled) isDragging.value = true
}

function onDragLeave(event: DragEvent) {
  // relatedTarget is null only when the pointer leaves the window.
  if (event.relatedTarget === null) isDragging.value = false
}

function onDrop(event: DragEvent) {
  event.preventDefault()
  isDragging.value = false
  addFiles(event.dataTransfer?.files ?? [])
}

onMounted(() => {
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop)
})

onBeforeUnmount(() => {
  window.removeEventListener('dragover', onDragOver)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('drop', onDrop)
})
</script>

<template>
  <section
    class="image-tray"
    :data-dragging="isDragging"
    :data-empty="files.length === 0"
    :data-processed="!!processed"
  >
    <input
      ref="input"
      class="visually-hidden"
      type="file"
      name="images"
      multiple
      accept="image/*,.heic,.heif"
      data-testid="job-file-input"
      tabindex="-1"
      @change="onInputChange"
    />

    <p
      v-if="files.length === 0 && cleared.length > 0"
      class="cleared-note"
      role="status"
      data-testid="cleared-note"
    >
      Cleared {{ cleared.length }} {{ cleared.length === 1 ? 'image' : 'images' }}.
      <Button
        label="Undo"
        icon="pi pi-undo"
        severity="secondary"
        text
        size="small"
        data-testid="undo-clear"
        :disabled="disabled"
        @click="undoClear"
      />
    </p>

    <button
      v-if="files.length === 0"
      type="button"
      class="drop-zone"
      :disabled="disabled"
      @click="openPicker"
    >
      <i class="pi pi-images drop-zone-icon" aria-hidden="true" />
      <span class="drop-zone-title">Drop images here</span>
      <span class="drop-zone-sub">or click to choose files</span>
      <span class="drop-zone-hint"
        >JPEG, PNG, WebP, GIF or HEIC · up to 200 images, 50 MB each</span
      >
    </button>

    <template v-else>
      <div class="tray-toolbar">
        <span class="tray-count">
          {{ countLabel
          }}<span v-if="processed" class="tray-processed">
            · {{ partial ? 'processed, some outputs failed' : 'processed' }}</span
          >
        </span>
        <Button
          :disabled="disabled"
          label="Clear all"
          severity="secondary"
          text
          size="small"
          data-testid="clear-images"
          @click="clearAll"
        />
      </div>

      <p
        v-if="duplicatesSkipped > 0"
        class="tray-note"
        role="status"
        data-testid="duplicates-skipped"
      >
        {{ duplicatesSkipped }} {{ duplicatesSkipped === 1 ? 'image was' : 'images were' }} already
        here and {{ duplicatesSkipped === 1 ? 'was' : 'were' }} skipped.
      </p>
      <p v-if="limitWarning" class="tray-warning" role="status">
        <i class="pi pi-exclamation-triangle" aria-hidden="true" /> {{ limitWarning }}
      </p>

      <ul class="thumb-grid">
        <li
          v-for="(thumb, index) in thumbs"
          :key="thumb.key"
          class="thumb"
          data-testid="image-thumb"
          :title="thumb.file.name"
        >
          <img
            v-if="thumb.src"
            :src="thumb.src"
            :alt="thumb.file.name"
            loading="lazy"
            decoding="async"
          />
          <div v-else class="thumb-card">
            <span class="thumb-card-ext">{{ thumb.extension }}</span>
            <span class="thumb-card-name">{{ thumb.file.name }}</span>
          </div>
          <span class="thumb-seq" :title="`Output number ${index + 1}`">{{ index + 1 }}</span>
          <span v-if="thumb.src" class="thumb-caption">{{ thumb.file.name }}</span>
          <span
            v-if="processed && !partial"
            class="thumb-done"
            data-testid="thumb-done"
            aria-hidden="true"
          >
            <i class="pi pi-check" />
          </span>
          <Button
            v-if="!disabled"
            class="thumb-remove"
            icon="pi pi-times"
            severity="secondary"
            rounded
            size="small"
            :aria-label="`Remove ${thumb.file.name}`"
            @click="removeAt(index)"
          />
        </li>
        <li class="thumb thumb-add">
          <button
            type="button"
            class="thumb-add-button"
            :disabled="disabled"
            aria-label="Add images"
            @click="openPicker"
          >
            <i class="pi pi-plus" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.image-tray {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  flex: 1;
  min-height: 0;
  border-radius: var(--p-content-border-radius, 6px);
  outline: 2px dashed transparent;
  outline-offset: 6px;
  transition: outline-color 0.15s ease-out;
}

.image-tray[data-dragging='true'] {
  outline-color: var(--p-primary-color);
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Empty state ---------------------------------------------------------------- */

.drop-zone {
  flex: 1;
  min-height: 18rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  padding: 2rem;
  font: inherit;
  color: var(--p-text-color);
  background: var(--p-content-background);
  border: 1.5px dashed color-mix(in srgb, var(--p-text-muted-color) 45%, transparent);
  border-radius: var(--p-content-border-radius, 6px);
  cursor: pointer;
  transition:
    border-color 0.15s ease-out,
    background-color 0.15s ease-out;
}

.drop-zone:hover:not(:disabled),
.image-tray[data-dragging='true'] .drop-zone {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 5%, var(--p-content-background));
}

.drop-zone:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}

.drop-zone-icon {
  font-size: 2.25rem;
  color: var(--p-primary-color);
  margin-bottom: 0.5rem;
}

.drop-zone-title {
  font-size: 1.375rem;
  font-weight: 600;
}

.drop-zone-sub {
  color: var(--p-text-muted-color);
}

.drop-zone-hint {
  margin-top: 1rem;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

/* Loaded state --------------------------------------------------------------- */

.tray-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.tray-count {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.tray-processed {
  font-weight: 400;
  color: var(--p-text-muted-color);
}

/* The output files are numbered in this order (ADR-0005). */
.thumb-seq {
  position: absolute;
  left: 0.375rem;
  top: 0.375rem;
  min-width: 1.375rem;
  padding: 0.1rem 0.375rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
  color: var(--p-text-color);
  background: color-mix(in srgb, var(--p-content-background) 85%, transparent);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
}

/* Processed: a check per image, not a dimmed (disabled-looking) table. */
.thumb-done {
  position: absolute;
  right: 0.375rem;
  bottom: 0.375rem;
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  font-size: 0.75rem;
  color: var(--p-primary-contrast-color);
  background: var(--p-primary-color);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
}

.thumb-caption {
  position: absolute;
  inset: auto 0 0;
  padding: 1.25rem 0.5rem 0.375rem;
  font-size: 0.75rem;
  color: #fff;
  background: linear-gradient(transparent, rgb(0 0 0 / 0.6));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0;
  transition: opacity 0.12s ease-out;
}

.thumb:hover .thumb-caption,
.thumb:focus-within .thumb-caption {
  opacity: 1;
}

.cleared-note {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.tray-note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.tray-warning {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--p-message-warn-color, var(--p-text-color));
}

.thumb-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
  gap: 0.75rem;
}

.thumb {
  position: relative;
  aspect-ratio: 1;
  border-radius: var(--p-content-border-radius, 6px);
  overflow: hidden;
  background: var(--p-content-hover-background);
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.thumb-card {
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  /* Room on top for the sequence number. */
  padding: 2.125rem 0.625rem 0.625rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: inherit;
}

.thumb-card-ext {
  align-self: flex-start;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  background: color-mix(in srgb, var(--p-primary-color) 16%, transparent);
}

.thumb-card-name {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  overflow-wrap: anywhere;
  line-height: 1.3;
}

.thumb-remove {
  position: absolute;
  top: 0.375rem;
  right: 0.375rem;
  opacity: 0;
  transition: opacity 0.12s ease-out;
}

.thumb:hover .thumb-remove,
.thumb-remove:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .thumb-remove {
    opacity: 1;
  }
}

.thumb-add {
  background: none;
}

.thumb-add-button {
  width: 100%;
  height: 100%;
  font-size: 1.25rem;
  color: var(--p-text-muted-color);
  background: none;
  border: 1.5px dashed color-mix(in srgb, var(--p-text-muted-color) 45%, transparent);
  border-radius: inherit;
  cursor: pointer;
  transition:
    border-color 0.15s ease-out,
    color 0.15s ease-out;
}

.thumb-add-button:hover:not(:disabled) {
  border-color: var(--p-primary-color);
  color: var(--p-primary-color);
}

.thumb-add-button:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
