import type { Borders, Font, Workbook, Worksheet } from "exceljs"
import { drawBarChart, drawDonutChart, type ChartImage } from "@/lib/multas-report-charts"
import { valorTotalItem, type AlmoxMaterial, type AlmoxMovimento } from "@/lib/almox-shared"

// Relatório de Estoque do Almoxarifado em Excel: aba "Painel" (BI com indicadores e gráficos)
// e abas de dados (Estoque, Entradas, Saídas) prontas para filtrar e imprimir.

type ReportInput = {
  materiais: AlmoxMaterial[]
  entradas: AlmoxMovimento[]
  saidas: AlmoxMovimento[]
  geradoPor?: string | null
}

const DARK = "FF2B2118"
const ORANGE = "FFE0861A"
const ORANGE_SOFT = "FFFFF5E8"
const LIME = "FF7CB342"
const RED = "FFB91C1C"
const AMBER = "FFB45309"
const BORDER = "FFE7DCCD"
const MUTED = "FF6B5B4B"
const ZEBRA = "FFFCF8F3"
const MONEY = '"R$" #,##0.00'
const QTY = "#,##0"
const QTY_DEC = "#,##0.###"
/** Quantidade inteira sem vírgula sobrando; fracionada (ex.: metros de cabo) com até 3 casas. */
const fmtFor = (fmt: string, v: unknown) => (fmt === QTY && typeof v === "number" && !Number.isInteger(v) ? QTY_DEC : fmt)
const C_ENTRADA = "#7CB342"
const C_SAIDA = "#E0861A"
const C_DARK = "#2b2118"

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]

const THIN: Partial<Borders> = {
  top: { style: "thin", color: { argb: BORDER } },
  left: { style: "thin", color: { argb: BORDER } },
  bottom: { style: "thin", color: { argb: BORDER } },
  right: { style: "thin", color: { argb: BORDER } },
}

