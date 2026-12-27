import type { SupabaseClient, User } from '@supabase/supabase-js'
import Dexie, { type EntityTable } from 'dexie'
import { useSyncExternalStore } from 'react'
import { backUpNow } from '../db/autoBackup'
import { db } from '../db/db'
import { refileWeeks } from '../db/groceries'
import { cleanSettings, getSettings, onSettings, updateSettings } from '../lib/settings'
import { emptyDoc, keyOf, mergeDocs, sameDocs, type SyncDoc } from './merge'

/*
 * Optional account. Signing in with Google keeps meals, plans and shopping lists the same on every
 * device. Without it nothing leaves the browser.
 *
 * Everything except photos is one row that only its owner can read, with a version number, so two
 * devices never overwrite each other: whoever is second merges and tries again. `base` remembers the
 * last synced state, which is how a deletion is told apart from something not yet received.
 * Photos never change once saved, so each is a file, uploaded once.
 *
 * The address and key are public by design: they only allow signing in.
 */
const URL = 'https://vyckrfabtcdlgjzxynpq.supabase.co'
const KEY = 'sb_publishable_ronigwqrt3Mlmn56K3KIwg_3GzYi1Gd'
const AUTH = 'plateful.auth'
const BUCKET = 'plateful-photos'
const APP = 'plateful'
const WAIT = 1500
const EVERY = 60_000

interface Base {
  key: 'base'
  user: string
  doc: SyncDoc
  /** Photos known to be in the account. */
  photos: string[]
}
class SyncDB extends Dexie {
  state!: EntityTable<Base, 'key'>
  constructor() {
    super('plateful-sync')
    this.version(1).stores({ state: 'key' })
  }
}
export const syncDb = new SyncDB()

/** Set by the Life Dashboard, which runs Plateful with its own signed-in connection. */
declare global {
  interface Window {
    PLATEFUL_HOST?: { client: SupabaseClient | null; openSettings(): void }
  }
}
export const host = window.PLATEFUL_HOST

export interface SyncState {
  status: 'off' | 'busy' | 'ok' | 'offline' | 'error'
  email: string
  error: string
}
let state: SyncState = { status: 'off', email: '', error: '' }
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
export const getSyncState = () => state
export function onSyncState(fn: () => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const useSyncState = () => useSyncExternalStore(onSyncState, getSyncState)

let client: SupabaseClient | null = null
let user: User | null = null

async function connect(): Promise<SupabaseClient> {
  if (client) return client
  // Only downloaded by people who sign in.
  const next = host?.client ?? (await import('@supabase/supabase-js')).createClient(URL, KEY, { auth: { flowType: 'pkce', storageKey: AUTH } })
  if (client) return client
  client = next
  client.auth.onAuthStateChange((_, session) => setTimeout(() => identify(session?.user ?? null)))
  identify((await client.auth.getSession()).data.session?.user ?? null)
  return client
}
function identify(next: User | null) {
  if (next?.id === user?.id) return
  user = next
  version = null
  retries = 0
  set({ status: user ? 'busy' : 'off', email: user?.email ?? '', error: '' })
  void syncNow()
}

async function readLocal(): Promise<SyncDoc> {
  const [meals, plan, checks, manual, categories] = await Promise.all([db.meals.toArray(), db.plan.toArray(), db.checks.toArray(), db.manual.toArray(), db.categories.toArray()])
  const { weekStartsOn, mealSlots } = getSettings()
  return { meals, plan, checks, manual, categories, settings: { weekStartsOn, mealSlots } }
}

const TABLES = ['meals', 'plan', 'checks', 'manual', 'categories'] as const
async function writeLocal(before: SyncDoc, after: SyncDoc): Promise<void> {
  for (const name of TABLES) {
    const key = keyOf[name] as (row: unknown) => string
    const kept = new Set((after[name] as unknown[]).map(key))
    const gone = (before[name] as unknown[]).filter((r) => !kept.has(key(r)))
    const table = db[name] as Dexie.Table<unknown, unknown>
    await table.bulkDelete(name === 'checks' ? (gone as SyncDoc['checks']).map((c) => [c.weekStart, c.itemKey]) : gone.map(key))
    await table.bulkPut(after[name] as unknown[])
  }
}

/** The account's version we last saw, to skip downloading what has not changed. */
let version: number | null = null
let remote: SyncDoc = emptyDoc()

const need = <T>(r: { data: T; error: unknown }): T => {
  if (r.error) throw r.error
  return r.data
}
const table = () => client!.from('app_data')
const files = () => client!.storage.from(BUCKET)
const photoIds = (doc: SyncDoc) => doc.meals.flatMap((m) => m.photoId ?? [])

async function fetchRemote(): Promise<void> {
  const [head] = need(await table().select('version').eq('app', APP)) as { version: number }[]
  if (head && head.version === version) return
  const [row] = head ? (need(await table().select('version, data').eq('app', APP)) as { version: number; data: SyncDoc }[]) : []
  version = row?.version ?? 0
  remote = { ...emptyDoc(), ...row?.data }
}

async function save(doc: SyncDoc): Promise<boolean> {
  const row = { data: doc, version: version! + 1 }
  if (version) {
    const saved = need(await table().update({ ...row, updated_at: new Date().toISOString() }).eq('app', APP).eq('version', version).select('version')) ?? []
    if (!saved.length) return false
  } else {
    const { error } = await table().insert({ ...row, app: APP })
    if (error?.code === '23505') return false // another device created it meanwhile
    if (error) throw error
  }
  version = row.version
  remote = doc
  return true
}

/** Uploads photos the account lacks. One that is missing here too is skipped. */
async function sendPhotos(doc: SyncDoc, known: Set<string>): Promise<void> {
  const inAccount = new Set([...known, ...photoIds(remote)])
  for (const id of photoIds(doc)) {
    if (inAccount.has(id)) continue
    const photo = await db.photos.get(id)
    if (!photo) continue
    const { error } = await files().upload(`${user!.id}/${id}`, photo.blob, { contentType: photo.blob.type || 'image/jpeg', upsert: true })
    if (error) throw error
    known.add(id)
  }
}
/** Fetches photos this device lacks. One failing leaves that meal without a picture until next time. */
async function getPhotos(doc: SyncDoc): Promise<void> {
  const here = new Set(await db.photos.toCollection().primaryKeys())
  for (const id of photoIds(doc)) {
    if (here.has(id)) continue
    const { data } = await files().download(`${user!.id}/${id}`)
    if (data) await db.photos.put({ id, blob: data })
  }
  const used = new Set(photoIds(await readLocal()))
  await db.photos.bulkDelete([...here].filter((id) => !used.has(id)))
}

async function round(who: string): Promise<void> {
  let base = await syncDb.state.get('base')
  if (base && base.user !== who) {
    // Someone else's meals. They stay in Earlier versions and in that account.
    await backUpNow()
    base = { key: 'base', user: who, doc: await readLocal(), photos: [] }
  } else if (!base) {
    await backUpNow()
    base = { key: 'base', user: who, doc: emptyDoc(), photos: [] }
  }
  const known = new Set(base.photos)

  for (let attempt = 0; attempt < 5; attempt++) {
    await fetchRemote()
    if (user?.id !== who) return
    const { merged, mine } = await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
      const mine = await readLocal()
      // A device that suddenly has nothing has more likely lost its data than deleted every meal.
      const lost = !mine.meals.length && base.doc.meals.length > 1
      const merged = mergeDocs(lost ? emptyDoc() : base.doc, mine, remote)
      if (!sameDocs(mine, merged)) await writeLocal(mine, merged)
      return { merged, mine }
    })
    const { weekStartsOn, mealSlots } = cleanSettings(merged.settings)
    if (mealSlots !== mine.settings.mealSlots) updateSettings({ mealSlots })
    if (merged.settings.weekStartsOn !== mine.settings.weekStartsOn) {
      updateSettings({ weekStartsOn })
      await refileWeeks(weekStartsOn)
      continue // the lists were refiled, so merge once more
    }
    await sendPhotos(merged, known)
    if (!sameDocs(merged, remote)) {
      const unused = photoIds(remote).filter((id) => !photoIds(merged).includes(id))
      if (!(await save(merged))) continue
      if (unused.length) await files().remove(unused.map((id) => `${who}/${id}`))
    }
    const used = new Set(photoIds(merged))
    await syncDb.state.put({ key: 'base', user: who, doc: merged, photos: [...new Set([...known, ...used])].filter((id) => used.has(id)) })
    await getPhotos(merged)
    return
  }
  throw new Error('Too many changes at once. Trying again soon.')
}

