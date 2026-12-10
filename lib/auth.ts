// Server-only auth utilities (uses next/headers)
import { cookies } from "next/headers"
import type { AppUser } from "@/lib/types"
import type { Setor } from "@/lib/setores"
import { readSessionUser } from "@/lib/session-token"

export const USER_SESSION_COOKIE = "app_user"
export const SESSION_ACTIVITY_COOKIE = "app_last_activity"
export const SESSION_IDLE_MS = 40 * 60 * 1000

// Re-export everything from shared so server code can import from "@/lib/auth"
export {
  MASTER_CREDENTIALS,
  isMasterLogin,
  getMasterUser,
  ROLE_LABELS,
  ROLE_DESCRIPTIONS,
  USER_ROLES,
  canCreateUsers,
  hasMasterAccess,
  canEditData,
  canDeleteData,
  canAddVehicles,
  canAddColaboradores,
  canManageMultas,
  canEditMultaRhStatus,
  canManageSinistros,
  canManageFornecedores,
  canApproveOrdemServico,
} from "@/lib/auth-shared"

// Verifica a sessao do usuario a partir do cookie assinado (server-only).
// Por padrao so aceita sessoes abertas no setor Frota: assim todas as rotas e APIs da frota
// recusam quem entrou pelo Almoxarifado. Use "any" nas rotas comuns aos dois setores.
export async function verifySession(setor: Setor | "any" = "frota"): Promise<AppUser | null> {
  try {
    const cookieStore = await cookies()
    const userCookie = cookieStore.get(USER_SESSION_COOKIE)
    const lastActivityCookie = cookieStore.get(SESSION_ACTIVITY_COOKIE)
    if (!userCookie?.value) return null

    const lastActivityAt = Number(lastActivityCookie?.value)
    if (!Number.isFinite(lastActivityAt) || Date.now() - lastActivityAt > SESSION_IDLE_MS) {
      return null
    }

    const user = await readSessionUser(userCookie.value)
    if (!user) return null
    if (setor !== "any" && user.setor !== setor) return null
    return user
  } catch {
    return null
  }
}
