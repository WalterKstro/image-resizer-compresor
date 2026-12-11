import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { __reloadJobSelectionForTests, useJobSelection } from '../composables/useJobSelection'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'

function seed(name: string) {
  const result = useProfiles().createProfile({
    name,
    width: 800,
    height: 600,
    fit: 'contain',
    format: 'jpeg',
    compressionLevel: 80,
  })
  if (!result.ok) throw new Error(result.error)
  return result.profile
}

describe('useJobSelection — remembering the last Job', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
    __reloadJobSelectionForTests()
  })

  it('restores the Filename Prefix and selected Profiles on the next visit', async () => {
    const web = seed('web')
    const { filenamePrefix, select } = useJobSelection()
    filenamePrefix.value = 'event_'
    select(web.id)
    await nextTick()

    __reloadJobSelectionForTests()

    const restored = useJobSelection()
    expect(restored.filenamePrefix.value).toBe('event_')
    expect(restored.selectedProfileIds.value).toEqual([web.id])
  })

  it('forgets Profiles that no longer exist', async () => {
    const web = seed('web')
    const gone = seed('gone')
    const { select } = useJobSelection()
    select(web.id)
    select(gone.id)
    await nextTick()

    useProfiles().deleteProfile(gone.id)
    __reloadJobSelectionForTests()

    expect(useJobSelection().selectedProfileIds.value).toEqual([web.id])
  })

  it('starts empty when nothing was saved, or the saved value is garbage', () => {
    expect(useJobSelection().filenamePrefix.value).toBe('')

    localStorage.setItem('image-resizer:job-selection', '{not json')
    __reloadJobSelectionForTests()
    expect(useJobSelection().selectedProfileIds.value).toEqual([])
  })
})
