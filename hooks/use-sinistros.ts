"use client"

import { useCallback } from "react"
import useSWR from "swr"
import {
  SINISTRO_ANEXO_MAX_BYTES,
  normalizeSinistrosStore,
  type SinistroAnexoTipo,
  type SinistroCampos,
  type SinistrosStore,
} from "@/lib/sinistros-shared"

export const SINISTROS_SWR_KEY = "/api/sinistros"
const ANEXOS_URL = "/api/sinistros/anexos"

type SinistrosResponse = { store: SinistrosStore; warning?: string }

export type ArquivoPendente = { tipo: SinistroAnexoTipo; file: File }

async function fetcher(url: string): Promise<SinistrosResponse> {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error || "Falha ao carregar os sinistros.")
  return { store: normalizeSinistrosStore(data?.store), warning: data?.warning }
}

const IMAGE_MAX_SIDE = 1920
const IMAGE_SHRINK_ABOVE = 1.5 * 1024 * 1024

/** Reduz fotos grandes (câmera do celular) para JPEG de até 1920px, para caber no limite de envio. */
async function prepararArquivo(file: File): Promise<File> {
  const isResizable = /^image\/(jpeg|png|webp)$/.test(file.type)
  if (!isResizable || file.size <= IMAGE_SHRINK_ABOVE) return file

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" })
  } catch {
    return file
  }
}

export function useSinistros(enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<SinistrosResponse>(enabled ? SINISTROS_SWR_KEY : null, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 30_000,
  })

  const applyStore = useCallback(
    (store: unknown) => mutate((current) => ({ ...current, store: normalizeSinistrosStore(store) }), { revalidate: false }),
    [mutate],
  )

  const request = useCallback(
    async (url: string, init: RequestInit, fallbackError: string) => {
      const response = await fetch(url, init)
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error || fallbackError)
      await applyStore(payload.store)
      return payload as { recordId?: string; driveError?: string | null }
    },
    [applyStore],
  )

  /** Cadastra (sem `id`) ou edita (com `id`) um sinistro. Retorna o id salvo. */
  const saveSinistro = useCallback(
    async (campos: SinistroCampos, id?: string) => {
      const payload = await request(
        SINISTROS_SWR_KEY,
        {
          method: id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(id ? { id, campos } : { campos }),
        },
        "Não foi possível salvar o sinistro.",
      )
      return { id: payload.recordId ?? id ?? "", driveError: payload.driveError ?? null }
    },
    [request],
  )

  const deleteSinistro = useCallback(
    (id: string) => request(`${SINISTROS_SWR_KEY}?id=${encodeURIComponent(id)}`, { method: "DELETE" }, "Não foi possível excluir o sinistro."),
    [request],
  )

  /** Envia os anexos um a um. Retorna os erros por arquivo (os demais seguem sendo enviados). */
  const uploadAnexos = useCallback(
    async (id: string, arquivos: ArquivoPendente[]) => {
      const erros: string[] = []
      let driveError: string | null = null

      for (const item of arquivos) {
        try {
          const file = await prepararArquivo(item.file)
          if (file.size > SINISTRO_ANEXO_MAX_BYTES) {
            erros.push(`"${item.file.name}" é maior que 4 MB.`)
            continue
          }
          const formData = new FormData()
          formData.append("id", id)
          formData.append("tipo", item.tipo)
          formData.append("file", file)
          const payload = await request(ANEXOS_URL, { method: "POST", body: formData }, `Falha ao enviar "${item.file.name}".`)
          if (payload.driveError) driveError = payload.driveError
        } catch (err) {
          erros.push(err instanceof Error ? err.message : `Falha ao enviar "${item.file.name}".`)
        }
      }

      return { erros, driveError }
    },
    [request],
  )

  const removeAnexo = useCallback(
    (id: string, anexoId: string) =>
      request(
        `${ANEXOS_URL}?id=${encodeURIComponent(id)}&anexo=${encodeURIComponent(anexoId)}`,
        { method: "DELETE" },
        "Não foi possível remover o anexo.",
      ),
    [request],
  )

  return {
    sinistros: data?.store.sinistros ?? [],
    warning: data?.warning,
    error: error instanceof Error ? error.message : null,
    isLoading,
    saveSinistro,
    deleteSinistro,
    uploadAnexos,
    removeAnexo,
  }
}
