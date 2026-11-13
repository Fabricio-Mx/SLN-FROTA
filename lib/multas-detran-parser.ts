import type { MultaTipoNotificacao } from "@/lib/multas-import-shared"

/** Dados lidos do PDF de notificação (autuação ou penalidade) emitido pelo DETRAN/SENATRAN (SNE). */
export type NotificacaoDetran = {
  tipo: MultaTipoNotificacao
  ait: string
  placa: string
  modelo: string
  especie: string
  codigoOrgao: string
  orgao: string
  orgaoCompetente: string
  /** Datas "YYYY-MM-DD"; a data da infração vem como "YYYY-MM-DDTHH:mm". */
  dataInfracao: string | null
  dataNotificacao: string | null
  prazoDefesaPrevia: string | null
  prazoIndicacao: string | null
  prazoRecurso: string | null
  vencimento: string | null
  local: string
  municipio: string
  uf: string
  codigoInfracao: string
  desdobramento: number | null
  descricaoInfracao: string
  valor: number | null
  medicaoRealizada: string
  valorConsiderado: string
  limiteRegulamentado: string
  renainf: string
  renainfOriginal: string
  condutor: string
  proprietario: string
  proprietarioDocumento: string
  equipamento: string
  observacoes: string
  geradoEm: string | null
}

type LabelKey =
  | "codigoOrgao"
  | "orgao"
  | "codigoOrgaoCompetente"
  | "orgaoCompetente"
  | "ait"
  | "dataNotificacao"
  | "prazoDefesaPrevia"
  | "prazoRecurso"
  | "prazoIndicacao"
  | "vencimento"
  | "placa"
  | "especie"
  | "pais"
  | "modelo"
  | "nome"
  | "cnh"
  | "documento"
  | "ufPais"
  | "local"
  | "data"
  | "hora"
  | "codigoMunicipio"
  | "municipio"
  | "uf"
  | "codigoInfracao"
  | "desdobramento"
  | "valor"
  | "descricao"
  | "medicao"
  | "valorConsiderado"
  | "limite"
  | "renainf"
  | "renainfOriginal"
  | "proprietario"
  | "documentoProprietario"

const LABELS: Record<string, LabelKey> = {
  "CODIGO DO ORGAO AUTUADOR": "codigoOrgao",
  "ORGAO AUTUADOR": "orgao",
  "CODIGO DO ORGAO COMPETENTE": "codigoOrgaoCompetente",
  "ORGAO COMPETENTE": "orgaoCompetente",
  "IDENTIFICACAO DO AUTO DE INFRACAO (NUMERO DO AIT)": "ait",
  "DATA DA NOTIFICACAO DA AUTUACAO": "dataNotificacao",
  "DATA DA NOTIFICACAO DA PENALIDADE": "dataNotificacao",
  "DATA LIMITE PARA INTERPOSICAO DE DEFESA PREVIA": "prazoDefesaPrevia",
  "DATA LIMITE PARA INTERPOSICAO DE RECURSO": "prazoRecurso",
  "DATA LIMITE PARA IDENTIFICACAO DO CONDUTOR INFRATOR": "prazoIndicacao",
  "DATA DE VENCIMENTO DA PENALIDADE (DATA LIMITE PARA PAGAMENTO COM DESCONTO)": "vencimento",
  PLACA: "placa",
  ESPECIE: "especie",
  PAIS: "pais",
  "MARCA/MODELO/VERSAO": "modelo",
  NOME: "nome",
  CNH: "cnh",
  CPF: "documento",
  DOC: "documento",
  "UF/PAIS": "ufPais",
  "LOCAL DA INFRACAO": "local",
  DATA: "data",
  HORA: "hora",
  "CODIGO DO MUNICIPIO": "codigoMunicipio",
  "NOME DO MUNICIPIO": "municipio",
  UF: "uf",
  "CODIGO DA INFRACAO": "codigoInfracao",
  DESDOBRAMENTO: "desdobramento",
  "VALOR DA MULTA": "valor",
  "DESCRICAO DA INFRACAO": "descricao",
  "MEDICAO REALIZADA": "medicao",
  "VALOR CONSIDERADO": "valorConsiderado",
  "LIMITE REGULAMENTADO": "limite",
  "NUMERO RENAINF": "renainf",
  "NUMERO RENAINF MULTA ORIGINAL": "renainfOriginal",
  "NOME DO PROPRIETARIO": "proprietario",
  "CPF/CNPJ": "documentoProprietario",
}

function normalizeLine(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim()
}

/** "Não disponível", "Não se aplica", "**" etc. viram vazio. */
function clean(value: string | undefined): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim()
  const normalized = normalizeLine(text)
  if (!normalized || /^\**$/.test(normalized) || normalized === "NAO DISPONIVEL" || normalized === "NAO SE APLICA") return ""
  return text
}

function parseBrDate(value: string | undefined): string | null {
  const match = (value ?? "").match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (!match) return null
  const [, day, month, year] = match
  if (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31) return null
  return `${year}-${month}-${day}`
}

