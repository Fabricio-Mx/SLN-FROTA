import { NextResponse } from "next/server"
import { getMovimento, listMovimentos, salvarMovimento } from "@/lib/almox-storage"
import type { AlmoxMovimentoInput } from "@/lib/almox-shared"
import { nomeUsuario, withAlmoxSession } from "../_shared"

export const runtime = "nodejs"

/** Lista os lançamentos de um tipo (`?tipo=entrada|saida`). */
export async function GET(req: Request) {
  return withAlmoxSession(false, async () => {
    const tipo = new URL(req.url).searchParams.get("tipo") === "saida" ? "saida" : "entrada"
    return NextResponse.json({ movimentos: await listMovimentos(tipo) })
  })
}

export async function POST(req: Request) {
  return withAlmoxSession(true, async (session) => {
    const input = (await req.json()) as AlmoxMovimentoInput
    const id = await salvarMovimento(null, input, nomeUsuario(session))
    return NextResponse.json({ movimento: await getMovimento(id) })
  })
}
