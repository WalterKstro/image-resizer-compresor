<script setup lang="ts">
import { ref, useId } from 'vue'
import ProfileFields from './ProfileFields.vue'
import {
  DEFAULT_PAD_COLOR,
  emptyProfileConfig,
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

// Read once: every caller remounts this form for a fresh edit/create (via a
// keyed instance in ProfilesView, or the Dialog's own mount/unmount).
const name = ref(props.initialValue?.name ?? '')
const config = ref<ProfileConfig>(
  props.initialValue
    ? {
        width: props.initialValue.width,
        height: props.initialValue.height,
        fit: props.initialValue.fit,
        padColor: props.initialValue.padColor ?? DEFAULT_PAD_COLOR,
        format: props.initialValue.format,
        compressionLevel: props.initialValue.compressionLevel,
      }
    : emptyProfileConfig(),
)

function onSubmit() {
  emit('submit', { name: name.value, ...config.value })
}
</script>

<template>
  <form data-testid="profile-form" @submit.prevent="onSubmit">
    <div class="field">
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
