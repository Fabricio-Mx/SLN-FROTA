import { NextResponse } from "next/server"
import { canManageMultas, verifySession } from "@/lib/auth"
import { parseNotificacaoDetranPdf } from "@/lib/multas-detran-parser"
import { aplicarNotificacaoDetran, buildNotificacaoArquivoNome, findMultaPorAit } from "@/lib/multas-detran-import"
import {
  MULTA_FONTE_LABELS,
  MULTA_FONTES_PDF,
  getAllImportedMultas,
  type MultaFonte,
  type NotificacaoImportResultado,
} from "@/lib/multas-import-shared"
import {
  loadMultasImportStore,
  persistMultasImportStore,
  readNotificacaoPdf,
  saveNotificacaoPdf,
} from "@/lib/multas-import-storage"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_FILES = 20

function parseFonte(value: unknown): MultaFonte | null {
  return typeof value === "string" && value in MULTA_FONTE_LABELS ? (value as MultaFonte) : null
}

/** Importa um ou mais PDFs de notificação (autuação/penalidade) do DETRAN. */
export async function POST(req: Request) {
  try {
    const session = await verifySession()
    if (!session || !canManageMultas(session.role)) {
      return NextResponse.json({ error: "Sem permissão para importar multas." }, { status: 403 })
    }

    const formData = await req.formData()
    const fonte = parseFonte(formData.get("fonte"))
    if (!fonte || !MULTA_FONTES_PDF.includes(fonte)) {
      return NextResponse.json({ error: "Importação por PDF disponível apenas para carros próprios." }, { status: 400 })
    }

    const files = formData.getAll("files").filter((item): item is File => item instanceof File && item.size > 0)
    if (files.length === 0) {
      return NextResponse.json({ error: "Selecione o PDF da notificação." }, { status: 400 })
    }
    if (files.length > MAX_FILES) {
      return NextResponse.json({ error: `Envie no máximo ${MAX_FILES} PDFs por vez.` }, { status: 400 })
    }

    const { store } = await loadMultasImportStore()
    const importadoPor = session.nome || session.email || null
    const resultados: NotificacaoImportResultado[] = []
    let driveError: string | null = null

    for (const file of files) {
      if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
        resultados.push({ arquivo: file.name, status: "erro", mensagem: "Não é um arquivo PDF." })
        continue
      }
      if (file.size > MAX_FILE_SIZE) {
        resultados.push({ arquivo: file.name, status: "erro", mensagem: "Arquivo muito grande (limite de 10 MB)." })
        continue
      }

      const buffer = Buffer.from(await file.arrayBuffer())
      let notificacao: Awaited<ReturnType<typeof parseNotificacaoDetranPdf>>
      try {
        notificacao = await parseNotificacaoDetranPdf(buffer)
      } catch (error) {
        resultados.push({
          arquivo: file.name,
          status: "erro",
          mensagem: error instanceof Error ? error.message : "Não foi possível ler o PDF.",
        })
        continue
      }

      const base = { arquivo: file.name, placa: notificacao.placa, ait: notificacao.ait, tipo: notificacao.tipo }
      const existing = findMultaPorAit(store, fonte, notificacao.placa, notificacao.ait)
      if (existing?.arquivos?.some((item) => item.tipo === notificacao.tipo)) {
        resultados.push({ ...base, status: "duplicada", recordId: existing.id, mensagem: "Esta notificação já tinha sido importada." })
        continue
      }

      const nomeArquivo = buildNotificacaoArquivoNome(notificacao)
      const saved = await saveNotificacaoPdf(nomeArquivo, buffer)
      if (saved.driveError) driveError = saved.driveError

      const { status, record } = aplicarNotificacaoDetran(store, notificacao, fonte, {
        tipo: notificacao.tipo,
        nomeOriginal: file.name,
        arquivo: nomeArquivo,
        driveId: saved.driveId,
        importadoEm: new Date().toISOString(),
        importadoPor,
      })

      resultados.push({
        ...base,
        status,
        recordId: record.id,
        mensagem:
          status === "nova"
            ? "Multa cadastrada."
            : notificacao.tipo === "penalidade"
              ? "Penalidade anexada à multa que já estava cadastrada."
              : "Autuação anexada à multa que já estava cadastrada.",
      })
    }

    const changed = resultados.some((item) => item.status === "nova" || item.status === "atualizada")
    if (changed) {
      const persisted = await persistMultasImportStore(store)
      if (!persisted.drivePersisted && !persisted.localPersisted) {
        return NextResponse.json(
          { error: "Não foi possível salvar as multas nem no Drive nem no armazenamento local.", driveError: persisted.driveError },
          { status: 500 },
        )
      }
      if (!persisted.drivePersisted) driveError = persisted.driveError
    }

    return NextResponse.json({ success: true, store, resultados, driveError })
  } catch (err) {
    console.error("[multas/notificacao-pdf] POST error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}

/** Abre o PDF original de uma notificação vinculada a uma multa (`?id=<multa>&arquivo=<nome>`). */
export async function GET(req: Request) {
  try {
    const session = await verifySession()
    if (!session) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
    }

    const params = new URL(req.url).searchParams
    const id = params.get("id") ?? ""
    const nome = params.get("arquivo") ?? ""

    const { store } = await loadMultasImportStore()
    const record = getAllImportedMultas(store).find((item) => item.id === id)
    const arquivo = record?.arquivos?.find((item) => item.arquivo === nome)
    if (!arquivo) {
      return NextResponse.json({ error: "PDF não encontrado." }, { status: 404 })
    }

    const content = await readNotificacaoPdf(arquivo)
    if (!content) {
      return NextResponse.json({ error: "Não foi possível ler o PDF." }, { status: 404 })
    }

    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${params.get("download") === "1" ? "attachment" : "inline"}; filename="${arquivo.arquivo.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    })
  } catch (err) {
    console.error("[multas/notificacao-pdf] GET error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}
