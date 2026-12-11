<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ImageTray from './ImageTray.vue'
import ProfileChips from './ProfileChips.vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import { useJobSelection } from '../composables/useJobSelection'
import { filenamePrefixError } from '@shared/filenamePrefix'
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
  downloadAgain,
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

const progressPercent = computed(() =>
  progress.value && progress.value.total > 0
    ? Math.round((progress.value.done / progress.value.total) * 100)
    : 0,
)

// --- Job Result ---------------------------------------------------------------
// What the submitted Job produces, captured at submit time: the light table
// is cleared once the Job completes, but the bar still describes its result.

const submittedJob = ref<{ fileCount: number; kind: string } | null>(null)

const resultLabel = computed(() => {
  if (!submittedJob.value) return ''
  const { fileCount, kind } = submittedJob.value
  return `${fileCount} ${fileCount === 1 ? 'file' : 'files'} · ${kind}`
})

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const availability = computed(() => {
  if (resultExpired.value) return 'No longer on the server. Process the images again to get it.'
  if (expiresAt.value) return `Available until ${timeFormat.format(expiresAt.value)}.`
  return 'The download should have started.'
})

watch(uiStatus, (status) => {
  if (status === 'completed') files.value = []
})

// A rejected or failed Job's message is stale as soon as the Job changes; a
// finished Job's result stays until new images arrive or it is dismissed.
watch([selectedProfileIds, filenamePrefix], () => {
  if (error.value) reset()
})

watch(files, (current) => {
  if (error.value || (uiStatus.value === 'completed' && current.length > 0)) reset()
})

// Cmd+Enter (macOS) or Ctrl+Enter processes the Job from anywhere on the page.
function onKeydown(event: KeyboardEvent) {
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
  const fileCount = files.value.length * selectedProfiles.value.length
  submittedJob.value = {
    fileCount,
    kind: fileCount === 1 ? selectedProfiles.value[0]!.format.toUpperCase() : 'ZIP',
  }
  await submit({
    files: files.value,
    profiles: selectedProfiles.value,
    filenamePrefix: filenamePrefix.value,
  })
}
</script>

<template>
  <form class="job" @submit.prevent="onSubmit">
    <main class="job-canvas">
      <ImageTray v-model:files="files" :disabled="isBusy" />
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
                placeholder="event_"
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
                A number is appended automatically.
              </small>
            </div>
          </div>

          <div class="bar-status" aria-live="polite">
            <div v-if="uiStatus === 'completed'" class="job-result" data-testid="job-result">
              <i class="pi pi-check-circle job-result-icon" aria-hidden="true" />
              <div class="job-result-text">
                <strong>Done · {{ resultLabel }}</strong>
                <span v-if="failureCount && failureCount > 0" class="job-result-warn">
                  {{ failureCount }} image/Profile
                  {{ failureCount === 1 ? 'combination' : 'combinations' }} failed — see
                  _failures.txt in the download.
                </span>
                <span class="bar-muted">{{ availability }}</span>
              </div>
              <Button
                v-if="downloadUrl"
                type="button"
                class="download-again"
                label="Download again"
                icon="pi pi-download"
                severity="secondary"
                outlined
                size="small"
                @click="downloadAgain()"
              />
              <Button
                type="button"
                icon="pi pi-times"
                severity="secondary"
                text
                rounded
                size="small"
                aria-label="Dismiss result"
                @click="reset()"
              />
            </div>

            <div v-else-if="isBusy" class="job-progress">
              <ProgressBar
                :value="progress ? progressPercent : undefined"
                :mode="progress ? 'determinate' : 'indeterminate'"
                :show-value="false"
              />
              <span class="bar-muted">
                {{ progress ? `${progress.done} of ${progress.total} done` : 'Uploading…' }}
              </span>
            </div>

            <p v-else-if="error" class="job-error" role="alert">
              <i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ error }}
            </p>

            <p v-else-if="summary && !blocker" class="job-summary" data-testid="job-summary">
              {{ summary }}
            </p>

            <p v-else class="bar-muted" data-testid="job-hint">{{ blocker }}</p>
          </div>

          <Button
            type="submit"
            class="process-button"
            :label="uiStatus === 'processing' ? 'Processing…' : 'Process'"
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

.job-result {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  text-align: left;
}

.job-result-icon {
  font-size: 1.375rem;
  color: var(--p-primary-color);
}

.job-result-text {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.job-result-warn {
  font-size: 0.875rem;
  color: var(--p-message-warn-color, var(--p-text-color));
}

.download-again {
  flex: none;
  text-decoration: none;
  white-space: nowrap;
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
}
</style>