let running: Promise<void> | null = null
let again = false
let timer: ReturnType<typeof setTimeout> | undefined
let retries = 0

/** One at a time, across tabs too. Changes made meanwhile get another round. */
export function syncNow(): Promise<void> {
  if (!user || !client) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  clearTimeout(timer)
  const who = user.id
  const work = () => round(who)
  running = (navigator.locks ? navigator.locks.request('plateful-sync', work) : work())
    .then(() => {
      retries = 0
      if (user?.id === who) set({ status: 'ok', error: '' })
    })
    .catch((e: { message?: string; code?: string }) => {
      if (user?.id !== who) return
      const away = !navigator.onLine || /fetch|network|load failed/i.test(e.message ?? '')
      if (!away) console.warn('Plateful sync:', e.message)
      const missing = e.code === 'PGRST205' || e.code === '42P01' || /bucket not found/i.test(e.message ?? '')
      set({ status: away ? 'offline' : 'error', error: missing ? 'The account storage for Plateful is not set up yet.' : (e.message ?? '') })
      timer = setTimeout(syncNow, Math.min(300_000, 5000 * 2 ** retries++))
    })
    .finally(() => {
      running = null
      if (again) {
        again = false
        void syncNow()
      }
    })
  return running
}

const soon = () => {
  if (!user) return
  clearTimeout(timer)
  timer = setTimeout(syncNow, WAIT)
}

export function startSync(): void {
  Dexie.on('storagemutated', (parts) => {
    // Our own writes come through here too. They cost one quick check that finds nothing to do.
    if (Object.keys(parts).some((k) => k.startsWith('idb://plateful/'))) soon()
  })
  onSettings(soon)
  const look = () => void (document.visibilityState === 'visible' && syncNow())
  document.addEventListener('visibilitychange', () => (document.hidden ? timer && void syncNow() : look()))
  window.addEventListener('focus', look)
  window.addEventListener('online', look)
  setInterval(look, EVERY)
  if (host ? host.client : localStorage.getItem(AUTH) || new URLSearchParams(location.search).has('code')) connect().catch(() => set({ status: 'offline' }))
}

export async function signIn(): Promise<void> {
  const { auth } = await connect()
  const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } })
  if (error) throw error
}
export async function signOut(): Promise<void> {
  await syncNow()
  await client?.auth.signOut({ scope: 'local' })
}
