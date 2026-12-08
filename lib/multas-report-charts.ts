// Gráficos do relatório de multas desenhados em <canvas> (navegador) e exportados como PNG para o Excel.
// O ExcelJS não cria gráficos nativos; a imagem em alta resolução fica nítida na planilha e na impressão.

export type ChartSeries = { name: string; color: string; values: number[] }

type BarChartOptions = {
  title: string
  subtitle?: string
  categories: string[]
  series: ChartSeries[]
  stacked?: boolean
  horizontal?: boolean
  width?: number
  height?: number
  formatValue?: (value: number) => string
  /** Mostra o valor em cima/ao lado de cada barra. */
  showValues?: boolean
}

export type ChartImage = { base64: string; width: number; height: number }

const SCALE = 2
const FONT = "'Segoe UI', Calibri, Arial, sans-serif"
const TEXT = "#1f2937"
const MUTED = "#64748b"
const GRID = "#e5e7eb"

/** Escala com passos redondos (1, 2 ou 5 × 10^n): devolve o máximo do eixo e o número de divisões. */
function niceScale(value: number): { max: number; steps: number } {
  if (value <= 0) return { max: 4, steps: 4 }
  const raw = value / 5
  const exponent = Math.pow(10, Math.floor(Math.log10(raw)))
  const fraction = raw / exponent
  const step = Math.max(1, (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * exponent)
  const steps = Math.max(1, Math.ceil(value / step))
  return { max: step * steps, steps }
}

/** Quebra o texto em até `maxLines` linhas que caibam na largura. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ""
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate
    } else {
      lines.push(current)
      current = word
      if (lines.length === maxLines - 1) break
    }
  }
  const consumed = lines.join(" ").split(/\s+/).filter(Boolean).length
  const rest = words.slice(consumed).join(" ")
  if (rest) lines.push(truncate(ctx, rest, maxWidth))
  return lines.slice(0, maxLines)
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let result = text
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) result = result.slice(0, -1)
  return `${result}…`
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
  ctx.fill()
}

function setupCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas")
  canvas.width = width * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Canvas indisponível neste navegador.")
  ctx.scale(SCALE, SCALE)
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = "#e2e8f0"
  ctx.lineWidth = 1
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1)
  return { canvas, ctx }
}

function drawHeader(ctx: CanvasRenderingContext2D, title: string, subtitle: string | undefined, series: ChartSeries[], width: number) {
  ctx.fillStyle = TEXT
  ctx.font = `600 15px ${FONT}`
  ctx.textBaseline = "alphabetic"
  ctx.fillText(title, 16, 26)
  if (subtitle) {
    ctx.fillStyle = MUTED
    ctx.font = `12px ${FONT}`
    ctx.fillText(subtitle, 16, 43)
  }

  // Legenda à direita do título
  if (series.length > 1) {
    ctx.font = `12px ${FONT}`
    let x = width - 16
    for (const item of [...series].reverse()) {
      const textWidth = ctx.measureText(item.name).width
      x -= textWidth
      ctx.fillStyle = TEXT
      ctx.fillText(item.name, x, 26)
      x -= 16
      ctx.fillStyle = item.color
      roundRect(ctx, x, 16, 11, 11, 2)
      x -= 14
    }
  }
}

function finish(canvas: HTMLCanvasElement, width: number, height: number): ChartImage {
  return { base64: canvas.toDataURL("image/png"), width, height }
}

export function drawBarChart(options: BarChartOptions): ChartImage {
  const {
    title,
    subtitle,
    categories,
    series,
    stacked = false,
    horizontal = false,
    width = 640,
    height = 320,
    formatValue = (value) => `${Math.round(value)}`,
    showValues = true,
  } = options
  const { canvas, ctx } = setupCanvas(width, height)
  drawHeader(ctx, title, subtitle, series, width)

  const totals = categories.map((_, index) =>
    stacked ? series.reduce((sum, item) => sum + (item.values[index] ?? 0), 0) : Math.max(0, ...series.map((item) => item.values[index] ?? 0)),
  )
  const { max, steps } = niceScale(Math.max(0, ...totals))

  if (categories.length === 0 || totals.every((value) => value === 0)) {
    ctx.fillStyle = MUTED
    ctx.font = `13px ${FONT}`
    ctx.textAlign = "center"
    ctx.fillText("Sem dados no período", width / 2, height / 2)
    return finish(canvas, width, height)
  }

  if (horizontal) {
    ctx.font = `11px ${FONT}`
    const labelWidth = Math.min(290, Math.max(...categories.map((label) => ctx.measureText(label).width)) + 12)
    const left = 16 + labelWidth
    const right = width - 70
    const top = subtitle ? 60 : 48
    const bottom = height - 14
    const rowHeight = (bottom - top) / categories.length
    const barHeight = Math.min(22, rowHeight * 0.62)

    categories.forEach((label, index) => {
      const y = top + index * rowHeight + (rowHeight - barHeight) / 2
      ctx.fillStyle = TEXT
      ctx.font = `11px ${FONT}`
      ctx.textAlign = "right"
      ctx.textBaseline = "middle"
      const lines = wrapLines(ctx, label, labelWidth - 10, 2)
      lines.forEach((line, lineIndex) => {
        ctx.fillText(line, left - 8, y + barHeight / 2 + (lineIndex - (lines.length - 1) / 2) * 13)
      })

      ctx.fillStyle = "#f1f5f9"
      roundRect(ctx, left, y, right - left, barHeight, 4)

      let x = left
      series.forEach((item) => {
        const value = item.values[index] ?? 0
        const w = ((right - left) * value) / max
        if (w <= 0) return
        ctx.fillStyle = item.color
        ctx.fillRect(x, y, w, barHeight)
        x += stacked ? w : 0
      })

      if (showValues) {
        ctx.fillStyle = TEXT
        ctx.font = `600 12px ${FONT}`
        ctx.textAlign = "left"
        ctx.fillText(formatValue(totals[index]), Math.min(x + ((right - left) * (stacked ? 0 : totals[index])) / max, right) + 6, y + barHeight / 2)
      }
    })
    return finish(canvas, width, height)
  }

  ctx.font = `11px ${FONT}`
  const left = 22 + Math.max(...Array.from({ length: steps + 1 }, (_, step) => ctx.measureText(formatValue((max / steps) * step)).width))
  const right = width - 16
  const top = subtitle ? 62 : 50
  const bottom = height - 34
  const plotHeight = bottom - top

  // Grade e eixo Y
  ctx.font = `11px ${FONT}`
  ctx.textAlign = "right"
  ctx.textBaseline = "middle"
  for (let step = 0; step <= steps; step += 1) {
    const value = (max / steps) * step
    const y = bottom - (plotHeight * step) / steps
    ctx.strokeStyle = GRID
    ctx.setLineDash(step === 0 ? [] : [3, 3])
    ctx.beginPath()
    ctx.moveTo(left, y)
    ctx.lineTo(right, y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = MUTED
    ctx.fillText(formatValue(value), left - 6, y)
  }

  const groupWidth = (right - left) / categories.length
  const barsPerGroup = stacked ? 1 : series.length
  const barWidth = Math.min(40, (groupWidth * 0.7) / barsPerGroup)

  categories.forEach((label, index) => {
    const groupX = left + index * groupWidth + (groupWidth - barWidth * barsPerGroup) / 2
    let stackY = bottom

    series.forEach((item, seriesIndex) => {
      const value = item.values[index] ?? 0
      const h = (plotHeight * value) / max
      if (h <= 0) return
      ctx.fillStyle = item.color
      if (stacked) {
        ctx.fillRect(groupX, stackY - h, barWidth, h)
        stackY -= h
      } else {
        const x = groupX + seriesIndex * barWidth
        roundRect(ctx, x + 1, bottom - h, barWidth - 2, h, 3)
        if (showValues && value > 0) {
          ctx.fillStyle = TEXT
          ctx.font = `600 10px ${FONT}`
          ctx.textAlign = "center"
          ctx.textBaseline = "bottom"
          ctx.fillText(formatValue(value), x + barWidth / 2, bottom - h - 2)
        }
      }
    })

    if (stacked && showValues && totals[index] > 0) {
      ctx.fillStyle = TEXT
      ctx.font = `600 10px ${FONT}`
      ctx.textAlign = "center"
      ctx.textBaseline = "bottom"
      ctx.fillText(formatValue(totals[index]), groupX + barWidth / 2, stackY - 2)
    }

    ctx.fillStyle = MUTED
    ctx.font = `11px ${FONT}`
    ctx.textAlign = "center"
    ctx.textBaseline = "top"
    ctx.fillText(truncate(ctx, label, groupWidth - 4), left + index * groupWidth + groupWidth / 2, bottom + 8)
  })

  return finish(canvas, width, height)
}

/** Rosca com o total no centro e legenda com quantidade e percentual. */
export function drawDonutChart(options: {
  title: string
  subtitle?: string
  slices: Array<{ name: string; color: string; value: number }>
  centerLabel: string
  width?: number
  height?: number
  formatValue?: (value: number) => string
}): ChartImage {
  const { title, subtitle, slices, centerLabel, width = 420, height = 320, formatValue = (value) => `${value}` } = options
  const { canvas, ctx } = setupCanvas(width, height)
  drawHeader(ctx, title, subtitle, [], width)

  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const top = subtitle ? 58 : 46
  const radius = Math.min((height - top - 20) / 2, width * 0.22)
  const cx = 24 + radius
  const cy = top + (height - top) / 2 - 4

  if (total === 0) {
    ctx.fillStyle = MUTED
    ctx.font = `13px ${FONT}`
    ctx.textAlign = "center"
    ctx.fillText("Sem dados no período", width / 2, height / 2)
    return finish(canvas, width, height)
  }

  let angle = -Math.PI / 2
  for (const slice of slices) {
    if (slice.value <= 0) continue
    const next = angle + (slice.value / total) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, radius, angle, next)
    ctx.closePath()
    ctx.fillStyle = slice.color
    ctx.fill()
    angle = next
  }
  ctx.beginPath()
  ctx.arc(cx, cy, radius * 0.6, 0, Math.PI * 2)
  ctx.fillStyle = "#ffffff"
  ctx.fill()

  ctx.fillStyle = TEXT
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `700 22px ${FONT}`
  ctx.fillText(formatValue(total), cx, cy - 6)
  ctx.fillStyle = MUTED
  ctx.font = `11px ${FONT}`
  ctx.fillText(centerLabel, cx, cy + 14)

  const legendX = cx + radius + 28
  const lineHeight = 26
  let y = cy - ((slices.length - 1) * lineHeight) / 2
  for (const slice of slices) {
    ctx.fillStyle = slice.color
    roundRect(ctx, legendX, y - 6, 12, 12, 3)
    ctx.fillStyle = TEXT
    ctx.textAlign = "left"
    ctx.font = `12px ${FONT}`
    ctx.fillText(slice.name, legendX + 18, y)
    ctx.font = `600 12px ${FONT}`
    const pct = `${formatValue(slice.value)} · ${Math.round((slice.value / total) * 100)}%`
    ctx.textAlign = "right"
    ctx.fillText(pct, width - 16, y)
    y += lineHeight
  }

  return finish(canvas, width, height)
}
