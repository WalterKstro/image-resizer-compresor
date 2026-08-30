<script setup lang="ts">
import { ref } from 'vue'
import { useProfiles } from '../composables/useProfiles'
import { DEFAULT_PAD_COLOR, FIT_MODES, type FitMode, type Profile, type ProfileFormat } from '../types/profile'

const { profiles, createProfile, updateProfile, deleteProfile } = useProfiles()

const FORMAT_OPTIONS = (['jpeg', 'png', 'webp', 'avif'] as ProfileFormat[]).map((format) => ({
  label: format.toUpperCase(),
  value: format,
}))

const FIT_OPTIONS = FIT_MODES.map((mode) => ({ label: mode.label, value: mode.value }))

function emptyForm() {
  return {
    name: '',
    width: 1920,
    height: 1080,
    fit: 'contain' as FitMode,
    padColor: DEFAULT_PAD_COLOR,
    format: 'jpeg' as ProfileFormat,
    compressionLevel: 80,
  }
}

const editingId = ref<string | null>(null)
const form = ref(emptyForm())
const error = ref<string | null>(null)

function resetForm() {
  editingId.value = null
  form.value = emptyForm()
  error.value = null
}

function startEdit(profile: Profile) {
  editingId.value = profile.id
  form.value = {
    name: profile.name,
    width: profile.width,
    height: profile.height,
    fit: profile.fit,
    padColor: profile.padColor ?? DEFAULT_PAD_COLOR,
    format: profile.format,
    compressionLevel: profile.compressionLevel,
  }
  error.value = null
}

function submit() {
  const result = editingId.value
    ? updateProfile(editingId.value, { ...form.value })
    : createProfile({ ...form.value })

  if (!result.ok) {
    error.value = result.error
    return
  }

  resetForm()
}
</script>

<template>
  <form data-testid="profile-form" @submit.prevent="submit">
    <div class="field">
      <label for="profile-name">Name</label>
      <InputText id="profile-name" name="name" v-model="form.name" />
    </div>

    <div class="field">
      <label for="profile-width">Width</label>
      <InputNumber input-id="profile-width" v-model="form.width" :min="1" :use-grouping="false" />
    </div>

    <div class="field">
      <label for="profile-height">Height</label>
      <InputNumber input-id="profile-height" v-model="form.height" :min="1" :use-grouping="false" />
    </div>

    <div class="field">
      <label for="profile-fit">Fit mode</label>
      <Select
        input-id="profile-fit"
        v-model="form.fit"
        :options="FIT_OPTIONS"
        option-label="label"
        option-value="value"
      />
      <small>{{ FIT_MODES.find((mode) => mode.value === form.fit)?.hint }}</small>
    </div>

    <div v-if="form.fit === 'pad'" class="field">
      <label for="profile-pad-color">Pad colour</label>
      <InputText
        id="profile-pad-color"
        name="padColor"
        v-model="form.padColor"
        placeholder="#ffffff or transparent"
      />
    </div>

    <div class="field">
      <label for="profile-format">Format</label>
      <Select
        input-id="profile-format"
        v-model="form.format"
        :options="FORMAT_OPTIONS"
        option-label="label"
        option-value="value"
      />
    </div>

    <div class="field">
      <label for="profile-compression">Compression level</label>
      <div class="slider-field">
        <Slider v-model="form.compressionLevel" :min="0" :max="100" />
        <InputNumber
          input-id="profile-compression"
          v-model="form.compressionLevel"
          :min="0"
          :max="100"
        />
      </div>
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <div class="form-actions">
      <Button type="submit" :label="editingId ? 'Save' : 'Create Profile'" />
      <Button
        v-if="editingId"
        type="button"
        label="Cancel"
        severity="secondary"
        text
        @click="resetForm"
      />
    </div>
  </form>

  <div class="profile-list">
    <p v-if="profiles.length === 0">No Profiles yet.</p>
    <Card v-for="profile in profiles" :key="profile.id" data-testid="profile-row">
      <template #content>
        <div class="profile-row">
          <span>
            {{ profile.name }} — {{ profile.width }}×{{ profile.height }} ({{ profile.fit }}) —
            {{ profile.format.toUpperCase() }} — {{ profile.compressionLevel }}
          </span>
          <span class="profile-actions">
            <Button label="Edit" severity="secondary" size="small" @click="startEdit(profile)" />
            <Button
              label="Delete"
              severity="danger"
              size="small"
              text
              @click="deleteProfile(profile.id)"
            />
          </span>
        </div>
      </template>
    </Card>
  </div>
</template>

<style scoped>
.form-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.profile-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 1.5rem;
}

.profile-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.profile-actions {
  display: flex;
  gap: 0.5rem;
  flex-shrink: 0;
}
</style>
