import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import ConfirmDialog from 'primevue/confirmdialog'
import ProfileSelector from '../components/ProfileSelector.vue'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'
import type { ProfileConfig, ProfileInput } from '../types/profile'

const last = <T>(items: T[]): T => items[items.length - 1]!

function seed(name: string, overrides: Partial<ProfileInput> = {}) {
  const { createProfile } = useProfiles()
  const result = createProfile({
    name,
    width: 1920,
    height: 1080,
    fit: 'contain',
    format: 'jpeg',
    compressionLevel: 80,
    ...overrides,
  })
  if (!result.ok) throw new Error(result.error)
}

let wrapper: VueWrapper

function mountSelector() {
  wrapper = mount(ProfileSelector, {
    props: {
      selectedProfileIds: [],
      openProfile: null,
      'onUpdate:selectedProfileIds': (v: string[]) => wrapper.setProps({ selectedProfileIds: v }),
      'onUpdate:openProfile': (v: unknown) => wrapper.setProps({ openProfile: v }),
    },
  })
  return wrapper
}

// Deleting a Profile goes through a real PrimeVue ConfirmDialog, which is
// mounted once at the app root (see App.vue) — mount it alongside
// ProfileSelector here so the confirmation's accept button actually renders.
function mountSelectorWithConfirm() {
  const Host = defineComponent({
    components: { ProfileSelector, ConfirmDialog },
    data() {
      return { selectedProfileIds: [] as string[], openProfile: null as ProfileConfig | null }
    },
    template: `
      <div>
        <ConfirmDialog />
        <ProfileSelector
          :selected-profile-ids="selectedProfileIds"
          :open-profile="openProfile"
          @update:selected-profile-ids="selectedProfileIds = $event"
          @update:open-profile="openProfile = $event"
        />
      </div>
    `,
  })
  wrapper = mount(Host)
  return wrapper
}

describe('ProfileSelector', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  it('renders a card per saved Profile with spec badges, plus the one-off card', () => {
    seed('thumbnail', { fit: 'cover', width: 400, height: 400, format: 'webp', compressionLevel: 65 })
    mountSelector()

    const cards = wrapper.findAll('[data-testid="profile-option"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('thumbnail')
    expect(cards[0]!.text()).toContain('400×400')
    expect(cards[0]!.text()).toContain('WEBP')
    expect(cards[0]!.text()).toContain('q65')
    expect(cards[0]!.text()).toContain('Cover')

    expect(wrapper.find('[data-testid="open-profile-option"]').text()).toContain('One-off')
  })

  it('updates selectedProfileIds when a card checkbox is ticked', async () => {
    seed('banner')
    mountSelector()

    await wrapper.find('[data-testid="profile-option"] input[type="checkbox"]').setValue(true)

    const emitted = wrapper.emitted('update:selectedProfileIds')
    expect(emitted).toBeTruthy()
    expect(last(emitted!)[0]).toHaveLength(1)
  })

  it('toggles selection when the card itself (not just the checkbox) is clicked', async () => {
    seed('banner')
    mountSelector()

    await wrapper.find('[data-testid="profile-option"]').trigger('click')

    expect(last(wrapper.emitted('update:selectedProfileIds')!)[0]).toHaveLength(1)
  })

  it('emits a config when the one-off card is enabled and null when disabled', async () => {
    mountSelector()
    const toggle = wrapper.find('[data-testid="open-profile-option"] input[type="checkbox"]')

    await toggle.setValue(true)
    let emitted = wrapper.emitted('update:openProfile')!
    expect(last(emitted)[0]).toMatchObject({ width: 1920, height: 1080, fit: 'contain' })

    await toggle.setValue(false)
    emitted = wrapper.emitted('update:openProfile')!
    expect(last(emitted)[0]).toBeNull()
  })

  it('shows the one-off config fields only while the one-off card is enabled', async () => {
    mountSelector()
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(false)

    await wrapper.find('[data-testid="open-profile-option"] input[type="checkbox"]').setValue(true)
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(true)
  })

  it('unchecks the one-off card when the parent clears openProfile (two-way v-model)', async () => {
    mountSelector()
    await wrapper.find('[data-testid="open-profile-option"] input[type="checkbox"]').setValue(true)
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(true)

    await wrapper.setProps({ openProfile: null })
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(false)
  })

  it('hides the name filter until there are more than 8 Profiles, then filters', async () => {
    for (let i = 1; i <= 8; i++) seed(`profile-${i}`)
    mountSelector()
    expect(wrapper.find('[data-testid="profile-filter"]').exists()).toBe(false)

    wrapper.unmount()
    seed('zzz-extra')
    mountSelector()
    expect(wrapper.find('[data-testid="profile-filter"]').exists()).toBe(true)

    await wrapper.find('[data-testid="profile-filter"]').setValue('zzz')
    const cards = wrapper.findAll('[data-testid="profile-option"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('zzz-extra')
  })

  it('invites the user to the New Profile button below Submit Job when there are no Profiles', () => {
    mountSelector()
    expect(wrapper.find('[data-testid="profile-option"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('use New Profile below to create one')
    expect(wrapper.findAll('button').some((b) => b.text().includes('Create your first Profile'))).toBe(
      false,
    )
  })

  it('emits edit with the Profile when its pencil button is clicked', async () => {
    seed('banner')
    mountSelector()

    await wrapper.find('[data-testid="profile-option"] button').trigger('click')

    const emitted = wrapper.emitted('edit')
    expect(emitted).toBeTruthy()
    expect((emitted![0]![0] as { name: string }).name).toBe('banner')
  })

  it('shows a Delete button, sized to the delete-marked Profiles, only once at least one is marked', async () => {
    seed('banner')
    seed('logo')
    mountSelector()

    expect(wrapper.findAll('button').some((b) => b.text().includes('Delete'))).toBe(false)

    const deleteCheckboxes = wrapper.findAll('.delete-checkbox-wrap input[type="checkbox"]')
    await deleteCheckboxes[0]!.setValue(true)

    const deleteButton = wrapper.findAll('button').find((b) => b.text().includes('Delete'))!
    expect(deleteButton.text()).toContain('Delete (1)')

    await deleteCheckboxes[1]!.setValue(true)
    expect(
      wrapper.findAll('button').find((b) => b.text().includes('Delete'))!.text(),
    ).toContain('Delete (2)')
  })

  it('deletes only the marked Profiles once the confirmation is accepted', async () => {
    seed('banner')
    seed('logo')
    mountSelectorWithConfirm()

    await wrapper.find('.delete-checkbox-wrap input[type="checkbox"]').setValue(true)
    await wrapper.findAll('button').find((b) => b.text().includes('Delete'))!.trigger('click')
    await wrapper.vm.$nextTick()

    const acceptButton = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Delete'),
    ) as HTMLButtonElement
    acceptButton.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await wrapper.vm.$nextTick()

    const cards = wrapper.findAll('[data-testid="profile-option"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('logo')
  })

  it("doesn't touch the job-inclusion selection checkbox when marking a Profile for deletion", async () => {
    seed('banner')
    mountSelector()

    await wrapper.find('.delete-checkbox-wrap input[type="checkbox"]').setValue(true)

    expect(wrapper.emitted('update:selectedProfileIds')).toBeFalsy()
  })
})
