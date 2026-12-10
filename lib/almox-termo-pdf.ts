import { readFile } from "node:fs/promises"
import path from "node:path"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { drawCentered, drawRichParagraph, makeSafe } from "@/lib/multa-termo-pdf"
import { formatCpf, formatDataBR, type AlmoxMovimento } from "@/lib/almox-shared"

// Termo de Responsabilidade de material, no mesmo texto e formato da aba "EMITIR TERMO" da planilha.

const LOGO_PATH = path.join(process.cwd(), "termo", "logo-sln.jpeg")
const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN_X = 48
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2
const TOP = PAGE_HEIGHT - 44
const BOTTOM = 44
const ROW_H = 14
const DESC_LINE = 9
const HEAD_H = 20
const ORANGE = rgb(0.878, 0.525, 0.102)
const DARK = rgb(0.17, 0.13, 0.09)
const GRAY = rgb(0.45, 0.45, 0.45)
const LINE = rgb(0.75, 0.75, 0.75)
const ZEBRA = rgb(0.985, 0.955, 0.915)

export type TermoMaterialDados = {
  movimento: AlmoxMovimento
  colaboradorNome: string | null
  colaboradorCpf: string | null
  colaboradorFuncao: string | null
  entreguePor: string | null
}

const moeda = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v).replace(/ /g, " ")
const qtd = (v: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(v)

type Fonts = { regular: PDFFont; bold: PDFFont }

// Colunas da tabela (largura total = CONTENT_WIDTH).
const COLS = [
  { key: "item", label: "ITEM", width: 32, align: "center" },
  { key: "codigo", label: "CÓDIGO", width: 66, align: "left" },
  { key: "descricao", label: "DESCRIÇÃO DO MATERIAL", width: 0, align: "left" },
  { key: "qtd", label: "QTDE", width: 48, align: "right" },
  { key: "un", label: "UN", width: 30, align: "center" },
  { key: "unit", label: "VL. UNIT.", width: 62, align: "right" },
  { key: "total", label: "VL. TOTAL", width: 70, align: "right" },
] as const
const FIXED = COLS.reduce((a, c) => a + c.width, 0)
const widths = COLS.map((c) => (c.width === 0 ? CONTENT_WIDTH - FIXED : c.width))

function fitText(font: PDFFont, text: string, size: number, max: number) {
  const safe = makeSafe(font)(text)
  if (font.widthOfTextAtSize(safe, size) <= max) return safe
  let t = safe
  while (t.length > 1 && font.widthOfTextAtSize(`${t}…`, size) > max) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

/** Quebra a descrição em até 2 linhas que caibam na coluna. */
function wrapText(font: PDFFont, text: string, size: number, max: number, maxLines = 2): string[] {
  const words = makeSafe(font)(text).split(" ").filter(Boolean)
  const lines: string[] = []
  let cur = ""
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (font.widthOfTextAtSize(next, size) <= max || !cur) cur = next
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  kept[maxLines - 1] = fitText(font, lines.slice(maxLines - 1).join(" "), size, max)
  return kept
}

function drawCells(page: PDFPage, y: number, values: string[], font: PDFFont, size: number, color = rgb(0, 0, 0)) {
  let x = MARGIN_X
  COLS.forEach((col, i) => {
    const w = widths[i]
    const text = fitText(font, values[i] ?? "", size, w - 8)
    const tw = font.widthOfTextAtSize(text, size)
    const tx = col.align === "right" ? x + w - 4 - tw : col.align === "center" ? x + (w - tw) / 2 : x + 4
    page.drawText(text, { x: tx, y, size, font, color })
    x += w
  })
}

function drawHeader(page: PDFPage, fonts: Fonts, logo: Awaited<ReturnType<PDFDocument["embedJpg"]>> | null, dataSaida: string) {
  page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 6, width: PAGE_WIDTH, height: 6, color: ORANGE })
  if (logo) {
    const w = 58
    const h = (logo.height / logo.width) * w
    page.drawImage(logo, { x: MARGIN_X, y: TOP - h + 8, width: w, height: h })
  }
  drawCentered(page, "TERMO DE RESPONSABILIDADE", fonts.bold, TOP - 14, PAGE_WIDTH / 2, 15)
  drawCentered(page, "Entrega de material — Almoxarifado & Estoque", fonts.regular, TOP - 30, PAGE_WIDTH / 2, 9)
  const data = makeSafe(fonts.bold)(dataSaida)
  page.drawText(data, { x: PAGE_WIDTH - MARGIN_X - fonts.bold.widthOfTextAtSize(data, 11), y: TOP - 14, size: 11, font: fonts.bold })
}

