import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { ColaboradoresView } from "@/components/almoxarifado/colaboradores-view"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"
import { listColaboradores } from "@/lib/almox-storage"
import { canEditAlmox, type AlmoxColaborador } from "@/lib/almox-shared"

export const dynamic = "force-dynamic"

export default async function AlmoxColaboradoresPage() {
  const user = await getAlmoxUser()
  let colaboradores: AlmoxColaborador[] = []
  let loadError: string | null = null
  try {
    colaboradores = await listColaboradores()
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Não foi possível carregar os cadastros."
  }

  return (
    <AlmoxShell user={user} section="colaboradores">
      <ColaboradoresView podeEditar={canEditAlmox(user.role)} initialColaboradores={colaboradores} loadError={loadError} />
    </AlmoxShell>
  )
}
