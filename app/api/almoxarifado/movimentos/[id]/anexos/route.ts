import { randomUUID } from "node:crypto"
import path from "node:path"
import { NextResponse } from "next/server"
import { AlmoxError, getMovimento, readAlmoxAnexo, saveAlmoxAnexo, setAnexos } from "@/lib/almox-storage"
import { ALMOX_ANEXO_MAX_BYTES, ALMOX_ANEXO_MIME_TYPES, type AlmoxAnexo, type AlmoxAnexoTipo } from "@/lib/almox-shared"
import { nomeUsuario, withAlmoxSession } from "../../../_shared"

export const runtime = "nodejs"
export const maxDuration = 60

type Ctx = { params: Promise<{ id: string }> }

const EXTENSION_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".xml": "application/xml",
}

function resolveMime(file: File): string | null {
  const ext = path.extname(file.name).toLowerCase()
  if (EXTENSION_MIME[ext]) return EXTENSION_MIME[ext]
  return ALMOX_ANEXO_MIME_TYPES.includes(file.type) ? file.type : null
}

function extensionFor(mime: string): string {
  return Object.entries(EXTENSION_MIME).find(([, m]) => m === mime)?.[0] ?? ".bin"
}

/** Anexa um arquivo (nota em PDF/imagem ou XML da NF-e) a um lançamento. Um arquivo por requisição. */
export async function POST(req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async (session) => {
    const { id } = await params
    const form = await req.formData()
    const file = form.get("file")
    if (!(file instanceof File) || file.size === 0) throw new AlmoxError("Selecione um arquivo.")
    if (file.size > ALMOX_ANEXO_MAX_BYTES) throw new AlmoxError(`"${file.name}" é maior que 4 MB.`)
    const mimeType = resolveMime(file)
    if (!mimeType) throw new AlmoxError(`"${file.name}": envie PDF, imagem (JPG, PNG, WEBP) ou XML.`)

    const movimento = await getMovimento(id)
    if (!movimento) throw new AlmoxError("Lançamento não encontrado.", 404)

    const tipo: AlmoxAnexoTipo = mimeType.includes("xml") ? "xml" : movimento.tipo === "entrada" ? "nota" : "outro"
    const anexoId = randomUUID()
    const arquivo = `${movimento.tipo}_${id}_${anexoId}${extensionFor(mimeType)}`
    const saved = await saveAlmoxAnexo(arquivo, Buffer.from(await file.arrayBuffer()), mimeType)
    if (!saved.driveId && !saved.localSaved) {
      throw new AlmoxError(`Não foi possível guardar o arquivo no Drive. ${saved.driveError ?? ""}`.trim(), 500)
    }

    const anexo: AlmoxAnexo = {
      id: anexoId,
      tipo,
      nomeOriginal: file.name.slice(0, 200),
      arquivo,
      mimeType,
      tamanho: file.size,
      driveId: saved.driveId,
      enviadoEm: new Date().toISOString(),
      enviadoPor: nomeUsuario(session),
    }
    await setAnexos(id, [...movimento.anexos, anexo])
    return NextResponse.json({ movimento: await getMovimento(id), driveError: saved.driveError })
  })
}

/** Abre um anexo (`?anexo=<id>`, com `download=1` para baixar). */
export async function GET(req: Request, { params }: Ctx) {
  return withAlmoxSession(false, async () => {
    const { id } = await params
    const query = new URL(req.url).searchParams
    const movimento = await getMovimento(id)
    const anexo = movimento?.anexos.find((item) => item.id === query.get("anexo"))
    if (!anexo) throw new AlmoxError("Anexo não encontrado.", 404)

    const content = await readAlmoxAnexo(anexo)
    if (!content) throw new AlmoxError("Não foi possível ler o anexo.", 404)

    const disposition = query.get("download") === "1" ? "attachment" : "inline"
    return new NextResponse(new Uint8Array(content), {
      headers: {
        // XML vai como texto puro: um XML com XHTML poderia rodar script se aberto como documento.
        "Content-Type": anexo.mimeType.includes("xml")
          ? "text/plain; charset=utf-8"
          : ALMOX_ANEXO_MIME_TYPES.includes(anexo.mimeType)
            ? anexo.mimeType
            : "application/octet-stream",
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(anexo.nomeOriginal)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    })
  })
}

/** Remove um anexo (`?anexo=<id>`). */
export async function DELETE(req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async () => {
    const { id } = await params
    const anexoId = new URL(req.url).searchParams.get("anexo")
    const movimento = await getMovimento(id)
    if (!movimento) throw new AlmoxError("Lançamento não encontrado.", 404)
    await setAnexos(
      id,
      movimento.anexos.filter((item) => item.id !== anexoId),
    )
    return NextResponse.json({ movimento: await getMovimento(id) })
  })
}
