import { randomUUID } from "node:crypto"
import { buscarInfracoes } from "@/lib/infracoes-ctb"
import type { NotificacaoDetran } from "@/lib/multas-detran-parser"
import {
  normalizeMultaSearchText,
  type MultaDadosDetran,
  type MultaFonte,
  type MultaImportada,
  type MultaNotificacaoArquivo,
  type MultasImportStore,
} from "@/lib/multas-import-shared"

export type NotificacaoImportStatus = "nova" | "atualizada" | "duplicada"

const normalizeAit = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "")

/** Nome único do PDF armazenado: uma autuação e uma penalidade por AIT. */
export function buildNotificacaoArquivoNome(notificacao: NotificacaoDetran): string {
  return `${notificacao.placa}_${normalizeAit(notificacao.ait)}_${notificacao.tipo}.pdf`
}

export function findMultaPorAit(store: MultasImportStore, fonte: MultaFonte, placa: string, ait: string): MultaImportada | null {
  const target = normalizeAit(ait)
  return (
    (store.manuais ?? []).find((record) => record.fonte === fonte && record.placa === placa && normalizeAit(record.ait) === target) ?? null
  )
}

function buildDetran(notificacao: NotificacaoDetran, previous?: MultaDadosDetran): MultaDadosDetran {
  const pick = (next: string, prev: string | undefined) => next || prev || ""
  const pickDate = (next: string | null, prev: string | null | undefined) => next ?? prev ?? null
  const isAutuacao = notificacao.tipo === "autuacao"

  return {
    codigoOrgao: pick(notificacao.codigoOrgao, previous?.codigoOrgao),
    orgaoCompetente: pick(notificacao.orgaoCompetente, previous?.orgaoCompetente),
    renainf: pick(notificacao.renainf, previous?.renainf),
    renainfOriginal: pick(notificacao.renainfOriginal, previous?.renainfOriginal),
    dataNotificacaoAutuacao: pickDate(isAutuacao ? notificacao.dataNotificacao : null, previous?.dataNotificacaoAutuacao),
    prazoDefesaPrevia: pickDate(notificacao.prazoDefesaPrevia, previous?.prazoDefesaPrevia),
    prazoIndicacao: pickDate(notificacao.prazoIndicacao, previous?.prazoIndicacao),
    dataNotificacaoPenalidade: pickDate(isAutuacao ? null : notificacao.dataNotificacao, previous?.dataNotificacaoPenalidade),
    prazoRecurso: pickDate(notificacao.prazoRecurso, previous?.prazoRecurso),
    vencimentoPenalidade: pickDate(notificacao.vencimento, previous?.vencimentoPenalidade),
    medicaoRealizada: pick(notificacao.medicaoRealizada, previous?.medicaoRealizada),
    valorConsiderado: pick(notificacao.valorConsiderado, previous?.valorConsiderado),
    limiteRegulamentado: pick(notificacao.limiteRegulamentado, previous?.limiteRegulamentado),
    condutorAutuacao: pick(notificacao.condutor, previous?.condutorAutuacao),
    proprietario: pick(notificacao.proprietario, previous?.proprietario),
    equipamento: pick(notificacao.equipamento, previous?.equipamento),
    observacoesAgente: pick(notificacao.observacoes, previous?.observacoesAgente),
  }
}

