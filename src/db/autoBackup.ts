import Dexie, { type EntityTable, type Table } from 'dexie'
import { toISO } from '../lib/dates'
import { uid } from '../lib/uid'
import { createBackup, parseBackup, readEverything, restoreBackup, type ParsedBackup } from './backup'
import { db } from './db'
import type { Photo } from './types'

/*
 * Two safety nets, both kept up to date after every change:
 * - Earlier versions, on this device. They undo mistakes, and work in every browser.
 * - A backup file in a folder the user picks. It survives losing the browser's data, and the
 *   device too if the folder syncs. Only some browsers let a web app write files on its own,
 *   so elsewhere the user is reminded to save one.
 */

interface Version {
  id: string
  /** When this was last the current state. */
  at: number
  data: Omit<ParsedBackup, 'photos' | 'exportedAt'>
}

interface FolderState {
  key: 'folder'
  handle: FileSystemDirectoryHandle
  file: string
  savedAt: number | null
  /** The version that was current at the last save, to skip saves that change nothing. */
  savedVersion: string | null
  problem: 'paused' | 'failed' | null
}
/** When the user last saved a backup by hand, or put off doing so. */
interface TimeState {
  key: 'exported' | 'snoozed'
  at: number
}

class BackupDB extends Dexie {
  versions!: EntityTable<Version, 'id'>
  /** Photos never change once saved, so versions share them. */
  photos!: EntityTable<Photo, 'id'>
  state!: Table<FolderState | TimeState, string>

  constructor() {
    super('plateful-backups')
    this.version(1).stores({ versions: 'id, at', photos: 'id', state: 'key' })
  }
}
export const backups = new BackupDB()

const KEEP_VERSIONS = 7

/** Records the current state. Starts a new version each day, and whenever a meal has gone, so deleted meals can be brought back. */
export async function saveVersion(): Promise<Version | undefined> {
  const { photos, ...data } = await readEverything()
  return backups.transaction('rw', backups.versions, backups.photos, async () => {
    const latest = await backups.versions.orderBy('at').last()
    // An empty library is more likely a loss than a choice. Leave what we have alone.
    if (!data.meals.length || (latest && JSON.stringify(latest.data) === JSON.stringify(data))) return latest
    const ids = new Set(data.meals.map((m) => m.id))
    const extend = latest && toISO(new Date(latest.at)) === toISO(new Date()) && latest.data.meals.every((m) => ids.has(m.id))
    const version: Version = { id: extend ? latest.id : uid(), at: Date.now(), data }
    await backups.versions.put(version)

    await backups.versions.orderBy('at').reverse().offset(KEEP_VERSIONS).delete()
    const used = new Set((await backups.versions.toArray()).flatMap((v) => v.data.meals.map((m) => m.photoId)))
    const stored = new Set(await backups.photos.toCollection().primaryKeys())
    await backups.photos.bulkDelete([...stored].filter((id) => !used.has(id)))
    await backups.photos.bulkAdd(photos.filter((p) => used.has(p.id) && !stored.has(p.id)))
    return version
  })
}

export async function openVersion(id: string): Promise<ParsedBackup> {
  const version = await backups.versions.get(id)
  if (!version) throw new Error('That version is no longer available.')
  const photos = await backups.photos.bulkGet(version.data.meals.flatMap((m) => m.photoId ?? []))
  return { ...version.data, photos: photos.filter((p) => p !== undefined), exportedAt: new Date(version.at).toISOString() }
}

export const canUseFolder = () => 'showDirectoryPicker' in window

const getFolder = async () => (await backups.state.get('folder')) as FolderState | undefined
const updateFolder = (patch: Partial<FolderState>) => backups.state.update('folder', patch)

async function saveToFolder(version: Version): Promise<void> {
  const folder = await getFolder()
  if (!folder) return
  const key = `${version.id} ${version.at}`
  try {
    if ((await folder.handle.queryPermission({ mode: 'readwrite' })) !== 'granted') return void (await updateFolder({ problem: 'paused' }))
    if (folder.savedVersion !== key) {
      const file = await folder.handle.getFileHandle(folder.file, { create: true })
      // Written to a temporary file and swapped in on close, so a crash can't leave half a backup.
      const out = await file.createWritable()
      await out.write(await createBackup())
      await out.close()
    }
    await updateFolder({ problem: null, savedVersion: key, savedAt: folder.savedVersion === key ? folder.savedAt : Date.now() })
  } catch (error) {
    console.error(error)
    await updateFolder({ problem: 'failed', savedVersion: null })
  }
}

async function run(): Promise<void> {
  const version = await saveVersion()
  if (version && (await db.meals.count())) await saveToFolder(version)
}

