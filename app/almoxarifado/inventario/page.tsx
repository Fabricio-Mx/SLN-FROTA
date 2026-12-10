import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { AlmoxEmBreve } from "@/components/almoxarifado/almox-em-breve"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"

export default async function AlmoxInventarioPage() {
  const user = await getAlmoxUser()

  return (
    <AlmoxShell user={user} section="inventario">
      <AlmoxEmBreve section="inventario" />
    </AlmoxShell>
  )
}
