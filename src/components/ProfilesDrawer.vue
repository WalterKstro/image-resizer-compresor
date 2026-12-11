<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import ProfileForm from './ProfileForm.vue'
import { useProfiles } from '../composables/useProfiles'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import { useJobSelection } from '../composables/useJobSelection'
import { profileDetails } from '../utils/profileBadges'
import { profileConfigFrom, type Profile, type ProfileInput } from '../types/profile'

// Managing Profiles, away from the Job: list, create, edit, duplicate, delete.
// The Job bar only selects them.

const { profiles, createProfile, updateProfile, deleteProfile } = useProfiles()
const panel = useProfilesPanel()
const { select, deselect } = useJobSelection()
const confirm = useConfirm()

const formError = ref<string | null>(null)
const nameError = ref<string | null>(null)
watch([panel.view, panel.editing, panel.draft], () => {
  formError.value = null
  nameError.value = null
})

// Shown in the list after a Profile is created there: it was also selected
// for the Job behind the drawer, which would otherwise go unnoticed.
const notice = ref<string | null>(null)
watch(panel.isOpen, (open) => {
  if (!open) notice.value = null
})

function showFailure(failure: { error: string; field?: 'name' }) {
  nameError.value = null
  formError.value = null
  if (failure.field === 'name') nameError.value = failure.error
  else formError.value = failure.error
}

const visible = computed({
  get: () => panel.isOpen.value,
  set: (open) => {
    if (!open) panel.close()
  },
})

const header = computed(() => {
  if (panel.view.value === 'list') return 'Profiles'
  return panel.editing.value ? 'Edit Profile' : 'New Profile'
})

const rows = computed(() =>
  profiles.value.map((profile) => ({ profile, details: profileDetails(profile) })),
)

function onSubmit(input: ProfileInput) {
  const editing = panel.editing.value
  if (editing) {
    const result = updateProfile(editing.id, input)
    if (!result.ok) {
      showFailure(result)
      return
    }
  } else {
    const result = createProfile(input)
    if (!result.ok) {
      showFailure(result)
      return
    }
    // A new Profile is meant for this Job: select it right away. Started
    // from the Job bar, go straight back to the Job.
    select(result.profile.id)
    if (panel.fromJob.value) {
      panel.close()
      return
    }
    panel.backToList()
    notice.value = `“${result.profile.name.trim()}” is selected for this Job.`
    return
  }
  panel.backToList()
}

function onCancel() {
  panel.backToList()
}

// A prefilled New Profile form: Cancel leaves nothing behind.
function duplicate(profile: Profile) {
  panel.openCreate({ ...profileConfigFrom(profile), name: `${profile.name} copy` })
}

function remove(profile: Profile) {
  confirm.require({
    header: 'Delete Profile',
    message: `Delete “${profile.name}”? This cannot be undone.`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Delete',
    rejectLabel: 'Cancel',
    acceptProps: { severity: 'danger' },
    rejectProps: { severity: 'secondary', outlined: true },
    accept: () => {
      deleteProfile(profile.id)
      deselect([profile.id])
    },
  })
}
</script>

<template>
  <Drawer
    v-model:visible="visible"
    position="right"
    :header="header"
    class="profiles-drawer"
    :pt="{
      root: {
        'data-testid': 'profiles-drawer',
        // Inline, because Aura's own drawer width is injected after our CSS.
        style: { width: 'min(100vw, 26rem)' },
      },
    }"
  >
    <template v-if="panel.view.value === 'form'">
      <Button
        v-if="profiles.length > 0"
        type="button"
        class="drawer-back"
        label="All Profiles"
        icon="pi pi-arrow-left"
        severity="secondary"
        text
        size="small"
        @click="panel.backToList()"
      />
      <ProfileForm
        :key="panel.editing.value?.id ?? panel.draft.value?.name ?? 'new'"
        :initial-value="panel.editing.value ?? panel.draft.value"
        :error="formError"
        :name-error="nameError"
        :submit-label="panel.editing.value ? 'Save' : 'Create Profile'"
        :show-cancel="true"
        @submit="onSubmit"
        @cancel="onCancel"
      />
    </template>

    <template v-else>
      <Button
        type="button"
        class="drawer-new"
        label="New Profile"
        icon="pi pi-plus"
        severity="secondary"
        outlined
        @click="panel.openCreate()"
      />

      <p v-if="notice" class="drawer-notice" role="status" data-testid="drawer-notice">
        <i class="pi pi-check-circle" aria-hidden="true" /> {{ notice }}
      </p>

      <p v-if="profiles.length === 0" class="drawer-empty">
        No Profiles yet. A Profile is a saved size, Fit Mode, format and quality you can reuse
        across Jobs.
      </p>

      <ul v-else class="drawer-list">
        <li
          v-for="{ profile, details } in rows"
          :key="profile.id"
          class="drawer-row"
          data-testid="drawer-profile"
        >
          <div class="drawer-row-text">
            <span class="drawer-row-name">{{ profile.name }}</span>
            <span class="drawer-row-details">{{ details }}</span>
          </div>
          <div class="drawer-row-actions">
            <Button
              icon="pi pi-pencil"
              severity="secondary"
              text
              rounded
              size="small"
              :aria-label="`Edit ${profile.name}`"
              v-tooltip.bottom="'Edit'"
              @click="panel.openEdit(profile)"
            />
            <Button
              icon="pi pi-copy"
              severity="secondary"
              text
              rounded
              size="small"
              :aria-label="`Duplicate ${profile.name}`"
              v-tooltip.bottom="'Duplicate'"
              @click="duplicate(profile)"
            />
            <Button
              class="drawer-delete"
              icon="pi pi-trash"
              severity="secondary"
              text
              rounded
              size="small"
              :aria-label="`Delete ${profile.name}`"
              v-tooltip.bottom="'Delete'"
              @click="remove(profile)"
            />
          </div>
        </li>
      </ul>
    </template>
  </Drawer>
</template>

<style scoped>
.drawer-notice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.75rem;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.drawer-notice .pi {
  color: var(--p-primary-color);
}

/* Quiet on every row; red only when it is about to be used. */
.drawer-delete:hover,
.drawer-delete:focus-visible {
  color: var(--p-red-500);
}

.drawer-back {
  margin: -0.25rem 0 0.75rem -0.5rem;
}

.drawer-new {
  width: 100%;
  margin-bottom: 1rem;
}

.drawer-empty {
  margin: 0;
  color: var(--p-text-muted-color);
  line-height: 1.5;
}

.drawer-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.drawer-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.625rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}

.drawer-row:last-child {
  border-bottom: none;
}

.drawer-row-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.drawer-row-name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.drawer-row-details {
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: var(--p-text-muted-color);
}

.drawer-row-actions {
  display: flex;
  flex: none;
}
</style>
