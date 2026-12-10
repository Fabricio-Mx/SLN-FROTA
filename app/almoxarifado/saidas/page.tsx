import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { MovimentosView } from "@/components/almoxarifado/movimentos-view"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"
import { loadMovimentosPage } from "@/app/almoxarifado/load-movimentos"
import { canEditAlmox } from "@/lib/almox-shared"

export const dynamic = "force-dynamic"

export default async function AlmoxSaidasPage() {
  const user = await getAlmoxUser()
  const { movimentos, materiais, colaboradores, loadError } = await loadMovimentosPage("saida")

  return (
    <AlmoxShell user={user} section="saidas">
      <MovimentosView
        tipo="saida"
        podeEditar={canEditAlmox(user.role)}
        initialMovimentos={movimentos}
        initialMateriais={materiais}
        initialColaboradores={colaboradores}
        loadError={loadError}
      />
    </AlmoxShell>
  )
}
