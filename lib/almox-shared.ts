import type { UserRole } from "@/lib/types"

// Tipos e regras do Almoxarifado usados no servidor e no navegador.

export type AlmoxMovimentoTipo = "entrada" | "saida"

export type AlmoxMaterial = {
  id: string
  codigo: string
  descricao: string
  unidade: string
  categoria: string | null
  valorUnitario: number | null
  estoqueMinimo: number
  ativo: boolean
  totalEntradas: number
  totalSaidas: number
  saldo: number
}

export type AlmoxAnexoTipo = "nota" | "xml" | "outro"

export type AlmoxAnexo = {
  id: string
  tipo: AlmoxAnexoTipo
  nomeOriginal: string
  arquivo: string
  mimeType: string
  tamanho: number
  driveId: string | null
  enviadoEm: string
  enviadoPor: string | null
}

export type AlmoxMovimentoItem = {
  id: string
  materialId: string
  codigo: string
  descricao: string
  unidade: string
  quantidade: number
  valorUnitario: number | null
}

export type AlmoxMovimento = {
  id: string
  tipo: AlmoxMovimentoTipo
  data: string
  nfNumero: string | null
  destino: string | null
  responsavel: string | null
  colaboradorId: string | null
  colaboradorNome: string | null
  observacao: string | null
  anexos: AlmoxAnexo[]
  origem: "manual" | "planilha" | "xml"
  createdBy: string | null
  createdAt: string
  itens: AlmoxMovimentoItem[]
}

export type AlmoxMovimentoInput = {
  tipo: AlmoxMovimentoTipo
  data: string
  nfNumero?: string | null
  destino?: string | null
  responsavel?: string | null
  colaboradorId?: string | null
  observacao?: string | null
  itens: { materialId: string; quantidade: number; valorUnitario?: number | null }[]
}

export type AlmoxMaterialInput = {
  codigo: string
  descricao: string
  unidade?: string
  categoria?: string | null
  valorUnitario?: number | null
  estoqueMinimo?: number
  ativo?: boolean
}

export const ALMOX_UNIDADES = ["UN", "M", "PC", "CX", "RL", "KG", "LT", "PAR", "JG"]

// Destinos que ja aparecem na planilha de controle; o campo aceita qualquer outro texto.
export const ALMOX_DESTINOS_SUGERIDOS = ["Vinhedo", "Socorro", "Louveira", "Devolução de sobras", "Retirado pela Vivo"]

export const ALMOX_ANEXO_MAX_BYTES = 4 * 1024 * 1024
export const ALMOX_ANEXO_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/xml",
  "text/xml",
]

export const ALMOX_ANEXO_TIPO_LABELS: Record<AlmoxAnexoTipo, string> = {
  nota: "Nota fiscal",
  xml: "XML da NF-e",
  outro: "Documento",
}

export function canEditAlmox(role: UserRole): boolean {
  return role === "mestre" || role === "administrativo"
}

export function valorTotalItem(item: Pick<AlmoxMovimentoItem, "quantidade" | "valorUnitario">): number {
  return item.valorUnitario == null ? 0 : item.quantidade * item.valorUnitario
}

export function valorTotalMovimento(mov: Pick<AlmoxMovimento, "itens">): number {
  return mov.itens.reduce((acc, item) => acc + valorTotalItem(item), 0)
}

export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase()
}

const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const NUMERO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 })

export function formatMoeda(valor: number | null | undefined): string {
  return valor == null ? "—" : MOEDA.format(valor)
}

export function formatQtd(valor: number | null | undefined): string {
  return valor == null ? "—" : NUMERO.format(valor)
}

export function formatDataBR(iso: string | null | undefined): string {
  if (!iso) return "—"
  const [ano, mes, dia] = iso.slice(0, 10).split("-")
  return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso
}

export function hojeISO(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// ---------- Técnicos e Auxiliares ----------

export type AlmoxColaboradorTipo = "tecnico" | "auxiliar"

export type AlmoxColaborador = {
  id: string
  nome: string
  cpf: string | null
  tipo: AlmoxColaboradorTipo
  funcao: string | null
  segmento: string | null
  base: string | null
  supervisor: string | null
  telefone: string | null
  email: string | null
  matricula: string | null
  dataAdmissao: string | null
  ativo: boolean
  observacao: string | null
  /** Saídas registradas em nome dele e o valor total de material entregue. */
  totalSaidas: number
  valorRetirado: number
  ultimaRetirada: string | null
}

export type AlmoxColaboradorInput = Partial<
  Omit<AlmoxColaborador, "id" | "totalSaidas" | "valorRetirado" | "ultimaRetirada">
> & { nome: string; tipo: AlmoxColaboradorTipo }

export const ALMOX_COLABORADOR_TIPO_LABELS: Record<AlmoxColaboradorTipo, string> = {
  tecnico: "Técnico",
  auxiliar: "Auxiliar",
}

// Funções e segmentos da aba "EMITIR TERMO" da planilha; os campos aceitam outros valores.
export const ALMOX_FUNCOES_SUGERIDAS: Record<AlmoxColaboradorTipo, string[]> = {
  tecnico: ["Oficial de Rede", "Técnico de Rede", "Emendador"],
  auxiliar: ["Aux. de Rede", "Ajudante"],
}

export const ALMOX_SEGMENTOS = [
  { value: "O&M", label: "O&M — Rede" },
  { value: "B2B", label: "B2B — Instalação em cliente c/ CNPJ" },
  { value: "B2C", label: "B2C — Casa do cliente" },
]

export const ALMOX_BASES_SUGERIDAS = ["Vinhedo", "Socorro", "Louveira"]

export function somenteDigitos(valor: string | null | undefined): string {
  return (valor ?? "").replace(/\D/g, "")
}

export function formatCpf(valor: string | null | undefined): string {
  const d = somenteDigitos(valor).slice(0, 11)
  if (d.length !== 11) return valor ?? ""
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

export function cpfValido(valor: string | null | undefined): boolean {
  const d = somenteDigitos(valor)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const digito = (len: number) => {
    let soma = 0
    for (let i = 0; i < len; i++) soma += Number(d[i]) * (len + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10])
}

export function formatTelefone(valor: string | null | undefined): string {
  const d = somenteDigitos(valor)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return valor ?? ""
}
