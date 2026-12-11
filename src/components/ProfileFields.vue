<script setup lang="ts">
import { computed, useId } from 'vue'
import { PROFILE_FORMATS, type ProfileConfig } from '../types/profile'
import { FIT_MODE_OPTIONS } from '../utils/fitModeCopy'

const model = defineModel<ProfileConfig>({ required: true })

defineProps<{
  disabled?: boolean
  errors?: Partial<Record<'width' | 'height' | 'padColor', string>>
}>()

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

// One 0–100 dial with two meanings (server/src/imageProcessing.ts): quality
// for lossy formats, zlib effort for PNG. Name it for what it does.
const dial = computed(() =>
  format.value === 'png'
    ? {
        label: 'Compression effort',
        hint: 'Higher = smaller file, slower. PNG is always lossless.',
      }
    : { label: 'Quality', hint: 'Higher = better image, larger file.' },
)

// PrimeVue's ColorPicker speaks bare hex ('1a2b3c'); the Profile stores
// '#1a2b3c' or 'transparent'. The text field stays for typing either.
const padSwatch = computed({
  get: () => (/^#[0-9a-f]{6}$/i.test(padColor.value ?? '') ? padColor.value!.slice(1) : 'ffffff'),
  set: (hex: string) => {
    padColor.value = `#${hex}`
  },
})

const fitHint = computed(() => FIT_MODE_OPTIONS.find((mode) => mode.value === fit.value)?.hint)
</script>

<template>
  <div class="size-row">
    <div class="field">
      <label :for="`${uid}-width`">Width</label>
      <InputNumber
        :input-id="`${uid}-width`"
        v-model="width"
        :min="1"
        :use-grouping="false"
        :invalid="!!errors?.width"
        :disabled="disabled"
      />
      <small v-if="errors?.width" class="field-error" data-testid="width-error">
        {{ errors.width }}
      </small>
    </div>

    <span class="size-times" aria-hidden="true">×</span>

    <div class="field">
      <label :for="`${uid}-height`">Height</label>
      <InputNumber
        :input-id="`${uid}-height`"
        v-model="height"
        :min="1"
        :use-grouping="false"
        :invalid="!!errors?.height"
        :disabled="disabled"
      />
      <small v-if="errors?.height" class="field-error" data-testid="height-error">
        {{ errors.height }}
      </small>
    </div>
  </div>

  <div class="field">
    <label :id="`${uid}-fit-label`">Fit Mode</label>
    <SelectButton
      :id="`${uid}-fit`"
      v-model="fit"
      :options="FIT_OPTIONS"
      option-label="label"
      option-value="value"
      :allow-empty="false"
      :aria-labelledby="`${uid}-fit-label`"
      :disabled="disabled"
      data-testid="fit-mode"
    />
    <small>{{ fitHint }}</small>
  </div>

  <div v-if="fit === 'pad'" class="field">
    <label :for="`${uid}-pad-color`">Pad Colour</label>
    <div class="pad-color-input">
      <ColorPicker
        v-model="padSwatch"
        format="hex"
        :disabled="disabled || padColor === 'transparent'"
        aria-label="Pick the Pad Colour"
      />
      <InputText
        :id="`${uid}-pad-color`"
        name="padColor"
        v-model="padColor"
        placeholder="#ffffff or transparent"
        :invalid="!!errors?.padColor"
        :disabled="disabled"
      />
    </div>
    <small v-if="errors?.padColor" class="field-error" data-testid="pad-color-error">
      {{ errors.padColor }}
    </small>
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
    <label :for="`${uid}-compression`">{{ dial.label }}</label>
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
    <small>{{ dial.hint }}</small>
  </div>
</template>

<style scoped>
/* Top-aligned, so an error under one field doesn't shift the other. */
.size-row {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: start;
  gap: 0 0.75rem;
}

.size-row .field {
  min-width: 0;
}

.size-row :deep(.p-inputnumber),
.size-row :deep(.p-inputnumber-input) {
  width: 100%;
}

/* Centred on the inputs: label line + field gap + half the input height. */
.size-times {
  margin-top: 1.7rem;
  line-height: 1.5;
  color: var(--p-text-muted-color);
}

.pad-color-input {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.pad-color-input .p-inputtext {
  flex: 1;
}

/* A hairline so a white (or near-background) Pad Colour still shows. */
.pad-color-input :deep(.p-colorpicker-preview) {
  box-shadow: inset 0 0 0 1px var(--p-content-border-color);
}

:deep(.p-selectbutton) {
  display: flex;
}

:deep(.p-selectbutton .p-togglebutton) {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0.25rem;
}

:deep(.p-selectbutton .p-togglebutton-content) {
  justify-content: center;
  padding-inline: 0.5rem;
  font-size: 0.875rem;
}
</style>
