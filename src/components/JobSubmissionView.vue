<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ImageTray from './ImageTray.vue'
import ProfileChips from './ProfileChips.vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import { useJobSelection } from '../composables/useJobSelection'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import { filenamePrefixError, renderFilename, renderZipFilename } from '@shared/filenamePrefix'
import { filenamePreviews, outputSummary, submitBlocker } from '../utils/jobSummary'

// The Job screen: the light table (images) above, the Job bar below. The bar
// shows what the Job will produce, then its progress, then its Job Result.

const { profiles } = useProfiles()
const {
  uiStatus,
  error,
  progress,
  failureCount,
  downloadUrl,
  expiresAt,
  resultExpired,
  resultInfo,
  downloadAgain,
  resume,
  cancel,
  submit,
  reset,
} = useJobSubmission()

const files = ref<File[]>([])
const { selectedProfileIds, filenamePrefix } = useJobSelection()

const selectedProfiles = computed(() =>
  profiles.value.filter((profile) => selectedProfileIds.value.includes(profile.id)),
)

const isBusy = computed(() => uiStatus.value === 'submitting' || uiStatus.value === 'processing')

const summary = computed(() => outputSummary(files.value.length, selectedProfiles.value))
const blocker = computed(() =>
  submitBlocker({
    imageCount: files.value.length,
    profileCount: selectedProfiles.value.length,
    filenamePrefix: filenamePrefix.value,
  }),
)
// An empty prefix is simply not typed yet; anything else that can't be used
// is flagged under the field as it is typed.
const prefixProblem = computed(() =>
  filenamePrefix.value === '' ? null : filenamePrefixError(filenamePrefix.value),
)
const previews = computed(() =>
  filenamePreviews(filenamePrefix.value, files.value.length, selectedProfiles.value),
)

// Shown while the prefix is empty: what a prefix does, in this Job's terms.
const prefixExample = computed(() => {
  const [first] = filenamePreviews('event_', files.value.length, selectedProfiles.value)
  return `e.g. event_ → ${first}`
})

// Next to Process the reason stays short when the prefix field already
// explains the problem.
const statusHint = computed(() =>
  blocker.value && prefixProblem.value ? 'Fix the filename prefix.' : blocker.value,
)

const progressPercent = computed(() =>
  progress.value && progress.value.total > 0
    ? Math.round((progress.value.done / progress.value.total) * 100)
    : 0,
)

// --- Job Result ---------------------------------------------------------------
// The finished Job leads the canvas: its file, what is in it, and how long it
// stays downloadable. The images stay on the light table, dimmed while the
// Job is unchanged, so another Profile is one chip away (PRODUCT.md: repeat
// use beats first use).

const resultTitle = computed(() =>
  resultInfo.value ? `${resultInfo.value.filename} is ready` : 'Your Job is done',
)

const resultContents = computed(() => {
  const info = resultInfo.value
  if (!info) return ''
  const files = `${info.fileCount} ${info.fileCount === 1 ? 'file' : 'files'}`
  return info.kind === 'ZIP'
    ? `${files} · one folder per Profile: ${info.profileNames.join(', ')}`
    : files
})

// The Job's inputs, to tell "the Job just processed" from "a changed Job".
const jobKey = computed(() =>
  JSON.stringify([
    files.value.map((file) => [file.name, file.size, file.lastModified]),
    [...selectedProfileIds.value].sort(),
    filenamePrefix.value,
  ]),
)
const processedKey = ref<string | null>(null)
const isProcessed = computed(
  () => uiStatus.value === 'completed' && processedKey.value === jobKey.value,
)

const processLabel = computed(() => {
  if (uiStatus.value === 'processing') return 'Processing…'
  return isProcessed.value ? 'Process again' : 'Process'
})

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const availability = computed(() => {
  if (resultExpired.value) return 'No longer on the server. Process the images again to get it.'
  if (expiresAt.value) return `Available until ${timeFormat.format(expiresAt.value)}.`
  return 'The download should have started.'
})

// A rejected or failed Job's message is stale as soon as the Job changes; a
// finished Job's result stays until it is dismissed or the next Job starts.
watch([files, selectedProfileIds, filenamePrefix], () => {
  if (error.value) reset()
})

