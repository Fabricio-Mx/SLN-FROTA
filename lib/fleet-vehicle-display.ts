import type { Colaborador, DriveFile, Vehicle } from "@/lib/types"

// Regras de exibição dos veículos da frota, usadas na tabela da tela e no relatório em Excel.

export function isContractExpiring(dateString: string): boolean {
  if (!dateString) return false
  const vencimento = new Date(dateString)
  if (Number.isNaN(vencimento.getTime())) return false
  const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  return vencimento <= thirtyDaysFromNow
}

export function isContractExpired(dateString: string): boolean {
  if (!dateString) return false
  const vencimento = new Date(dateString)
  if (Number.isNaN(vencimento.getTime())) return false
  return vencimento < new Date()
}

export function getEmpresaLocacaoNome(empresa: string | null | undefined): string {
  const nomes: Record<string, string> = {
    localiza: "Localiza",
    lok_motors: "LOK MOTORS",
    movida: "4LOC",
    "4loc": "4LOC",
    veiculo_sln: "Veículo SLN",
  }
  return empresa ? nomes[empresa] || empresa : "-"
}

export function getFornecedorProprioNome(fornecedor: string | null | undefined): string {
  const nomes: Record<string, string> = {
    veiculo_sln: "Veículo SLN",
    bradesco_financiamento: "Bradesco Financiamento",
    banco_pan: "BANCO PAN S.A.",
    banco_volkswagen: "BANCO VOLKSWAGEN S.A.",
    sisprime_cdc: "Sisprime do Brasil - CDC",
  }
  return fornecedor ? nomes[fornecedor] || fornecedor : "-"
}

/** Locadora (alugado) ou fornecedor/financiamento (próprio). */
export function getVehicleOrigemDetalhe(vehicle: Vehicle): string {
  return vehicle.tipoPropriedade === "alugado"
    ? getEmpresaLocacaoNome(vehicle.empresaLocacao)
    : getFornecedorProprioNome(vehicle.fornecedorProprio)
}

export function getCartaoLabel(cartao: Vehicle["cartaoCombustivel"]): string {
  if (cartao === "veloe") return "Veloe"
  if (cartao === "ticket") return "Ticket"
  return "Veloe/Ticket"
}

/** Termo assinado que o colaborador envia em "Termo de Responsabilidade Veículo" (nome contém TERMO). */
export function findTermoDocumento(colaborador: Colaborador): DriveFile | null {
  const documentos = colaborador.documentos || []
  const matches = documentos.filter((doc) =>
    (doc.name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .includes("TERMO"),
  )
  return matches.length > 0 ? matches[matches.length - 1] : null
}