function drawTableHead(page: PDFPage, fonts: Fonts, y: number) {
  page.drawRectangle({ x: MARGIN_X, y: y - HEAD_H + 5, width: CONTENT_WIDTH, height: HEAD_H, color: DARK })
  drawCells(
    page,
    y - 9,
    COLS.map((c) => c.label),
    fonts.bold,
    8,
    rgb(1, 1, 1),
  )
  return y - HEAD_H
}

/** Gera o PDF do termo para o colaborador assinar ao retirar o material. */
export async function gerarTermoMaterialPdf(dados: TermoMaterialDados): Promise<Uint8Array> {
  const { movimento } = dados
  const pdf = await PDFDocument.create()
  const nome = (dados.colaboradorNome || movimento.colaboradorNome || movimento.responsavel || "").trim().toUpperCase()
  pdf.setTitle(`Termo de responsabilidade - ${nome || "material"} - ${formatDataBR(movimento.data)}`)
  pdf.setAuthor("SLN Construções e Engenharia")

  const fonts: Fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  }
  let logo: Awaited<ReturnType<PDFDocument["embedJpg"]>> | null = null
  try {
    logo = await pdf.embedJpg(await readFile(LOGO_PATH))
  } catch {
    // Sem logo o termo continua válido.
  }

  const dataSaida = formatDataBR(movimento.data)
  const pages: PDFPage[] = []
  const novaPagina = () => {
    const p = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    drawHeader(p, fonts, logo, dataSaida)
    pages.push(p)
    return p
  }

  let page = novaPagina()
  let y = TOP - 56

  // Identificação da retirada.
  const cpf = dados.colaboradorCpf ? formatCpf(dados.colaboradorCpf) : null
  const info: [string, string][] = [
    ["Colaborador", nome || "______________________________"],
    ["CPF", cpf || "____________________"],
    ["Função", dados.colaboradorFuncao || "—"],
    ["Destino / base", movimento.destino || "—"],
  ]
  page.drawRectangle({ x: MARGIN_X, y: y - 34, width: CONTENT_WIDTH, height: 42, color: rgb(0.99, 0.97, 0.94), borderColor: rgb(0.96, 0.84, 0.66), borderWidth: 0.8 })
  info.forEach(([label, valor], i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    const x = MARGIN_X + 10 + col * (CONTENT_WIDTH / 2)
    const yy = y - 8 - row * 17
    page.drawText(makeSafe(fonts.regular)(`${label}:`), { x, y: yy, size: 8.5, font: fonts.regular, color: GRAY })
    page.drawText(fitText(fonts.bold, valor, 9.5, CONTENT_WIDTH / 2 - 90), { x: x + 72, y: yy, size: 9.5, font: fonts.bold })
  })
  y -= 54

  // Texto do termo (igual à planilha).
  y = drawRichParagraph(
    page,
    [
      { text: "Eu, " },
      // Sem colaborador informado, o termo sai em nome do destino da saída (ex.: base Vinhedo).
      { text: nome || (movimento.destino ?? "").trim().toUpperCase() || "________________________________________", bold: true },
      {
        text: ", declaro para os devidos fins que recebi da empresa SLN Telecom, em perfeitas condições de uso, os materiais relacionados neste documento, identificados com os respectivos códigos e descrições.",
      },
    ],
    fonts,
    { x: MARGIN_X, y, width: CONTENT_WIDTH, justify: true, size: 9, lineHeight: 12 },
  )
  y -= 4
  y = drawRichParagraph(
    page,
    [
      {
        text: "Declaro que me comprometo a zelar pelos materiais relacionados neste documento e que estão sob minha responsabilidade e que irei utilizá-los de forma adequada, devolvendo-os ao estoque da SLN Engenharia e Construção sempre que solicitado, nas mesmas condições em que os recebi, ou seja, em perfeito estado de funcionamento e conservação.",
      },
    ],
    fonts,
    { x: MARGIN_X, y, width: CONTENT_WIDTH, justify: true, size: 9, lineHeight: 12 },
  )
  y -= 4
  page.drawText("Fico ciente de que:", { x: MARGIN_X, y, size: 9, font: fonts.bold })
  y -= 12
  y = drawRichParagraph(
    page,
    [
      {
        text: "Caso ocorra extravio, perda, dano, quebra, inutilização ou qualquer outro tipo de avaria que impeça o uso normal do material, eu autorizo o desconto do valor correspondente em meu holerite (contracheque) e/ou abatimento nos valores a serem pagos mediante medição de serviços prestados através de emissão de NFS-e. Enquanto os materiais estiverem sob minha posse, os equipamentos poderão ser inspecionados a qualquer momento, sem aviso prévio, por responsáveis da SLN Telecom. Declaro que revisei e conferi todos os equipamentos recebidos e seus respectivos números de série, constantes neste documento, assumindo total responsabilidade por sua guarda e conservação a partir desta data.",
      },
    ],
    fonts,
    { x: MARGIN_X, y, width: CONTENT_WIDTH, justify: true, size: 9, lineHeight: 12 },
  )
  y -= 12

  // Tabela de materiais, quebrando página quando precisar.
  y = drawTableHead(page, fonts, y)
  let total = 0
  const descIdx = COLS.findIndex((c) => c.key === "descricao")
  movimento.itens.forEach((item, index) => {
    const descLines = wrapText(fonts.regular, item.descricao, 8.5, widths[descIdx] - 8)
    const rowH = ROW_H + (descLines.length - 1) * DESC_LINE
    if (y - rowH < BOTTOM + 20) {
      page = novaPagina()
      y = drawTableHead(page, fonts, TOP - 56)
    }
    const valorTotal = item.valorUnitario == null ? null : item.quantidade * item.valorUnitario
    total += valorTotal ?? 0
    if (index % 2 === 1) page.drawRectangle({ x: MARGIN_X, y: y - rowH + 4, width: CONTENT_WIDTH, height: rowH, color: ZEBRA })
    drawCells(
      page,
      y - 7,
      [
        String(index + 1),
        item.codigo,
        "",
        qtd(item.quantidade),
        item.unidade,
        item.valorUnitario == null ? "—" : moeda(item.valorUnitario),
        valorTotal == null ? "—" : moeda(valorTotal),
      ],
      fonts.regular,
      8.5,
    )
    const descX = MARGIN_X + widths.slice(0, descIdx).reduce((acc, w) => acc + w, 0) + 4
    descLines.forEach((line, i) => page.drawText(line, { x: descX, y: y - 7 - i * DESC_LINE, size: 8.5, font: fonts.regular }))
    page.drawLine({ start: { x: MARGIN_X, y: y - rowH + 4 }, end: { x: MARGIN_X + CONTENT_WIDTH, y: y - rowH + 4 }, thickness: 0.4, color: LINE })
    y -= rowH
  })

  // Total.
  const totalW = widths[5] + widths[6]
  page.drawRectangle({ x: MARGIN_X + CONTENT_WIDTH - totalW, y: y - ROW_H + 3, width: totalW, height: ROW_H + 2, color: rgb(0.99, 0.93, 0.84) })
  const totalLabel = "TOTAL"
  page.drawText(totalLabel, { x: MARGIN_X + CONTENT_WIDTH - totalW + 4, y: y - 9, size: 9, font: fonts.bold })
  const totalTxt = makeSafe(fonts.bold)(moeda(total))
  page.drawText(totalTxt, { x: MARGIN_X + CONTENT_WIDTH - 4 - fonts.bold.widthOfTextAtSize(totalTxt, 9.5), y: y - 9, size: 9.5, font: fonts.bold })
  y -= ROW_H + 6

  if (movimento.observacao) {
    y = drawRichParagraph(page, [{ text: "Observação: ", bold: true }, { text: movimento.observacao }], fonts, { x: MARGIN_X, y, width: CONTENT_WIDTH, size: 9, lineHeight: 12 })
  }

  // Bloco de assinatura (vai para outra página se não couber): nome e CPF numa linha,
  // depois assinatura do colaborador, data de recebimento e quem entregou.
  const ASSINATURA_H = 92
  if (y - ASSINATURA_H < BOTTOM) {
    page = novaPagina()
    y = TOP - 70
  }
  y -= 16
  const campo = (label: string, valor: string | null, x: number, yy: number, w: number) => {
    const l = makeSafe(fonts.bold)(label)
    page.drawText(l, { x, y: yy, size: 9.5, font: fonts.bold })
    const lx = x + fonts.bold.widthOfTextAtSize(l, 9.5) + 6
    page.drawLine({ start: { x: lx, y: yy - 2 }, end: { x: x + w, y: yy - 2 }, thickness: 0.6 })
    if (valor) page.drawText(fitText(fonts.regular, valor, 9.5, x + w - lx - 4), { x: lx + 3, y: yy + 1, size: 9.5, font: fonts.regular })
  }
  const nomeW = CONTENT_WIDTH * 0.62
  campo("Nome completo:", nome || null, MARGIN_X, y, nomeW - 10)
  campo("CPF:", cpf, MARGIN_X + nomeW + 6, y, CONTENT_WIDTH - nomeW - 6)
  y -= 44

  const gap = 18
  const sigW = (CONTENT_WIDTH - gap * 2) / 3
  const cols = [MARGIN_X, MARGIN_X + sigW + gap, MARGIN_X + (sigW + gap) * 2]
  cols.forEach((x) => page.drawLine({ start: { x, y }, end: { x: x + sigW, y }, thickness: 0.8 }))
  // Data de recebimento é preenchida à mão no ato da entrega.
  const dataX = cols[1] + sigW / 2
  page.drawText("/", { x: dataX - 14, y: y + 3, size: 11, font: fonts.regular, color: GRAY })
  page.drawText("/", { x: dataX + 12, y: y + 3, size: 11, font: fonts.regular, color: GRAY })
  drawCentered(page, "Assinatura do colaborador", fonts.bold, y - 12, cols[0] + sigW / 2, 8.5)
  drawCentered(page, "Data de recebimento", fonts.bold, y - 12, dataX, 8.5)
  drawCentered(page, "Entregue por (almoxarifado)", fonts.bold, y - 12, cols[2] + sigW / 2, 8.5)
  if (dados.entreguePor) drawCentered(page, dados.entreguePor, fonts.regular, y - 23, cols[2] + sigW / 2, 8)

  // Rodapé com página e referência do lançamento.
  pages.forEach((p, i) => {
    const ref = makeSafe(fonts.regular)(`Saída de ${dataSaida} · ref. ${movimento.id.slice(0, 8).toUpperCase()} · página ${i + 1} de ${pages.length}`)
    p.drawText(ref, { x: PAGE_WIDTH - MARGIN_X - fonts.regular.widthOfTextAtSize(ref, 7.5), y: 28, size: 7.5, font: fonts.regular, color: GRAY })
    p.drawText("SLN Construções e Engenharia", { x: MARGIN_X, y: 28, size: 7.5, font: fonts.regular, color: GRAY })
  })

  return pdf.save()
}
