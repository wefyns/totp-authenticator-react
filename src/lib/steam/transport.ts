/**
 * Requests to Steam. They only work inside the browser extension: Steam sends no CORS headers,
 * and a page may not set the Cookie header, so a normal site can do neither.
 */

export const STEAM_API = 'https://api.steampowered.com'
export const STEAM_COMMUNITY = 'https://steamcommunity.com'

const TIMEOUT_MS = 20_000
const COOKIE_RULE_ID = 1

/** Steam result codes that this app tells apart. */
export const OK = 1
export const UNAVAILABLE = 20
export const RATE_LIMITED = 84

/** The few extension APIs in use, so the project does not need the full Chrome typings. */
interface ExtensionApi {
  runtime?: { id?: string }
  declarativeNetRequest?: {
    updateSessionRules: (options: {
      removeRuleIds?: number[]
      addRules?: unknown[]
    }) => Promise<void>
  }
}

const extensionApi = (): ExtensionApi | undefined =>
  (globalThis as { chrome?: ExtensionApi }).chrome

export function canReachSteam(): boolean {
  const api = extensionApi()
  return Boolean(api?.runtime?.id && api.declarativeNetRequest)
}

export type SteamErrorKind =
  /** Steam did not answer, or answered with something unreadable. */
  | 'network'
  /** The sign-in is missing, expired or revoked. */
  | 'auth'
  /** Steam understood the request and said no. */
  | 'rejected'

export class SteamError extends Error {
  readonly kind: SteamErrorKind

  constructor(kind: SteamErrorKind, message: string) {
    super(message)
    this.name = 'SteamError'
    this.kind = kind
  }
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      // The user's own Steam cookies are neither sent nor overwritten.
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new SteamError('network', 'Steam could not be reached. Check the connection.')
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

async function readJson(response: Response): Promise<Record<string, unknown>> {
  if (response.status === 429) {
    throw new SteamError('rejected', 'Steam asks to slow down. Wait a few minutes and try again.')
  }
  try {
    const data: unknown = await response.json()
    if (isRecord(data)) return data
  } catch {
    // Reported below.
  }
  throw new SteamError('network', `Steam sent an unreadable answer (HTTP ${response.status}).`)
}

export interface ApiAnswer {
  /** Steam's own result code; 1 is success. */
  result: number
  response: Record<string, unknown>
}

/** Calls a Steam Web API method. No cookies are involved. */
export async function callApi(
  method: string,
  input: Record<string, unknown>,
  verb: 'GET' | 'POST' = 'POST'
): Promise<ApiAnswer> {
  const params = new URLSearchParams({ input_json: JSON.stringify(input) })
  const url = `${STEAM_API}/${method}/v1/`
  const answer =
    verb === 'GET'
      ? await send(`${url}?${params.toString()}`, { method: verb })
      : await send(url, { method: verb, body: params })

  const code = answer.headers.get('x-eresult')
  // Without a result code this is an outage or a proxy page, not Steam's opinion of the request.
  if (code === null && !answer.ok) {
    if (answer.status === 429) return { result: RATE_LIMITED, response: {} }
    throw new SteamError('network', `Steam is not answering properly (HTTP ${answer.status}).`)
  }
  const result = Number(code ?? OK)
  if (result !== OK) return { result, response: {} }
  const { response } = await readJson(answer)
  return { result, response: isRecord(response) ? response : {} }
}

/**
 * Reads a mobileconf page as the given account.
 *
 * The cookie is added by a browser rule that exists only during the request and matches only
 * requests made by this extension. The lock spans all tabs of the extension, so two accounts
 * cannot swap cookies.
 */
export async function getAsAccount(
  path: 'getlist' | 'ajaxop',
  params: URLSearchParams,
  cookie: string
): Promise<Record<string, unknown>> {
  const api = extensionApi()
  const rules = api?.declarativeNetRequest
  const extensionId = api?.runtime?.id
  if (!rules || !extensionId) {
    throw new SteamError('network', 'Confirmations only work in the browser extension.')
  }

  return navigator.locks.request('steam-cookie', async () => {
    await rules.updateSessionRules({
      removeRuleIds: [COOKIE_RULE_ID],
      addRules: [
        {
          id: COOKIE_RULE_ID,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [{ header: 'cookie', operation: 'set', value: cookie }],
          },
          condition: {
            urlFilter: `|${STEAM_COMMUNITY}/mobileconf/`,
            initiatorDomains: [extensionId],
            resourceTypes: ['xmlhttprequest'],
          },
        },
      ],
    })
    try {
      const url = `${STEAM_COMMUNITY}/mobileconf/${path}?${params.toString()}`
      return await readJson(await send(url, { method: 'GET' }))
    } finally {
      await rules.updateSessionRules({ removeRuleIds: [COOKIE_RULE_ID] })
    }
  })
}
