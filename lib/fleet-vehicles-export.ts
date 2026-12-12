import type { Borders, Cell, Font } from "exceljs"
import { formatReviewSchedule, getVehicleReviewMilestone, isVehicleDueForReview } from "@/lib/fleet-maintenance"
import {
  findTermoDocumento,
  getCartaoLabel,
  getVehicleOrigemDetalhe,
  isContractExpired,
  isContractExpiring,
} from "@/lib/fleet-vehicle-display"
import { reportLogoBase64 } from "@/lib/report-logo"
import type { Colaborador, Vehicle } from "@/lib/types"

// Relatório de Veículos da Frota em Excel: tudo o que aparece na lista da tela (respeitando os filtros),
// com cabeçalho da SLN, resumo da frota, tabela filtrável e pronta para imprimir.

export type FleetVehiclesExportInput = {
  vehicles: Vehicle[]
  colaboradores: Colaborador[]
  /** Placa do cartão descoberta pelo combustível, para veículos sem a placa cadastrada. */
  cardPlates?: Map<string, { cardPlate: string }>
  appliedFilters?: string[]
  totalFrota: number
  geradoPor?: string | null
}

const DARK = "FF1F2A1B"
const GREEN = "FF4E8A3A"
const GREEN_SOFT = "FFF1F7EC"
const BORDER = "FFDCE6D5"
const MUTED = "FF5F6B5A"
const ZEBRA = "FFF8FBF6"
const WHITE = "FFFFFFFF"
const MONEY = '"R$" #,##0.00'
const KM = '#,##0" km"'
const KM_SIGNED = '#,##0" km";[Red]-#,##0" km"'

const TONES = {
  red: { fill: "FFFDE2E2", text: "FFB91C1C" },
  amber: { fill: "FFFFF1D6", text: "FFB45309" },
  green: { fill: "FFEAF5DE", text: "FF3F6B12" },
  blue: { fill: "FFE6F0FA", text: "FF1D4E89" },
  orange: { fill: "FFFFEBD9", text: "FFC2410C" },
  violet: { fill: "FFF1EAFE", text: "FF6D28D9" },
  muted: { fill: "FFF3F4F2", text: MUTED },
} as const
type Tone = keyof typeof TONES

const HAIR: Partial<Borders> = { bottom: { style: "hair", color: { argb: BORDER } } }
const font = (o: Partial<Font> = {}): Partial<Font> => ({ name: "Calibri", size: 10, color: { argb: "FF1F2937" }, ...o })
const solid = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } })

function excelDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
}

type Column = {
  header: string
  width: number
  align?: "left" | "center" | "right"
  fmt?: string
}

const COLUMNS: Column[] = [
  { header: "Placa", width: 11, align: "center" },
  { header: "Renavam", width: 14, align: "center" },
  { header: "Chassi", width: 20, align: "center" },
  { header: "Modelo", width: 28 },
  { header: "Origem", width: 10, align: "center" },
  { header: "Locadora / fornecedor", width: 22 },
  { header: "KM atual", width: 12, align: "right", fmt: KM },
  { header: "Última revisão", width: 13, align: "right", fmt: KM },
  { header: "Próx. revisão", width: 13, align: "right", fmt: KM },
  { header: "Faltam p/ revisão", width: 14, align: "right", fmt: KM_SIGNED },
  { header: "Revisão agendada", width: 17, align: "center" },
  { header: "Mensalidade", width: 14, align: "right", fmt: MONEY },
  { header: "Venc. contrato", width: 13, align: "center", fmt: "dd/mm/yyyy" },
  { header: "Contrato", width: 11, align: "center" },
  { header: "Situação", width: 16, align: "center" },
  { header: "Sem Parar", width: 10, align: "center" },
  { header: "Cartão", width: 12, align: "center" },
  { header: "Placa do cartão", width: 13, align: "center" },
  { header: "Colaborador", width: 40 },
  { header: "Centro de custo", width: 44 },
  { header: "Termo", width: 11, align: "center" },
]

