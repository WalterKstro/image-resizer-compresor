<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ImageTray from './ImageTray.vue'
import ProfileChips from './ProfileChips.vue'
import ProfileForm from './ProfileForm.vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import { filenamePreviews, outputSummary, submitBlocker } from '../utils/jobSummary'
import type { ProfileInput } from '../types/profile'

// The Job screen: the light table (images) above, the Job bar below. The bar
// shows what the Job will produce, then its progress, then its Job Result.

const { profiles, createProfile, updateProfile } = useProfiles()
const { uiStatus, error, progress, failureCount, downloadUrl, submit, reset } = useJobSubmission()

const files = ref<File[]>([])
const selectedProfileIds = ref<string[]>([])
const filenamePrefix = ref('')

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

// --- New / Edit Profile dialog ---------------------------------------------
// Opened from the header's Profiles button and the Job bar, both through the
// shared panel state.

const panel = useProfilesPanel()
const dialogError = ref<string | null>(null)

const dialogOpen = computed({
  get: () => panel.isOpen.value,
  set: (open) => {
    if (!open) closeDialog()
  },
})

watch(panel.isOpen, () => {
  dialogError.value = null
})

function closeDialog() {
  panel.close()
  dialogError.value = null
}

function onDialogSubmit(input: ProfileInput) {
  const editing = panel.editing.value
  if (editing) {
    const result = updateProfile(editing.id, input)
    if (!result.ok) {
      dialogError.value = result.error
      return
    }
  } else {
    const result = createProfile(input)
    if (!result.ok) {
      dialogError.value = result.error
      return
    }
    // Select the just-created Profile so it's part of this Job right away.
    selectedProfileIds.value = [...selectedProfileIds.value, result.profile.id]
  }
  closeDialog()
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
                :disabled="isBusy"
              />
              <small
                v-if="previews.length > 0"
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
                <span v-else class="bar-muted">The download should have started.</span>
              </div>
              <Button
                v-if="downloadUrl"
                as="a"
                :href="downloadUrl"
                download
                label="Download again"
                icon="pi pi-download"
                severity="secondary"
                outlined
                size="small"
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
          />
        </div>
      </div>
    </footer>
  </form>

  <Dialog
    v-model:visible="dialogOpen"
    modal
    :header="panel.editing.value ? 'Edit Profile' : 'New Profile'"
    :style="{ width: '30rem' }"
  >
    <ProfileForm
      :initial-value="panel.editing.value"
      :error="dialogError"
      :submit-label="panel.editing.value ? 'Save' : 'Create Profile'"
      :show-cancel="true"
      @submit="onDialogSubmit"
      @cancel="closeDialog"
    />
  </Dialog>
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

.process-button {
  flex: none;
  min-width: 8rem;
}

@media (max-width: 52rem) {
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
