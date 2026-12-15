<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { PROFILE_FORMATS, type ProfileFormat } from '../types/profile'
import ImageTray from './ImageTray.vue'
import ProfileChips from './ProfileChips.vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import { useJobSelection } from '../composables/useJobSelection'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import { filenamePrefixError, renderFilename, renderZipFilename } from '@shared/filenamePrefix'
import { filenamePreviews, formatBytes, outputSummary, submitBlocker } from '../utils/jobSummary'

// The Job screen: the light table (images) above, the Job bar below. The bar
// shows what the Job will produce, then its progress, then its Job Result.

const { profiles } = useProfiles()
const {
  uiStatus,
  error,
  progress,
  uploadProgress,
  failureCount,
  downloadUrl,
  expiresAt,
  resultExpired,
  resultInfo,
  hasResult,
  downloadAgain,
  dismissResult,
  resume,
  cancel,
  submit,
  reset,
} = useJobSubmission()

const files = ref<File[]>([])
const { selectedProfileIds, filenamePrefix } = useJobSelection()

const quick = ref(false)
const format = ref<ProfileFormat>('webp')
const isPng = computed(() => format.value === 'png')
const customLevel = ref(false)
const level = ref(80)

// PNG effort and lossy quality have different meanings.
watch(isPng, () => {
  customLevel.value = false
  level.value = 80
})

const outputs = computed(() => {
  if (quick.value) {
    return [
      {
        name: format.value.toUpperCase(),
        originalSize: true as const,
        format: format.value,
        ...(customLevel.value ? { compressionLevel: level.value } : {}),
      },
    ]
  }
  return profiles.value.filter((profile) => selectedProfileIds.value.includes(profile.id))
})

const isBusy = computed(() => uiStatus.value === 'submitting' || uiStatus.value === 'processing')

const summary = computed(() => outputSummary(files.value.length, outputs.value))
const blocker = computed(() =>
  submitBlocker({
    imageCount: files.value.length,
    profileCount: outputs.value.length,
    filenamePrefix: filenamePrefix.value,
    profileNames: outputs.value.map((profile) => profile.name),
  }),
)
// An empty prefix is simply not typed yet; anything else that can't be used
// is flagged under the field as it is typed.
const prefixProblem = computed(() =>
  filenamePrefix.value === '' ? null : filenamePrefixError(filenamePrefix.value),
)
const previews = computed(() =>
  filenamePreviews(filenamePrefix.value, files.value.length, outputs.value),
)

// Up to three paths, so the line stays one line with many Profiles.
const PREVIEW_LIMIT = 3
const previewText = computed(() => {
  const shown = previews.value.slice(0, PREVIEW_LIMIT)
  const more = previews.value.length - shown.length
  return `→ ${shown.join(' · ')}${more > 0 ? ` · +${more} more` : ''}`
})

// Shown while the prefix is empty: what a prefix does, in this Job's terms.
const prefixExample = computed(() => {
  const [first] = filenamePreviews('event_', files.value.length, outputs.value)
  return `e.g. event_ → ${first}`
})

// Next to Process the reason stays short when the prefix field already
// explains the problem.
const statusHint = computed(() =>
  blocker.value && prefixProblem.value ? 'Fix the filename prefix.' : blocker.value,
)

// Uploading, then processing: each phase fills the bar in its own terms.
const progressPercent = computed(() => {
  if (progress.value && progress.value.total > 0) {
    return Math.round((progress.value.done / progress.value.total) * 100)
  }
  const sent = uploadProgress.value
  return sent && sent.total > 0 ? Math.round((sent.loaded / sent.total) * 100) : 0
})
const hasProgress = computed(() => progress.value !== null || uploadProgress.value !== null)

const progressLabel = computed(() => {
  if (progress.value) return `${progress.value.done} of ${progress.value.total} outputs done`
  const sent = uploadProgress.value
  if (!sent) return 'Uploading…'
  if (sent.loaded >= sent.total) return 'Uploaded, starting…'
  return `Uploading ${formatBytes(sent.loaded)} of ${formatBytes(sent.total)}`
})

