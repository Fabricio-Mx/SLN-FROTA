import { NextResponse } from "next/server"
import { verifySession } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

const ETAPAS = {
  // Materiais e técnicos: o que a tela de carregamento chama de "estoque".
  estoque: ["almox_materiais", "almox_colaboradores"],
  // Lançamentos e as linhas de material de cada um.
  movimentos: ["almox_movimentos", "almox_movimento_itens"],
} as const

/** Usado pela tela de carregamento do Almoxarifado: confere as tabelas e devolve quantos registros existem. */
export async function GET(req: Request) {
  const session = await verifySession("almoxarifado")
  if (!session) return NextResponse.json({ ok: false, error: "Sessão do Almoxarifado expirada." }, { status: 401 })

  const etapa = new URL(req.url).searchParams.get("etapa") === "movimentos" ? "movimentos" : "estoque"
  try {
    const supabase = createAdminClient()
    const results = await Promise.all(
      ETAPAS[etapa].map((table) => supabase.from(table).select("id", { count: "exact", head: true })),
    )
    const failed = results.find((r) => r.error)
    if (failed?.error) {
      return NextResponse.json(
        { ok: false, error: failed.error.message, hint: "Tabelas do Almoxarifado não encontradas. Rode os scripts 029 e 030 no Supabase." },
        { status: 500 },
      )
    }
    const [a, b] = results.map((r) => r.count ?? 0)
    return NextResponse.json(
      etapa === "estoque" ? { ok: true, materiais: a, colaboradores: b, total: a + b } : { ok: true, lancamentos: a, itens: b, total: b },
    )
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}
