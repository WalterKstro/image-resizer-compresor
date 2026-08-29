<script setup lang="ts">
import ProfilesView from './components/ProfilesView.vue'
import JobSubmissionView from './components/JobSubmissionView.vue'
import { useDarkMode } from './composables/useDarkMode'

const { isDark, toggle } = useDarkMode()
</script>

<template>
  <Button
    class="theme-toggle"
    :icon="isDark ? 'pi pi-sun' : 'pi pi-moon'"
    :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
    severity="secondary"
    text
    rounded
    @click="toggle"
  />

  <Panel header="New Job">
    <JobSubmissionView />
  </Panel>

  <Panel header="Profiles" toggleable :collapsed="true">
    <ProfilesView />
  </Panel>
</template>
