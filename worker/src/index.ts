export interface Env {
  CHECKLIST_KV: KVNamespace
  SYNC_SECRET: string
  ALLOWED_ORIGINS?: string
}

interface ChecklistRecord {
  state: Record<string, boolean>
  updatedAt: string
}

function getCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? ''
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)

  const allowOrigin =
    allowed.length === 0 || allowed.includes(origin) ? origin || '*' : allowed[0]

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders,
    },
  })
}

function isAuthorized(request: Request, env: Env): boolean {
  if (!env.SYNC_SECRET) return false
  const auth = request.headers.get('Authorization') ?? ''
  const expected = `Bearer ${env.SYNC_SECRET}`
  if (auth.length !== expected.length) return false

  // Constant-time comparison
  let diff = 0
  for (let i = 0; i < auth.length; i++) {
    diff |= auth.charCodeAt(i) ^ expected.charCodeAt(i)
  }
  return diff === 0
}

function normalizePageKey(raw: string | null): string | null {
  if (!raw) return null
  const cleaned = raw.trim().replace(/\/+$/, '') || '/'
  if (cleaned.length > 200 || !cleaned.startsWith('/')) return null
  return `page:${cleaned}`
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = getCorsHeaders(request, env)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }

    const url = new URL(request.url)

    // Quick endpoint to verify passphrase from UI
    if (url.pathname === '/verify' && request.method === 'GET') {
      if (!isAuthorized(request, env)) {
        return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, cors)
      }
      return jsonResponse({ ok: true }, 200, cors)
    }

    if (url.pathname !== '/state') {
      return jsonResponse({ error: 'Not found' }, 404, cors)
    }

    const key = normalizePageKey(url.searchParams.get('page'))
    if (!key) {
      return jsonResponse({ error: 'Invalid or missing ?page= parameter' }, 400, cors)
    }

    // Public read so your progress loads automatically on any browser/device
    if (request.method === 'GET') {
      const record = await env.CHECKLIST_KV.get<ChecklistRecord>(key, 'json')
      return jsonResponse(
        record ?? { state: {}, updatedAt: null },
        200,
        cors
      )
    }

    // Writes & resets require your secret passphrase
    if (!isAuthorized(request, env)) {
      return jsonResponse({ error: 'Unauthorized' }, 401, cors)
    }

    if (request.method === 'PUT') {
      let parsed: unknown
      try {
        parsed = await request.json()
      } catch {
        return jsonResponse({ error: 'Invalid JSON body' }, 400, cors)
      }

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !('state' in parsed) ||
        typeof (parsed as { state: unknown }).state !== 'object' ||
        (parsed as { state: unknown }).state === null
      ) {
        return jsonResponse({ error: 'Body must be { state: Record<string, boolean> }' }, 400, cors)
      }

      const rawState = (parsed as { state: Record<string, unknown> }).state
      const state: Record<string, boolean> = {}
      for (const [k, v] of Object.entries(rawState)) {
        if (typeof v === 'boolean') state[k] = v
      }

      const record: ChecklistRecord = {
        state,
        updatedAt: new Date().toISOString(),
      }
      await env.CHECKLIST_KV.put(key, JSON.stringify(record))
      return jsonResponse(record, 200, cors)
    }

    if (request.method === 'DELETE') {
      await env.CHECKLIST_KV.delete(key)
      return jsonResponse({ state: {}, updatedAt: null }, 200, cors)
    }

    return jsonResponse({ error: 'Method not allowed' }, 405, cors)
  },
}
