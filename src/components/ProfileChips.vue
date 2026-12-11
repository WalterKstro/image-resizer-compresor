<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useProfiles } from '../composables/useProfiles'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import { profileBadges, profileDetails } from '../utils/profileBadges'
import type { Profile } from '../types/profile'

// Which saved Profiles the next Job runs through. One toggle per Profile;
// managing Profiles happens elsewhere (the Profiles panel).

// Size and format: enough to tell Profiles apart without the tooltip.
function chipLabel(profile: Profile): string {
  const badges = profileBadges(profile)
  return `${badges.dimensions} · ${badges.format}`
}

const selectedProfileIds = defineModel<string[]>('selectedProfileIds', { default: () => [] })
const props = defineProps<{ disabled?: boolean }>()

const { profiles } = useProfiles()
const panel = useProfilesPanel()

// Show the name filter only once the list is long enough to need it.
const FILTER_THRESHOLD = 8
const filterText = ref('')
const showFilter = computed(() => profiles.value.length > FILTER_THRESHOLD)

const chips = computed(() => {
  const needle = filterText.value.trim().toLowerCase()
  return profiles.value
    .filter((profile) => !needle || profile.name.toLowerCase().includes(needle))
    .map((profile) => ({
      profile,
      dimensions: chipLabel(profile),
      details: profileDetails(profile),
      selected: selectedProfileIds.value.includes(profile.id),
    }))
})

// The chips are one Tab stop: arrows (and Home/End) move between them,
// Space or Enter toggles. Tab goes on to the next control after the row.
const root = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
watch(
  () => chips.value.length,
  (count) => {
    if (activeIndex.value >= count) activeIndex.value = Math.max(count - 1, 0)
  },
)

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

async function onChipKeydown(event: KeyboardEvent, index: number) {
  const count = chips.value.length
  let next: number
  if (event.key in STEP) next = (index + STEP[event.key]! + count) % count
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = count - 1
  else return
  event.preventDefault()
  activeIndex.value = next
  await nextTick()
  root.value?.querySelectorAll<HTMLElement>('[data-testid="profile-chip"]')[next]?.focus()
}

function toggle(id: string) {
  if (props.disabled) return
  selectedProfileIds.value = selectedProfileIds.value.includes(id)
    ? selectedProfileIds.value.filter((selectedId) => selectedId !== id)
    : [...selectedProfileIds.value, id]
}
</script>

<template>
  <div ref="root" class="profile-chips">
    <Button
      v-if="profiles.length === 0"
      type="button"
      label="Create your first Profile"
      icon="pi pi-plus"
      severity="secondary"
      outlined
      size="small"
      :disabled="disabled"
      @click="panel.openCreate(null, { fromJob: true })"
    />

    <template v-else>
      <InputText
        v-if="showFilter"
        v-model="filterText"
        class="chips-filter"
        size="small"
        placeholder="Filter Profiles"
        aria-label="Filter Profiles by name"
        data-testid="profile-filter"
        :disabled="disabled"
      />

      <Button
        v-for="(chip, index) in chips"
        :key="chip.profile.id"
        v-tooltip.top="{ value: `${chip.profile.name} · ${chip.details}`, showDelay: 500 }"
        type="button"
        class="profile-chip"
        severity="secondary"
        size="small"
        :outlined="!chip.selected"
        :aria-pressed="chip.selected"
        :data-selected="chip.selected"
        :disabled="disabled"
        data-testid="profile-chip"
        :tabindex="index === activeIndex ? 0 : -1"
        @focus="activeIndex = index"
        @keydown="onChipKeydown($event, index)"
        @click="toggle(chip.profile.id)"
      >
        <i :class="chip.selected ? 'pi pi-check-circle' : 'pi pi-circle'" aria-hidden="true" />
        <span class="chip-name">{{ chip.profile.name }}</span>
        <span class="chip-dims">{{ chip.dimensions }}</span>
      </Button>

      <p v-if="chips.length === 0" class="chips-nomatch">No Profiles match “{{ filterText }}”.</p>

      <Button
        type="button"
        icon="pi pi-plus"
        label="New Profile"
        severity="secondary"
        text
        size="small"
        :disabled="disabled"
        @click="panel.openCreate(null, { fromJob: true })"
      />
    </template>
  </div>
</template>

<style scoped>
.profile-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.chips-filter {
  width: 11rem;
}

.profile-chip {
  gap: 0.5rem;
}

.profile-chip[data-selected='true'] {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 14%, var(--p-content-background));
  color: var(--p-text-color);
}

/* Stay visibly selected while hovered: Aura's secondary hover is grey. */
.profile-chip[data-selected='true']:not(:disabled):hover {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 22%, var(--p-content-background));
  color: var(--p-text-color);
}

.profile-chip[data-selected='true'] .pi {
  color: var(--p-primary-color);
}

.profile-chip:not([data-selected='true']) .pi {
  color: var(--p-text-muted-color);
}

.chip-name {
  max-width: 14rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.chip-dims {
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: var(--p-text-muted-color);
}

.chips-nomatch {
  margin: 0;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}
</style>
