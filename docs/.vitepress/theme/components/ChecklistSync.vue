<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vitepress'

const API_URL = (
  (import.meta.env.VITE_CHECKLIST_API_URL as string | undefined) ?? ''
).replace(/\/+$/, '')

const TOKEN_STORAGE_KEY = 'zdocs05:sync-token'

const route = useRoute()
const total = ref(0)
const checked = ref(0)
const isUnlocked = ref(false)
const syncStatus = ref<'idle' | 'loading' | 'saving' | 'synced' | 'error'>('idle')
const statusMessage = ref('')

const hasCloud = Boolean(API_URL)
const percent = computed(() =>
  total.value > 0 ? Math.round((checked.value / total.value) * 100) : 0
)

let checkboxMap = new Map<string, HTMLInputElement>()
let cleanupListeners: Array<() => void> = []
let saveTimer: ReturnType<typeof setTimeout> | null = null

function getPagePath(): string {
  return route.path.replace(/\/+$/, '') || '/'
}

function getLocalStorageKey(): string {
  return `zdocs05:checklist:${getPagePath()}`
}

function getItemLabelText(li: HTMLElement): string {
  const clone = li.cloneNode(true) as HTMLElement
  clone.querySelectorAll('ul, ol, input').forEach((el) => el.remove())
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'item'
  )
}

function readLocalState(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(getLocalStorageKey())
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalState(state: Record<string, boolean>): void {
  try {
    localStorage.setItem(getLocalStorageKey(), JSON.stringify(state))
  } catch {
    // Ignore storage quota errors
  }
}

function collectCurrentState(): Record<string, boolean> {
  const state: Record<string, boolean> = {}
  checkboxMap.forEach((input, key) => {
    state[key] = input.checked
  })
  return state
}

function updateCountsAndStyles(): void {
  let done = 0
  checkboxMap.forEach((input) => {
    const li = input.closest('li')
    if (li) {
      li.classList.toggle('is-checked', input.checked)
    }
    if (input.checked) done++
  })
  checked.value = done
  total.value = checkboxMap.size
}

function applyState(state: Record<string, boolean>): void {
  checkboxMap.forEach((input, key) => {
    if (key in state) {
      input.checked = Boolean(state[key])
    } else {
      input.checked = input.dataset.defaultChecked === 'true'
    }
  })
  updateCountsAndStyles()
}

async function pushCloudState(state: Record<string, boolean>): Promise<void> {
  if (!hasCloud || !isUnlocked.value) return
  const token = localStorage.getItem(TOKEN_STORAGE_KEY)
  if (!token) return

  syncStatus.value = 'saving'
  statusMessage.value = 'Saving…'
  try {
    const res = await fetch(
      `${API_URL}/state?page=${encodeURIComponent(getPagePath())}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ state }),
      }
    )

    if (res.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      isUnlocked.value = false
      syncStatus.value = 'error'
      statusMessage.value = 'Invalid passphrase'
      return
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    syncStatus.value = 'synced'
    statusMessage.value = 'Synced'
  } catch {
    syncStatus.value = 'error'
    statusMessage.value = 'Sync failed (saved locally)'
  }
}

function scheduleCloudSave(): void {
  if (!hasCloud || !isUnlocked.value) return
  if (saveTimer) clearTimeout(saveTimer)
  syncStatus.value = 'saving'
  statusMessage.value = 'Saving…'
  saveTimer = setTimeout(() => {
    void pushCloudState(collectCurrentState())
  }, 350)
}

async function fetchCloudState(): Promise<void> {
  if (!hasCloud || total.value === 0) return
  syncStatus.value = 'loading'
  statusMessage.value = 'Loading…'
  try {
    const res = await fetch(
      `${API_URL}/state?page=${encodeURIComponent(getPagePath())}`
    )
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as {
      state?: Record<string, boolean>
      updatedAt?: string | null
    }
    if (data.state && Object.keys(data.state).length > 0) {
      applyState(data.state)
      writeLocalState(data.state)
    }
    syncStatus.value = 'synced'
    statusMessage.value = isUnlocked.value ? 'Synced' : 'Cloud read-only'
  } catch {
    syncStatus.value = 'error'
    statusMessage.value = 'Offline (local mode)'
  }
}

async function unlockSync(): Promise<void> {
  if (!hasCloud) return
  const token = window.prompt('Enter your ZDocs05 sync passphrase:')
  if (!token) return

  syncStatus.value = 'loading'
  statusMessage.value = 'Verifying…'
  try {
    const res = await fetch(`${API_URL}/verify`, {
      headers: { Authorization: `Bearer ${token.trim()}` },
    })
    if (!res.ok) {
      syncStatus.value = 'error'
      statusMessage.value = 'Wrong passphrase'
      return
    }
    localStorage.setItem(TOKEN_STORAGE_KEY, token.trim())
    isUnlocked.value = true
    syncStatus.value = 'synced'
    statusMessage.value = 'Synced'
    await pushCloudState(collectCurrentState())
  } catch {
    syncStatus.value = 'error'
    statusMessage.value = 'Could not reach Worker'
  }
}

function lockSync(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY)
  isUnlocked.value = false
  syncStatus.value = 'idle'
  statusMessage.value = 'Cloud read-only'
}

async function resetProgress(): Promise<void> {
  if (!window.confirm('Reset all checkboxes on this page?')) return

  localStorage.removeItem(getLocalStorageKey())
  applyState({})

  if (hasCloud && isUnlocked.value) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (token) {
      syncStatus.value = 'saving'
      statusMessage.value = 'Resetting…'
      try {
        const res = await fetch(
          `${API_URL}/state?page=${encodeURIComponent(getPagePath())}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }
        )
        syncStatus.value = res.ok ? 'synced' : 'error'
        statusMessage.value = res.ok ? 'Reset & synced' : 'Reset locally only'
      } catch {
        syncStatus.value = 'error'
        statusMessage.value = 'Reset locally only'
      }
    }
  }
}

