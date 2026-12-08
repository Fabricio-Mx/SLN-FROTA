import type { Borders, Font, Workbook, Worksheet } from "exceljs"
import { drawBarChart, drawDonutChart, type ChartImage } from "@/lib/multas-report-charts"
import {
  MULTA_GRAVIDADE_IMPORT_COLORS,
  MULTA_GRAVIDADE_IMPORT_LABELS,
  MULTA_GRAVIDADE_IMPORT_ORDER,
  MULTA_TRATATIVA_COLORS,
  MULTA_TRATATIVA_LABELS,
  MULTA_TRATATIVA_ORDER,
  normalizeMultaSearchText,
  parseMultaLocalDate,
  type MultaImportada,
} from "@/lib/multas-import-shared"

type ReportOptions = {
  periodLabel: string
  localiza: MultaImportada[]
  proprios: MultaImportada[]
}

const BRAND_DARK = "FF1F3B2A"
const BRAND = "FF4F8F57"
const BRAND_SOFT = "FFEEF6EA"
const BORDER = "FFD9DED4"
const MUTED = "FF64748B"
const COLOR_LOCALIZA = "#2f6fb5"
const COLOR_PROPRIOS = "#4f8f57"
const MONEY = '"R$" #,##0.00'

const THIN_BORDER: Partial<Borders> = {
  top: { style: "thin", color: { argb: BORDER } },
  left: { style: "thin", color: { argb: BORDER } },
  bottom: { style: "thin", color: { argb: BORDER } },
  right: { style: "thin", color: { argb: BORDER } },
}

function font(overrides: Partial<Font> = {}): Partial<Font> {
  return { name: "Calibri", size: 10, color: { argb: "FF1F2937" }, ...overrides }
}

function solid(argb: string) {
  return { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } }
}

function brl(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)
}