type RowValue = { value: unknown; tone?: Tone; bold?: boolean }

function vehicleSituacao(vehicle: Vehicle): { text: string; tone: Tone } {
  const parts: string[] = []
  if (vehicle.naOficina) parts.push("Oficina")
  if (isVehicleDueForReview(vehicle)) parts.push("Revisão")
  if (parts.length) return { text: parts.join(" + "), tone: vehicle.naOficina ? "orange" : "violet" }
  if (vehicle.colaboradorId) return { text: "Em uso", tone: "blue" }
  return { text: "Disponível", tone: "green" }
}

function buildRow(vehicle: Vehicle, input: FleetVehiclesExportInput, colaboradoresById: Map<string, Colaborador>): RowValue[] {
  const colaborador = vehicle.colaboradorId ? colaboradoresById.get(vehicle.colaboradorId) ?? null : null
  const milestone = getVehicleReviewMilestone(vehicle)
  const hasContract = Boolean(vehicle.dataVencimentoContrato)
  const expired = hasContract && isContractExpired(vehicle.dataVencimentoContrato)
  const expiring = hasContract && !expired && isContractExpiring(vehicle.dataVencimentoContrato)
  const cardPlate = vehicle.placaCartaoCombustivel || input.cardPlates?.get(vehicle.id)?.cardPlate || ""
  const situacao = vehicleSituacao(vehicle)
  const termo = colaborador ? (findTermoDocumento(colaborador) ? "Assinado" : "Sem termo") : "-"
  const mensalidade = vehicle.tipoPropriedade === "proprio" && !(vehicle.mensalidade > 0) ? null : vehicle.mensalidade ?? null

  return [
    { value: vehicle.placa, bold: true },
    { value: vehicle.renavan || "-" },
    { value: vehicle.chassi || "-" },
    { value: vehicle.modelo || "-" },
    { value: vehicle.tipoPropriedade === "proprio" ? "Próprio" : "Alugado", tone: vehicle.tipoPropriedade === "proprio" ? "green" : "blue" },
    { value: getVehicleOrigemDetalhe(vehicle) },
    { value: vehicle.km ?? 0 },
    { value: vehicle.kmUltimaRevisao ?? null },
    { value: milestone.proximaRevisaoKm },
    { value: milestone.kmRestante, tone: milestone.emAtraso ? "red" : undefined, bold: milestone.emAtraso },
    { value: formatReviewSchedule(vehicle.revisaoAgendadaEm) ?? "-" },
    { value: mensalidade },
    { value: excelDate(vehicle.dataVencimentoContrato) },
    hasContract
      ? { value: expired ? "Vencido" : expiring ? "Vencendo" : "Em dia", tone: expired ? "red" : expiring ? "amber" : "green" }
      : { value: "-" },
    { value: situacao.text, tone: situacao.tone },
    { value: vehicle.semParar ? "Ativo" : "Não", tone: vehicle.semParar ? "green" : undefined },
    { value: getCartaoLabel(vehicle.cartaoCombustivel) },
    { value: cardPlate || "-" },
    { value: colaborador?.nome ?? "Disponível", bold: Boolean(colaborador) },
    { value: colaborador ? colaborador.centroCusto || "Sem centro de custo" : "-" },
    { value: termo, tone: termo === "Assinado" ? "green" : termo === "Sem termo" ? "amber" : undefined },
  ]
}

function styleCell(cell: Cell, column: Column, item: RowValue, zebra: boolean) {
  cell.value = (item.value ?? null) as never
  if (column.fmt) cell.numFmt = column.fmt
  cell.alignment = { horizontal: column.align ?? "left", vertical: "middle", indent: column.align ? 0 : 1 }
  const tone = item.tone ? TONES[item.tone] : null
  cell.font = font({ bold: Boolean(item.bold || tone), color: { argb: tone?.text ?? "FF1F2937" } })
  cell.fill = solid(tone && column.header !== "Faltam p/ revisão" ? tone.fill : zebra ? ZEBRA : WHITE)
  cell.border = HAIR
}

