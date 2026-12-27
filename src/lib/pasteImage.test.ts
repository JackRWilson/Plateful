import { afterEach, expect, it, vi } from 'vitest'
import { pastedImages, readClipboardImages } from './pasteImage'

const png = new File(['x'], 'a.png', { type: 'image/png' })
const data = (files: File[], text = '') => ({ files, getData: () => text }) as unknown as DataTransfer
const clipboard = (read: () => Promise<unknown>) => vi.stubGlobal('navigator', { clipboard: { read } })
afterEach(() => vi.unstubAllGlobals())

it('takes pasted pictures, but leaves text to the field it is for', () => {
  expect(pastedImages(data([png, new File([''], 'a.pdf', { type: 'application/pdf' })]), false)).toEqual([png])
  expect(pastedImages(data([png]), true)).toEqual([png])
  expect(pastedImages(data([png], '2 cups flour'), true)).toEqual([])
  expect(pastedImages(null, false)).toEqual([])
})

it('reads a copied picture, and says when there is none or it may not', async () => {
  const item = (type: string) => ({ types: ['text/html', type], getType: async (t: string) => new Blob(['x'], { type: t }) })
  clipboard(async () => [item('image/png')])
  expect((await readClipboardImages()).map((f) => f.type)).toEqual(['image/png'])
  clipboard(async () => [item('text/plain')])
  await expect(readClipboardImages()).rejects.toThrow(/No image copied/)
  clipboard(async () => { throw new DOMException('', 'NotAllowedError') })
  await expect(readClipboardImages()).rejects.toThrow(/Allow pasting/)
})
