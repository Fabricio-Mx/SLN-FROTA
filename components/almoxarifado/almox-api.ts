"use client"

/** Chama uma rota do Almoxarifado e devolve o JSON, lançando o erro em português quando falhar. */
export async function almoxFetch<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const response = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...(rest.headers ?? {}) } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) window.location.href = "/"
    throw new Error((data as { error?: string }).error || `Erro ${response.status}`)
  }
  return data as T
}