// After a reload, pick up the last Job's result (or progress) again.
onMounted(() => void resume())

// Cmd+Enter (macOS) or Ctrl+Enter processes the Job from anywhere on the page,
// except while the Profiles drawer is open: there it saves the Profile form.
const panel = useProfilesPanel()

function onKeydown(event: KeyboardEvent) {
  if (panel.isOpen.value) return
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    void onSubmit()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const shortcutHint = isMac ? '⌘ Enter' : 'Ctrl Enter'

async function onSubmit() {
  if (blocker.value || isBusy.value) return
  const profilesForJob = selectedProfiles.value
  const fileCount = files.value.length * profilesForJob.length
  const single = fileCount === 1 ? profilesForJob[0]! : null
  processedKey.value = jobKey.value
  await submit(
    { files: files.value, profiles: profilesForJob, filenamePrefix: filenamePrefix.value },
    {
      fileCount,
      kind: single ? single.format.toUpperCase() : 'ZIP',
      // Named as the server names it (server/src/filenamePrefix.ts).
      filename: single
        ? renderFilename(filenamePrefix.value, 1, 1, single.format)
        : renderZipFilename(filenamePrefix.value),
      profileNames: profilesForJob.map((profile) => profile.name.trim()),
    },
  )
}
</script>

<template>
  <form class="job" @submit.prevent="onSubmit">
    <main class="job-canvas">
      <section v-if="uiStatus === 'completed'" class="job-result" data-testid="job-result">
        <i class="pi pi-check-circle job-result-icon" aria-hidden="true" />
        <div class="job-result-text">
          <h2 class="job-result-title">{{ resultTitle }}</h2>
          <p v-if="resultContents" class="job-result-contents">{{ resultContents }}</p>
          <p v-if="failureCount && failureCount > 0" class="job-result-warn">
            {{ failureCount }} image/Profile
            {{ failureCount === 1 ? 'combination' : 'combinations' }} failed — see _failures.txt in
            the download.
          </p>
          <p class="bar-muted">{{ availability }}</p>
        </div>
        <div class="job-result-actions">
          <Button
            v-if="downloadUrl"
            type="button"
            label="Download again"
            icon="pi pi-download"
            severity="secondary"
            outlined
            @click="downloadAgain()"
          />
          <Button
            type="button"
            icon="pi pi-times"
            severity="secondary"
            text
            rounded
            aria-label="Dismiss result"
            @click="reset()"
          />
        </div>
      </section>

      <ImageTray v-model:files="files" :disabled="isBusy" :processed="isProcessed" />
    </main>

    <footer class="job-bar" data-testid="job-bar">
      <div class="job-bar-inner">
        <div class="bar-row">
          <span class="bar-label">Profiles</span>
          <ProfileChips v-model:selected-profile-ids="selectedProfileIds" :disabled="isBusy" />
        </div>

        <div class="bar-row bar-main">
          <div class="bar-prefix">
            <label for="job-filename-prefix" class="bar-label">Filename prefix</label>
            <div class="bar-prefix-input">
              <InputText
                id="job-filename-prefix"
                name="filenamePrefix"
                v-model="filenamePrefix"
                autocomplete="off"
                spellcheck="false"
                aria-describedby="job-filename-prefix-help"
                :invalid="!!prefixProblem"
                :aria-invalid="!!prefixProblem"
                :disabled="isBusy"
              />
              <small v-if="prefixProblem" id="job-filename-prefix-help" class="prefix-problem">
                {{ prefixProblem }}
              </small>
              <small
                v-else-if="previews.length > 0"
                id="job-filename-prefix-help"
                class="filename-preview"
                data-testid="filename-preview"
              >
                → {{ previews.join(' · ') }}
              </small>
              <small v-else id="job-filename-prefix-help" class="bar-muted">
                {{ prefixExample }}
              </small>
            </div>
          </div>

          <div class="bar-status" aria-live="polite">
            <div v-if="isBusy" class="job-progress">
              <ProgressBar
                :value="progress ? progressPercent : undefined"
                :mode="progress ? 'determinate' : 'indeterminate'"
                :show-value="false"
              />
              <span class="bar-muted">
                {{ progress ? `${progress.done} of ${progress.total} done` : 'Uploading…' }}
              </span>
              <Button
                type="button"
                label="Cancel"
                severity="secondary"
                text
                size="small"
                data-testid="cancel-job"
                @click="cancel()"
              />
            </div>

            <p v-else-if="error" class="job-error" role="alert">
              <i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ error }}
            </p>

            <p v-else-if="summary && !blocker" class="job-summary" data-testid="job-summary">
              {{ summary }}
            </p>

            <p v-else class="bar-muted" data-testid="job-hint">{{ statusHint }}</p>
          </div>

          <Button
            type="submit"
            class="process-button"
            :label="processLabel"
            :loading="isBusy"
            :disabled="!!blocker || isBusy"
            aria-keyshortcuts="Meta+Enter Control+Enter"
            v-tooltip.top="blocker || isBusy ? null : shortcutHint"
          />
        </div>
      </div>
    </footer>
  </form>
