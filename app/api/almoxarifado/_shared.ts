import { NextResponse } from "next/server"
import { verifySession } from "@/lib/auth"
import { canEditAlmox } from "@/lib/almox-shared"
import { AlmoxError } from "@/lib/almox-storage"
import type { AppUser } from "@/lib/types"

type Handler = (session: AppUser) => Promise<Response>

/** Executa a rota só para sessões do setor Almoxarifado (e, se `editar`, só para quem pode lançar). */
export async function withAlmoxSession(editar: boolean, handler: Handler): Promise<Response> {
  const session = await verifySession("almoxarifado")
  if (!session) return NextResponse.json({ error: "Não autenticado no Almoxarifado." }, { status: 401 })
  if (editar && !canEditAlmox(session.role)) {
    return NextResponse.json({ error: "Seu perfil é somente consulta." }, { status: 403 })
  }

  try {
    return await handler(session)
  } catch (err) {
    if (err instanceof AlmoxError) return NextResponse.json({ error: err.message }, { status: err.status })
    console.error("[almoxarifado] erro", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erro desconhecido" }, { status: 500 })
  }
}

export function nomeUsuario(session: AppUser) {
  return session.nome || session.email || "Usuário"
}