const font = (o: Partial<Font> = {}): Partial<Font> => ({ name: "Calibri", size: 10, color: { argb: "FF1F2937" }, ...o })
const solid = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } })
const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v)
const brlCompact = (v: number) =>
  Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v)}`
const qtd = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 3 })

function excelDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

type Situacao = "Negativo" | "Sem saldo" | "Abaixo do mínimo" | "OK"

function situacao(m: AlmoxMaterial): Situacao {
  if (m.saldo < 0) return "Negativo"
  if (m.saldo === 0) return "Sem saldo"
  if (m.estoqueMinimo > 0 && m.saldo <= m.estoqueMinimo) return "Abaixo do mínimo"
  return "OK"
}

const SITUACAO_COR: Record<Situacao, { fill: string; text: string; chart: string }> = {
  OK: { fill: "FFEAF5DE", text: "FF3F6B12", chart: "#7CB342" },
  "Abaixo do mínimo": { fill: "FFFFF1D6", text: AMBER, chart: "#F2B233" },
  "Sem saldo": { fill: "FFF1ECE6", text: MUTED, chart: "#9C8B7A" },
  Negativo: { fill: "FFFDE2E2", text: RED, chart: "#D64545" },
}

const valorEstoque = (m: AlmoxMaterial) => Math.max(m.saldo, 0) * (m.valorUnitario ?? 0)
const cents = (n: number) => Math.round(n * 100) / 100
const valorMov = (list: AlmoxMovimento[]) => cents(list.reduce((a, m) => a + m.itens.reduce((b, i) => b + valorTotalItem(i), 0), 0))
const qtdMov = (list: AlmoxMovimento[]) => list.reduce((a, m) => a + m.itens.reduce((b, i) => b + i.quantidade, 0), 0)

/** Reduz o logo para não pesar a planilha. */
async function logoBase64(): Promise<{ base64: string; w: number; h: number } | null> {
  try {
    const img = new Image()
    img.src = "/images/sln-logo.png"
    await img.decode()
    const w = 360
    const h = Math.round((img.naturalHeight / img.naturalWidth) * w)
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    canvas.getContext("2d")!.drawImage(img, 0, 0, w, h)
    return { base64: canvas.toDataURL("image/png"), w, h }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Painel (BI)

const COLS = 14
const COL_W = 11.5
const COL_PX = 86
const ROW_PX = 20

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
  cell.border = { bottom: { style: "medium", color: { argb: ORANGE } } }
  sheet.getRow(row).height = 22
}

/** Últimos 12 meses com movimento (ou até o mês atual). */
function mesesSerie(entradas: AlmoxMovimento[], saidas: AlmoxMovimento[]) {
  const keys = new Set([...entradas, ...saidas].map((m) => m.data.slice(0, 7)))
  const sorted = [...keys].sort().slice(-12)
  const soma = (list: AlmoxMovimento[], key: string, fn: (m: AlmoxMovimento) => number) =>
    list.filter((m) => m.data.startsWith(key)).reduce((a, m) => a + fn(m), 0)
  return {
    labels: sorted.map((k) => `${MESES[Number(k.slice(5, 7)) - 1]}/${k.slice(2, 4)}`),
    entradaValor: sorted.map((k) => soma(entradas, k, (m) => valorMov([m]))),
    saidaValor: sorted.map((k) => soma(saidas, k, (m) => valorMov([m]))),
    entradaQtd: sorted.map((k) => soma(entradas, k, (m) => qtdMov([m]))),
    saidaQtd: sorted.map((k) => soma(saidas, k, (m) => qtdMov([m]))),
  }
}

function buildPainel(wb: Workbook, input: ReportInput, logo: Awaited<ReturnType<typeof logoBase64>>) {
  const { materiais, entradas, saidas } = input
  const sheet = wb.addWorksheet("Painel", {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: ORANGE } },
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true },
    headerFooter: { oddFooter: "&L&8SLN Construções e Engenharia · Almoxarifado && Estoque&R&8Página &P de &N" },
  })
  sheet.columns = Array.from({ length: COLS }, () => ({ width: COL_W }))
  for (let r = 1; r <= 160; r++) sheet.getRow(r).height = 15

  const ativos = materiais.filter((m) => m.ativo)
  const valorTotalEstoque = cents(ativos.reduce((a, m) => a + valorEstoque(m), 0))
  const itensEstoque = ativos.reduce((a, m) => a + Math.max(m.saldo, 0), 0)
  const valorEntradas = valorMov(entradas)
  const valorSaidas = valorMov(saidas)
  const porSituacao = (s: Situacao) => ativos.filter((m) => situacao(m) === s)
  const alertas = ativos.filter((m) => situacao(m) !== "OK")
  const semPreco = ativos.filter((m) => m.valorUnitario == null).length
  const datas = [...entradas, ...saidas].map((m) => m.data).sort()
  const periodo = datas.length ? `${datas[0].split("-").reverse().join("/")} a ${datas[datas.length - 1].split("-").reverse().join("/")}` : "sem movimentações"

  // Cabeçalho: faixa branca com logo + título, faixa laranja com o resumo.
  for (let r = 1; r <= 3; r++) for (let c = 1; c <= COLS; c++) sheet.getCell(r, c).fill = solid("FFFFFFFF")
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
  title.value = "Relatório de Estoque · Almoxarifado"
  title.font = font({ size: 22, bold: true, color: { argb: DARK } })
  title.alignment = { vertical: "middle" }
  sheet.mergeCells(3, 3, 3, 11)
  const sub = sheet.getCell(3, 3)
  sub.value = "SLN Construções e Engenharia · Materiais de rede para as equipes de campo"
  sub.font = font({ size: 10, color: { argb: MUTED } })
  sheet.mergeCells(1, 12, 3, COLS)
  const stamp = sheet.getCell(1, 12)
  stamp.value = `Gerado em\n${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${input.geradoPor ? `\npor ${input.geradoPor}` : ""}`
  stamp.font = font({ size: 9, color: { argb: MUTED } })
  stamp.alignment = { horizontal: "right", vertical: "middle", wrapText: true }

  sheet.mergeCells(4, 1, 4, COLS)
  const band = sheet.getCell(4, 1)
  band.value = `Período das movimentações: ${periodo}   ·   ${ativos.length} materiais ativos   ·   ${entradas.length} entradas   ·   ${saidas.length} saídas`
  band.font = font({ size: 10, bold: true, color: { argb: "FFFFFFFF" } })
  band.fill = solid(ORANGE)
  band.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(4).height = 22
  sheet.mergeCells(5, 1, 5, COLS)
  sheet.getCell(5, 1).fill = solid(DARK)
  sheet.getRow(5).height = 4

  // Cartões de indicadores.
  const cards: { label: string; value: number; fmt?: string; color: string; caption: string }[] = [
    { label: "VALOR EM ESTOQUE", value: valorTotalEstoque, fmt: MONEY, color: DARK, caption: "saldo × valor unitário" },
    { label: "ITENS EM ESTOQUE", value: itensEstoque, fmt: QTY, color: DARK, caption: `${ativos.length} materiais ativos` },
    { label: "RECEBIDO (ENTRADAS)", value: valorEntradas, fmt: MONEY, color: "FF4D7F1F", caption: `${qtd(qtdMov(entradas))} un. em ${entradas.length} notas` },
    { label: "ENTREGUE (SAÍDAS)", value: valorSaidas, fmt: MONEY, color: "FFC46A0B", caption: `${qtd(qtdMov(saidas))} un. em ${saidas.length} saídas` },
    { label: "SEM SALDO", value: porSituacao("Sem saldo").length + porSituacao("Negativo").length, color: RED, caption: `${porSituacao("Negativo").length} com saldo negativo` },
    { label: "ABAIXO DO MÍNIMO", value: porSituacao("Abaixo do mínimo").length, color: AMBER, caption: "precisam de reposição" },
  ]
  const top = 7
  cards.forEach((card, i) => {
    const start = 2 + i * 2
    const end = start + 1
    sheet.mergeCells(top, start, top, end)
    sheet.mergeCells(top + 1, start, top + 2, end)
    sheet.mergeCells(top + 3, start, top + 3, end)
    const l = sheet.getCell(top, start)
    l.value = card.label
    l.font = font({ size: 8, bold: true, color: { argb: MUTED } })
    l.alignment = { horizontal: "center", vertical: "bottom" }
    const v = sheet.getCell(top + 1, start)
    v.value = card.value
    v.numFmt = fmtFor(card.fmt ?? "#,##0", card.value)
    v.font = font({ size: 17, bold: true, color: { argb: card.color } })
    v.alignment = { horizontal: "center", vertical: "middle", shrinkToFit: true }
    const c = sheet.getCell(top + 3, start)
    c.value = card.caption
    c.font = font({ size: 8, color: { argb: MUTED } })
    c.alignment = { horizontal: "center", vertical: "top", shrinkToFit: true }
    for (let r = top; r <= top + 3; r++) {
      for (let col = start; col <= end; col++) {
        const cell = sheet.getCell(r, col)
        cell.fill = solid(ORANGE_SOFT)
        cell.border = {
          top: r === top ? { style: "medium", color: { argb: ORANGE } } : undefined,
          bottom: r === top + 3 ? { style: "thin", color: { argb: BORDER } } : undefined,
          left: col === start ? { style: "thin", color: { argb: BORDER } } : undefined,
          right: col === end ? { style: "thin", color: { argb: BORDER } } : undefined,
        }
      }
    }
  })

  const chartW = COL_PX * 7 - 10
  let row = top + 6

  // Movimentação mensal.
  section(sheet, row, "Movimentação mensal · Entradas x Saídas")
  row += 2
  const meses = mesesSerie(entradas, saidas)
  const chartValor = drawBarChart({
    title: "Valor movimentado por mês",
    subtitle: "Entradas (recebido) e saídas (entregue às equipes)",
    categories: meses.labels,
    series: [
      { name: "Entradas", color: C_ENTRADA, values: meses.entradaValor },
      { name: "Saídas", color: C_SAIDA, values: meses.saidaValor },
    ],
    formatValue: brlCompact,
  })
  const chartQtd = drawBarChart({
    title: "Quantidade movimentada por mês",
    subtitle: "Unidades de material",
    categories: meses.labels,
    series: [
      { name: "Entradas", color: C_ENTRADA, values: meses.entradaQtd },
      { name: "Saídas", color: C_SAIDA, values: meses.saidaQtd },
    ],
    formatValue: (v) => qtd(Math.round(v)),
  })
  const h1 = Math.max(addChart(wb, sheet, chartValor, 0, row - 1, chartW), addChart(wb, sheet, chartQtd, 7, row - 1, chartW))
  row += h1 + 2

  // Estoque (nova página na impressão).
  sheet.getRow(row - 1).addPageBreak()
  section(sheet, row, "Estoque atual")
  row += 2
  const topValor = [...ativos].filter((m) => valorEstoque(m) > 0).sort((a, b) => valorEstoque(b) - valorEstoque(a)).slice(0, 10)
  const chartTop = drawBarChart({
    title: "Top 10 materiais por valor em estoque",
    subtitle: `Juntos somam ${brl(topValor.reduce((a, m) => a + valorEstoque(m), 0))} de ${brl(valorTotalEstoque)}`,
    categories: topValor.map((m) => m.descricao),
    series: [{ name: "Valor em estoque", color: C_DARK, values: topValor.map(valorEstoque) }],
    horizontal: true,
    height: 330,
    formatValue: brlCompact,
  })
  const situacoes: Situacao[] = ["OK", "Abaixo do mínimo", "Sem saldo", "Negativo"]
  const chartSit = drawDonutChart({
    title: "Situação dos materiais",
    subtitle: "Materiais ativos",
    centerLabel: "materiais",
    width: 640,
    height: 330,
    slices: situacoes.map((s) => ({ name: s, color: SITUACAO_COR[s].chart, value: porSituacao(s).length })),
  })
  const h2 = Math.max(addChart(wb, sheet, chartTop, 0, row - 1, chartW), addChart(wb, sheet, chartSit, 7, row - 1, chartW))
  row += h2 + 2

  // Saídas: destinos e materiais mais retirados.
  section(sheet, row, "Saídas para as equipes")
  row += 2
  const porDestino = new Map<string, number>()
  for (const s of saidas) porDestino.set(s.destino || "Não informado", (porDestino.get(s.destino || "Não informado") ?? 0) + valorMov([s]))
  const destinos = [...porDestino].sort((a, b) => b[1] - a[1]).slice(0, 10)
  const chartDest = drawBarChart({
    title: "Valor entregue por destino",
    subtitle: "Bases e motivos de saída",
    categories: destinos.map(([d]) => d),
    series: [{ name: "Valor entregue", color: C_SAIDA, values: destinos.map(([, v]) => v) }],
    horizontal: true,
    height: 330,
    formatValue: brlCompact,
  })
  const porMaterial = new Map<string, number>()
  for (const s of saidas) for (const i of s.itens) porMaterial.set(i.descricao, (porMaterial.get(i.descricao) ?? 0) + i.quantidade)
  const maisRetirados = [...porMaterial].sort((a, b) => b[1] - a[1]).slice(0, 10)
  const chartRet = drawBarChart({
    title: "Top 10 materiais mais retirados",
    subtitle: "Quantidade entregue às equipes",
    categories: maisRetirados.map(([d]) => d),
    series: [{ name: "Quantidade", color: C_ENTRADA, values: maisRetirados.map(([, v]) => v) }],
    horizontal: true,
    height: 330,
    formatValue: (v) => qtd(Math.round(v)),
  })
  const h3 = Math.max(addChart(wb, sheet, chartDest, 0, row - 1, chartW), addChart(wb, sheet, chartRet, 7, row - 1, chartW))
  row += h3 + 2

  // Alertas de reposição (nova página na impressão).
  sheet.getRow(row - 1).addPageBreak()
  section(sheet, row, `Alertas de reposição · ${alertas.length} ${alertas.length === 1 ? "material" : "materiais"}`)
  row += 2
  const heads: [string, number, number][] = [
    ["Código", 1, 2],
    ["Descrição do material", 3, 8],
    ["Saldo", 9, 9],
    ["Mínimo", 10, 10],
    ["Valor unit.", 11, 12],
    ["Situação", 13, 14],
  ]
  heads.forEach(([label, a, b]) => {
    if (b > a) sheet.mergeCells(row, a, row, b)
    const cell = sheet.getCell(row, a)
    cell.value = label
    cell.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    cell.alignment = { horizontal: a === 3 ? "left" : "center", vertical: "middle", indent: a === 3 ? 1 : 0 }
    for (let c = a; c <= b; c++) sheet.getCell(row, c).fill = solid(DARK)
  })
  sheet.getRow(row).height = 20
  const ordem: Record<Situacao, number> = { Negativo: 0, "Sem saldo": 1, "Abaixo do mínimo": 2, OK: 3 }
  const lista = [...alertas].sort((a, b) => ordem[situacao(a)] - ordem[situacao(b)] || a.descricao.localeCompare(b.descricao))
  if (lista.length === 0) {
    row++
    sheet.mergeCells(row, 1, row, COLS)
    const cell = sheet.getCell(row, 1)
    cell.value = "Nenhum material sem saldo ou abaixo do mínimo. Estoque em dia."
    cell.font = font({ italic: true, color: { argb: "FF3F6B12" } })
    cell.alignment = { horizontal: "center" }
  }
  lista.forEach((m, i) => {
    const r = row + 1 + i
    const s = situacao(m)
    const vals: [number, number, unknown, string?][] = [
      [1, 2, m.codigo],
      [3, 8, m.descricao],
      [9, 9, m.saldo, QTY],
      [10, 10, m.estoqueMinimo || null, QTY],
      [11, 12, m.valorUnitario, MONEY],
      [13, 14, s],
    ]
    vals.forEach(([a, b, v, fmt]) => {
      if (b > a) sheet.mergeCells(r, a, r, b)
      const cell = sheet.getCell(r, a)
      cell.value = v as never
      if (fmt) cell.numFmt = fmtFor(fmt, v)
      cell.alignment = { horizontal: a === 3 ? "left" : "center", vertical: "middle", indent: a === 3 ? 1 : 0, shrinkToFit: true }
      cell.font = font(a === 13 || a === 9 ? { bold: true, color: { argb: SITUACAO_COR[s].text } } : {})
      for (let c = a; c <= b; c++) {
        const cc = sheet.getCell(r, c)
        cc.fill = solid(a === 13 ? SITUACAO_COR[s].fill : i % 2 ? ZEBRA : "FFFFFFFF")
        cc.border = { bottom: { style: "hair", color: { argb: BORDER } } }
      }
    })
  })
  row += Math.max(lista.length, 1) + 3

  if (semPreco > 0) {
    sheet.mergeCells(row, 1, row, COLS)
    const note = sheet.getCell(row, 1)
    note.value = `Observação: ${semPreco} ${semPreco === 1 ? "material está" : "materiais estão"} sem valor unitário no cadastro e não entram nos valores deste relatório.`
    note.font = font({ size: 9, italic: true, color: { argb: MUTED } })
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Abas de dados

type Col<T> = { header: string; width: number; value: (r: T) => unknown; fmt?: string; align?: "left" | "center" | "right"; total?: "sum" }

function buildTabela<T>(
  wb: Workbook,
  name: string,
  titulo: string,
  resumo: string,
  tab: string,
  cols: Col<T>[],
  rows: T[],
  style?: (r: T, colIndex: number) => { fill?: string; color?: string; bold?: boolean } | null,
) {
  const headerRow = 4
  const sheet = wb.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: headerRow, showGridLines: false }],
    properties: { tabColor: { argb: tab } },
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${headerRow}:${headerRow}` },
    headerFooter: { oddFooter: `&L&8SLN · Almoxarifado && Estoque · ${name}&R&8Página &P de &N` },
  })
  sheet.columns = cols.map((c) => ({ width: c.width }))
  const last = cols.length

  sheet.mergeCells(1, 1, 1, last)
  const t = sheet.getCell(1, 1)
  t.value = titulo
  t.font = font({ size: 15, bold: true, color: { argb: "FFFFFFFF" } })
  t.fill = solid(DARK)
  t.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(1).height = 28
  sheet.mergeCells(2, 1, 2, last)
  const s = sheet.getCell(2, 1)
  s.value = resumo
  s.font = font({ size: 10, bold: true, color: { argb: "FFFFFFFF" } })
  s.fill = solid(tab)
  s.alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(2).height = 20

  const header = sheet.getRow(headerRow)
  cols.forEach((c, i) => {
    const cell = header.getCell(i + 1)
    cell.value = c.header
    cell.font = font({ bold: true, color: { argb: "FFFFFFFF" } })
    cell.fill = solid(DARK)
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true }
    cell.border = THIN
  })
  header.height = 28

  rows.forEach((r, ri) => {
    const row = sheet.getRow(headerRow + 1 + ri)
    cols.forEach((c, ci) => {
      const cell = row.getCell(ci + 1)
      const v = c.value(r)
      cell.value = v as never
      if (c.fmt) cell.numFmt = fmtFor(c.fmt, v)
      const st = style?.(r, ci)
      cell.font = font({ bold: st?.bold, color: st?.color ? { argb: st.color } : undefined })
      cell.fill = solid(st?.fill ?? (ri % 2 ? ZEBRA : "FFFFFFFF"))
      cell.alignment = { vertical: "middle", horizontal: c.align ?? (c.fmt ? "right" : "left"), wrapText: c.width >= 30 }
      cell.border = { bottom: { style: "hair", color: { argb: BORDER } }, left: { style: "hair", color: { argb: BORDER } }, right: { style: "hair", color: { argb: BORDER } } }
    })
  })

  // Linha de totais com fórmulas (continuam certas se alguém filtrar ou editar a planilha).
  if (rows.length && cols.some((c) => c.total)) {
    const r = headerRow + rows.length + 1
    const row = sheet.getRow(r)
    cols.forEach((c, ci) => {
      const cell = row.getCell(ci + 1)
      const letter = sheet.getColumn(ci + 1).letter
      if (ci === 0) cell.value = "TOTAL"
      if (c.total) cell.value = { formula: `SUBTOTAL(9,${letter}${headerRow + 1}:${letter}${r - 1})` }
      if (c.fmt) cell.numFmt = c.fmt === QTY && rows.some((x) => !Number.isInteger(Number(c.value(x) ?? 0))) ? QTY_DEC : c.fmt
      cell.font = font({ bold: true, color: { argb: DARK } })
      cell.fill = solid("FFFBE3C2")
      cell.alignment = { vertical: "middle", horizontal: c.fmt ? "right" : "left" }
      cell.border = { top: { style: "medium", color: { argb: ORANGE } } }
    })
    row.height = 20
  }

  sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow, column: last } }
  return sheet
}