function brlCompact(value: number): string {
  if (Math.abs(value) >= 1000) return `R$ ${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
  return `R$ ${Math.round(value)}`
}

function toExcelDate(value: string | null): Date | null {
  const date = parseMultaLocalDate(value)
  if (!date) return null
  // O Excel grava data/hora sem fuso: enviamos o "relógio de parede" em UTC para não deslocar o horário.
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()))
}

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number)
  return `${MESES[month - 1]}/${String(year).slice(-2)}`
}

// ---------------------------------------------------------------------------------------------------------------
// Indicadores

type Stats = {
  total: number
  multas: number
  notificacoes: number
  faturado: number
  infracao: number
  nic: number
  recuperado: number
  perda: number
  pontos: number
  tratada: number
  tratando: number
  analise: number
  pendentesIndicacao: number
  prazoExpirado: number
}

function computeStats(records: MultaImportada[]): Stats {
  const stats: Stats = {
    total: records.length,
    multas: 0,
    notificacoes: 0,
    faturado: 0,
    infracao: 0,
    nic: 0,
    recuperado: 0,
    perda: 0,
    pontos: 0,
    tratada: 0,
    tratando: 0,
    analise: 0,
    pendentesIndicacao: 0,
    prazoExpirado: 0,
  }
  for (const record of records) {
    if (record.tipoRegistro === "MULTA") stats.multas += 1
    else stats.notificacoes += 1
    stats.faturado += record.valorFaturado
    stats.infracao += record.valorInfracao
    stats.nic += record.valorNic
    stats.pontos += record.pontos ?? 0
    if (record.descontoRh !== null && record.descontoRh > 0) stats.recuperado += record.descontoRh
    if (record.descontoRh !== null && record.descontoRh < 0) stats.perda += Math.abs(record.descontoRh)
    if (record.tratativa === "tratada") stats.tratada += 1
    if (record.tratativa === "tratando") stats.tratando += 1
    if (record.tratativa === "analise") stats.analise += 1
    const situacao = normalizeMultaSearchText(record.situacaoIndicacao)
    if (situacao.startsWith("pendente")) stats.pendentesIndicacao += 1
    if (situacao.includes("expirado")) stats.prazoExpirado += 1
  }
  return stats
}

function groupTop(records: MultaImportada[], keyOf: (record: MultaImportada) => string, limit = 10) {
  const map = new Map<string, { label: string; count: number; value: number; localiza: number; proprios: number }>()
  for (const record of records) {
    const label = keyOf(record)
    const entry = map.get(label) ?? { label, count: 0, value: 0, localiza: 0, proprios: 0 }
    entry.count += 1
    entry.value += record.valorFaturado
    if (record.fonte === "localiza") entry.localiza += 1
    else entry.proprios += 1
    map.set(label, entry)
  }
  return Array.from(map.values())
    .sort((left, right) => right.count - left.count || right.value - left.value)
    .slice(0, limit)
}

function monthlySeries(localiza: MultaImportada[], proprios: MultaImportada[]) {
  const map = new Map<string, { localiza: number; proprios: number; valorLocaliza: number; valorProprios: number }>()
  const add = (record: MultaImportada, key: "localiza" | "proprios") => {
    const month = record.dataInfracao?.slice(0, 7)
    if (!month) return
    const entry = map.get(month) ?? { localiza: 0, proprios: 0, valorLocaliza: 0, valorProprios: 0 }
    entry[key] += 1
    if (key === "localiza") entry.valorLocaliza += record.valorFaturado
    else entry.valorProprios += record.valorFaturado
    map.set(month, entry)
  }
  localiza.forEach((record) => add(record, "localiza"))
  proprios.forEach((record) => add(record, "proprios"))
  return Array.from(map.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-12)
    .map(([key, value]) => ({ key, label: monthLabel(key), ...value }))
}

// ---------------------------------------------------------------------------------------------------------------
// Aba "Painel" (BI)

const PANEL_COLUMNS = 14
const PANEL_COLUMN_WIDTH = 11.5
/** Largura aproximada de uma coluna de 11,5 caracteres em pixels (Calibri 11). */
const PANEL_COLUMN_PX = 86
const ROW_PX = 20

function addImage(workbook: Workbook, sheet: Worksheet, image: ChartImage, col: number, row: number, widthPx: number) {
  const id = workbook.addImage({ base64: image.base64, extension: "png" })
  const heightPx = Math.round((widthPx * image.height) / image.width)
  sheet.addImage(id, { tl: { col, row }, ext: { width: widthPx, height: heightPx }, editAs: "oneCell" })
  return Math.ceil(heightPx / ROW_PX)
}

function sectionTitle(sheet: Worksheet, row: number, text: string) {
  sheet.mergeCells(row, 1, row, PANEL_COLUMNS)
  const cell = sheet.getCell(row, 1)
  cell.value = text.toUpperCase()
  cell.font = font({ size: 11, bold: true, color: { argb: BRAND_DARK } })
  cell.border = { bottom: { style: "medium", color: { argb: BRAND } } }
  sheet.getRow(row).height = 22
}

function buildPainel(workbook: Workbook, { periodLabel, localiza, proprios }: ReportOptions) {
  const sheet = workbook.addWorksheet("Painel", {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: BRAND } },
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  sheet.columns = Array.from({ length: PANEL_COLUMNS }, () => ({ width: PANEL_COLUMN_WIDTH }))
  for (let row = 1; row <= 140; row += 1) sheet.getRow(row).height = 15

  const sLoc = computeStats(localiza)
  const sPro = computeStats(proprios)
  const todos = [...localiza, ...proprios]
  const sTot = computeStats(todos)

  // Cabeçalho
  sheet.mergeCells(1, 1, 2, PANEL_COLUMNS)
  const title = sheet.getCell(1, 1)
  title.value = "Relatório de Multas · Frota"
  title.font = font({ size: 20, bold: true, color: { argb: "FFFFFFFF" } })
  title.fill = solid(BRAND_DARK)
  title.alignment = { vertical: "middle", indent: 1 }
  sheet.mergeCells(3, 1, 3, PANEL_COLUMNS)
  const subtitle = sheet.getCell(3, 1)
  subtitle.value = `${periodLabel}   ·   Carros alugados (Localiza) e carros próprios   ·   Gerado em ${new Date().toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  })}`
  subtitle.font = font({ size: 10, italic: true, color: { argb: "FFFFFFFF" } })
  subtitle.fill = solid(BRAND)
  subtitle.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(3).height = 20

  // Cartões de destaque (total geral)
  const cards: Array<{ label: string; value: number | string; format?: string; color: string; caption: string }> = [
    { label: "TOTAL DE MULTAS", value: sTot.total, color: "FF1F2937", caption: `${sLoc.total} Localiza · ${sPro.total} próprios` },
    { label: "VALOR FATURADO", value: sTot.faturado, format: MONEY, color: "FF2F6FB5", caption: `Infração ${brl(sTot.infracao)} · NIC ${brl(sTot.nic)}` },
    { label: "RECUPERADO VIA RH", value: sTot.recuperado, format: MONEY, color: "FF2F6B2A", caption: "Descontos lançados" },
    { label: "PERDA", value: sTot.perda, format: MONEY, color: "FFB45309", caption: "Sem desconto possível" },
    {
      label: "% TRATADAS",
      value: sTot.total ? sTot.tratada / sTot.total : 0,
      format: "0%",
      color: "FF2F6B2A",
      caption: `${sTot.tratada} de ${sTot.total} multas`,
    },
    { label: "PONTOS", value: sTot.pontos, color: "FFB91C1C", caption: `${sTot.pendentesIndicacao} pendente(s) de indicação` },
  ]
  const cardTop = 5
  cards.forEach((card, index) => {
    // Seis cartões de duas colunas, centralizados nas colunas B a M.
    const start = 2 + index * 2
    const end = start + 1
    sheet.mergeCells(cardTop, start, cardTop, end)
    sheet.mergeCells(cardTop + 1, start, cardTop + 2, end)
    sheet.mergeCells(cardTop + 3, start, cardTop + 3, end)
    const label = sheet.getCell(cardTop, start)
    label.value = card.label
    label.font = font({ size: 8, bold: true, color: { argb: MUTED } })
    label.alignment = { horizontal: "center", vertical: "bottom" }
    const value = sheet.getCell(cardTop + 1, start)
    value.value = card.value
    value.numFmt = card.format ?? "#,##0"
    value.font = font({ size: 18, bold: true, color: { argb: card.color } })
    value.alignment = { horizontal: "center", vertical: "middle" }
    const caption = sheet.getCell(cardTop + 3, start)
    caption.value = card.caption
    caption.font = font({ size: 8, color: { argb: MUTED } })
    caption.alignment = { horizontal: "center", vertical: "top", shrinkToFit: true }
    for (let r = cardTop; r <= cardTop + 3; r += 1) {
      for (let c = start; c <= end; c += 1) {
        const cell = sheet.getCell(r, c)
        cell.fill = solid("FFF8FAFC")
        cell.border = {
          top: r === cardTop ? { style: "thin", color: { argb: BORDER } } : undefined,
          bottom: r === cardTop + 3 ? { style: "thin", color: { argb: BORDER } } : undefined,
          left: c === start ? { style: "thin", color: { argb: BORDER } } : undefined,
          right: c === end ? { style: "thin", color: { argb: BORDER } } : undefined,
        }
      }
    }
  })

  // Comparativo Localiza x Próprios
  let row = cardTop + 6
  sectionTitle(sheet, row, "Comparativo · Carros alugados (Localiza) x Carros próprios")
  row += 2
  const compHeader = ["Indicador", "", "", "Localiza", "", "Próprios", "", "Total", ""]
  const compRows: Array<{ label: string; values: [number, number, number]; format?: string }> = [
    { label: "Multas no período", values: [sLoc.total, sPro.total, sTot.total] },
    { label: "Notificações (autuação)", values: [sLoc.notificacoes, sPro.notificacoes, sTot.notificacoes] },
    { label: "Multas (penalidade)", values: [sLoc.multas, sPro.multas, sTot.multas] },
    { label: "Valor das infrações", values: [sLoc.infracao, sPro.infracao, sTot.infracao], format: MONEY },
    { label: "Valor NIC", values: [sLoc.nic, sPro.nic, sTot.nic], format: MONEY },
    { label: "Valor faturado", values: [sLoc.faturado, sPro.faturado, sTot.faturado], format: MONEY },
    { label: "Recuperado via RH", values: [sLoc.recuperado, sPro.recuperado, sTot.recuperado], format: MONEY },
    { label: "Perda (não recuperado)", values: [sLoc.perda, sPro.perda, sTot.perda], format: MONEY },
    { label: "Tratadas", values: [sLoc.tratada, sPro.tratada, sTot.tratada] },
    { label: "Em tratativa", values: [sLoc.tratando, sPro.tratando, sTot.tratando] },
    { label: "Análise ou perda", values: [sLoc.analise, sPro.analise, sTot.analise] },
    { label: "Pendentes de indicação", values: [sLoc.pendentesIndicacao, sPro.pendentesIndicacao, sTot.pendentesIndicacao] },
    { label: "Prazo de indicação expirado", values: [sLoc.prazoExpirado, sPro.prazoExpirado, sTot.prazoExpirado] },
    { label: "Pontos", values: [sLoc.pontos, sPro.pontos, sTot.pontos] },
  ]
  const compStartCol = 1
  sheet.mergeCells(row, compStartCol, row, compStartCol + 2)
  ;[
    [compStartCol, compStartCol + 2],
    [compStartCol + 3, compStartCol + 4],
    [compStartCol + 5, compStartCol + 6],
    [compStartCol + 7, compStartCol + 8],
  ].forEach(([start, end], index) => {
    if (index > 0) sheet.mergeCells(row, start, row, end)
    const cell = sheet.getCell(row, start)
    cell.value = compHeader[[0, 3, 5, 7][index]]
    cell.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    cell.alignment = { horizontal: index === 0 ? "left" : "center", vertical: "middle", indent: index === 0 ? 1 : 0 }
    for (let c = start; c <= end; c += 1) sheet.getCell(row, c).fill = solid(index === 1 ? "FF2F6FB5" : index === 2 ? BRAND : BRAND_DARK)
  })
  sheet.getRow(row).height = 20
  compRows.forEach((item, index) => {
    const r = row + 1 + index
    const zebra = index % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC"
    sheet.mergeCells(r, compStartCol, r, compStartCol + 2)
    const label = sheet.getCell(r, compStartCol)
    label.value = item.label
    label.font = font({ bold: item.label === "Valor faturado" })
    label.alignment = { indent: 1, vertical: "middle" }
    ;[compStartCol + 3, compStartCol + 5, compStartCol + 7].forEach((start, valueIndex) => {
      sheet.mergeCells(r, start, r, start + 1)
      const cell = sheet.getCell(r, start)
      cell.value = item.values[valueIndex]
      cell.numFmt = item.format ?? "#,##0"
      cell.font = font({ bold: valueIndex === 2 || item.label === "Valor faturado" })
      cell.alignment = { horizontal: "center", vertical: "middle" }
    })
    for (let c = compStartCol; c <= compStartCol + 8; c += 1) {
      const cell = sheet.getCell(r, c)
      cell.fill = solid(zebra)
      cell.border = { bottom: { style: "hair", color: { argb: BORDER } } }
    }
  })

  // Rosca de tratativa ao lado da tabela comparativa
  const tratativaDonut = drawDonutChart({
    title: "Status da tratativa",
    subtitle: "Todas as multas do período",
    centerLabel: "multas",
    width: 420,
    height: 290,
    slices: MULTA_TRATATIVA_ORDER.filter((key) => key !== "sem_classificacao" || todos.some((r) => r.tratativa === key)).map((key) => ({
      name: MULTA_TRATATIVA_LABELS[key],
      color: MULTA_TRATATIVA_COLORS[key].solid,
      value: todos.filter((record) => record.tratativa === key).length,
    })),
  })
  addImage(workbook, sheet, tratativaDonut, 9.6, row - 1, PANEL_COLUMN_PX * 4.3)
  row += compRows.length + 3

  // Gráficos
  sectionTitle(sheet, row, "Evolução mensal")
  row += 2
  const months = monthlySeries(localiza, proprios)
  const chartWidthPx = PANEL_COLUMN_PX * 7 - 8
  const qtdMensal = drawBarChart({
    title: "Quantidade de multas por mês",
    subtitle: "Mês da infração · últimos 12 meses com registro",
    categories: months.map((item) => item.label),
    series: [
      { name: "Localiza", color: COLOR_LOCALIZA, values: months.map((item) => item.localiza) },
      { name: "Próprios", color: COLOR_PROPRIOS, values: months.map((item) => item.proprios) },
    ],
    stacked: true,
    width: 640,
    height: 320,
  })
  const valorMensal = drawBarChart({
    title: "Valor faturado por mês",
    subtitle: "Soma das multas por mês da infração",
    categories: months.map((item) => item.label),
    series: [
      { name: "Localiza", color: COLOR_LOCALIZA, values: months.map((item) => item.valorLocaliza) },
      { name: "Próprios", color: COLOR_PROPRIOS, values: months.map((item) => item.valorProprios) },
    ],
    stacked: true,
    width: 640,
    height: 320,
    formatValue: brlCompact,
  })
  const h1 = addImage(workbook, sheet, qtdMensal, 0, row - 1, chartWidthPx)
  addImage(workbook, sheet, valorMensal, 7, row - 1, chartWidthPx)
  row += h1 + 1

  sectionTitle(sheet, row, "Perfil das infrações")
  row += 2
  const gravidade = drawBarChart({
    title: "Gravidade das infrações",
    categories: MULTA_GRAVIDADE_IMPORT_ORDER.map((key) => MULTA_GRAVIDADE_IMPORT_LABELS[key]),
    series: [
      { name: "Localiza", color: COLOR_LOCALIZA, values: MULTA_GRAVIDADE_IMPORT_ORDER.map((key) => localiza.filter((r) => r.gravidade === key).length) },
      { name: "Próprios", color: COLOR_PROPRIOS, values: MULTA_GRAVIDADE_IMPORT_ORDER.map((key) => proprios.filter((r) => r.gravidade === key).length) },
    ],
    width: 640,
    height: 320,
  })
  const topInfracoes = groupTop(todos, (record) => record.descricaoInfracao || "Não informado", 8)
  const infracoesChart = drawBarChart({
    title: "Principais infrações",
    subtitle: "Quantidade no período (Localiza + próprios)",
    categories: topInfracoes.map((item) => item.label),
    series: [
      { name: "Localiza", color: COLOR_LOCALIZA, values: topInfracoes.map((item) => item.localiza) },
      { name: "Próprios", color: COLOR_PROPRIOS, values: topInfracoes.map((item) => item.proprios) },
    ],
    stacked: true,
    horizontal: true,
    width: 640,
    height: 320,
  })
  const h2 = addImage(workbook, sheet, gravidade, 0, row - 1, chartWidthPx)
  addImage(workbook, sheet, infracoesChart, 7, row - 1, chartWidthPx)
  row += h2 + 1

  // Rankings em tabela
  sectionTitle(sheet, row, "Rankings do período")
  row += 2
  const rankings: Array<{ title: string; items: ReturnType<typeof groupTop>; startCol: number }> = [
    {
      title: "Condutores com mais multas",
      items: groupTop(todos, (record) => record.condutor || "Não informado"),
      startCol: 1,
    },
    {
      title: "Veículos com mais multas",
      items: groupTop(todos, (record) => `${record.placa}${record.fonte === "localiza" ? " (Localiza)" : " (próprio)"}`),
      startCol: 8,
    },
  ]
  for (const ranking of rankings) {
    const { startCol } = ranking
    sheet.mergeCells(row, startCol, row, startCol + 6)
    const head = sheet.getCell(row, startCol)
    head.value = ranking.title
    head.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    head.fill = solid(BRAND_DARK)
    head.alignment = { indent: 1, vertical: "middle" }
    sheet.getRow(row).height = 20

    const sub = row + 1
    const headers: Array<[number, number, string]> = [
      [startCol, startCol, "#"],
      [startCol + 1, startCol + 4, "Nome"],
      [startCol + 5, startCol + 5, "Qtd"],
      [startCol + 6, startCol + 6, "Valor"],
    ]
    for (const [start, end, text] of headers) {
      if (start !== end) sheet.mergeCells(sub, start, sub, end)
      const cell = sheet.getCell(sub, start)
      cell.value = text
      cell.font = font({ bold: true, size: 9, color: { argb: MUTED } })
      cell.alignment = { horizontal: text === "Nome" ? "left" : "center", indent: text === "Nome" ? 1 : 0 }
      for (let c = start; c <= end; c += 1) {
        sheet.getCell(sub, c).fill = solid(BRAND_SOFT)
        sheet.getCell(sub, c).border = { bottom: { style: "thin", color: { argb: BORDER } } }
      }
    }

    ranking.items.forEach((item, index) => {
      const r = sub + 1 + index
      sheet.getCell(r, startCol).value = index + 1
      sheet.getCell(r, startCol).alignment = { horizontal: "center" }
      sheet.mergeCells(r, startCol + 1, r, startCol + 4)
      sheet.getCell(r, startCol + 1).value = item.label
      sheet.getCell(r, startCol + 1).alignment = { indent: 1, shrinkToFit: true }
      sheet.getCell(r, startCol + 5).value = item.count
      sheet.getCell(r, startCol + 5).alignment = { horizontal: "center" }
      sheet.getCell(r, startCol + 6).value = item.value
      sheet.getCell(r, startCol + 6).numFmt = MONEY
      for (let c = startCol; c <= startCol + 6; c += 1) {
        const cell = sheet.getCell(r, c)
        cell.font = font({ bold: c === startCol + 5 })
        cell.border = { bottom: { style: "hair", color: { argb: BORDER } } }
      }
    })

    if (ranking.items.length > 0) {
      const qtdLetter = sheet.getColumn(startCol + 5).letter
      sheet.addConditionalFormatting({
        ref: `${qtdLetter}${sub + 1}:${qtdLetter}${sub + ranking.items.length}`,
        rules: [{ type: "dataBar", priority: 1, cfvo: [{ type: "min" }, { type: "max" }], color: { argb: "FF9CC59F" } } as never],
      })
    }
  }
  row += 2 + Math.max(...rankings.map((ranking) => ranking.items.length)) + 2

  // Base mensal (números dos gráficos)
  sectionTitle(sheet, row, "Base mensal dos gráficos")
  row += 2
  const baseHeaders = ["Mês", "Qtd Localiza", "Qtd próprios", "Qtd total", "Valor Localiza", "Valor próprios", "Valor total"]
  baseHeaders.forEach((text, index) => {
    const start = 1 + index * 2
    sheet.mergeCells(row, start, row, start + 1)
    const cell = sheet.getCell(row, start)
    cell.value = text
    cell.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    cell.alignment = { horizontal: "center" }
    for (let c = start; c <= start + 1; c += 1) sheet.getCell(row, c).fill = solid(BRAND_DARK)
  })
  months.forEach((item, index) => {
    const r = row + 1 + index
    const values: Array<[string | number, string | undefined]> = [
      [item.label, undefined],
      [item.localiza, "#,##0"],
      [item.proprios, "#,##0"],
      [item.localiza + item.proprios, "#,##0"],
      [item.valorLocaliza, MONEY],
      [item.valorProprios, MONEY],
      [item.valorLocaliza + item.valorProprios, MONEY],
    ]
    values.forEach(([value, format], col) => {
      const start = 1 + col * 2
      sheet.mergeCells(r, start, r, start + 1)
      const cell = sheet.getCell(r, start)
      cell.value = value
      if (format) cell.numFmt = format
      cell.font = font({ bold: col === 3 || col === 6 })
      cell.alignment = { horizontal: "center" }
      for (let c = start; c <= start + 1; c += 1) {
        sheet.getCell(r, c).fill = solid(index % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC")
        sheet.getCell(r, c).border = { bottom: { style: "hair", color: { argb: BORDER } } }
      }
    })
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Abas de detalhe (Localiza / Próprios)

const COLUMNS: Array<{ header: string; width: number; value: (record: MultaImportada) => unknown; format?: string; total?: boolean }> = [
  { header: "Tratativa", width: 16, value: (record) => MULTA_TRATATIVA_LABELS[record.tratativa] },
  { header: "Placa", width: 10, value: (record) => record.placa },
  { header: "Modelo", width: 30, value: (record) => record.modelo },
  { header: "Tipo", width: 13, value: (record) => (record.tipoRegistro === "MULTA" ? "Multa" : "Notificação") },
  { header: "AIT", width: 14, value: (record) => record.ait },
  { header: "Data da infração", width: 16, value: (record) => toExcelDate(record.dataInfracao), format: "dd/mm/yyyy hh:mm" },
  { header: "Código", width: 9, value: (record) => record.codigoInfracao },
  { header: "Descrição da infração", width: 44, value: (record) => record.descricaoInfracao },
  { header: "Gravidade", width: 11, value: (record) => (record.gravidade ? MULTA_GRAVIDADE_IMPORT_LABELS[record.gravidade] : "") },
  { header: "Pontos", width: 8, value: (record) => record.pontos, total: true },
  { header: "Órgão", width: 26, value: (record) => record.orgao },
  { header: "Local da infração", width: 36, value: (record) => record.localInfracao ?? "" },
  { header: "Condutor", width: 30, value: (record) => record.condutor },
  { header: "Centro de custo", width: 28, value: (record) => record.centroCusto },
  { header: "Situação da indicação", width: 26, value: (record) => record.situacaoIndicacao },
  { header: "Limite indicação", width: 13, value: (record) => toExcelDate(record.dataLimiteEnvio), format: "dd/mm/yyyy" },
  { header: "Valor infração", width: 13, value: (record) => record.valorInfracao, format: MONEY, total: true },
  { header: "Valor NIC", width: 12, value: (record) => record.valorNic, format: MONEY, total: true },
  { header: "Valor faturado", width: 14, value: (record) => record.valorFaturado, format: MONEY, total: true },
  { header: "Desconto RH", width: 13, value: (record) => record.descontoRh, format: MONEY, total: true },
  { header: "Envio ao RH", width: 12, value: (record) => toExcelDate(record.envioRhEm ?? null), format: "dd/mm/yyyy" },
  { header: "Observações", width: 44, value: (record) => record.observacoes },
]

function buildDetalhe(workbook: Workbook, name: string, titulo: string, tabColor: string, periodLabel: string, records: MultaImportada[]) {
  const headerRow = 4
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: headerRow, xSplit: 2, showGridLines: false }],
    properties: { tabColor: { argb: tabColor } },
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: `${headerRow}:${headerRow}`,
    },
    headerFooter: { oddFooter: `&L&8SLN Frota · Multas ${name}&R&8Página &P de &N` },
  })
  sheet.columns = COLUMNS.map((column) => ({ width: column.width }))
  const last = COLUMNS.length

  sheet.mergeCells(1, 1, 1, last)
  const title = sheet.getCell(1, 1)
  title.value = titulo
  title.font = font({ size: 15, bold: true, color: { argb: "FFFFFFFF" } })
  title.fill = solid(BRAND_DARK)
  title.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(1).height = 28

  sheet.mergeCells(2, 1, 2, last)
  const sorted = [...records].sort((left, right) => (right.dataInfracao ?? "").localeCompare(left.dataInfracao ?? ""))
  const stats = computeStats(sorted)
  const subtitle = sheet.getCell(2, 1)
  subtitle.value = `${periodLabel}   ·   ${stats.total} multa(s)   ·   Faturado ${brl(stats.faturado)}   ·   Tratadas ${stats.tratada} · Em tratativa ${stats.tratando} · Análise ou perda ${stats.analise}`
  subtitle.font = font({ size: 10, italic: true, color: { argb: "FFFFFFFF" } })
  subtitle.fill = solid(tabColor)
  subtitle.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(2).height = 20

  const header = sheet.getRow(headerRow)
  COLUMNS.forEach((column, index) => {
    const cell = header.getCell(index + 1)
    cell.value = column.header
    cell.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    cell.fill = solid(BRAND_DARK)
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true }
    cell.border = THIN_BORDER
  })
  header.height = 30
  sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow, column: last } }

  sorted.forEach((record, recordIndex) => {
    const row = sheet.getRow(headerRow + 1 + recordIndex)
    const colors = MULTA_TRATATIVA_COLORS[record.tratativa]
    const zebra = recordIndex % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC"
    COLUMNS.forEach((column, index) => {
      const cell = row.getCell(index + 1)
      cell.value = column.value(record) as never
      cell.font = font()
      cell.border = THIN_BORDER
      cell.fill = solid(zebra)
      cell.alignment = { vertical: "middle" }
      if (column.format) cell.numFmt = column.format
    })
    // A cor da tratativa fica na primeira coluna (igual à planilha da Localiza), sem pintar a linha toda.
    const tratativa = row.getCell(1)
    tratativa.fill = solid(colors.excel)
    tratativa.font = font({ bold: true })
    row.getCell(2).font = font({ bold: true })
    row.getCell(5).numFmt = "@"
    if (record.gravidade) {
      row.getCell(9).font = font({ color: { argb: `FF${MULTA_GRAVIDADE_IMPORT_COLORS[record.gravidade].replace("#", "").toUpperCase()}` }, bold: true })
    }
  })

  // Linha de totais
  const firstData = headerRow + 1
  const lastData = headerRow + sorted.length
  const totalRow = sheet.getRow(lastData + 1)
  totalRow.getCell(1).value = "TOTAL"
  COLUMNS.forEach((column, index) => {
    const cell = totalRow.getCell(index + 1)
    if (column.total && sorted.length > 0) {
      const letter = sheet.getColumn(index + 1).letter
      cell.value = { formula: `SUBTOTAL(109,${letter}${firstData}:${letter}${lastData})` }
      if (column.format) cell.numFmt = column.format
    }
    if (index === 1) cell.value = { formula: sorted.length > 0 ? `SUBTOTAL(103,B${firstData}:B${lastData})&" multa(s)"` : '"0 multa(s)"' }
    cell.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    cell.fill = solid(BRAND_DARK)
    cell.border = THIN_BORDER
  })
  totalRow.height = 20

  if (sorted.length === 0) {
    sheet.mergeCells(firstData, 1, firstData, last)
    sheet.getCell(firstData, 1).value = "Nenhuma multa no período."
  }
}

// ---------------------------------------------------------------------------------------------------------------

/** Relatório completo: aba Painel (BI com gráficos) + abas Localiza e Próprios. */
export async function downloadMultasReport(options: ReportOptions) {
  const ExcelJSModule = await import("exceljs")
  const ExcelJS = (ExcelJSModule as unknown as { default?: typeof ExcelJSModule }).default ?? ExcelJSModule

  const workbook = new ExcelJS.Workbook()
  workbook.creator = "SLN Frota"
  workbook.created = new Date()

  buildPainel(workbook, options)
  buildDetalhe(workbook, "Localiza", "Multas · Carros alugados (Localiza)", "FF2F6FB5", options.periodLabel, options.localiza)
  buildDetalhe(workbook, "Próprios", "Multas · Carros próprios", BRAND, options.periodLabel, options.proprios)

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = `relatorio-multas-${new Date().toISOString().slice(0, 10)}.xlsx`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
