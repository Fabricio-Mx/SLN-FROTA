import { listColaboradores, listMateriais, listMovimentos } from "@/lib/almox-storage"
import type { AlmoxColaborador, AlmoxMaterial, AlmoxMovimento, AlmoxMovimentoTipo } from "@/lib/almox-shared"

/** Carrega os dados iniciais da página; se o banco falhar, a tela abre vazia com o aviso. */
export async function loadMovimentosPage(tipo: AlmoxMovimentoTipo) {
  let movimentos: AlmoxMovimento[] = []
  let materiais: AlmoxMaterial[] = []
  let colaboradores: AlmoxColaborador[] = []
  let loadError: string | null = null
  try {
    ;[movimentos, materiais, colaboradores] = await Promise.all([
      listMovimentos(tipo),
      listMateriais(),
      tipo === "saida" ? listColaboradores() : Promise.resolve([]),
    ])
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Não foi possível carregar os dados."
  }
  return { movimentos, materiais, colaboradores, loadError }
}
