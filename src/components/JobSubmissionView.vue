<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useProfiles } from '../composables/useProfiles'
import { useJobSubmission } from '../composables/useJobSubmission'
import type { ProfileFormat } from '../types/profile'

const { profiles, createProfile } = useProfiles()
const { uiStatus, error, progress, failureCount, submittedOpenProfile, submit } = useJobSubmission()

const FORMATS: ProfileFormat[] = ['jpeg', 'png', 'webp', 'avif']

const files = ref<File[]>([])
const selectedProfileIds = ref<string[]>([])
const useOpenProfile = ref(false)
const openProfileForm = reactive({
  maxWidth: 1920,
  maxHeight: 1080,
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

function onFilesChange(event: Event) {
  const input = event.target as HTMLInputElement
  files.value = input.files ? Array.from(input.files) : []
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
  <section>
    <h2>New Job</h2>

    <form @submit.prevent="onSubmit">
      <fieldset :disabled="isBusy" style="border: none; margin: 0; padding: 0">
        <label>
          Images
          <input name="images" type="file" multiple accept="image/*" @change="onFilesChange" />
        </label>

        <fieldset>
          <legend>Profiles</legend>
          <p v-if="profiles.length === 0">No saved Profiles yet.</p>
          <label v-for="profile in profiles" :key="profile.id">
            <input type="checkbox" :value="profile.id" v-model="selectedProfileIds" />
            {{ profile.name }}
          </label>
        </fieldset>

        <fieldset>
          <legend>
            <label>
              <input name="useOpenProfile" type="checkbox" v-model="useOpenProfile" />
              Use an Open Profile
            </label>
          </legend>
          <template v-if="useOpenProfile">
            <label>
              Max width
              <input type="number" min="1" v-model.number="openProfileForm.maxWidth" />
            </label>
            <label>
              Max height
              <input type="number" min="1" v-model.number="openProfileForm.maxHeight" />
            </label>
            <label>
              Format
              <select v-model="openProfileForm.format">
                <option v-for="format in FORMATS" :key="format" :value="format">{{ format.toUpperCase() }}</option>
              </select>
            </label>
            <label>
              Compression level
              <input type="number" min="0" max="100" v-model.number="openProfileForm.compressionLevel" />
            </label>
          </template>
        </fieldset>

        <label>
          Naming pattern
          <input name="namingPattern" type="text" v-model="namingPattern" placeholder="banner_event_[sequential]" required />
        </label>
      </fieldset>

      <p v-if="error" role="alert">{{ error }}</p>

      <button type="submit" :disabled="isBusy">{{ uiStatus === 'processing' ? 'Processing…' : 'Submit Job' }}</button>
    </form>

    <p v-if="uiStatus === 'processing' && progress">{{ progress.done }} of {{ progress.total }} done</p>

    <div v-if="uiStatus === 'completed'">
      <p>Job complete — your download should start automatically.</p>
      <p v-if="failureCount && failureCount > 0">
        {{ failureCount }} image/Profile {{ failureCount === 1 ? 'combination' : 'combinations' }} failed — see
        _failures.txt in the download for details.
      </p>

      <div v-if="useOpenProfile">
        <label>
          Save this Open Profile as
          <input type="text" v-model="saveAsName" placeholder="Profile name" />
        </label>
        <button type="button" @click="saveOpenProfile">Save as Profile</button>
        <p v-if="saveError" role="alert">{{ saveError }}</p>
        <p v-if="saved">Saved.</p>
      </div>
    </div>

    <p v-if="uiStatus === 'failed'" role="alert">{{ error }}</p>
  </section>
</template>
