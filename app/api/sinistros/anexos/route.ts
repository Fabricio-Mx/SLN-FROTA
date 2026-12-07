import { randomUUID } from "node:crypto"
import path from "node:path"
import { NextResponse } from "next/server"
import { canManageSinistros, verifySession } from "@/lib/auth"
import {
  SINISTRO_ANEXO_MAX_BYTES,
  SINISTRO_ANEXO_MIME_TYPES,
  SINISTRO_ANEXO_TIPOS,
  type SinistroAnexo,
  type SinistroAnexoTipo,
} from "@/lib/sinistros-shared"
import { loadSinistrosStore, persistSinistrosStore, readSinistroAnexo, saveSinistroAnexo } from "@/lib/sinistros-storage"

export const runtime = "nodejs"
export const maxDuration = 60

const EXTENSION_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".pdf": "application/pdf",
}

function resolveMimeType(file: File): string | null {
  if (SINISTRO_ANEXO_MIME_TYPES.includes(file.type)) return file.type
  return EXTENSION_MIME[path.extname(file.name).toLowerCase()] ?? null
}

function extensionFor(mimeType: string, fileName: string): string {
  const fromName = path.extname(fileName).toLowerCase()
  if (EXTENSION_MIME[fromName] === mimeType) return fromName
  return Object.entries(EXTENSION_MIME).find(([, mime]) => mime === mimeType)?.[0] ?? ".bin"
}

/** Anexa um arquivo (foto, BO ou CNH do terceiro) a um sinistro. Um arquivo por requisição. */
export async function POST(req: Request) {
  try {
    const session = await verifySession()
    if (!session || !canManageSinistros(session.role)) {
      return NextResponse.json({ error: "Sem permissão para anexar arquivos." }, { status: 403 })
    }

    const formData = await req.formData()
    const id = String(formData.get("id") ?? "")
    const tipo = String(formData.get("tipo") ?? "") as SinistroAnexoTipo
    const file = formData.get("file")

    if (!SINISTRO_ANEXO_TIPOS.includes(tipo)) return NextResponse.json({ error: "Tipo de anexo inválido." }, { status: 400 })
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Selecione um arquivo." }, { status: 400 })
    if (file.size > SINISTRO_ANEXO_MAX_BYTES) {
      return NextResponse.json({ error: `"${file.name}" é maior que 4 MB.` }, { status: 400 })
    }

    const mimeType = resolveMimeType(file)
    if (!mimeType) return NextResponse.json({ error: `"${file.name}": envie uma imagem (JPG, PNG, WEBP, HEIC) ou PDF.` }, { status: 400 })

    const { store } = await loadSinistrosStore()
    const index = store.sinistros.findIndex((item) => item.id === id)
    if (index < 0) return NextResponse.json({ error: "Sinistro não encontrado." }, { status: 404 })

    const anexoId = randomUUID()
    const arquivo = `${id}_${tipo}_${anexoId}${extensionFor(mimeType, file.name)}`
    const saved = await saveSinistroAnexo(arquivo, Buffer.from(await file.arrayBuffer()), mimeType)
    if (!saved.driveId && !saved.localSaved) {
      return NextResponse.json({ error: "Não foi possível guardar o arquivo.", driveError: saved.driveError }, { status: 500 })
    }

    const anexo: SinistroAnexo = {
      id: anexoId,
      tipo,
      nomeOriginal: file.name.slice(0, 200),
      arquivo,
      mimeType,
      tamanho: file.size,
      driveId: saved.driveId,
      enviadoEm: new Date().toISOString(),
      enviadoPor: session.nome || session.email || null,
    }

    const sinistros = [...store.sinistros]
    sinistros[index] = { ...sinistros[index], anexos: [...sinistros[index].anexos, anexo] }
    store.sinistros = sinistros

    const persisted = await persistSinistrosStore(store)
    if (!persisted.drivePersisted && !persisted.localPersisted) {
      return NextResponse.json({ error: "Não foi possível salvar o anexo.", driveError: persisted.driveError }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      store,
      anexo,
      driveError: saved.driveError ?? (persisted.drivePersisted ? null : persisted.driveError),
    })
  } catch (err) {
    console.error("[sinistros/anexos] POST error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}

/** Abre um anexo (`?id=<sinistro>&anexo=<anexo>`, com `download=1` para baixar). */
export async function GET(req: Request) {
  try {
    const session = await verifySession()
    if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 })

    const params = new URL(req.url).searchParams
    const { store } = await loadSinistrosStore()
    const sinistro = store.sinistros.find((item) => item.id === params.get("id"))
    const anexo = sinistro?.anexos.find((item) => item.id === params.get("anexo"))
    if (!anexo) return NextResponse.json({ error: "Anexo não encontrado." }, { status: 404 })

    const content = await readSinistroAnexo(anexo)
    if (!content) return NextResponse.json({ error: "Não foi possível ler o anexo." }, { status: 404 })

    const disposition = params.get("download") === "1" ? "attachment" : "inline"
    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": SINISTRO_ANEXO_MIME_TYPES.includes(anexo.mimeType) ? anexo.mimeType : "application/octet-stream",
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(anexo.nomeOriginal)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch (err) {
    console.error("[sinistros/anexos] GET error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}

/** Remove um anexo do sinistro (`?id=<sinistro>&anexo=<anexo>`). */
export async function DELETE(req: Request) {
  try {
    const session = await verifySession()
    if (!session || !canManageSinistros(session.role)) {
      return NextResponse.json({ error: "Sem permissão para remover anexos." }, { status: 403 })
    }

    const params = new URL(req.url).searchParams
    const { store } = await loadSinistrosStore()
    const index = store.sinistros.findIndex((item) => item.id === params.get("id"))
    if (index < 0) return NextResponse.json({ error: "Sinistro não encontrado." }, { status: 404 })

    const anexoId = params.get("anexo")
    const sinistros = [...store.sinistros]
    sinistros[index] = { ...sinistros[index], anexos: sinistros[index].anexos.filter((item) => item.id !== anexoId) }
    store.sinistros = sinistros

    const persisted = await persistSinistrosStore(store)
    if (!persisted.drivePersisted && !persisted.localPersisted) {
      return NextResponse.json({ error: "Não foi possível remover o anexo.", driveError: persisted.driveError }, { status: 500 })
    }
    return NextResponse.json({ success: true, store, driveError: persisted.drivePersisted ? null : persisted.driveError })
  } catch (err) {
    console.error("[sinistros/anexos] DELETE error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}
