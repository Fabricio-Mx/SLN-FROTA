import type { Borders, Font, Workbook, Worksheet } from "exceljs"
import { drawBarChart, drawDonutChart, type ChartImage } from "@/lib/multas-report-charts"
import { reportLogoBase64 } from "@/lib/report-logo"

// Aba "Painel" (BI) do relatório de combustível por período: indicadores, gráficos desenhados em canvas
// e um resumo por centro de custo. Fica antes da aba "Consolidado", que continua igual.

export type FuelBiRecord = {
  date: Date
  valor: number
  centroCusto: string
  motorista: string
  placa: string
  tipoCombustivel: string
  supervisor: string
}

export type FuelBiInput = {
  records: FuelBiRecord[]
  start: Date
  end: Date
  appliedFilters?: string[]
}

const DARK = "FF1F2A1B"
const GREEN = "FF4E8A3A"
const GREEN_SOFT = "FFF1F7EC"
const BORDER = "FFDCE6D5"
const MUTED = "FF5F6B5A"
const ZEBRA = "FFF8FBF6"
const MONEY = '"R$" #,##0.00'
const PCT = "0.0%"

const C_GREEN = "#5B9B45"
const C_DARK = "#2F3E2A"
const C_TEAL = "#2A8C82"
const C_ORANGE = "#E0861A"
const C_BLUE = "#3C7DBF"
const FUEL_COLORS = ["#5B9B45", "#E0861A", "#3C7DBF", "#9C6ADE", "#D64545", "#2A8C82", "#9C8B7A"]

const COLS = 14
const COL_W = 11.5
const COL_PX = 86
const ROW_PX = 20

const THIN: Partial<Borders> = { bottom: { style: "hair", color: { argb: BORDER } } }