function parseMoney(value: string | undefined): number | null {
  const text = (value ?? "").replace(/R\$/gi, "").replace(/\s/g, "")
  if (!/\d/.test(text)) return null
  const parsed = Number(text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null
}

/**
 * Lê o texto extraído do PDF da notificação. O layout do SNE traz cada campo como "RÓTULO" seguido do valor
 * (que pode ocupar mais de uma linha), então o texto é quebrado em ocorrências de rótulo → linhas de valor.
 */
export function parseNotificacaoDetranText(text: string): NotificacaoDetran {
  // O rótulo do vencimento da penalidade quebra em duas linhas no PDF.
  const lines = text
    .replace(/(PAGAMENTO COM)\s*\n\s*(DESCONTO\))/i, "$1 $2")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)

  const start = lines.findIndex((line) => /^NOTIFICACAO DE (AUTUACAO|PENALIDADE)$/.test(normalizeLine(line)))
  if (start < 0) {
    throw new Error("O PDF não parece ser uma notificação de autuação/penalidade do DETRAN (SNE).")
  }
  const tipo: MultaTipoNotificacao = normalizeLine(lines[start]).endsWith("PENALIDADE") ? "penalidade" : "autuacao"

  const occurrences = new Map<LabelKey, string[][]>()
  let current: string[] | null = null
  let geradoEm: string | null = null

  for (const line of lines.slice(start + 1)) {
    const normalized = normalizeLine(line)
    const generated = normalized.match(/^GERADO EM (\d{2}\/\d{2}\/\d{4})(?: (\d{2}:\d{2}))?/)
    if (generated) {
      const date = parseBrDate(generated[1])
      geradoEm = date ? `${date}${generated[2] ? `T${generated[2]}` : ""}` : null
      break
    }

    const key = LABELS[normalized]
    if (key) {
      current = []
      occurrences.set(key, [...(occurrences.get(key) ?? []), current])
    } else if (current) {
      current.push(line)
    }
  }

  const value = (key: LabelKey, index = 0) => clean(occurrences.get(key)?.[index]?.join(" "))
  const firstLine = (key: LabelKey, index = 0) => clean(occurrences.get(key)?.[index]?.[0])

  const data = parseBrDate(value("data"))
  const hora = value("hora").match(/^(\d{2}):(\d{2})/)
  const desdobramento = Number.parseInt(value("desdobramento"), 10)

  // Depois do RENAINF original vêm, sem rótulo, o número do equipamento e a identificação do agente.
  const renainfOriginalLines = occurrences.get("renainfOriginal")?.[0] ?? []
  // Depois do CPF/CNPJ do embarcador (última ocorrência) vêm, sem rótulo, as observações do agente.
  const documentos = occurrences.get("documentoProprietario") ?? []
  const embarcadorLines = documentos.length > 1 ? documentos[documentos.length - 1] : []

  const parsed: NotificacaoDetran = {
    tipo,
    ait: value("ait").toUpperCase().replace(/\s+/g, ""),
    placa: value("placa").toUpperCase().replace(/[^A-Z0-9]/g, ""),
    modelo: value("modelo"),
    especie: value("especie"),
    codigoOrgao: value("codigoOrgao"),
    orgao: value("orgao"),
    orgaoCompetente: value("orgaoCompetente"),
    dataInfracao: data ? `${data}T${hora ? `${hora[1]}:${hora[2]}` : "00:00"}` : null,
    dataNotificacao: parseBrDate(value("dataNotificacao")),
    prazoDefesaPrevia: parseBrDate(value("prazoDefesaPrevia")),
    prazoIndicacao: parseBrDate(value("prazoIndicacao")),
    prazoRecurso: parseBrDate(value("prazoRecurso")),
    vencimento: parseBrDate(value("vencimento")),
    local: value("local"),
    municipio: value("municipio"),
    uf: value("uf"),
    codigoInfracao: value("codigoInfracao").replace(/\D/g, ""),
    desdobramento: Number.isFinite(desdobramento) ? desdobramento : null,
    descricaoInfracao: value("descricao"),
    valor: parseMoney(value("valor")),
    medicaoRealizada: value("medicao"),
    valorConsiderado: value("valorConsiderado"),
    limiteRegulamentado: value("limite"),
    renainf: value("renainf"),
    renainfOriginal: firstLine("renainfOriginal"),
    condutor: value("nome"),
    proprietario: value("proprietario"),
    proprietarioDocumento: firstLine("documentoProprietario"),
    equipamento: clean(renainfOriginalLines[1]),
    observacoes: clean(embarcadorLines.slice(1).join(" ")),
    geradoEm,
  }

  if (!parsed.placa || !parsed.ait || !parsed.dataInfracao) {
    throw new Error("Não consegui ler placa, AIT e data da infração da notificação.")
  }

  return parsed
}

export async function parseNotificacaoDetranPdf(buffer: Buffer | Uint8Array): Promise<NotificacaoDetran> {
  const { extractText, getDocumentProxy } = await import("unpdf")
  let text: string
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer))
    text = (await extractText(pdf, { mergePages: true })).text
  } catch {
    throw new Error("Arquivo não é um PDF legível.")
  }
  if (!text.trim()) {
    throw new Error("O PDF não tem texto (parece ser uma imagem escaneada).")
  }
  return parseNotificacaoDetranText(text)
}
