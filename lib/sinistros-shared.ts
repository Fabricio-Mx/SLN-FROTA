// Tipos e normalização dos sinistros (compartilhado entre servidor e cliente).

export type SinistroStatus = "aberto" | "em_andamento" | "acionado_seguro" | "finalizado"

export const SINISTRO_STATUS_LABELS: Record<SinistroStatus, string> = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  acionado_seguro: "Acionado seguro",
  finalizado: "Finalizado",
}

export const SINISTRO_STATUS_ORDER: SinistroStatus[] = ["aberto", "em_andamento", "acionado_seguro", "finalizado"]

export type SinistroResponsabilidade = "nao_definida" | "nossa" | "terceiro" | "compartilhada"

export const SINISTRO_RESPONSABILIDADE_LABELS: Record<SinistroResponsabilidade, string> = {
  nao_definida: "Não definida",
  nossa: "Nosso condutor",
  terceiro: "Terceiro",
  compartilhada: "Compartilhada",
}

export type SinistroAnexoTipo = "imagem" | "bo" | "avs" | "cnh_condutor" | "cnh_terceiro"

export const SINISTRO_ANEXO_LABELS: Record<SinistroAnexoTipo, string> = {
  imagem: "Fotos do sinistro",
  bo: "Boletim de ocorrência (BO)",
  avs: "AVS (aviso de sinistro)",
  cnh_condutor: "CNH do nosso condutor",
  cnh_terceiro: "CNH do terceiro",
}

export const SINISTRO_ANEXO_TIPOS: SinistroAnexoTipo[] = ["imagem", "bo", "avs", "cnh_condutor", "cnh_terceiro"]

/** Tipos de arquivo aceitos nos anexos (fotos e PDF). */
export const SINISTRO_ANEXO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"]

/** Limite por arquivo: cada anexo vai numa requisição própria e o Vercel aceita até ~4,5 MB por requisição. */
export const SINISTRO_ANEXO_MAX_BYTES = 4 * 1024 * 1024

export type SinistroAnexo = {
  id: string
  tipo: SinistroAnexoTipo
  nomeOriginal: string
  /** Nome do arquivo guardado no Drive / espelho local. */
  arquivo: string
  mimeType: string
  tamanho: number
  driveId: string | null
  enviadoEm: string
  enviadoPor: string | null
}

export type SinistroCampos = {
  status: SinistroStatus
  dataOcorrencia: string
  placa: string
  modelo: string
  condutor: string
  local: string
  descricao: string
  houveVitimas: boolean
  numeroBo: string
  responsabilidade: SinistroResponsabilidade
  valorEstimado: number | null
  terceiroNome: string
  terceiroCpf: string
  terceiroTelefone: string
  terceiroCnh: string
  terceiroPlaca: string
  terceiroVeiculo: string
  terceiroSeguradora: string
  observacoes: string
}

export type Sinistro = SinistroCampos & {
  id: string
  criadoEm: string
  criadoPor: string | null
  editadoEm: string | null
  editadoPor: string | null
  anexos: SinistroAnexo[]
}

export type SinistrosStore = {
  version: 1
  sinistros: Sinistro[]
}

function text(value: unknown, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function pick<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === "string" && (options as readonly string[]).includes(value) ? (value as T) : fallback
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null
}

/** Limpa os campos recebidos do formulário. */
export function sanitizeSinistroCampos(input: unknown): SinistroCampos {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  return {
    status: pick(raw.status, SINISTRO_STATUS_ORDER, "aberto"),
    dataOcorrencia: text(raw.dataOcorrencia, 16),
    placa: text(raw.placa, 10).toUpperCase().replace(/[^A-Z0-9]/g, ""),
    modelo: text(raw.modelo, 120),
    condutor: text(raw.condutor, 160),
    local: text(raw.local, 300),
    descricao: text(raw.descricao, 4000),
    houveVitimas: raw.houveVitimas === true,
    numeroBo: text(raw.numeroBo, 60),
    responsabilidade: pick(raw.responsabilidade, Object.keys(SINISTRO_RESPONSABILIDADE_LABELS) as SinistroResponsabilidade[], "nao_definida"),
    valorEstimado: numberOrNull(raw.valorEstimado),
    terceiroNome: text(raw.terceiroNome, 160),
    terceiroCpf: text(raw.terceiroCpf, 20),
    terceiroTelefone: text(raw.terceiroTelefone, 30),
    terceiroCnh: text(raw.terceiroCnh, 30),
    terceiroPlaca: text(raw.terceiroPlaca, 10).toUpperCase().replace(/[^A-Z0-9]/g, ""),
    terceiroVeiculo: text(raw.terceiroVeiculo, 120),
    terceiroSeguradora: text(raw.terceiroSeguradora, 120),
    observacoes: text(raw.observacoes, 4000),
  }
}

function normalizeAnexo(input: unknown): SinistroAnexo | null {
  if (!input || typeof input !== "object") return null
  const raw = input as Record<string, unknown>
  const id = text(raw.id, 80)
  const arquivo = text(raw.arquivo, 200)
  if (!id || !arquivo) return null
  return {
    id,
    tipo: pick(raw.tipo, SINISTRO_ANEXO_TIPOS, "imagem"),
    nomeOriginal: text(raw.nomeOriginal, 200) || arquivo,
    arquivo,
    mimeType: text(raw.mimeType, 80) || "application/octet-stream",
    tamanho: typeof raw.tamanho === "number" ? raw.tamanho : 0,
    driveId: typeof raw.driveId === "string" ? raw.driveId : null,
    enviadoEm: text(raw.enviadoEm, 40),
    enviadoPor: typeof raw.enviadoPor === "string" ? raw.enviadoPor : null,
  }
}

function normalizeSinistro(input: unknown): Sinistro | null {
  if (!input || typeof input !== "object") return null
  const raw = input as Record<string, unknown>
  const id = text(raw.id, 80)
  if (!id) return null
  return {
    ...sanitizeSinistroCampos(raw),
    id,
    criadoEm: text(raw.criadoEm, 40),
    criadoPor: typeof raw.criadoPor === "string" ? raw.criadoPor : null,
    editadoEm: typeof raw.editadoEm === "string" ? raw.editadoEm : null,
    editadoPor: typeof raw.editadoPor === "string" ? raw.editadoPor : null,
    anexos: Array.isArray(raw.anexos) ? raw.anexos.map(normalizeAnexo).filter((item): item is SinistroAnexo => !!item) : [],
  }
}

export function normalizeSinistrosStore(input: unknown): SinistrosStore {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const sinistros = Array.isArray(raw.sinistros)
    ? raw.sinistros.map(normalizeSinistro).filter((item): item is Sinistro => !!item)
    : []
  return { version: 1, sinistros }
}

export function sinistroAnexoUrl(sinistroId: string, anexoId: string, download = false): string {
  const params = new URLSearchParams({ id: sinistroId, anexo: anexoId })
  if (download) params.set("download", "1")
  return `/api/sinistros/anexos?${params.toString()}`
}
