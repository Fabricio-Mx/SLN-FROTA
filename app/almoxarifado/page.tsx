import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { AlmoxPainel } from "@/components/almoxarifado/almox-painel"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"

export default async function AlmoxarifadoPage() {
  const user = await getAlmoxUser()

  return (
    <AlmoxShell user={user} section="painel">
      <AlmoxPainel />
    </AlmoxShell>
  )
}
