import { AlmoxShell } from "@/components/almoxarifado/almox-shell"
import { AlmoxPainel } from "@/components/almoxarifado/almox-painel"
import { AlmoxReportButton } from "@/components/almoxarifado/almox-report-button"
import { getAlmoxUser } from "@/app/almoxarifado/get-almox-user"
import { listColaboradores, listMateriais, listMovimentos } from "@/lib/almox-storage"
import type { AlmoxColaborador, AlmoxMaterial, AlmoxMovimento } from "@/lib/almox-shared"

export const dynamic = "force-dynamic"

export default async function AlmoxarifadoPage() {
  const user = await getAlmoxUser()
  let materiais: AlmoxMaterial[] = []
  let entradas: AlmoxMovimento[] = []
  let saidas: AlmoxMovimento[] = []
  let colaboradores: AlmoxColaborador[] = []
  let loadError: string | null = null
  try {
    ;[materiais, entradas, saidas, colaboradores] = await Promise.all([
      listMateriais(),
      listMovimentos("entrada"),
      listMovimentos("saida"),
      listColaboradores(),
    ])
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Não foi possível carregar os dados do almoxarifado."
  }

  return (
    <AlmoxShell
      user={user}
      section="painel"
      actions={<AlmoxReportButton materiais={materiais} entradas={entradas} saidas={saidas} usuarioNome={user.nome} />}
    >
      <AlmoxPainel materiais={materiais} entradas={entradas} saidas={saidas} colaboradores={colaboradores} loadError={loadError} />
    </AlmoxShell>
  )
}