export async function buildFleetVehiclesWorkbook(input: FleetVehiclesExportInput): Promise<Blob> {
  const ExcelJSModule = await import("exceljs")
  const ExcelJS = (ExcelJSModule as unknown as { default?: typeof ExcelJSModule }).default ?? ExcelJSModule
  const wb = new ExcelJS.Workbook()
  wb.creator = "SLN Frota"
  wb.created = new Date()

  const lastCol = COLUMNS.length
  const HEADER_ROW = 8
  const sheet = wb.addWorksheet("Veículos", {
    views: [{ state: "frozen", xSplit: 1, ySplit: HEADER_ROW, showGridLines: false }],
    properties: { tabColor: { argb: GREEN } },
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.25 },
      printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}`,
    },
    headerFooter: { oddFooter: "&L&8SLN Construções e Engenharia · Frota · Relatório de veículos&R&8Página &P de &N" },
  })
  sheet.columns = COLUMNS.map((c) => ({ width: c.width }))

  const colaboradoresById = new Map(input.colaboradores.map((c) => [c.id, c]))
  const vehicles = [...input.vehicles].sort((a, b) => a.placa.localeCompare(b.placa, "pt-BR"))

  // Cabeçalho: logo, título e carimbo.
  sheet.getRow(1).height = 24
  sheet.getRow(2).height = 22
  sheet.getRow(3).height = 16
  const logo = await reportLogoBase64()
  if (logo) {
    const id = wb.addImage({ base64: logo.base64, extension: "png" })
    const h = 60
    sheet.addImage(id, { tl: { col: 0.15, row: 0.2 }, ext: { width: Math.round((logo.w / logo.h) * h), height: h }, editAs: "oneCell" })
  }
  sheet.mergeCells(1, 3, 2, 12)
  const title = sheet.getCell(1, 3)
  title.value = "Relatório de Veículos da Frota"
  title.font = font({ size: 22, bold: true, color: { argb: DARK } })
  title.alignment = { vertical: "middle" }
  sheet.mergeCells(3, 3, 3, 12)
  const sub = sheet.getCell(3, 3)
  sub.value = "SLN Construções e Engenharia · Cadastro, situação e responsáveis pelos veículos próprios e alugados"
  sub.font = font({ size: 10, color: { argb: MUTED } })
  sheet.mergeCells(1, lastCol - 3, 3, lastCol)
  const stamp = sheet.getCell(1, lastCol - 3)
  stamp.value = `Gerado em ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${input.geradoPor ? `\npor ${input.geradoPor}` : ""}`
  stamp.font = font({ size: 9, color: { argb: MUTED } })
  stamp.alignment = { horizontal: "right", vertical: "middle", wrapText: true }

  // Faixa verde com o resumo da lista exportada.
  const proprios = vehicles.filter((v) => v.tipoPropriedade === "proprio").length
  const comColaborador = vehicles.filter((v) => v.colaboradorId).length
  const vencendo = vehicles.filter((v) => v.dataVencimentoContrato && isContractExpiring(v.dataVencimentoContrato)).length
  const oficina = vehicles.filter((v) => v.naOficina).length
  const revisao = vehicles.filter((v) => isVehicleDueForReview(v)).length
  const mensalidadeTotal = vehicles.reduce((a, v) => a + (v.mensalidade > 0 ? v.mensalidade : 0), 0)
  const listados = vehicles.length === input.totalFrota ? `${vehicles.length} veículos` : `${vehicles.length} de ${input.totalFrota} veículos`
  sheet.mergeCells(4, 1, 4, lastCol)
  const band = sheet.getCell(4, 1)
  band.value = [
    listados,
    `${proprios} próprios · ${vehicles.length - proprios} alugados`,
    `${comColaborador} com colaborador · ${vehicles.length - comColaborador} sem colaborador`,
    `${vencendo} contratos vencendo/vencidos`,
    `${oficina} na oficina · ${revisao} para revisão`,
    `Mensalidades: ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(mensalidadeTotal)}/mês`,
  ].join("     |     ")
  band.font = font({ size: 10, bold: true, color: { argb: WHITE } })
  band.fill = solid(GREEN)
  band.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(4).height = 24
  sheet.mergeCells(5, 1, 5, lastCol)
  sheet.getCell(5, 1).fill = solid(DARK)
  sheet.getRow(5).height = 3

  sheet.mergeCells(6, 1, 6, lastCol)
  const filtros = sheet.getCell(6, 1)
  filtros.value = input.appliedFilters?.length ? `Filtros aplicados: ${input.appliedFilters.join("  ·  ")}` : "Sem filtros: todos os veículos da frota."
  filtros.font = font({ size: 9, italic: true, color: { argb: MUTED } })
  filtros.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(6).height = 18

  // Tabela.
  const header = sheet.getRow(HEADER_ROW)
  header.height = 30
  COLUMNS.forEach((column, i) => {
    const cell = header.getCell(i + 1)
    cell.value = column.header.toUpperCase()
    cell.font = font({ size: 9, bold: true, color: { argb: WHITE } })
    cell.fill = solid(DARK)
    cell.alignment = { horizontal: column.align === "right" ? "right" : column.align ?? "left", vertical: "middle", wrapText: true, indent: column.align ? 0 : 1 }
    cell.border = { bottom: { style: "medium", color: { argb: GREEN } } }
  })

  vehicles.forEach((vehicle, index) => {
    const row = sheet.getRow(HEADER_ROW + 1 + index)
    row.height = 18
    buildRow(vehicle, input, colaboradoresById).forEach((item, i) => styleCell(row.getCell(i + 1), COLUMNS[i], item, index % 2 === 1))
  })

  const firstData = HEADER_ROW + 1
  const lastData = HEADER_ROW + Math.max(vehicles.length, 1)
  sheet.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: lastData, column: lastCol } }

  // Linha de total.
  const totalRowNumber = lastData + 1
  const totalRow = sheet.getRow(totalRowNumber)
  totalRow.height = 20
  for (let c = 1; c <= lastCol; c++) {
    const cell = totalRow.getCell(c)
    cell.fill = solid(GREEN_SOFT)
    cell.border = { top: { style: "medium", color: { argb: GREEN } } }
    cell.font = font({ bold: true, color: { argb: DARK } })
  }
  sheet.mergeCells(totalRowNumber, 1, totalRowNumber, 4)
  totalRow.getCell(1).value = `TOTAL · ${vehicles.length} ${vehicles.length === 1 ? "veículo" : "veículos"}`
  totalRow.getCell(1).alignment = { vertical: "middle", indent: 1 }
  const mensalidadeCol = COLUMNS.findIndex((c) => c.header === "Mensalidade") + 1
  const colLetter = sheet.getColumn(mensalidadeCol).letter
  totalRow.getCell(mensalidadeCol).value = {
    formula: `SUBTOTAL(9,${colLetter}${firstData}:${colLetter}${lastData})`,
    result: Math.round(mensalidadeTotal * 100) / 100,
  }
  totalRow.getCell(mensalidadeCol).numFmt = MONEY
  totalRow.getCell(mensalidadeCol).alignment = { horizontal: "right", vertical: "middle" }

  const note = sheet.getCell(totalRowNumber + 2, 1)
  note.value =
    "Contrato \"Vencendo\" = vence nos próximos 30 dias. \"Faltam p/ revisão\" em vermelho = revisão atrasada. O total de mensalidades acompanha os filtros da planilha."
  note.font = font({ size: 8.5, italic: true, color: { argb: MUTED } })

  sheet.pageSetup.printArea = `A1:${sheet.getColumn(lastCol).letter}${totalRowNumber + 2}`

  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
}

export function buildFleetVehiclesFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `relatorio-veiculos-frota-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.xlsx`
}
