<script setup lang="ts">
import { computed, ref } from 'vue'
import ProfileForm from './ProfileForm.vue'
import { useProfiles } from '../composables/useProfiles'
import { type Profile, type ProfileInput } from '../types/profile'
import { profileBadges } from '../utils/profileBadges'

const { profiles, createProfile, updateProfile, deleteProfile } = useProfiles()

const editingId = ref<string | null>(null)
const error = ref<string | null>(null)
// Bumped after a successful create so the keyed <ProfileForm> remounts clean.
const formGeneration = ref(0)

const editingProfile = computed<Profile | null>(
  () => profiles.value.find((profile) => profile.id === editingId.value) ?? null,
)

const formKey = computed(() => `${editingId.value ?? 'new'}-${formGeneration.value}`)

function startEdit(profile: Profile) {
  editingId.value = profile.id
  error.value = null
}

function resetForm() {
  editingId.value = null
  error.value = null
  formGeneration.value += 1
}

function onSubmit(input: ProfileInput) {
  const result = editingId.value
    ? updateProfile(editingId.value, input)
    : createProfile(input)

  if (!result.ok) {
    error.value = result.error
    return
  }

  resetForm()
}
</script>

<template>
  <ProfileForm
    :key="formKey"
    :initial-value="editingProfile"
    :error="error"
    :submit-label="editingId ? 'Save' : 'Create Profile'"
    :show-cancel="!!editingId"
    @submit="onSubmit"
    @cancel="resetForm"
  />

  <div class="profile-list">
    <p v-if="profiles.length === 0">No Profiles yet.</p>
    <Card v-for="profile in profiles" :key="profile.id" data-testid="profile-row">
      <template #content>
        <div class="profile-row">
          <span>
            {{ profile.name }} — {{ profileBadges(profile).dimensions }} ({{ profileBadges(profile).fit }})
            — {{ profileBadges(profile).format }} — {{ profileBadges(profile).quality }}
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
