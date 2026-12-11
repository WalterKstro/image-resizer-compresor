import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import App from '../App.vue'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'
import { __resetJobSelectionForTests } from '../composables/useJobSelection'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import type { ProfileInput } from '../types/profile'

function seed(name: string, overrides: Partial<ProfileInput> = {}) {
  const result = useProfiles().createProfile({
    name,
    width: 1920,
    height: 1080,
    fit: 'contain',
    format: 'jpeg',
    compressionLevel: 80,
    ...overrides,
  })
  if (!result.ok) throw new Error(result.error)
  return result.profile
}

let wrapper: VueWrapper

const body = () => document.body
const drawer = () => body().querySelector('[data-testid="profiles-drawer"]') as HTMLElement | null
const drawerRows = () =>
  [...body().querySelectorAll('[data-testid="drawer-profile"]')] as HTMLElement[]
const row = (name: string) => drawerRows().find((r) => r.textContent?.includes(name))!
const form = () => body().querySelector('[data-testid="profile-form"]') as HTMLFormElement | null
const chip = (name: string) =>
  wrapper.findAll('[data-testid="profile-chip"]').find((c) => c.text().includes(name))

function click(el: Element | null | undefined) {
  el!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  return flushPromises()
}

function buttonIn(root: ParentNode, text: string) {
  return [...root.querySelectorAll('button')].find(
    (b) => b.textContent?.includes(text) || b.getAttribute('aria-label')?.includes(text),
  )
}

async function openDrawer() {
  wrapper = mount(App, { attachTo: document.body })
  await wrapper
    .find('header')
    .findAll('button')
    .find((b) => b.text().includes('Profiles'))!
    .trigger('click')
  await flushPromises()
}

async function submitForm(name?: string) {
  const f = form()!
  if (name !== undefined) {
    const input = f.querySelector('input[name="name"]') as HTMLInputElement
    input.value = name
    input.dispatchEvent(new Event('input'))
  }
  f.dispatchEvent(new Event('submit'))
  await flushPromises()
}

describe('Profiles drawer', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
    __resetJobSelectionForTests()
    useProfilesPanel().close()
  })

  afterEach(() => {
    wrapper?.unmount()
    document.body.innerHTML = ''
  })

  it('opens from the header and lists every Profile with its details', async () => {
    seed('web')
    seed('square', { fit: 'pad', width: 800, height: 800, padColor: '#000000' })
    await openDrawer()

    expect(drawer()).not.toBeNull()
    expect(drawerRows()).toHaveLength(2)
    expect(row('square').textContent).toContain('800×800 · Pad #000000 · JPEG · quality 80')
  })

  it('creates a Profile, selects it for the Job and returns to the list', async () => {
    await openDrawer()

    await click(buttonIn(drawer()!, 'New Profile'))
    await submitForm('thumbnail')

    expect(form()).toBeNull()
    expect(row('thumbnail')).toBeDefined()
    expect(chip('thumbnail')!.attributes('aria-pressed')).toBe('true')
    // Selected behind the drawer, so it says so.
    expect(body().querySelector('[data-testid="drawer-notice"]')!.textContent).toContain(
      '“thumbnail” is selected for this Job.',
    )
  })

  it('shows a clashing name under the Name field', async () => {
    seed('web')
    await openDrawer()

    await click(buttonIn(drawer()!, 'New Profile'))
    await submitForm('WEB')

    const nameError = form()!.querySelector('.field-error')
    expect(nameError!.textContent).toContain('Another Profile is already called “web”.')
    expect(form()!.querySelector('input[name="name"]')!.getAttribute('aria-invalid')).toBe('true')
  })

  it('focuses the name when the form opens', async () => {
    await openDrawer()

    await click(buttonIn(drawer()!, 'New Profile'))

    expect(document.activeElement).toBe(form()!.querySelector('input[name="name"]'))
  })

  it('edits a Profile in place', async () => {
    seed('banner', { fit: 'cover', width: 400, height: 400 })
    await openDrawer()

    await click(buttonIn(row('banner'), 'Edit banner'))
    const name = form()!.querySelector('input[name="name"]') as HTMLInputElement
    expect(name.value).toBe('banner')

    await submitForm('hero')

    expect(row('hero')).toBeDefined()
    expect(chip('hero')).toBeDefined()
    expect(chip('banner')).toBeUndefined()
  })

  it('duplicates a Profile into a new, unsaved form', async () => {
    seed('web')
    await openDrawer()

    await click(buttonIn(row('web'), 'Duplicate web'))

    expect(drawer()!.textContent).toContain('New Profile')
    const name = form()!.querySelector('input[name="name"]') as HTMLInputElement
    expect(name.value).toBe('web copy')
    expect(useProfiles().profiles.value.map((p) => p.name)).toEqual(['web'])

    await click(buttonIn(form()!, 'Cancel'))
    expect(useProfiles().profiles.value.map((p) => p.name)).toEqual(['web'])
  })

  it('saves the duplicate only once it is created', async () => {
    seed('web')
    await openDrawer()
    await click(buttonIn(row('web'), 'Duplicate web'))

    await click(buttonIn(form()!, 'Create Profile'))

    expect(useProfiles().profiles.value.map((p) => p.name)).toEqual(['web', 'web copy'])
  })

  it('deletes a Profile after a confirmation that names it', async () => {
    seed('web')
    seed('logo')
    await openDrawer()
    await chip('web')!.trigger('click')

    await click(buttonIn(row('web'), 'Delete web'))

    const confirm = body().querySelector('.p-confirmdialog') as HTMLElement
    expect(confirm.textContent).toContain('Delete “web”?')
    const accept = buttonIn(confirm, 'Delete')!
    const reject = buttonIn(confirm, 'Cancel')!
    expect(accept.className).toContain('p-button-danger')
    expect(reject.className).toMatch(/p-button-(secondary|text|outlined)/)

    await click(accept)

    expect(drawerRows().map((r) => r.textContent)).not.toContain(expect.stringContaining('web'))
    expect(row('logo')).toBeDefined()
    expect(chip('web')).toBeUndefined()
  })

  it('opens straight on the form from the Job bar', async () => {
    seed('web')
    wrapper = mount(App, { attachTo: document.body })

    await wrapper.find('[aria-label="New Profile"]').trigger('click')
    await flushPromises()

    expect(form()).not.toBeNull()
  })

  it('goes back to the Job once a Profile started from the Job bar is created', async () => {
    seed('web')
    wrapper = mount(App, { attachTo: document.body })
    await wrapper.find('[aria-label="New Profile"]').trigger('click')
    await flushPromises()

    await submitForm('hero')

    expect(useProfilesPanel().isOpen.value).toBe(false)
    expect(chip('hero')!.attributes('aria-pressed')).toBe('true')
  })
})
