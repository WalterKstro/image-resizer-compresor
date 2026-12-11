import { describe, expect, it } from 'vitest'
import {
  canPreviewInBrowser,
  filenamePreviews,
  formatBytes,
  outputSummary,
  submitBlocker,
} from '../utils/jobSummary'
import type { ProfileFormat } from '../types/profile'

const profile = (format: ProfileFormat) => ({ format })

describe('outputSummary — what a Job will produce', () => {
  it('multiplies images by Profiles into a ZIP', () => {
    expect(outputSummary(12, [profile('jpeg'), profile('webp')])).toBe(
      '12 images × 2 Profiles → 24 files · ZIP',
    )
  })

  it('names the image format when the Job is one image against one Profile', () => {
    expect(outputSummary(1, [profile('webp')])).toBe('1 image × 1 Profile → 1 file · WEBP')
  })

  it('is still a ZIP for one image against several Profiles', () => {
    expect(outputSummary(1, [profile('jpeg'), profile('png')])).toBe(
      '1 image × 2 Profiles → 2 files · ZIP',
    )
  })

  it('has nothing to summarise without images or Profiles', () => {
    expect(outputSummary(0, [profile('jpeg')])).toBeNull()
    expect(outputSummary(3, [])).toBeNull()
  })
})

describe('submitBlocker — why Process is disabled', () => {
  it('asks for images first, then a Profile, then a prefix', () => {
    expect(submitBlocker({ imageCount: 0, profileCount: 0, filenamePrefix: '' })).toBe(
      'Add images to process.',
    )
    expect(submitBlocker({ imageCount: 2, profileCount: 0, filenamePrefix: '' })).toBe(
      'Select at least one Profile.',
    )
    expect(submitBlocker({ imageCount: 2, profileCount: 1, filenamePrefix: '   ' })).toBe(
      'Type a filename prefix.',
    )
  })

  it('rejects characters a filename can’t hold, naming them', () => {
    expect(submitBlocker({ imageCount: 2, profileCount: 1, filenamePrefix: 'photos/event_' })).toBe(
      'The filename prefix can’t contain / \\ : * ? " < > |',
    )
  })

  it('stops two selected Profiles that would share a folder in the ZIP', () => {
    expect(
      submitBlocker({
        imageCount: 2,
        profileCount: 2,
        filenamePrefix: 'event_',
        profileNames: ['Web', ' web'],
      }),
    ).toBe('Two selected Profiles are both called “web”. Rename one in Profiles.')
  })

  it('lets a complete Job through', () => {
    expect(submitBlocker({ imageCount: 2, profileCount: 1, filenamePrefix: 'event_' })).toBeNull()
  })
})

describe('filenamePreviews — the first output path for every Profile', () => {
  const named = (name: string, format: ProfileFormat) => ({ name, format })

  it('names each Profile’s folder in the ZIP, even when formats match', () => {
    expect(
      filenamePreviews('event_', 12, [
        named('web', 'jpeg'),
        named('thumb ', 'jpeg'),
        named('hero', 'webp'),
      ]),
    ).toEqual(['web/event_01.jpg', 'thumb/event_01.jpg', 'hero/event_01.webp'])
  })

  it('names the file alone when the Job is one image against one Profile', () => {
    expect(filenamePreviews('event_', 1, [named('web', 'webp')])).toEqual(['event_1.webp'])
    expect(filenamePreviews('event_', 0, [named('web', 'webp')])).toEqual(['event_1.webp'])
  })

  it('falls back to jpg before a Profile is selected', () => {
    expect(filenamePreviews('event_', 0, [])).toEqual(['event_1.jpg'])
  })

  it('previews nothing without a prefix', () => {
    expect(filenamePreviews('  ', 3, [named('web', 'png')])).toEqual([])
  })
})

describe('formatBytes', () => {
  it('reads like a file browser', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(84_749)).toBe('83 KB')
    expect(formatBytes(1_258_291)).toBe('1.2 MB')
    expect(formatBytes(39_845_888)).toBe('38 MB')
  })
})

describe('canPreviewInBrowser', () => {
  it('previews the formats browsers decode', () => {
    expect(canPreviewInBrowser(new File([], 'a.jpg', { type: 'image/jpeg' }))).toBe(true)
    expect(canPreviewInBrowser(new File([], 'a.webp', { type: 'image/webp' }))).toBe(true)
  })

  it('does not preview HEIC, whether or not the browser knows its type', () => {
    expect(canPreviewInBrowser(new File([], 'IMG_1.HEIC', { type: 'image/heic' }))).toBe(false)
    expect(canPreviewInBrowser(new File([], 'IMG_2.heic', { type: '' }))).toBe(false)
  })
})
