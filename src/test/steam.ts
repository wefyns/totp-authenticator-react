import { vi } from 'vitest'

export const STEAM_ID = '76561198012345679'
export const IDENTITY = 'BMrcfHl0Pql0hVWtmWBd9oh0stY='
export const SERVER_TIME = 1_798_201_322

export const jwt = (exp: number, sub = STEAM_ID): string =>
  `h.${Buffer.from(JSON.stringify({ sub, exp })).toString('base64url')}.s`

export const FRESH = jwt(Math.floor(Date.now() / 1000) + 86_400)
export const STALE = jwt(1)

export const api = (response: unknown, eresult = 1): Response =>
  new Response(JSON.stringify({ response }), { headers: { 'x-eresult': String(eresult) } })
export const page = (data: unknown): Response => new Response(JSON.stringify(data))

export interface SteamCall {
  /** Last meaningful part of the path, e.g. "getlist" or "QueryTime". */
  name: string
  url: URL
  /** Decoded `input_json` of a Web API call. */
  input: Record<string, unknown>
  /** Cookie the browser rule would add to this request. */
  cookie?: string
}

type Handler = (call: SteamCall) => Response

/** Stands in for the extension APIs and for Steam. Unhandled calls fail the test. */
export function installSteam(handlers: Record<string, Handler>) {
  const calls: SteamCall[] = []
  let cookie: string | undefined

  vi.stubGlobal('chrome', {
    runtime: { id: 'extension-id' },
    declarativeNetRequest: {
      updateSessionRules: ({ addRules }: { addRules?: any[] }) => {
        cookie = addRules?.[0]?.action.requestHeaders[0].value
        return Promise.resolve()
      },
    },
  })
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: { request: (_name: string, run: () => unknown) => run() },
  })
  vi.stubGlobal('fetch', (input: string, init: RequestInit) => {
    const url = new URL(input, 'https://app.test')
    if (url.host === 'app.test') return Promise.resolve(new Response(null))
    const name =
      url.pathname
        .split('/')
        .filter(part => part && part !== 'v1')
        .at(-1) ?? ''
    const params = init.body instanceof URLSearchParams ? init.body : url.searchParams
    const call = { name, url, input: JSON.parse(params.get('input_json') ?? '{}'), cookie }
    calls.push(call)
    if (name === 'QueryTime' && !handlers.QueryTime) {
      return Promise.resolve(api({ server_time: String(SERVER_TIME) }))
    }
    const handler = handlers[name]
    if (!handler) return Promise.reject(new Error(`Unexpected call: ${name}`))
    return Promise.resolve(handler(call))
  })

  return {
    calls,
    named: (name: string) => calls.filter(call => call.name === name),
    cookieLeft: () => cookie,
  }
}

export const trade = (over: Record<string, unknown> = {}) => ({
  type: 2,
  id: '1111',
  nonce: '2222',
  creator_id: '3333',
  headline: 'Alice',
  summary: ['You will give up your AK-47', 'You will receive nothing'],
  creation_time: SERVER_TIME,
  warn: null,
  ...over,
})
