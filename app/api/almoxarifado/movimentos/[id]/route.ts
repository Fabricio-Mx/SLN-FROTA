import { NextResponse } from "next/server"
import { AlmoxError, deleteMovimento, getMovimento, salvarMovimento } from "@/lib/almox-storage"
import type { AlmoxMovimentoInput } from "@/lib/almox-shared"
import { nomeUsuario, withAlmoxSession } from "../../_shared"

export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

export async function PUT(req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async (session) => {
    const { id } = await params
    const atual = await getMovimento(id)
    if (!atual) throw new AlmoxError("Lançamento não encontrado.", 404)
    const input = (await req.json()) as AlmoxMovimentoInput
    await salvarMovimento(id, { ...input, tipo: atual.tipo }, nomeUsuario(session))
    return NextResponse.json({ movimento: await getMovimento(id) })
  })
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async () => {
    const { id } = await params
    await deleteMovimento(id)
    return NextResponse.json({ success: true })
  })
}
