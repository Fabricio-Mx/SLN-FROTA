import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { canManageSinistros, verifySession } from "@/lib/auth"
import { sanitizeSinistroCampos, type Sinistro, type SinistroCampos, type SinistrosStore } from "@/lib/sinistros-shared"
import { loadSinistrosStore, persistSinistrosStore } from "@/lib/sinistros-storage"

export const runtime = "nodejs"

function validateCampos(campos: SinistroCampos): string | null {
  if (!campos.dataOcorrencia) return "Informe a data do sinistro."
  if (!campos.placa) return "Informe a placa do veículo."
  if (!campos.descricao) return "Descreva o que aconteceu."
  return null
}

async function saveStore(store: SinistrosStore, recordId: string) {
  const persisted = await persistSinistrosStore(store)
  if (!persisted.drivePersisted && !persisted.localPersisted) {
    return NextResponse.json({ error: "Não foi possível salvar o sinistro.", driveError: persisted.driveError }, { status: 500 })
  }
  return NextResponse.json({ success: true, store, recordId, driveError: persisted.drivePersisted ? null : persisted.driveError })
}

async function requireManager() {
  const session = await verifySession()
  if (!session || !canManageSinistros(session.role)) return null
  return session
}

export async function GET() {
  try {
    const session = await verifySession()
    if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 })

    const { store, loadedFromDrive } = await loadSinistrosStore()
    return NextResponse.json({
      store,
      warning: loadedFromDrive ? undefined : "Exibindo a cópia local: não foi possível ler os sinistros do Google Drive.",
    })
  } catch (err) {
    console.error("[sinistros] GET error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}

/** Cadastra um novo sinistro. Os anexos são enviados depois, em /api/sinistros/anexos. */
export async function POST(req: Request) {
  try {
    const session = await requireManager()
    if (!session) return NextResponse.json({ error: "Sem permissão para cadastrar sinistros." }, { status: 403 })

    const body = (await req.json().catch(() => ({}))) as { campos?: unknown }
    const campos = sanitizeSinistroCampos(body.campos)
    const invalid = validateCampos(campos)
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 })

    const { store } = await loadSinistrosStore()
    const record: Sinistro = {
      ...campos,
      id: `sin-${randomUUID()}`,
      criadoEm: new Date().toISOString(),
      criadoPor: session.nome || session.email || null,
      editadoEm: null,
      editadoPor: null,
      anexos: [],
    }
    store.sinistros = [...store.sinistros, record]

    return await saveStore(store, record.id)
  } catch (err) {
    console.error("[sinistros] POST error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requireManager()
    if (!session) return NextResponse.json({ error: "Sem permissão para editar sinistros." }, { status: 403 })

    const body = (await req.json().catch(() => ({}))) as { id?: unknown; campos?: unknown }
    const id = typeof body.id === "string" ? body.id : ""
    const campos = sanitizeSinistroCampos(body.campos)
    const invalid = validateCampos(campos)
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 })

    const { store } = await loadSinistrosStore()
    const index = store.sinistros.findIndex((item) => item.id === id)
    if (index < 0) return NextResponse.json({ error: "Sinistro não encontrado." }, { status: 404 })

    const sinistros = [...store.sinistros]
    sinistros[index] = {
      ...sinistros[index],
      ...campos,
      editadoEm: new Date().toISOString(),
      editadoPor: session.nome || session.email || null,
    }
    store.sinistros = sinistros

    return await saveStore(store, id)
  } catch (err) {
    console.error("[sinistros] PUT error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireManager()
    if (!session) return NextResponse.json({ error: "Sem permissão para excluir sinistros." }, { status: 403 })

    const id = new URL(req.url).searchParams.get("id") ?? ""
    const { store } = await loadSinistrosStore()
    if (!store.sinistros.some((item) => item.id === id)) {
      return NextResponse.json({ error: "Sinistro não encontrado." }, { status: 404 })
    }

    // Os arquivos ficam na pasta sinistros/anexos do Drive; só o registro sai da lista.
    store.sinistros = store.sinistros.filter((item) => item.id !== id)
    return await saveStore(store, id)
  } catch (err) {
    console.error("[sinistros] DELETE error", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}