</template>

<style scoped>
.job {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.job-canvas {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--app-max-width);
  margin: 0 auto;
  padding: 0.5rem var(--app-gutter) 2rem;
}

.job-bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  background: var(--p-content-background);
  border-top: 1px solid var(--p-content-border-color);
  box-shadow: 0 -8px 20px -16px rgb(0 0 0 / 0.35);
}

.job-bar-inner {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  width: 100%;
  max-width: var(--app-max-width);
  margin: 0 auto;
  padding: 0.875rem var(--app-gutter) 1rem;
}

.bar-row {
  display: flex;
  align-items: center;
  gap: 0.75rem 1rem;
}

.bar-label {
  flex: none;
  min-width: 7.5rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--p-text-muted-color);
}

.bar-main {
  align-items: center;
}

.bar-prefix {
  display: flex;
  align-items: center;
  gap: 0.75rem 1rem;
  flex: none;
}

.bar-prefix-input {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.bar-prefix-input :deep(input) {
  width: 14rem;
}

.filename-preview {
  font-family: var(--p-font-family-mono, ui-monospace, monospace);
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
  white-space: nowrap;
}

.prefix-problem {
  font-size: 0.8125rem;
  color: var(--p-message-error-color, var(--p-red-500));
}

.bar-muted {
  margin: 0;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.bar-status {
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: flex-end;
  text-align: right;
}

.job-summary {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.job-error {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--p-message-error-color, var(--p-red-500));
  font-size: 0.9375rem;
}

.job-progress {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: min(100%, 22rem);
}

.job-progress :deep(.p-progressbar) {
  flex: 1;
  height: 0.5rem;
}

/* Job Result: the focal point of the canvas once a Job is done. */
.job-result {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1.25rem;
  padding: 1.25rem 1.5rem;
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 35%, var(--p-content-border-color));
  border-radius: var(--p-content-border-radius, 6px);
  background: color-mix(in srgb, var(--p-primary-color) 7%, var(--p-content-background));
}

.job-result-icon {
  font-size: 1.75rem;
  color: var(--p-primary-color);
  margin-top: 0.15rem;
}

.job-result-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.job-result-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.job-result-contents {
  margin: 0;
}

.job-result-warn {
  margin: 0;
  font-size: 0.875rem;
  color: var(--p-message-warn-color, var(--p-text-color));
}

.job-result-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.5rem;
}

.process-button {
  flex: none;
  min-width: 8rem;
}

@media (max-width: 52rem) {
  /* On a phone a pinned bar would cover half the light table. */
  .job-bar {
    position: static;
  }

  .bar-row,
  .bar-main,
  .bar-prefix {
    flex-wrap: wrap;
  }

  .bar-label {
    min-width: 0;
    width: 100%;
  }

  .bar-prefix,
  .bar-status {
    width: 100%;
    flex: 1 1 100%;
    justify-content: flex-start;
    text-align: left;
  }

  .bar-prefix-input,
  .bar-prefix-input :deep(input) {
    width: 100%;
  }

  .process-button {
    width: 100%;
  }

  .job-result {
    flex-wrap: wrap;
  }

  .job-result-actions {
    width: 100%;
  }
}
</style>
