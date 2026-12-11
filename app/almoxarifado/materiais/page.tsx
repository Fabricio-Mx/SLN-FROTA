import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { MateriaisView } from "@/components/almoxarifado/materiais-view"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"
import { listMateriais } from "@/lib/almox-storage"
import { canEditAlmox, type AlmoxMaterial } from "@/lib/almox-shared"

export const dynamic = "force-dynamic"

export default async function AlmoxMateriaisPage() {
  const user = await getAlmoxUser()
  let materiais: AlmoxMaterial[] = []
  let loadError: string | null = null
  try {
    materiais = await listMateriais()
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Não foi possível carregar os materiais."
  }

  return (
    <AlmoxShell user={user} section="materiais">
      <MateriaisView podeEditar={canEditAlmox(user.role)} initialMateriais={materiais} loadError={loadError} usuarioNome={user.nome} />
    </AlmoxShell>
  )
}