// The prefix is remembered across Jobs (the owner's choice), so a new Job can
// quietly produce the same filenames as the last one: say so.
const prefixReused = computed(
  () =>
    !isProcessed.value &&
    !prefixProblem.value &&
    filenamePrefix.value !== '' &&
    resultInfo.value?.filenamePrefix === filenamePrefix.value,
)

// A partial Job Result: some image/Profile outputs failed.
const partialResult = computed(() => (failureCount.value ?? 0) > 0)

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
  if (info.kind !== 'ZIP') return files
  if (info.originalSize) return `${files} · Original dimensions`
  const folders = info.profileNames.length
  return `${files} in ${folders} Profile ${folders === 1 ? 'folder' : 'folders'}`
})

const resultFolders = computed(() =>
  resultInfo.value?.kind === 'ZIP'
    ? `Folders: ${resultInfo.value.profileNames.join(' · ')}`
    : undefined,
)

// The Job's inputs, to tell "the Job just processed" from "a changed Job".
const jobKey = computed(() =>
  JSON.stringify([
    files.value.map((file) => [file.name, file.size, file.lastModified]),
    // Settings too: editing a selected Profile makes it a different Job.
    outputs.value.map((profile) => JSON.stringify(profile)).sort(),
    filenamePrefix.value,
  ]),
)
const processedKey = ref<string | null>(null)
const isProcessed = computed(
  () => uiStatus.value === 'completed' && processedKey.value === jobKey.value,
)

const processLabel = computed(() => {
  if (isBusy.value) return 'Processing…'
  return isProcessed.value ? 'Process again' : 'Process'
})

// The last Job's result, once the Job on screen has changed: still
// downloadable from the top of the canvas until dismissed.
const showLastResult = computed(() => hasResult.value && !isProcessed.value)

// On a narrow screen the bar can sit below the fold: bring the result into
// view when the Job completes.
const resultEl = ref<HTMLElement | null>(null)
watch(uiStatus, async (status) => {
  if (status !== 'completed') return
  await nextTick()
  resultEl.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
})

// --- Cancelling ----------------------------------------------------------------
// A short confirmation that the cancel took, until the Job changes.

const notice = ref<string | null>(null)

async function onCancel() {
  if (await cancel()) notice.value = 'Job cancelled. Nothing was kept.'
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const availability = computed(() => {
  if (resultExpired.value) return 'No longer on the server. Process the images again to get it.'
  if (expiresAt.value) return `Available until ${timeFormat.format(expiresAt.value)}.`
  return 'The download should have started.'
})

// A rejected or failed Job's message is stale as soon as the Job changes; a
// finished Job's result stays until it is dismissed or the next Job starts.
watch(jobKey, () => {
  if (error.value) reset()
  notice.value = null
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
  notice.value = null
  const profilesForJob = outputs.value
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
      originalSize: quick.value,
      profileNames: profilesForJob.map((profile) => profile.name.trim()),
      filenamePrefix: filenamePrefix.value,
    },
  )
}
</script>