function buildNovaMulta(
  notificacao: NotificacaoDetran,
  fonte: MultaFonte,
  arquivo: MultaNotificacaoArquivo,
): MultaImportada {
  const codigoBusca = `${notificacao.codigoInfracao}${notificacao.desdobramento ?? ""}`
  const encontradas = notificacao.codigoInfracao ? buscarInfracoes(codigoBusca) : []
  const infracao = encontradas.length === 1 ? encontradas[0] : null

  // A multa por não identificação do condutor (NIC) é cobrada da empresa, à parte da infração original.
  const isNic = normalizeMultaSearchText(notificacao.descricaoInfracao).includes("nao identificacao do condutor")
  const valor = notificacao.valor ?? infracao?.valor ?? 0
  const valorInfracao = isNic ? 0 : valor
  const valorNic = isNic ? valor : 0

  const situacaoIndicacao = notificacao.condutor
    ? "Condutor indicado"
    : notificacao.prazoIndicacao
      ? "Pendente Indicação"
      : notificacao.tipo === "penalidade"
        ? "Prazo de indicação encerrado"
        : "Indicação não se aplica"

  return {
    id: `detran-${randomUUID()}`,
    fonte,
    linha: 0,
    corOriginal: null,
    origem: "detran",
    placa: notificacao.placa,
    modelo: notificacao.modelo,
    tipoRegistro: notificacao.tipo === "penalidade" ? "MULTA" : "NOTIFICACAO",
    codigoInfracao:
      notificacao.desdobramento !== null && notificacao.codigoInfracao
        ? `${notificacao.codigoInfracao}-${notificacao.desdobramento}`
        : notificacao.codigoInfracao,
    descricaoInfracao: infracao ? infracao.descricao.toUpperCase() : notificacao.descricaoInfracao,
    pontos: infracao?.pontos ?? null,
    gravidade: infracao?.gravidade ?? null,
    dataInfracao: notificacao.dataInfracao,
    orgao: notificacao.orgao,
    ait: normalizeAit(notificacao.ait),
    localInfracao: [notificacao.local, [notificacao.municipio, notificacao.uf].filter(Boolean).join("/")].filter(Boolean).join(" - "),
    recebimentoNotificacao: notificacao.dataNotificacao,
    envioNotificacaoCliente: null,
    dataDocsEnviados: null,
    dataLimiteEnvio: notificacao.prazoIndicacao,
    situacaoIndicacao,
    condutor: notificacao.condutor,
    centroCusto: "",
    valorInfracao,
    valorNic,
    valorFaturado: valorInfracao + valorNic,
    descontoRh: null,
    envioRhEm: null,
    observacoes: "",
    tratativa: "tratando",
    editadoEm: arquivo.importadoEm,
    editadoPor: arquivo.importadoPor,
    detran: buildDetran(notificacao),
    arquivos: [arquivo],
  }
}

/**
 * Aplica uma notificação ao store: cria a multa ou, se a AIT já existe (ex.: chegou a penalidade de uma autuação
 * já importada), atualiza os dados do DETRAN e anexa o PDF sem mexer na tratativa já feita no sistema.
 */
export function aplicarNotificacaoDetran(
  store: MultasImportStore,
  notificacao: NotificacaoDetran,
  fonte: MultaFonte,
  arquivo: MultaNotificacaoArquivo,
): { status: NotificacaoImportStatus; record: MultaImportada } {
  const existing = findMultaPorAit(store, fonte, notificacao.placa, notificacao.ait)

  if (!existing) {
    const record = buildNovaMulta(notificacao, fonte, arquivo)
    store.manuais = [...(store.manuais ?? []), record]
    return { status: "nova", record }
  }

  const arquivos = existing.arquivos ?? []
  if (arquivos.some((item) => item.tipo === notificacao.tipo)) {
    return { status: "duplicada", record: existing }
  }

  const updated: MultaImportada = {
    ...existing,
    tipoRegistro: notificacao.tipo === "penalidade" ? "MULTA" : existing.tipoRegistro,
    modelo: existing.modelo || notificacao.modelo,
    orgao: existing.orgao || notificacao.orgao,
    recebimentoNotificacao: existing.recebimentoNotificacao ?? (notificacao.tipo === "autuacao" ? notificacao.dataNotificacao : null),
    dataLimiteEnvio: existing.dataLimiteEnvio ?? notificacao.prazoIndicacao,
    condutor: existing.condutor || notificacao.condutor,
    detran: buildDetran(notificacao, existing.detran),
    arquivos: [...arquivos, arquivo],
    editadoEm: arquivo.importadoEm,
    editadoPor: arquivo.importadoPor,
  }
  store.manuais = (store.manuais ?? []).map((record) => (record.id === existing.id ? updated : record))
  return { status: "atualizada", record: updated }
}
