<script setup lang="ts">
import { nextTick, onMounted, ref, useId, watch } from 'vue'
import ProfileFields from './ProfileFields.vue'
import { profileNameError } from '@shared/filenamePrefix'
import {
  emptyProfileConfig,
  isValidPadColor,
  profileConfigFrom,
  type ProfileConfig,
  type ProfileInput,
} from '../types/profile'

const props = withDefaults(
  defineProps<{
    initialValue?: ProfileInput | null
    error?: string | null
    // A problem with the name found on saving (e.g. another Profile has it).
    nameError?: string | null
    submitLabel?: string
    showCancel?: boolean
    disabled?: boolean
  }>(),
  {
    initialValue: null,
    error: null,
    nameError: null,
    submitLabel: 'Create Profile',
    showCancel: false,
    disabled: false,
  },
)

const emit = defineEmits<{ submit: [ProfileInput]; cancel: [] }>()

const uid = useId()

// Read once: the Profiles drawer mounts/unmounts this form fresh
// for every create/edit, so re-reading initialValue on change isn't needed.
const name = ref(props.initialValue?.name ?? '')
const config = ref<ProfileConfig>(
  props.initialValue ? profileConfigFrom(props.initialValue) : emptyProfileConfig(),
)

// The form opens for one purpose: start typing the name.
const nameField = ref<HTMLElement | null>(null)
onMounted(async () => {
  await nextTick()
  nameField.value?.querySelector('input')?.focus()
})

// --- Field errors --------------------------------------------------------------
// Checked before submitting and shown under the field they belong to; each
// clears as soon as its field changes. The parent's error (from saving) is
// hidden once the form is edited again.

type FieldErrors = Partial<Record<'name' | 'width' | 'height' | 'padColor', string>>

const fieldErrors = ref<FieldErrors>({})
const parentErrorVisible = ref(true)

const isPixelCount = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1

function checkFields(): FieldErrors {
  const errors: FieldErrors = {}
  const nameProblem = profileNameError(name.value)
  if (nameProblem) errors.name = nameProblem
  if (!isPixelCount(config.value.width)) errors.width = 'Use a whole number of pixels, 1 or more.'
  if (!isPixelCount(config.value.height)) errors.height = 'Use a whole number of pixels, 1 or more.'
  if (config.value.fit === 'pad' && !isValidPadColor(config.value.padColor ?? '')) {
    errors.padColor = 'Use a hex colour like #ffffff, or transparent.'
  }
  return errors
}

// Sync, so an edit clears the name error at once; a deferred run would also
// wipe a name error the parent reports for the save that edit led to.
watch(
  name,
  () => {
    delete fieldErrors.value.name
    parentErrorVisible.value = false
  },
  { flush: 'sync' },
)

watch(config, (next, previous) => {
  for (const key of ['width', 'height', 'padColor'] as const) {
    if (next[key] !== previous[key]) delete fieldErrors.value[key]
  }
  parentErrorVisible.value = false
})

watch(
  () => props.nameError,
  (problem) => {
    if (problem) fieldErrors.value = { ...fieldErrors.value, name: problem }
  },
  { flush: 'sync' },
)

watch(
  () => props.error,
  () => {
    parentErrorVisible.value = true
  },
)

// Cmd/Ctrl+Enter can fire while a number is still being typed: PrimeVue's
// InputNumber only commits on blur, so blur first and save what is shown.
async function onShortcutSubmit() {
  const active = document.activeElement
  if (active instanceof HTMLElement) active.blur()
  await nextTick()
  onSubmit()
}

function onSubmit() {
  fieldErrors.value = checkFields()
  if (Object.keys(fieldErrors.value).length > 0) return
  parentErrorVisible.value = true
  emit('submit', { name: name.value, ...config.value })
}
</script>

<template>
  <form
    data-testid="profile-form"
    @submit.prevent="onSubmit"
    @keydown.enter.meta.prevent="onShortcutSubmit"
    @keydown.enter.ctrl.prevent="onShortcutSubmit"
  >
    <div ref="nameField" class="field">
      <label :for="`${uid}-name`">Name</label>
      <InputText
        :id="`${uid}-name`"
        name="name"
        v-model="name"
        :invalid="!!fieldErrors.name"
        :aria-invalid="!!fieldErrors.name"
        :aria-describedby="fieldErrors.name ? `${uid}-name-error` : undefined"
        :disabled="disabled"
      />
      <small v-if="fieldErrors.name" :id="`${uid}-name-error`" class="field-error">
        {{ fieldErrors.name }}
      </small>
    </div>

    <ProfileFields v-model="config" :errors="fieldErrors" :disabled="disabled" />

    <Message v-if="error && parentErrorVisible" severity="error" :closable="false">
      {{ error }}
    </Message>

    <div class="form-actions">
      <Button type="submit" :label="submitLabel" :disabled="disabled" />
      <Button
        v-if="showCancel"
        type="button"
        label="Cancel"
        severity="secondary"
        text
        :disabled="disabled"
        @click="emit('cancel')"
      />
    </div>
  </form>
</template>

<style scoped>
.form-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
</style>
