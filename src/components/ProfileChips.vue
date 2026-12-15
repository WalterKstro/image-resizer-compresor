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

const INLINE_LIMIT = 3
const chips = computed(() =>
  profiles.value.map((profile) => ({
    profile,
    dimensions: chipLabel(profile),
    details: profileDetails(profile),
    selected: selectedProfileIds.value.includes(profile.id),
  })),
)

const selected = computed(() => chips.value.filter((chip) => chip.selected))
const summary = computed(() => {
  const [first, second] = selected.value
  if (!first) return 'Select Profiles'
  if (!second) return first.profile.name + ' · ' + first.dimensions
  return (
    selected.value.length +
    ' selected · ' +
    selected.value.map((chip) => chip.profile.name).join(', ')
  )
})

// Keep rows stationary while choosing multiple profiles.
const pinned = ref(new Set<string>())
const options = computed(() =>
  profiles.value
    .map((profile) => ({
      id: profile.id,
      name: profile.name,
      details: profileDetails(profile),
      size: profile.width + 'x' + profile.height,
    }))
    .sort((a, b) => Number(pinned.value.has(b.id)) - Number(pinned.value.has(a.id))),
)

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
      <MultiSelect
        v-if="profiles.length > INLINE_LIMIT"
        v-model="selectedProfileIds"
        class="profile-picker"
        :options="options"
        option-label="name"
        option-value="id"
        :aria-label="'Profiles, ' + summary"
        :disabled="disabled"
        :show-toggle-all="false"
        filter
        auto-filter-focus
        reset-filter-on-hide
        :filter-fields="['name', 'details', 'size']"
        filter-placeholder="Search by name, size or format"
        :pt="{ pcFilter: { root: { 'aria-label': 'Search Profiles' } } }"
        scroll-height="min(19rem, 40dvh)"
        :overlay-style="{ maxWidth: 'min(32rem, 94vw)' }"
        @before-show="pinned = new Set(selectedProfileIds)"
      >
        <template #value>{{ summary }}</template>
        <template #option="{ option }">
          <span class="profile-option">
            <strong>{{ option.name }}</strong>
            <span class="chip-dims">{{ option.details }}</span>
          </span>
        </template>
        <template #emptyfilter>No matching Profiles.</template>
      </MultiSelect>

      <template v-else>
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
      </template>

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
  min-width: 0;
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.profile-picker {
  width: min(28rem, 100%);
  min-width: 0;
}

.profile-option {
  display: grid;
  min-width: 0;
  gap: 0.2rem;
  white-space: normal;
  overflow-wrap: anywhere;
  font-size: 0.875rem;
}

.profile-chip {
  max-width: 100%;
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
</style>
