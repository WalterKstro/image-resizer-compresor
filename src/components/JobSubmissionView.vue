<script setup lang="ts">
import { computed, ref } from 'vue'
import { renderFilename } from '@shared/filenamePrefix'
import ProfileSelector from './ProfileSelector.vue'
import ProfileForm from './ProfileForm.vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import type { Profile, ProfileInput } from '../types/profile'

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
// The single place Profiles are created or edited across the app: a generic
// "New Profile" button below Submit Job and the per-card edit (pencil) in
// ProfileSelector both open this same modal.

const dialogOpen = ref(false)
const dialogEditingId = ref<string | null>(null)
const dialogInitialValue = ref<ProfileInput | null>(null)
const dialogError = ref<string | null>(null)

function openCreateDialog() {
  dialogEditingId.value = null
  dialogInitialValue.value = null
  dialogError.value = null
  dialogOpen.value = true
}

function openEditDialog(profile: Profile) {
  dialogEditingId.value = profile.id
  dialogInitialValue.value = profile
  dialogError.value = null
  dialogOpen.value = true
}

function closeDialog() {
  dialogOpen.value = false
  dialogEditingId.value = null
  dialogInitialValue.value = null
  dialogError.value = null
}

function onDialogSubmit(input: ProfileInput) {
  if (dialogEditingId.value) {
    const result = updateProfile(dialogEditingId.value, input)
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

function onFilesSelect(event: { files: File[] }) {
  files.value = event.files
}

function onFilesRemove(event: { files: File[] }) {
  files.value = event.files
}

function onFilesClear() {
  files.value = []
}

async function onSubmit() {
  await submit({
    files: files.value,
    profiles: selectedProfiles.value,
    filenamePrefix: filenamePrefix.value,
  })
}
</script>

<template>
  <form @submit.prevent="onSubmit">
    <fieldset class="reset-fieldset" :disabled="isBusy">
      <div class="field">
        <label>Images</label>
        <FileUpload
          :multiple="true"
          accept="image/*"
          custom-upload
          :auto="false"
          :show-upload-button="false"
          :show-cancel-button="false"
          choose-label="Select images"
          :pt="{ input: { name: 'images', 'data-testid': 'job-file-input' } }"
          @select="onFilesSelect"
          @remove="onFilesRemove"
          @clear="onFilesClear"
        >
          <template #empty>
            <span>Drag images here, or use Select images.</span>
          </template>
        </FileUpload>
      </div>

      <div class="field">
        <label>Profiles</label>
        <ProfileSelector
          v-model:selected-profile-ids="selectedProfileIds"
          :disabled="isBusy"
          @edit="openEditDialog"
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

    <Button
      type="submit"
      :disabled="isBusy"
      :label="uiStatus === 'processing' ? 'Processing…' : 'Submit Job'"
    />
  </form>

  <Button
    type="button"
    label="New Profile"
    icon="pi pi-plus"
    severity="secondary"
    class="new-profile-button"
    :disabled="isBusy"
    @click="openCreateDialog"
  />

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
      {{ failureCount }} image/Profile {{ failureCount === 1 ? 'combination' : 'combinations' }} failed
      — see _failures.txt in the download for details.
    </Message>
  </div>

  <Dialog
    v-model:visible="dialogOpen"
    modal
    :header="dialogEditingId ? 'Edit Profile' : 'New Profile'"
    :style="{ width: '30rem' }"
  >
    <ProfileForm
      :initial-value="dialogInitialValue"
      :error="dialogError"
      :submit-label="dialogEditingId ? 'Save' : 'Create Profile'"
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

.new-profile-button {
  margin-top: 0.75rem;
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
