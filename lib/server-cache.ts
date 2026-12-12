// Cache em memória do servidor, compartilhado entre as rotas da mesma instância.
//
// Leitura "stale-while-revalidate": dentro de `freshMs` devolve a cópia guardada; depois disso, até `staleMs`,
// ainda devolve a cópia na hora e busca a versão nova em segundo plano. Só quem chega sem cópia nenhuma
// (instância fria) espera o carregamento, e chamadas simultâneas compartilham a mesma busca.
// Quem grava dados chama `setCachedValue` ou `invalidateCachedValue` para ninguém ver dado antigo.

type Entry = { value: unknown; at: number }

type CacheState = {
  entries: Map<string, Entry>
  pending: Map<string, Promise<unknown>>
  /** Aumenta a cada gravação: uma busca iniciada antes dela não sobrescreve o dado novo. */
  versions: Map<string, number>
}

const globalForCache = globalThis as typeof globalThis & { __slnServerCache?: CacheState }
const state: CacheState = (globalForCache.__slnServerCache ??= {
  entries: new Map(),
  pending: new Map(),
  versions: new Map(),
})

export type CacheOptions = { freshMs?: number; staleMs?: number }

function startLoad<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const running = state.pending.get(key)
  if (running) return running as Promise<T>

  const version = state.versions.get(key) ?? 0
  const promise = loader()
    .then((value) => {
      if ((state.versions.get(key) ?? 0) === version) state.entries.set(key, { value, at: Date.now() })
      return value
    })
    .finally(() => {
      if (state.pending.get(key) === promise) state.pending.delete(key)
    })
  state.pending.set(key, promise)
  return promise
}

export async function cachedValue<T>(key: string, loader: () => Promise<T>, { freshMs = 30_000, staleMs = 15 * 60_000 }: CacheOptions = {}): Promise<T> {
  const entry = state.entries.get(key)
  const age = entry ? Date.now() - entry.at : Number.POSITIVE_INFINITY

  if (entry && age < freshMs) return entry.value as T

  if (entry && age < staleMs) {
    // Atualiza em segundo plano; se falhar, a cópia atual continua valendo.
    startLoad(key, loader).catch((err) => console.warn(`[server-cache] falha ao atualizar "${key}"`, err))
    return entry.value as T
  }

  return startLoad(key, loader)
}

export function setCachedValue<T>(key: string, value: T) {
  state.versions.set(key, (state.versions.get(key) ?? 0) + 1)
  state.pending.delete(key)
  state.entries.set(key, { value, at: Date.now() })
}

export function invalidateCachedValue(key: string) {
  state.versions.set(key, (state.versions.get(key) ?? 0) + 1)
  state.pending.delete(key)
  state.entries.delete(key)
}