const font = (o: Partial<Font> = {}): Partial<Font> => ({ name: "Calibri", size: 10, color: { argb: "FF1F2937" }, ...o })
const solid = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } })
const cents = (n: number) => Math.round(n * 100) / 100
const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v)
const brlCompact = (v: number) =>
  Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v)}`
const dateBR = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
/** Dias do período contando as datas (o fim vem como 23:59:59, então não dá para só dividir os milissegundos). */
const diasNoPeriodo = (start: Date, end: Date) =>
  Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000) + 1
/** Faixas de valor por abastecimento: mostra o perfil dos gastos e destaca os valores fora do comum. */
const FAIXAS: { label: string; max: number }[] = [
  { label: "Até R$ 50", max: 50 },
  { label: "R$ 50 a 100", max: 100 },
  { label: "R$ 100 a 150", max: 150 },
  { label: "R$ 150 a 200", max: 200 },
  { label: "R$ 200 a 300", max: 300 },
  { label: "Acima de R$ 300", max: Infinity },
]

function addChart(wb: Workbook, sheet: Worksheet, image: ChartImage, col: number, row: number, widthPx: number) {
  const id = wb.addImage({ base64: image.base64, extension: "png" })
  const heightPx = Math.round((widthPx * image.height) / image.width)
  sheet.addImage(id, { tl: { col, row }, ext: { width: widthPx, height: heightPx }, editAs: "oneCell" })
  return Math.ceil(heightPx / ROW_PX)
}

function section(sheet: Worksheet, row: number, text: string) {
  sheet.mergeCells(row, 1, row, COLS)
  const cell = sheet.getCell(row, 1)
  cell.value = text.toUpperCase()
  cell.font = font({ size: 11, bold: true, color: { argb: DARK } })
  cell.border = { bottom: { style: "medium", color: { argb: GREEN } } }
  sheet.getRow(row).height = 22
}

function sumBy(records: FuelBiRecord[], key: (r: FuelBiRecord) => string) {
  const map = new Map<string, { valor: number; qtd: number }>()
  for (const r of records) {
    const k = key(r)
    const cur = map.get(k) ?? { valor: 0, qtd: 0 }
    cur.valor += r.valor
    cur.qtd += 1
    map.set(k, cur)
  }
  return [...map].map(([name, v]) => ({ name, valor: cents(v.valor), qtd: v.qtd })).sort((a, b) => b.valor - a.valor)
}

/** Gasto ao longo do período: por dia até ~2 meses, por semana (segunda a domingo) acima disso. */
function serieTemporal(records: FuelBiRecord[], start: Date, end: Date) {
  const days = diasNoPeriodo(start, end)
  const porDia = new Map<string, number>()
  for (const r of records) porDia.set(dayKey(r.date), (porDia.get(dayKey(r.date)) ?? 0) + r.valor)

  if (days <= 62) {
    const labels: string[] = []
    const values: number[] = []
    for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d <= end; d.setDate(d.getDate() + 1)) {
      labels.push(`${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`)
      values.push(cents(porDia.get(dayKey(d)) ?? 0))
    }
    return { porSemana: false, labels, values }
  }

  const semanas = new Map<string, number>()
  for (const r of records) {
    const d = r.date
    const diff = d.getDay() === 0 ? -6 : 1 - d.getDay()
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff)
    semanas.set(dayKey(monday), (semanas.get(dayKey(monday)) ?? 0) + r.valor)
  }
  const keys = [...semanas.keys()].sort()
  return {
    porSemana: true,
    labels: keys.map((k) => `${k.slice(8, 10)}/${k.slice(5, 7)}`),
    values: keys.map((k) => cents(semanas.get(k) ?? 0)),
  }
}

export async function buildFuelBiSheet(wb: Workbook, input: FuelBiInput) {
  const { records, start, end } = input
  const logo = await reportLogoBase64()
  const sheet = wb.addWorksheet("Painel", {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: GREEN } },
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true },
    headerFooter: { oddFooter: "&L&8SLN Construções e Engenharia · Frota · Combustível&R&8Página &P de &N" },
  })
  sheet.columns = Array.from({ length: COLS }, () => ({ width: COL_W }))
  for (let r = 1; r <= 200; r++) sheet.getRow(r).height = 15

  const total = cents(records.reduce((a, r) => a + r.valor, 0))
  const qtd = records.length
  const dias = diasNoPeriodo(start, end)
  const diasComAbastecimento = new Set(records.map((r) => dayKey(r.date))).size
  const motoristas = new Set(records.map((r) => r.motorista).filter((m) => m && m !== "Motorista não identificado")).size
  const placas = new Set(records.map((r) => r.placa).filter((p) => p && p !== "-")).size
  const porCentro = sumBy(records, (r) => r.centroCusto)

  // Cabeçalho: faixa branca com logo + título, faixa verde com o resumo.
  sheet.getRow(1).height = 22
  sheet.getRow(2).height = 22
  sheet.getRow(3).height = 16
  if (logo) {
    const id = wb.addImage({ base64: logo.base64, extension: "png" })
    const h = 62
    sheet.addImage(id, { tl: { col: 0.25, row: 0.2 }, ext: { width: Math.round((logo.w / logo.h) * h), height: h }, editAs: "oneCell" })
  }
  sheet.mergeCells(1, 3, 2, 11)
  const title = sheet.getCell(1, 3)
  title.value = "Relatório de Combustível · Painel"
  title.font = font({ size: 22, bold: true, color: { argb: DARK } })
  title.alignment = { vertical: "middle" }
  sheet.mergeCells(3, 3, 3, 11)
  const sub = sheet.getCell(3, 3)
  sub.value = "SLN Construções e Engenharia · Frota · Abastecimentos pelo cartão Veloe"
  sub.font = font({ size: 10, color: { argb: MUTED } })
  sheet.mergeCells(1, 12, 3, COLS)
  const stamp = sheet.getCell(1, 12)
  stamp.value = `Gerado em\n${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
  stamp.font = font({ size: 9, color: { argb: MUTED } })
  stamp.alignment = { horizontal: "right", vertical: "middle", wrapText: true }

  sheet.mergeCells(4, 1, 4, COLS)
  const band = sheet.getCell(4, 1)
  const filtros = input.appliedFilters?.length ? `   ·   ${input.appliedFilters.join("   ·   ")}` : ""
  band.value = `Período: ${dateBR(start)} a ${dateBR(end)}   ·   ${dias} ${dias === 1 ? "dia" : "dias"}   ·   ${qtd} abastecimentos${filtros}`
  band.font = font({ size: 10, bold: true, color: { argb: "FFFFFFFF" } })
  band.fill = solid(GREEN)
  band.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(4).height = 22
  sheet.mergeCells(5, 1, 5, COLS)
  sheet.getCell(5, 1).fill = solid(DARK)
  sheet.getRow(5).height = 4

  // Cartões de indicadores.
  const cards: { label: string; value: number; fmt: string; caption: string }[] = [
    { label: "GASTO TOTAL", value: total, fmt: MONEY, caption: `${porCentro.length} centros de custo` },
    { label: "ABASTECIMENTOS", value: qtd, fmt: "#,##0", caption: `em ${diasComAbastecimento} de ${dias} dias` },
    { label: "VALOR MÉDIO", value: qtd ? cents(total / qtd) : 0, fmt: MONEY, caption: "por abastecimento" },
    { label: "MÉDIA POR DIA", value: cents(total / Math.max(dias, 1)), fmt: MONEY, caption: "dias corridos do período" },
    { label: "MOTORISTAS", value: motoristas, fmt: "#,##0", caption: motoristas ? `${brl(cents(total / motoristas))} por motorista` : "abastecendo" },
    { label: "PLACAS", value: placas, fmt: "#,##0", caption: placas ? `${brl(cents(total / placas))} por placa` : "cartões usados" },
  ]
  const top = 7
  cards.forEach((card, i) => {
    const startCol = 2 + i * 2
    const endCol = startCol + 1
    sheet.mergeCells(top, startCol, top, endCol)
    sheet.mergeCells(top + 1, startCol, top + 2, endCol)
    sheet.mergeCells(top + 3, startCol, top + 3, endCol)
    const l = sheet.getCell(top, startCol)
    l.value = card.label
    l.font = font({ size: 8, bold: true, color: { argb: MUTED } })
    l.alignment = { horizontal: "center", vertical: "bottom" }
    const v = sheet.getCell(top + 1, startCol)
    v.value = card.value
    v.numFmt = card.fmt
    v.font = font({ size: 17, bold: true, color: { argb: i === 0 ? GREEN : DARK } })
    v.alignment = { horizontal: "center", vertical: "middle", shrinkToFit: true }
    const c = sheet.getCell(top + 3, startCol)
    c.value = card.caption
    c.font = font({ size: 8, color: { argb: MUTED } })
    c.alignment = { horizontal: "center", vertical: "top", shrinkToFit: true }
    for (let r = top; r <= top + 3; r++) {
      for (let col = startCol; col <= endCol; col++) {
        const cell = sheet.getCell(r, col)
        cell.fill = solid(GREEN_SOFT)
        cell.border = {
          top: r === top ? { style: "medium", color: { argb: GREEN } } : undefined,
          bottom: r === top + 3 ? { style: "thin", color: { argb: BORDER } } : undefined,
          left: col === startCol ? { style: "thin", color: { argb: BORDER } } : undefined,
          right: col === endCol ? { style: "thin", color: { argb: BORDER } } : undefined,
        }
      }
    }
  })

  const note = sheet.getCell(top + 5, 2)
  note.value = "Valores brutos das transações do cartão. A aba Consolidado traz o detalhamento por centro de custo, motorista e placa."
  note.font = font({ size: 9, italic: true, color: { argb: MUTED } })

  const fullW = COL_PX * COLS - 10
  const halfW = COL_PX * 7 - 10
  let row = top + 6

  // Evolução do gasto.
  section(sheet, row, "Evolução do gasto")
  row += 2
  const serie = serieTemporal(records, start, end)
  const maiorDia = serie.values.reduce((best, v, i) => (v > best.v ? { v, i } : best), { v: 0, i: -1 })
  const chartTempo = drawBarChart({
    title: serie.porSemana ? "Gasto por semana" : "Gasto por dia",
    subtitle:
      maiorDia.i >= 0
        ? `${serie.porSemana ? "Semanas de segunda a domingo · maior semana" : "Maior dia"}: ${serie.labels[maiorDia.i]} com ${brl(maiorDia.v)}`
        : undefined,
    categories: serie.labels,
    series: [{ name: "Valor", color: C_GREEN, values: serie.values }],
    width: 1280,
    height: 340,
    formatValue: brlCompact,
    showValues: serie.labels.length <= 16,
  })
  row += addChart(wb, sheet, chartTempo, 0, row - 1, fullW) + 2

  // Centros de custo e tipo de combustível (nova página na impressão).
  sheet.getRow(row - 1).addPageBreak()
  section(sheet, row, "Onde o dinheiro foi gasto")
  row += 2
  const topCentros = porCentro.slice(0, 10)
  const chartCentro = drawBarChart({
    title: "Centros de custo com maior gasto",
    subtitle: `Juntos somam ${brl(cents(topCentros.reduce((a, c) => a + c.valor, 0)))} de ${brl(total)}`,
    categories: topCentros.map((c) => c.name),
    series: [{ name: "Valor", color: C_DARK, values: topCentros.map((c) => c.valor) }],
    horizontal: true,
    height: 340,
    formatValue: brlCompact,
  })
  const porTipo = sumBy(records, (r) => r.tipoCombustivel.trim() || "Não informado").filter((t) => t.valor > 0)
  const tiposVisiveis = porTipo.length > 6 ? [...porTipo.slice(0, 5), { name: "Outros", valor: cents(porTipo.slice(5).reduce((a, t) => a + t.valor, 0)), qtd: 0 }] : porTipo
  const chartTipo = drawDonutChart({
    title: "Gasto por tipo de combustível",
    subtitle: `${porTipo.length} ${porTipo.length === 1 ? "tipo" : "tipos"} no período`,
    centerLabel: "gasto",
    width: 640,
    height: 340,
    slices: tiposVisiveis.map((t, i) => ({ name: t.name, color: FUEL_COLORS[i % FUEL_COLORS.length], value: t.valor })),
    formatValue: brlCompact,
  })
  row += Math.max(addChart(wb, sheet, chartCentro, 0, row - 1, halfW), addChart(wb, sheet, chartTipo, 7, row - 1, halfW)) + 2

  // Quem mais abasteceu.
  section(sheet, row, "Quem mais abasteceu")
  row += 2
  const topMotoristas = sumBy(records, (r) => r.motorista).slice(0, 10)
  const chartMot = drawBarChart({
    title: "Motoristas que mais abasteceram",
    subtitle: "Os 10 maiores valores do período · (Nx) = abastecimentos",
    categories: topMotoristas.map((m) => `${m.name} (${m.qtd}x)`),
    series: [{ name: "Valor", color: C_TEAL, values: topMotoristas.map((m) => m.valor) }],
    horizontal: true,
    height: 340,
    formatValue: brlCompact,
  })
  const topPlacas = sumBy(records, (r) => r.placa).slice(0, 10)
  const chartPlaca = drawBarChart({
    title: "Placas que mais abasteceram",
    subtitle: "Valor no cartão de cada placa · (Nx) = abastecimentos",
    categories: topPlacas.map((p) => `${p.name} (${p.qtd}x)`),
    series: [{ name: "Valor", color: C_ORANGE, values: topPlacas.map((p) => p.valor) }],
    horizontal: true,
    height: 340,
    formatValue: brlCompact,
  })
  row += Math.max(addChart(wb, sheet, chartMot, 0, row - 1, halfW), addChart(wb, sheet, chartPlaca, 7, row - 1, halfW)) + 2

  // Perfil dos abastecimentos e supervisores (nova página na impressão).
  sheet.getRow(row - 1).addPageBreak()
  section(sheet, row, "Perfil dos abastecimentos")
  row += 2
  const faixas = FAIXAS.map(() => 0)
  for (const r of records) faixas[FAIXAS.findIndex((f) => r.valor <= f.max)] += 1
  const acima = faixas[faixas.length - 1]
  const chartFaixa = drawBarChart({
    title: "Abastecimentos por faixa de valor",
    subtitle: acima ? `${acima} ${acima === 1 ? "abastecimento passou" : "abastecimentos passaram"} de R$ 300 no período` : "Nenhum abastecimento acima de R$ 300",
    categories: FAIXAS.map((f) => f.label),
    series: [{ name: "Abastecimentos", color: C_BLUE, values: faixas }],
    height: 340,
    formatValue: (v) => `${Math.round(v)}`,
  })
  const porSupervisor = sumBy(records, (r) => r.supervisor || "Sem supervisor").slice(0, 10)
  const chartSup = drawBarChart({
    title: "Gasto por supervisor",
    subtitle: "Pelo cadastro de centros de custo",
    categories: porSupervisor.map((s) => s.name),
    series: [{ name: "Valor", color: C_GREEN, values: porSupervisor.map((s) => s.valor) }],
    horizontal: true,
    height: 340,
    formatValue: brlCompact,
  })
  row += Math.max(addChart(wb, sheet, chartFaixa, 0, row - 1, halfW), addChart(wb, sheet, chartSup, 7, row - 1, halfW)) + 2

  // Resumo por centro de custo.
  section(sheet, row, `Resumo por centro de custo · ${porCentro.length} ${porCentro.length === 1 ? "centro" : "centros"}`)
  row += 2
  const heads: [string, number, number][] = [
    ["Centro de custo", 1, 6],
    ["Abastec.", 7, 7],
    ["Motoristas", 8, 8],
    ["Placas", 9, 9],
    ["Valor médio", 10, 11],
    ["Valor", 12, 13],
    ["% do total", 14, 14],
  ]
  heads.forEach(([label, a, b]) => {
    if (b > a) sheet.mergeCells(row, a, row, b)
    const cell = sheet.getCell(row, a)
    cell.value = label
    cell.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    cell.alignment = { horizontal: a === 1 ? "left" : "center", vertical: "middle", indent: a === 1 ? 1 : 0 }
    for (let c = a; c <= b; c++) sheet.getCell(row, c).fill = solid(DARK)
  })
  sheet.getRow(row).height = 20

  porCentro.forEach((centro, i) => {
    const r = row + 1 + i
    const doCentro = records.filter((rec) => rec.centroCusto === centro.name)
    const vals: [number, number, unknown, string?][] = [
      [1, 6, centro.name],
      [7, 7, centro.qtd, "#,##0"],
      [8, 8, new Set(doCentro.map((rec) => rec.motorista)).size, "#,##0"],
      [9, 9, new Set(doCentro.map((rec) => rec.placa)).size, "#,##0"],
      [10, 11, centro.qtd ? cents(centro.valor / centro.qtd) : 0, MONEY],
      [12, 13, centro.valor, MONEY],
      [14, 14, total > 0 ? centro.valor / total : 0, PCT],
    ]
    vals.forEach(([a, b, v, fmt]) => {
      if (b > a) sheet.mergeCells(r, a, r, b)
      const cell = sheet.getCell(r, a)
      cell.value = v as never
      if (fmt) cell.numFmt = fmt
      cell.alignment = { horizontal: a === 1 ? "left" : "center", vertical: "middle", indent: a === 1 ? 1 : 0, shrinkToFit: true }
      cell.font = font(a === 12 ? { bold: true } : {})
      for (let c = a; c <= b; c++) {
        const cc = sheet.getCell(r, c)
        cc.fill = solid(i % 2 ? ZEBRA : "FFFFFFFF")
        cc.border = THIN
      }
    })
  })

  const totalRow = row + 1 + porCentro.length
  sheet.mergeCells(totalRow, 1, totalRow, 6)
  const totals: [number, number, unknown, string?][] = [
    [1, 6, "TOTAL GERAL"],
    [7, 7, qtd, "#,##0"],
    [8, 8, motoristas, "#,##0"],
    [9, 9, placas, "#,##0"],
    [10, 11, qtd ? cents(total / qtd) : 0, MONEY],
    [12, 13, total, MONEY],
    [14, 14, total > 0 ? 1 : 0, PCT],
  ]
  totals.forEach(([a, b, v, fmt]) => {
    if (b > a && a !== 1) sheet.mergeCells(totalRow, a, totalRow, b)
    const cell = sheet.getCell(totalRow, a)
    cell.value = v as never
    if (fmt) cell.numFmt = fmt
    cell.font = font({ bold: true, color: { argb: DARK } })
    cell.alignment = { horizontal: a === 1 ? "right" : "center", vertical: "middle", indent: a === 1 ? 1 : 0, shrinkToFit: true }
    for (let c = a; c <= b; c++) {
      const cc = sheet.getCell(totalRow, c)
      cc.fill = solid(GREEN_SOFT)
      cc.border = { top: { style: "medium", color: { argb: GREEN } } }
    }
  })
  sheet.getRow(totalRow).height = 20

}
