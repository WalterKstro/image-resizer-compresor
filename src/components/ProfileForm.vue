<script setup lang="ts">
import { nextTick, onMounted, ref, useId } from 'vue'
import ProfileFields from './ProfileFields.vue'
import {
  emptyProfileConfig,
  profileConfigFrom,
  type ProfileConfig,
  type ProfileInput,
} from '../types/profile'

const props = withDefaults(
  defineProps<{
    initialValue?: ProfileInput | null
    error?: string | null
    submitLabel?: string
    showCancel?: boolean
    disabled?: boolean
  }>(),
  { initialValue: null, error: null, submitLabel: 'Create Profile', showCancel: false, disabled: false },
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

function onSubmit() {
  emit('submit', { name: name.value, ...config.value })
}
</script>

<template>
  <form data-testid="profile-form" @submit.prevent="onSubmit">
    <div ref="nameField" class="field">
      <label :for="`${uid}-name`">Name</label>
      <InputText :id="`${uid}-name`" name="name" v-model="name" :disabled="disabled" />
    </div>

    <ProfileFields v-model="config" :disabled="disabled" />

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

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
