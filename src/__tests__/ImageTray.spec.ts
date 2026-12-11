import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import ImageTray from '../components/ImageTray.vue'

let wrapper: VueWrapper

function mountTray(files: File[] = []) {
  wrapper = mount(ImageTray, {
    props: {
      files,
      'onUpdate:files': (next: File[]) => wrapper.setProps({ files: next }),
    },
  })
  return wrapper
}

async function chooseFiles(files: File[]) {
  const input = wrapper.find('[data-testid="job-file-input"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
}

const png = (name: string, size = 1024) =>
  new File([new Uint8Array(size)], name, { type: 'image/png' })

describe('ImageTray', () => {
  beforeEach(() => {
    let n = 0
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: vi.fn<(file: Blob) => string>(() => `blob:thumb-${++n}`),
        revokeObjectURL: vi.fn<(url: string) => void>(),
      }),
    )
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.unstubAllGlobals()
  })

  it('invites a drop when empty, with the picker behind it', () => {
    mountTray()

    expect(wrapper.text()).toContain('Drop images here')
    const input = wrapper.find('[data-testid="job-file-input"]')
    expect(input.attributes('type')).toBe('file')
    expect(input.attributes('multiple')).toBeDefined()
    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(0)
  })

  it('shows a thumbnail per chosen image with the count and total size', async () => {
    mountTray()
    await chooseFiles([png('a.png', 2048), png('b.png', 2048)])

    const thumbs = wrapper.findAll('[data-testid="image-thumb"]')
    expect(thumbs).toHaveLength(2)
    expect(thumbs[0]!.find('img').attributes('src')).toMatch(/^blob:/)
    expect(wrapper.text()).toContain('2 images · 4 KB')
    expect(wrapper.text()).not.toContain('Drop images here')
  })

  it('adds to the images already chosen instead of replacing them', async () => {
    mountTray([png('a.png')])
    await chooseFiles([png('b.png')])

    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(2)
  })

  it('skips an image that is already on the table, and says so', async () => {
    const same = () =>
      new File([new Uint8Array(10)], 'a.png', { type: 'image/png', lastModified: 1 })
    mountTray([same()])
    await chooseFiles([same(), png('b.png')])

    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="duplicates-skipped"]').text()).toBe(
      '1 image was already here and was skipped.',
    )
  })

  it('lets Clear all be undone', async () => {
    mountTray([png('a.png'), png('b.png'), png('c.png')])

    await wrapper.find('[data-testid="clear-images"]').trigger('click')
    expect(wrapper.find('[data-testid="cleared-note"]').text()).toContain('Cleared 3 images.')

    await wrapper.find('[data-testid="undo-clear"]').trigger('click')
    expect(
      wrapper.findAll('[data-testid="image-thumb"]').map((t) => t.attributes('title')),
    ).toEqual(['a.png', 'b.png', 'c.png'])
    expect(wrapper.find('[data-testid="cleared-note"]').exists()).toBe(false)
  })

  it('forgets the cleared images once new ones are added', async () => {
    mountTray([png('a.png')])
    await wrapper.find('[data-testid="clear-images"]').trigger('click')

    await chooseFiles([png('z.png')])

    expect(wrapper.find('[data-testid="cleared-note"]').exists()).toBe(false)
  })

  it('removes one image, or all of them', async () => {
    mountTray([png('a.png'), png('b.png'), png('c.png')])

    await wrapper.find('[aria-label="Remove a.png"]').trigger('click')
    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(2)
    expect(URL.revokeObjectURL).toHaveBeenCalled()

    await wrapper.find('[data-testid="clear-images"]').trigger('click')
    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(0)
  })

  it('shows a HEIC image as a named card instead of a broken preview', () => {
    mountTray([new File([], 'IMG_0042.HEIC', { type: '' })])

    const thumb = wrapper.find('[data-testid="image-thumb"]')
    expect(thumb.find('img').exists()).toBe(false)
    expect(thumb.text()).toContain('IMG_0042.HEIC')
    expect(thumb.text()).toContain('HEIC')
  })

  it('accepts images dropped onto the window', async () => {
    mountTray()

    const drop = new Event('drop', { bubbles: true, cancelable: true }) as DragEvent
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [png('dropped.png')] } })
    window.dispatchEvent(drop)
    await wrapper.vm.$nextTick()

    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(1)
  })

  it('ignores drops and hides remove controls while disabled', async () => {
    mountTray([png('a.png')])
    await wrapper.setProps({ disabled: true })

    expect(wrapper.find('[aria-label="Remove a.png"]').exists()).toBe(false)
    const drop = new Event('drop', { bubbles: true, cancelable: true }) as DragEvent
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [png('b.png')] } })
    window.dispatchEvent(drop)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(1)
  })

  it('still stops the browser from opening a file dragged over it while disabled', async () => {
    mountTray([png('a.png')])
    await wrapper.setProps({ disabled: true })

    const over = new Event('dragover', { bubbles: true, cancelable: true }) as DragEvent
    Object.defineProperty(over, 'dataTransfer', { value: { types: ['Files'] } })
    window.dispatchEvent(over)

    expect(over.defaultPrevented).toBe(true)
    expect(wrapper.find('.image-tray').attributes('data-dragging')).toBe('false')
  })

  it('keeps its controls in place while disabled, so nothing jumps', async () => {
    mountTray([png('a.png')])
    await wrapper.setProps({ disabled: true })

    expect(wrapper.find('[data-testid="clear-images"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('.thumb-add-button').attributes('disabled')).toBeDefined()
  })

  it('drops the skipped-duplicates note once the Job starts', async () => {
    const same = () =>
      new File([new Uint8Array(10)], 'a.png', { type: 'image/png', lastModified: 1 })
    mountTray([same()])
    await chooseFiles([same()])
    expect(wrapper.find('[data-testid="duplicates-skipped"]').exists()).toBe(true)

    await wrapper.setProps({ disabled: true })

    expect(wrapper.find('[data-testid="duplicates-skipped"]').exists()).toBe(false)
  })

  it('numbers the images in the order their output files will be numbered', () => {
    mountTray([png('b.png'), png('a.png'), new File([], 'IMG_1.HEIC', { type: '' })])

    expect(wrapper.findAll('.thumb-seq').map((badge) => badge.text())).toEqual(['1', '2', '3'])
  })

  it('marks every image of the Job just processed, and names each image', async () => {
    mountTray([png('a.png'), png('b.png')])
    await wrapper.setProps({ processed: true })

    expect(wrapper.findAll('[data-testid="thumb-done"]')).toHaveLength(2)
    expect(wrapper.findAll('.thumb-caption').map((c) => c.text())).toEqual(['a.png', 'b.png'])
  })
})