<template>
  <form class="job" @submit.prevent="onSubmit">
    <main class="job-canvas">
      <section v-if="showLastResult" class="last-result" data-testid="last-result">
        <i class="pi pi-check-circle last-result-icon" aria-hidden="true" />
        <p class="last-result-text">
          <strong>Last Job: {{ resultInfo?.filename ?? 'done' }}</strong>
          <span class="bar-muted">
            · <template v-if="resultContents">{{ resultContents }} · </template
            >{{ availability }}</span
          >
        </p>
        <Button
          v-if="downloadUrl"
          type="button"
          label="Download"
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
          @click="dismissResult()"
        />
      </section>

      <ImageTray
        v-model:files="files"
        :disabled="isBusy"
        :processed="isProcessed"
        :partial="isProcessed && partialResult"
      />
    </main>

    <footer class="job-bar" data-testid="job-bar">
      <div class="job-bar-inner">
        <div
          v-if="isProcessed"
          ref="resultEl"
          class="job-result bar-result"
          data-testid="job-result"
        >
          <i class="pi pi-check-circle job-result-icon" aria-hidden="true" />
          <div class="job-result-text">
            <strong class="job-result-title">{{ resultTitle }}</strong>
            <span class="bar-muted">
              <template v-if="resultContents">{{ resultContents }} · </template>{{ availability }}
            </span>
            <span
              v-if="resultFolders"
              class="job-result-folders"
              data-testid="result-folders"
              :title="resultFolders"
              >{{ resultFolders }}</span
            >
            <span v-if="partialResult" class="job-result-warn">
              {{ failureCount }} {{ failureCount === 1 ? 'output' : 'outputs' }} failed — the ZIP
              lists {{ failureCount === 1 ? 'it' : 'them' }} in _failures.txt.
            </span>
          </div>
          <Button
            v-if="downloadUrl"
            type="button"
            label="Download"
            icon="pi pi-download"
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
            @click="dismissResult()"
          />
        </div>

        <div class="bar-row mode-row">
          <span class="bar-label">Mode</span>
          <div class="mode-switch" role="group" aria-label="Processing mode">
            <button type="button" :aria-pressed="!quick" :disabled="isBusy" @click="quick = false">
              Use profiles
            </button>
            <button type="button" :aria-pressed="quick" :disabled="isBusy" @click="quick = true">
              Convert &amp; compress
            </button>
          </div>
          <small class="bar-muted" :class="{ 'profile-hint': !quick }">{{
            quick
              ? 'Keep each image’s original dimensions. No profile needed.'
              : 'Resize with one or more saved profiles.'
          }}</small>
        </div>

        <div v-if="quick" class="bar-row conversion">
          <label for="conversion-format" class="bar-label">Output format</label>
          <select id="conversion-format" v-model="format" :disabled="isBusy">
            <option v-for="item in PROFILE_FORMATS" :key="item" :value="item">
              {{ item.toUpperCase() }}
            </option>
          </select>
          <label>
            <input type="checkbox" v-model="customLevel" :disabled="isBusy" />
            {{ isPng ? 'Adjust compression' : 'Adjust quality' }}
          </label>
          <label v-if="customLevel">
            <input
              type="range"
              v-model.number="level"
              min="1"
              max="100"
              :aria-label="isPng ? 'Compression' : 'Quality'"
              :disabled="isBusy"
            />
            <output>{{ level }}%</output>
          </label>
          <small class="bar-muted">{{
            isPng
              ? 'Lossless PNG. Higher compression takes longer.'
              : customLevel
                ? 'Lower quality usually means smaller files.'
                : 'Uses the format’s default quality.'
          }}</small>
        </div>
        <div v-else class="bar-row">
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
                {{ previewText }}
              </small>
              <small v-else id="job-filename-prefix-help" class="bar-muted">
                {{ prefixExample }}
              </small>
              <small v-if="prefixReused" class="prefix-reused" data-testid="prefix-reused">
                <i class="pi pi-info-circle" aria-hidden="true" /> Same prefix as your last Job: its
                files have the same names.
              </small>
            </div>
          </div>

          <div class="bar-status" aria-live="polite">
            <div v-if="isBusy" class="job-progress">
              <Button
                type="button"
                label="Cancel"
                icon="pi pi-stop-circle"
                severity="danger"
                text
                size="small"
                data-testid="cancel-job"
                @click="onCancel()"
              />
              <ProgressBar
                :value="hasProgress ? progressPercent : undefined"
                :mode="hasProgress ? 'determinate' : 'indeterminate'"
                :show-value="false"
              />
              <span class="bar-muted">
                {{ progressLabel }}
              </span>
            </div>

            <p v-else-if="error" class="job-error" role="alert">
              <i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ error }}
            </p>

            <p v-else-if="notice" class="bar-muted job-notice" data-testid="job-notice">
              <i class="pi pi-info-circle" aria-hidden="true" /> {{ notice }}
            </p>

            <div v-else class="job-status-text">
              <p v-if="summary" class="job-summary" data-testid="job-summary">{{ summary }}</p>
              <p v-if="blocker" class="bar-muted" data-testid="job-hint">{{ statusHint }}</p>
            </div>
          </div>

          <Button
            type="submit"
            class="process-button"
            :label="processLabel"
            :severity="isProcessed ? 'secondary' : undefined"
            :outlined="isProcessed"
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

