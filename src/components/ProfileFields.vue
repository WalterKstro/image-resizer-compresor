<script setup lang="ts">
import { computed, useId } from 'vue'
import { PROFILE_FORMATS, type ProfileConfig } from '../types/profile'
import { FIT_MODE_OPTIONS } from '../utils/fitModeCopy'

const model = defineModel<ProfileConfig>({ required: true })

defineProps<{ disabled?: boolean }>()

const uid = useId()

const FORMAT_OPTIONS = PROFILE_FORMATS.map((format) => ({
  label: format.toUpperCase(),
  value: format,
}))

const FIT_OPTIONS = FIT_MODE_OPTIONS.map((mode) => ({ label: mode.label, value: mode.value }))

// Per-field proxies so each control gets a plain `v-model` while every write
// still goes through a single `update:modelValue` emit (no prop mutation).
function field<K extends keyof ProfileConfig>(key: K) {
  return computed<ProfileConfig[K]>({
    get: () => model.value[key],
    set: (value) => {
      model.value = { ...model.value, [key]: value }
    },
  })
}

const width = field('width')
const height = field('height')
const fit = field('fit')
const padColor = field('padColor')
const format = field('format')
const compressionLevel = field('compressionLevel')

const fitHint = computed(() => FIT_MODE_OPTIONS.find((mode) => mode.value === fit.value)?.hint)
</script>

<template>
  <div class="field">
    <label :for="`${uid}-width`">Width</label>
    <InputNumber
      :input-id="`${uid}-width`"
      v-model="width"
      :min="1"
      :use-grouping="false"
      :disabled="disabled"
    />
  </div>

  <div class="field">
    <label :for="`${uid}-height`">Height</label>
    <InputNumber
      :input-id="`${uid}-height`"
      v-model="height"
      :min="1"
      :use-grouping="false"
      :disabled="disabled"
    />
  </div>

  <div class="field">
    <label :for="`${uid}-fit`">Fit mode</label>
    <Select
      :input-id="`${uid}-fit`"
      v-model="fit"
      :options="FIT_OPTIONS"
      option-label="label"
      option-value="value"
      :disabled="disabled"
    />
    <small>{{ fitHint }}</small>
  </div>

  <div v-if="fit === 'pad'" class="field">
    <label :for="`${uid}-pad-color`">Pad colour</label>
    <InputText
      :id="`${uid}-pad-color`"
      name="padColor"
      v-model="padColor"
      placeholder="#ffffff or transparent"
      :disabled="disabled"
    />
  </div>

  <div class="field">
    <label :for="`${uid}-format`">Format</label>
    <Select
      :input-id="`${uid}-format`"
      v-model="format"
      :options="FORMAT_OPTIONS"
      option-label="label"
      option-value="value"
      :disabled="disabled"
    />
  </div>

  <div class="field">
    <label :for="`${uid}-compression`">Compression level</label>
    <div class="slider-field">
      <Slider v-model="compressionLevel" :min="0" :max="100" :disabled="disabled" />
      <InputNumber
        :input-id="`${uid}-compression`"
        v-model="compressionLevel"
        :min="0"
        :max="100"
        :disabled="disabled"
      />
    </div>
  </div>
</template>
