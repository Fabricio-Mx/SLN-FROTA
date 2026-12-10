import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { AlmoxEmBreve } from "@/components/almoxarifado/almox-em-breve"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"

export default async function AlmoxMateriaisPage() {
  const user = await getAlmoxUser()

  return (
    <AlmoxShell user={user} section="materiais">
      <AlmoxEmBreve section="materiais" />
    </AlmoxShell>
  )
}