/** Brings every backup up to date. One tab at a time. */
export const backUpNow = (): Promise<void> => (navigator.locks ? navigator.locks.request('plateful-backup', run) : run())

let timer: ReturnType<typeof setTimeout> | undefined
const backUpSoon = (delay: number) => {
  clearTimeout(timer)
  timer = setTimeout(flush, delay)
}
function flush() {
  clearTimeout(timer)
  timer = undefined
  backUpNow().catch(console.error)
}

/** Watches for changes for as long as the app is open. */
export function startAutoBackup(): void {
  Dexie.on('storagemutated', (parts) => {
    if (Object.keys(parts).some((k) => k.startsWith('idb://plateful/'))) backUpSoon(3000)
  })
  // Phones often close an app without warning once it is out of sight.
  document.addEventListener('visibilitychange', () => document.hidden && timer && flush())
  // Catches up if the app closed before the last backup ran.
  backUpSoon(2000)
}

/** The part of a backup that isn't on this device, so that restoring it never overwrites newer edits. */
export function missingFrom(b: ParsedBackup, here: Set<string>): ParsedBackup {
  if (!here.size) return b
  const meals = b.meals.filter((m) => !here.has(m.id))
  const ids = new Set(meals.map((m) => m.id))
  const photoIds = new Set(meals.map((m) => m.photoId))
  return { ...b, meals, photos: b.photos.filter((p) => photoIds.has(p.id)), plan: b.plan.filter((e) => ids.has(e.mealId)), checks: [], manual: [], categories: [] }
}

/**
 * Lets the user pick the backup folder. If it already holds backups, such as from before
 * moving to a new device, `offer` is asked whether to bring in the meals missing here.
 * Resolves to false if the user backed out.
 */
export async function chooseFolder(offer: (missing: ParsedBackup) => Promise<boolean>): Promise<boolean> {
  let handle: FileSystemDirectoryHandle
  try {
    handle = await window.showDirectoryPicker!({ id: 'plateful', mode: 'readwrite', startIn: 'documents' })
  } catch (error) {
    if ((error as Error).name === 'AbortError') return false
    throw error
  }
  let newest: ParsedBackup | null = null
  for await (const entry of handle.values()) {
    if (entry.kind !== 'file' || !/^plateful-backup.*\.json$/.test(entry.name)) continue
    try {
      const found = parseBackup(await (await entry.getFile()).text())
      if (!newest || (found.exportedAt ?? '') > (newest.exportedAt ?? '')) newest = found
    } catch {
      // Damaged or not ours.
    }
  }
  const missing = newest && missingFrom(newest, new Set((await db.meals.toCollection().primaryKeys()) as string[]))
  if (missing?.meals.length && (await offer(missing))) await restoreBackup(missing, 'merge')

  // Each device writes its own file, so two sharing a folder never overwrite each other.
  const file = (await getFolder())?.file ?? `plateful-backup-${uid().slice(0, 4)}.json`
  await backups.state.put({ key: 'folder', handle, file, savedAt: null, savedVersion: null, problem: null })
  await backUpNow()
  return true
}

/** Browsers may ask again for access after a restart. Call from a tap. */
export async function resumeFolder(): Promise<void> {
  const folder = await getFolder()
  if (folder && (await folder.handle.requestPermission({ mode: 'readwrite' })) === 'granted') await backUpNow()
}

export const forgetFolder = () => backups.state.delete('folder')

/** Saves a backup through the phone's share sheet, or as a download. Resolves to false if the user backed out. */
export async function exportBackup(): Promise<boolean> {
  const file = new File([await createBackup()], `plateful-backup-${toISO(new Date())}.json`, { type: 'application/json' })
  let shared = false
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      shared = true
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false
    }
  }
  if (!shared) {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  await backups.state.put({ key: 'exported', at: Date.now() })
  return true
}

export const snoozeReminder = () => backups.state.put({ key: 'snoozed', at: Date.now() })

const WEEK = 7 * 24 * 60 * 60 * 1000

/** What the user needs to do about backups, if anything. */
export async function backupNeeded(now = Date.now()): Promise<'paused' | 'failed' | 'due' | null> {
  const folder = await getFolder()
  if (folder) return folder.problem
  const at = async (key: TimeState['key']) => ((await backups.state.get(key)) as TimeState | undefined)?.at ?? 0
  const [exported, snoozed] = [await at('exported'), await at('snoozed')]
  if (now - Math.max(exported, snoozed) < WEEK) return null
  // One or two meals are easily typed again; don't nag someone who is just trying the app.
  const unsaved = await db.meals.filter((m) => m.updatedAt > exported).count()
  return unsaved >= (exported ? 1 : 3) ? 'due' : null
}
