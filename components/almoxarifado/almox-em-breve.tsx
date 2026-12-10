import { CheckCircle2, Hammer } from "lucide-react"
import { getAlmoxSection, type AlmoxSection } from "@/components/almoxarifado/almox-nav"

// O que cada tela vai ter, a partir do controle atual feito em planilha.
const PLANO: Record<Exclude<AlmoxSection, "painel">, string[]> = {
  materiais: [
    "Código, descrição, unidade (un, m, rolo) e categoria",
    "Valor unitário para calcular o valor do estoque e das saídas",
    "Estoque mínimo com alerta quando o saldo ficar abaixo",
    "Saldo atual calculado pelas entradas e saídas",
    "Importação da lista de materiais da planilha atual",
  ],
  colaboradores: [
    "Nome, CPF, função (Oficial de Rede, Auxiliar de Rede, Supervisor) e equipe",
    "Telefone e situação (ativo ou desligado)",
    "Histórico de tudo o que o colaborador retirou e devolveu",
    "Material que está em posse de cada técnico",
  ],
  entradas: [
    "Data, nota fiscal, fornecedor e anexo da NF",
    "Vários materiais na mesma entrada, com quantidade e valor",
    "Devolução de sobras voltando para o estoque",
    "Saldo atualizado na hora",
  ],
  saidas: [
    "Data, técnico, equipe/base (Vinhedo, Socorro, Louveira…) e quem retirou",
    "Vários materiais na mesma saída, com valor calculado",
    "Bloqueio de saída acima do saldo disponível",
    "Termo de responsabilidade em PDF com os itens, para o técnico assinar",
  ],
  requisicoes: [
    "Pedido de material por obra e ordem de serviço",
    "Situação: aberta, aprovada, atendida ou recusada",
    "Atender a requisição gera a saída automaticamente",
  ],
  inventario: [
    "Contagem física por material",
    "Comparação entre o saldo do sistema e o contado",
    "Ajuste das diferenças com registro de quem fez",
    "Relatório do inventário em Excel",
  ],
}

export function AlmoxEmBreve({ section }: { section: Exclude<AlmoxSection, "painel"> }) {
  const meta = getAlmoxSection(section)

  return (
    <div className="rounded-2xl border border-dashed border-[#f0c98f] bg-[#fffaf2] p-6 sm:p-8">
      <div className="flex flex-col items-start gap-5 sm:flex-row">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E0861A]/15 text-[#C47212]">
          <Hammer className="h-7 w-7" />
        </div>
        <div className="min-w-0 space-y-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C47212]">Em construção</p>
            <h3 className="text-lg font-semibold text-foreground">{meta.label}</h3>
            <p className="text-sm text-muted-foreground">
              Esta tela está sendo montada. Quando estiver pronta, vai ter:
            </p>
          </div>
          <ul className="space-y-2">
            {PLANO[section].map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-foreground/85">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E0861A]" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
