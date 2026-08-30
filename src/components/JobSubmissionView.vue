<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import { DEFAULT_PAD_COLOR, FIT_MODES, type FitMode, type ProfileFormat } from '../types/profile'

const { profiles, createProfile } = useProfiles()
const { uiStatus, error, progress, failureCount, submittedOpenProfile, submit } = useJobSubmission()

const FORMAT_OPTIONS = (['jpeg', 'png', 'webp', 'avif'] as ProfileFormat[]).map((format) => ({
  label: format.toUpperCase(),
  value: format,
}))

const FIT_OPTIONS = FIT_MODES.map((mode) => ({ label: mode.label, value: mode.value }))

const files = ref<File[]>([])
const selectedProfileIds = ref<string[]>([])
const useOpenProfile = ref(false)
const openProfileForm = reactive({
  width: 1920,
  height: 1080,
  fit: 'contain' as FitMode,
  padColor: DEFAULT_PAD_COLOR,
  format: 'jpeg' as ProfileFormat,
  compressionLevel: 80,
})
const namingPattern = ref('')
const saveAsName = ref('')
const saveError = ref<string | null>(null)
const saved = ref(false)

const selectedProfiles = computed(() =>
  profiles.value.filter((profile) => selectedProfileIds.value.includes(profile.id)),
)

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
  saved.value = false
  await submit({
    files: files.value,
    profiles: selectedProfiles.value,
    openProfile: useOpenProfile.value ? { ...openProfileForm } : null,
    namingPattern: namingPattern.value,
  })
}

function saveOpenProfile() {
  saveError.value = null
  if (saveAsName.value.trim().length === 0) {
    saveError.value = 'Enter a name to save this Profile.'
    return
  }
  if (!submittedOpenProfile.value) {
    saveError.value = 'No Open Profile was submitted with this Job.'
    return
  }
  const result = createProfile({ name: saveAsName.value, ...submittedOpenProfile.value })
  if (!result.ok) {
    saveError.value = result.error
    return
  }
  saveAsName.value = ''
  saved.value = true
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
        <label for="job-profiles">Profiles</label>
        <p v-if="profiles.length === 0">No saved Profiles yet.</p>
        <Listbox
          v-else
          id="job-profiles"
          data-testid="profile-select"
          v-model="selectedProfileIds"
          :options="profiles"
          option-label="name"
          option-value="id"
          multiple
          :disabled="isBusy"
        />
      </div>

      <div class="field">
        <div class="checkbox-row">
          <Checkbox
            v-model="useOpenProfile"
            :binary="true"
            input-id="use-open-profile"
            name="useOpenProfile"
            :disabled="isBusy"
          />
          <label for="use-open-profile">Use an Open Profile</label>
        </div>

        <div v-if="useOpenProfile" class="open-profile-fields">
          <div class="field">
            <label for="open-width">Width</label>
            <InputNumber
              input-id="open-width"
              v-model="openProfileForm.width"
              :min="1"
              :use-grouping="false"
            />
          </div>
          <div class="field">
            <label for="open-height">Height</label>
            <InputNumber
              input-id="open-height"
              v-model="openProfileForm.height"
              :min="1"
              :use-grouping="false"
            />
          </div>
          <div class="field">
            <label for="open-fit">Fit mode</label>
            <Select
              input-id="open-fit"
              v-model="openProfileForm.fit"
              :options="FIT_OPTIONS"
              option-label="label"
              option-value="value"
            />
            <small>{{ FIT_MODES.find((mode) => mode.value === openProfileForm.fit)?.hint }}</small>
          </div>
          <div v-if="openProfileForm.fit === 'pad'" class="field">
            <label for="open-pad-color">Pad colour</label>
            <InputText
              id="open-pad-color"
              name="openPadColor"
              v-model="openProfileForm.padColor"
              placeholder="#ffffff or transparent"
            />
          </div>
          <div class="field">
            <label for="open-format">Format</label>
            <Select
              input-id="open-format"
              v-model="openProfileForm.format"
              :options="FORMAT_OPTIONS"
              option-label="label"
              option-value="value"
            />
          </div>
          <div class="field">
            <label for="open-compression">Compression level</label>
            <div class="slider-field">
              <Slider v-model="openProfileForm.compressionLevel" :min="0" :max="100" />
              <InputNumber
                input-id="open-compression"
                v-model="openProfileForm.compressionLevel"
                :min="0"
                :max="100"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="field">
        <label for="job-naming-pattern">Naming pattern</label>
        <InputText
          id="job-naming-pattern"
          name="namingPattern"
          v-model="namingPattern"
          placeholder="banner_event_[sequential]"
        />
      </div>
    </fieldset>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <Button
      type="submit"
      :disabled="isBusy"
      :label="uiStatus === 'processing' ? 'Processing…' : 'Submit Job'"
    />
  </form>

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

    <div v-if="useOpenProfile" class="field">
      <label for="save-open-profile">Save this Open Profile as</label>
      <div class="save-row">
        <InputText id="save-open-profile" v-model="saveAsName" placeholder="Profile name" />
        <Button type="button" label="Save as Profile" @click="saveOpenProfile" />
      </div>
      <Message v-if="saveError" severity="error" :closable="false">{{ saveError }}</Message>
      <Message v-if="saved" severity="success" :closable="false">Saved.</Message>
    </div>
  </div>
</template>

<style scoped>
.reset-fieldset {
  border: none;
  margin: 0;
  padding: 0;
  min-width: 0;
}

.checkbox-row,
.save-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.open-profile-fields {
  margin-top: 1rem;
  padding-left: 1rem;
  border-left: 2px solid var(--p-content-border-color);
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
