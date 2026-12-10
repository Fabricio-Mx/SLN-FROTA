import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { AlmoxEmBreve } from "@/components/almoxarifado/almox-em-breve"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"

export default async function AlmoxRequisicoesPage() {
  const user = await getAlmoxUser()

  return (
    <AlmoxShell user={user} section="requisicoes">
      <AlmoxEmBreve section="requisicoes" />
    </AlmoxShell>
  )
}