function teardown(): void {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  cleanupListeners.forEach((fn) => fn())
  cleanupListeners = []
  checkboxMap = new Map()
}

async function initChecklists(): Promise<void> {
  teardown()
  await nextTick()

  const docRoot = document.querySelector('.vp-doc')
  if (!docRoot) {
    total.value = 0
    checked.value = 0
    return
  }

  const inputs = Array.from(
    docRoot.querySelectorAll<HTMLInputElement>('input.zdocs-task-checkbox')
  )
  if (inputs.length === 0) {
    total.value = 0
    checked.value = 0
    return
  }

  const seen = new Map<string, number>()
  for (const input of inputs) {
    const li = input.closest('li')
    const base = slugify(li ? getItemLabelText(li) : 'item')
    const count = (seen.get(base) ?? 0) + 1
    seen.set(base, count)
    const key = count > 1 ? `${base}-${count}` : base
    checkboxMap.set(key, input)

    const onChange = () => {
      updateCountsAndStyles()
      writeLocalState(collectCurrentState())
      scheduleCloudSave()
    }
    input.addEventListener('change', onChange)
    cleanupListeners.push(() => input.removeEventListener('change', onChange))
  }

  isUnlocked.value = Boolean(localStorage.getItem(TOKEN_STORAGE_KEY))
  applyState(readLocalState())
  await fetchCloudState()
}

onMounted(() => {
  void initChecklists()
})

watch(
  () => route.path,
  () => {
    void initChecklists()
  }
)

onBeforeUnmount(() => {
  teardown()
})
</script>

<template>
  <div v-if="total > 0" class="zdocs-checklist-bar">
    <div class="zdocs-checklist-top">
      <span class="zdocs-checklist-count">
        Progress: <strong>{{ checked }} / {{ total }}</strong> ({{ percent }}%)
      </span>

      <div class="zdocs-checklist-actions">
        <span
          v-if="hasCloud && statusMessage"
          class="zdocs-sync-badge"
          :class="`is-${syncStatus}`"
        >
          {{ statusMessage }}
        </span>
        <span v-else-if="!hasCloud" class="zdocs-sync-badge is-idle">
          Local only
        </span>

        <button
          v-if="hasCloud && !isUnlocked"
          type="button"
          class="zdocs-checklist-btn"
          @click="unlockSync"
        >
          Unlock sync
        </button>
        <button
          v-else-if="hasCloud && isUnlocked"
          type="button"
          class="zdocs-checklist-btn"
          @click="lockSync"
        >
          Lock
        </button>

        <button
          type="button"
          class="zdocs-checklist-btn is-danger"
          :disabled="checked === 0"
          @click="resetProgress"
        >
          Reset
        </button>
      </div>
    </div>

    <div class="zdocs-progress-track" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
      <div class="zdocs-progress-fill" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>