.mode-switch {
  display: inline-flex;
  padding: 0.2rem;
  border-radius: 0.6rem;
  background: var(--p-content-hover-background);
}

.mode-switch button {
  padding: 0.5rem 0.75rem;
  border: 0;
  border-radius: 0.4rem;
  background: transparent;
  color: var(--p-text-muted-color);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}

.mode-switch button[aria-pressed='true'] {
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

.mode-switch button:disabled {
  opacity: 0.6;
  cursor: default;
}

.conversion {
  flex-wrap: wrap;
  font-size: 0.875rem;
}

.conversion select {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--p-form-field-border-color);
  border-radius: var(--p-content-border-radius);
  background: var(--p-content-background);
  font: inherit;
  color: inherit;
}

.conversion label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.conversion input {
  margin: 0;
  accent-color: var(--p-primary-color);
}

.conversion output {
  min-width: 3rem;
  font-variant-numeric: tabular-nums;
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

/* Up to two lines; past three Profiles the list ends in "+N more". */
.filename-preview {
  max-width: 34rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
  line-height: 1.4;
  color: var(--p-text-muted-color);
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
}

.prefix-reused {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.75rem;
  color: var(--p-message-warn-color, var(--p-text-muted-color));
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

/* What the Job will produce: the bar's headline. */
.job-summary {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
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

/* Job Result: its own full-width row at the top of the bar, before the
   inputs. The download is the primary action until the Job changes. */
.job-status-text {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.15rem;
}

.job-status-text p {
  margin: 0;
}

.job-result {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.5rem 0.5rem 0.875rem;
  border-radius: var(--p-content-border-radius, 6px);
  background: color-mix(in srgb, var(--p-primary-color) 10%, var(--p-content-background));
  text-align: left;
  min-width: 0;
}

.bar-result .job-result-text {
  flex: 1;
}

.job-result-icon {
  font-size: 1.375rem;
  color: var(--p-primary-color);
}

.job-result-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.job-result-title {
  font-size: 1.0625rem;
  overflow-wrap: anywhere;
}

/* Up to two lines; the full list is in the tooltip when it doesn't fit. */
.job-result-folders {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
}

.job-result-text {
  min-width: 12rem;
}

.job-result :deep(.p-button) {
  flex: none;
}

.job-result-warn {
  font-size: 0.8125rem;
  color: var(--p-message-warn-color, var(--p-text-color));
}

.job-notice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

/* The last Job, once the Job on screen changed: quiet, but one click away. */
.last-result {
  display: flex;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-bottom: 1rem;
  padding: 0.375rem 0.5rem 0.375rem 0.875rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-content-border-radius, 6px);
}

.last-result-icon {
  color: var(--p-primary-color);
}

.last-result-text {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}

.process-button {
  flex: none;
  min-width: 8rem;
}

@media (max-width: 52rem) {
  .mode-row .bar-label,
  .profile-hint {
    display: none;
  }

  .mode-switch {
    width: 100%;
  }

  .mode-switch button {
    flex: 1 0 auto;
    padding-inline: 0.4rem;
  }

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

  .bar-prefix-input {
    min-width: 0;
  }

  .filename-preview {
    max-width: 100%;
  }

  .process-button {
    width: 100%;
  }

  .job-result,
  .last-result {
    flex-wrap: wrap;
    width: 100%;
  }

  .job-result-text {
    flex: 1;
  }

  .job-status-text {
    align-items: flex-start;
  }
}
</style>
