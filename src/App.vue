<script setup lang="ts">
import JobSubmissionView from './components/JobSubmissionView.vue'
import ProfilesDrawer from './components/ProfilesDrawer.vue'
import { useDarkMode } from './composables/useDarkMode'
import { useProfilesPanel } from './composables/useProfilesPanel'

const { isDark, toggle } = useDarkMode()
const panel = useProfilesPanel()
</script>

<template>
  <ConfirmDialog />

  <header class="app-header">
    <h1 class="app-title">Image Resizer</h1>
    <div class="app-header-actions">
      <Button
        label="Profiles"
        icon="pi pi-sliders-h"
        severity="secondary"
        text
        @click="panel.openList()"
      />
      <Button
        :icon="isDark ? 'pi pi-sun' : 'pi pi-moon'"
        :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
        severity="secondary"
        text
        rounded
        @click="toggle"
      />
    </div>
  </header>

  <JobSubmissionView />
  <ProfilesDrawer />
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
  max-width: var(--app-max-width);
  margin: 0 auto;
  padding: 0.75rem var(--app-gutter);
}

.app-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.app-header-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
</style>