type Linha = { mov: AlmoxMovimento; item: AlmoxMovimento["itens"][number] }

const linhas = (list: AlmoxMovimento[]): Linha[] =>
  [...list].sort((a, b) => b.data.localeCompare(a.data)).flatMap((mov) => mov.itens.map((item) => ({ mov, item })))

/** Monta o relatório completo e baixa o arquivo .xlsx. */
export async function downloadAlmoxReport(input: ReportInput) {
  const mod = await import("exceljs")
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod
  const wb = new ExcelJS.Workbook()
  wb.creator = "SLN · Almoxarifado & Estoque"
  wb.created = new Date()

  buildPainel(wb, input, await logoBase64())

  const ativos = [...input.materiais].sort((a, b) => a.descricao.localeCompare(b.descricao, "pt-BR"))
  const valorTotal = ativos.filter((m) => m.ativo).reduce((a, m) => a + valorEstoque(m), 0)
  const sitIdx = 10
  buildTabela<AlmoxMaterial>(
    wb,
    "Estoque",
    "Posição de Estoque",
    `${ativos.filter((m) => m.ativo).length} materiais ativos   ·   Valor em estoque ${brl(valorTotal)}`,
    LIME,
    [
      { header: "Código", width: 14, value: (m) => m.codigo, align: "center" },
      { header: "Descrição do material", width: 46, value: (m) => m.descricao },
      { header: "Un", width: 6, value: (m) => m.unidade, align: "center" },
      { header: "Categoria", width: 14, value: (m) => m.categoria ?? "" },
      { header: "Valor unit.", width: 13, value: (m) => m.valorUnitario, fmt: MONEY },
      { header: "Entradas", width: 11, value: (m) => m.totalEntradas, fmt: QTY, total: "sum" },
      { header: "Saídas", width: 11, value: (m) => m.totalSaidas, fmt: QTY, total: "sum" },
      { header: "Saldo", width: 11, value: (m) => m.saldo, fmt: QTY, total: "sum" },
      { header: "Valor em estoque", width: 15, value: (m) => valorEstoque(m), fmt: MONEY, total: "sum" },
      { header: "Mínimo", width: 9, value: (m) => m.estoqueMinimo || null, fmt: QTY },
      { header: "Situação", width: 16, value: (m) => (m.ativo ? situacao(m) : "Inativo"), align: "center" },
    ],
    ativos,
    (m, ci) => {
      if (!m.ativo) return { color: MUTED }
      const s = situacao(m)
      if (ci === sitIdx || ci === 7) return { fill: ci === sitIdx ? SITUACAO_COR[s].fill : undefined, color: SITUACAO_COR[s].text, bold: true }
      return null
    },
  )

  const ent = linhas(input.entradas)
  buildTabela<Linha>(
    wb,
    "Entradas",
    "Entradas de Material",
    `${input.entradas.length} lançamentos   ·   ${qtd(qtdMov(input.entradas))} unidades   ·   ${brl(valorMov(input.entradas))}`,
    LIME,
    [
      { header: "Data", width: 11, value: (l) => excelDate(l.mov.data), fmt: "dd/mm/yyyy", align: "center" },
      { header: "Nota fiscal", width: 14, value: (l) => l.mov.nfNumero ?? "", align: "center" },
      { header: "Código", width: 14, value: (l) => l.item.codigo, align: "center" },
      { header: "Descrição do material", width: 46, value: (l) => l.item.descricao },
      { header: "Qtd", width: 10, value: (l) => l.item.quantidade, fmt: QTY, total: "sum" },
      { header: "Un", width: 6, value: (l) => l.item.unidade, align: "center" },
      { header: "Valor unit.", width: 13, value: (l) => l.item.valorUnitario, fmt: MONEY },
      { header: "Valor total", width: 14, value: (l) => valorTotalItem(l.item), fmt: MONEY, total: "sum" },
      { header: "Observação", width: 30, value: (l) => l.mov.observacao ?? "" },
    ],
    ent,
  )

  const sai = linhas(input.saidas)
  buildTabela<Linha>(
    wb,
    "Saídas",
    "Saídas de Material",
    `${input.saidas.length} saídas   ·   ${qtd(qtdMov(input.saidas))} unidades   ·   ${brl(valorMov(input.saidas))} entregues às equipes`,
    ORANGE,
    [
      { header: "Data", width: 11, value: (l) => excelDate(l.mov.data), fmt: "dd/mm/yyyy", align: "center" },
      { header: "Destino", width: 18, value: (l) => l.mov.destino ?? "" },
      { header: "Retirado por", width: 24, value: (l) => l.mov.colaboradorNome ?? l.mov.responsavel ?? "" },
      { header: "Código", width: 14, value: (l) => l.item.codigo, align: "center" },
      { header: "Descrição do material", width: 44, value: (l) => l.item.descricao },
      { header: "Qtd", width: 10, value: (l) => l.item.quantidade, fmt: QTY, total: "sum" },
      { header: "Un", width: 6, value: (l) => l.item.unidade, align: "center" },
      { header: "Valor unit.", width: 13, value: (l) => l.item.valorUnitario, fmt: MONEY },
      { header: "Valor total", width: 14, value: (l) => valorTotalItem(l.item), fmt: MONEY, total: "sum" },
      { header: "Observação", width: 30, value: (l) => l.mov.observacao ?? "" },
    ],
    sai,
  )

  const buffer = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `relatorio-estoque-almoxarifado-${new Date().toISOString().slice(0, 10)}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
