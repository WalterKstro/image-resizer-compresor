<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { renderFilename } from '@shared/filenamePrefix'
import ProfileSelector from './ProfileSelector.vue'
import ProfileForm from './ProfileForm.vue'
import ImageTray from './ImageTray.vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import type { ProfileInput } from '../types/profile'

const { profiles, createProfile, updateProfile } = useProfiles()
const { uiStatus, error, progress, failureCount, submit } = useJobSubmission()

const files = ref<File[]>([])
const selectedProfileIds = ref<string[]>([])
const filenamePrefix = ref('')

const selectedProfiles = computed(() =>
  profiles.value.filter((profile) => selectedProfileIds.value.includes(profile.id)),
)

// Live preview of the first output filename. The sequential number is appended
// automatically (see ADR-0005); padding follows the uploaded file count, the
// extension follows the first selected Profile's format (jpg until one is
// picked).
const filenamePreview = computed(() => {
  if (filenamePrefix.value.trim() === '') return ''
  const batchSize = files.value.length || 1
  const format = selectedProfiles.value[0]?.format ?? 'jpeg'
  return renderFilename(filenamePrefix.value, 1, batchSize, format)
})

// --- New / Edit Profile dialog ---------------------------------------------
// Opened from the header's Profiles button and from a card's edit (pencil),
// both through the shared panel state.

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

const isBusy = computed(() => uiStatus.value === 'submitting' || uiStatus.value === 'processing')

const progressPercent = computed(() =>
  progress.value && progress.value.total > 0
    ? Math.round((progress.value.done / progress.value.total) * 100)
    : 0,
)

async function onSubmit() {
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
        <fieldset class="reset-fieldset" :disabled="isBusy">
          <div class="field">
            <label>Profiles</label>
            <ProfileSelector
              v-model:selected-profile-ids="selectedProfileIds"
              :disabled="isBusy"
              @edit="panel.openEdit"
            />
          </div>

          <div class="field">
            <label for="job-filename-prefix">Filename prefix</label>
            <InputText
              id="job-filename-prefix"
              name="filenamePrefix"
              v-model="filenamePrefix"
              placeholder="banner_event_"
              aria-describedby="job-filename-prefix-help"
            />
            <small id="job-filename-prefix-help" class="field-help">
              A sequential number is appended automatically.
              <span v-if="filenamePreview" class="filename-preview" data-testid="filename-preview">
                → {{ filenamePreview }}
              </span>
            </small>
          </div>
        </fieldset>

        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

        <ProgressBar
          v-if="uiStatus === 'processing' && progress"
          class="job-progress"
          :value="progressPercent"
        >
          {{ progress.done }} of {{ progress.total }} done
        </ProgressBar>

        <div v-if="uiStatus === 'completed'" class="job-result">
          <Message severity="success" :closable="false">
            Job complete — your download should start automatically.
          </Message>
          <Message v-if="failureCount && failureCount > 0" severity="warn" :closable="false">
            {{ failureCount }} image/Profile
            {{ failureCount === 1 ? 'combination' : 'combinations' }} failed — see _failures.txt in
            the download for details.
          </Message>
        </div>

        <Button
          type="submit"
          :disabled="isBusy"
          :label="uiStatus === 'processing' ? 'Processing…' : 'Process'"
        />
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
.reset-fieldset {
  border: none;
  margin: 0;
  padding: 0;
  min-width: 0;
}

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
  box-shadow: 0 -6px 16px -12px rgb(0 0 0 / 0.25);
}

.job-bar-inner {
  width: 100%;
  max-width: var(--app-max-width);
  margin: 0 auto;
  padding: 1rem var(--app-gutter);
}

.field-help {
  color: var(--p-text-muted-color, var(--p-text-color));
}

.filename-preview {
  font-family: var(--p-font-family-mono, monospace);
  white-space: nowrap;
}

.job-progress,
.job-result {
  margin-top: 1rem;
}

.job-result {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
</style>
