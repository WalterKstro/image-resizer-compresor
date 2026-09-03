<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ProfileFields from './ProfileFields.vue'
import ProfileForm from './ProfileForm.vue'
import { useProfiles } from '../composables/useProfiles'
import {
  emptyProfileConfig,
  type Profile,
  type ProfileConfig,
  type ProfileInput,
} from '../types/profile'
import { profileBadges } from '../utils/profileBadges'

const selectedProfileIds = defineModel<string[]>('selectedProfileIds', { default: () => [] })
const openProfile = defineModel<ProfileConfig | null>('openProfile', { default: null })

const props = defineProps<{ disabled?: boolean }>()

const { profiles, createProfile, updateProfile } = useProfiles()

// Show the name filter only once the list is long enough to need it.
const FILTER_THRESHOLD = 8

const filterText = ref('')
const hasProfiles = computed(() => profiles.value.length > 0)
const showFilter = computed(() => profiles.value.length > FILTER_THRESHOLD)

const visibleCards = computed(() => {
  const needle = filterText.value.trim().toLowerCase()
  return profiles.value
    .filter((profile) => !needle || profile.name.toLowerCase().includes(needle))
    .map((profile) => ({ profile, badges: profileBadges(profile) }))
})

// --- Open Profile ("One-off configuration") -------------------------------

// Kept across toggles so unchecking then re-checking restores the last config.
const openConfig = ref<ProfileConfig>(openProfile.value ?? emptyProfileConfig())
const openProfileEnabled = ref(openProfile.value !== null)

watch(openProfileEnabled, (enabled) => {
  openProfile.value = enabled ? openConfig.value : null
})
watch(openConfig, (config) => {
  if (openProfileEnabled.value) openProfile.value = config
})
// Keep the card in sync when the parent drives the model (two-way v-model).
watch(openProfile, (value) => {
  const enabled = value !== null
  if (value) openConfig.value = value
  if (openProfileEnabled.value !== enabled) openProfileEnabled.value = enabled
})

function toggleProfile(id: string) {
  if (props.disabled) return
  selectedProfileIds.value = selectedProfileIds.value.includes(id)
    ? selectedProfileIds.value.filter((selectedId) => selectedId !== id)
    : [...selectedProfileIds.value, id]
}

function toggleOpenProfile() {
  if (props.disabled) return
  openProfileEnabled.value = !openProfileEnabled.value
}

// --- New / Edit Profile dialog ------------------------------------------

const dialogOpen = ref(false)
const dialogEditingId = ref<string | null>(null)
const dialogError = ref<string | null>(null)

const dialogEditingProfile = computed<Profile | null>(
  () => profiles.value.find((profile) => profile.id === dialogEditingId.value) ?? null,
)

function openNewDialog() {
  dialogEditingId.value = null
  dialogError.value = null
  dialogOpen.value = true
}

function openEditDialog(profile: Profile) {
  dialogEditingId.value = profile.id
  dialogError.value = null
  dialogOpen.value = true
}

function closeDialog() {
  dialogOpen.value = false
  dialogEditingId.value = null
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
</script>

<template>
  <div class="profile-selector" data-testid="profile-select">
    <div v-if="showFilter" class="selector-filter">
      <InputText
        v-model="filterText"
        placeholder="Filter Profiles by name"
        data-testid="profile-filter"
        :disabled="props.disabled"
      />
    </div>

    <div v-if="!hasProfiles" class="selector-empty">
      <p>No saved Profiles yet.</p>
      <Button
        label="Create your first Profile"
        icon="pi pi-plus"
        :disabled="props.disabled"
        @click="openNewDialog"
      />
    </div>

    <div class="profile-card-list">
      <p v-if="hasProfiles && visibleCards.length === 0" class="selector-nomatch">
        No Profiles match “{{ filterText }}”.
      </p>

      <div
        v-for="{ profile, badges } in visibleCards"
        :key="profile.id"
        class="profile-card"
        data-testid="profile-option"
        :data-selected="selectedProfileIds.includes(profile.id)"
        @click="toggleProfile(profile.id)"
      >
        <Checkbox
          v-model="selectedProfileIds"
          :value="profile.id"
          :input-id="`profile-opt-${profile.id}`"
          :aria-label="profile.name"
          :disabled="props.disabled"
          @click.stop
        />
        <span class="profile-card-body">
          <span class="profile-card-name">{{ profile.name }}</span>
          <span class="profile-card-badges" aria-hidden="true">
            <span class="badge">{{ badges.dimensions }}</span>
            <span class="badge">{{ badges.format }}</span>
            <span class="badge">{{ badges.quality }}</span>
            <span class="badge badge-fit">{{ badges.fit }}</span>
          </span>
        </span>
        <Button
          icon="pi pi-pencil"
          severity="secondary"
          text
          rounded
          :aria-label="`Edit ${profile.name}`"
          :disabled="props.disabled"
          @click.stop="openEditDialog(profile)"
        />
      </div>

      <div
        class="profile-card profile-card-oneoff"
        data-testid="open-profile-option"
        :data-selected="openProfileEnabled"
        @click="toggleOpenProfile"
      >
        <Checkbox
          v-model="openProfileEnabled"
          :binary="true"
          input-id="open-profile-toggle"
          aria-label="One-off configuration"
          :disabled="props.disabled"
          @click.stop
        />
        <span class="profile-card-body">
          <span class="profile-card-name">One-off configuration</span>
          <span class="profile-card-hint">Settings just for this Job — not saved</span>
        </span>
      </div>
    </div>

    <div v-if="openProfileEnabled" class="oneoff-fields" data-testid="open-profile-fields">
      <ProfileFields v-model="openConfig" :disabled="props.disabled" />
    </div>

    <div v-if="hasProfiles" class="selector-actions">
      <Button
        label="New Profile"
        icon="pi pi-plus"
        severity="secondary"
        size="small"
        :disabled="props.disabled"
        @click="openNewDialog"
      />
    </div>

    <Dialog
      v-model:visible="dialogOpen"
      modal
      :header="dialogEditingId ? 'Edit Profile' : 'New Profile'"
      :style="{ width: '30rem' }"
    >
      <ProfileForm
        :initial-value="dialogEditingProfile"
        :error="dialogError"
        :submit-label="dialogEditingId ? 'Save' : 'Create Profile'"
        :show-cancel="true"
        @submit="onDialogSubmit"
        @cancel="closeDialog"
      />
    </Dialog>
  </div>
</template>

<style scoped>
.profile-selector {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.selector-empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}

.profile-card-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 22rem;
  overflow-y: auto;
}

.profile-card {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.4rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-content-border-radius, 6px);
  background: var(--p-content-background);
  cursor: pointer;
}

.profile-card[data-selected='true'] {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 8%, var(--p-content-background));
}

.profile-card-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.profile-card-name {
  font-weight: 600;
}

.profile-card-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.badge {
  font-size: 0.75rem;
  line-height: 1.4;
  padding: 0 0.4rem;
  border-radius: 4px;
  background: var(--p-content-hover-background, rgba(0, 0, 0, 0.06));
  color: var(--p-text-muted-color, var(--p-text-color));
}

.badge-fit {
  background: color-mix(in srgb, var(--p-primary-color) 16%, transparent);
  color: var(--p-text-color);
}

.profile-card-hint {
  font-size: 0.8rem;
  color: var(--p-text-muted-color, var(--p-text-color));
}

.oneoff-fields {
  padding-left: 1rem;
  border-left: 2px solid var(--p-content-border-color);
}

.selector-actions {
  display: flex;
}
</style>
