<script setup lang="ts">
import { ref } from 'vue'
import { useProfiles } from '../composables/useProfiles'
import type { Profile, ProfileFormat } from '../types/profile'

const { profiles, createProfile, updateProfile, deleteProfile } = useProfiles()

const FORMATS: ProfileFormat[] = ['jpeg', 'png', 'webp', 'avif']

function emptyForm() {
  return { name: '', maxWidth: 1920, maxHeight: 1080, format: 'jpeg' as ProfileFormat, compressionLevel: 80 }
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
    maxWidth: profile.maxWidth,
    maxHeight: profile.maxHeight,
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
  <section>
    <h2>Profiles</h2>

    <form @submit.prevent="submit">
      <label>
        Name
        <input name="name" v-model="form.name" type="text" required />
      </label>
      <label>
        Max width
        <input name="maxWidth" v-model.number="form.maxWidth" type="number" min="1" required />
      </label>
      <label>
        Max height
        <input name="maxHeight" v-model.number="form.maxHeight" type="number" min="1" required />
      </label>
      <label>
        Format
        <select name="format" v-model="form.format">
          <option v-for="format in FORMATS" :key="format" :value="format">{{ format.toUpperCase() }}</option>
        </select>
      </label>
      <label>
        Compression level
        <input
          name="compressionLevel"
          v-model.number="form.compressionLevel"
          type="number"
          min="0"
          max="100"
          required
        />
      </label>

      <p v-if="error" role="alert">{{ error }}</p>

      <button type="submit">{{ editingId ? 'Save' : 'Create Profile' }}</button>
      <button v-if="editingId" type="button" @click="resetForm">Cancel</button>
    </form>

    <ul>
      <li v-for="profile in profiles" :key="profile.id">
        <span
          >{{ profile.name }} — {{ profile.maxWidth }}×{{ profile.maxHeight }} — {{ profile.format }} —
          {{ profile.compressionLevel }}</span
        >
        <button type="button" @click="startEdit(profile)">Edit</button>
        <button type="button" @click="deleteProfile(profile.id)">Delete</button>
      </li>
    </ul>
  </section>
</template>
