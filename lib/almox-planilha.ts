import ExcelJS from "exceljs"
import { normalizarCodigo, type AlmoxMaterialInput, type AlmoxMovimentoTipo } from "@/lib/almox-shared"

// Leitura da planilha de controle atual ("VIVO - Entradas e Saídas"):
//  - aba "Valor Unitário" (CODIGO, DESCRIÇÃO DO ITEM, R$) vira o cadastro de materiais;
//  - abas visíveis com DATA, NF, CODIGO, QTD ENTRADA, QTD SAIDA, TECNICO, OBSERVAÇÃO viram lançamentos.

export type Linha = {
  tipo: AlmoxMovimentoTipo
  data: string
  nf: string
  codigo: string
  descricao: string
  quantidade: number
  destino: string
  observacao: string
}

export const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()

function cellValue(value: ExcelJS.CellValue): unknown {
  if (value && typeof value === "object" && !(value instanceof Date)) {
    if ("result" in value) return value.result
    if ("richText" in value) return value.richText.map((t) => t.text).join("")
    if ("text" in value) return value.text
    return null
  }
  return value
}

function texto(value: ExcelJS.CellValue): string {
  const v = cellValue(value)
  if (v == null) return ""
  return String(v).trim()
}

function numero(value: ExcelJS.CellValue): number | null {
  const v = cellValue(value)
  if (v == null || v === "") return null
  const s = String(v).replace(/R\$\s*/i, "").trim()
  const n = typeof v === "number" ? v : Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s)
  return Number.isFinite(n) ? n : null
}

function dataISO(value: ExcelJS.CellValue): string | null {
  const v = cellValue(value)
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === "number") return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10)
  const m = String(v ?? "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
  return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) : null
}

const semTraco = (s: string) => (s === "-" ? "" : s)

export function lerPlanilha(wb: ExcelJS.Workbook) {
  const materiais: AlmoxMaterialInput[] = []
  const linhas: Linha[] = []
  const avisos: string[] = []

  for (const ws of wb.worksheets) {
    if (ws.state !== "visible") continue

    // Procura a linha de cabeçalho nas primeiras 30 linhas.
    let headerRow = 0
    let cols: Record<string, number> = {}
    for (let r = 1; r <= Math.min(30, ws.rowCount); r++) {
      const map: Record<string, number> = {}
      ws.getRow(r).eachCell((cell, c) => {
        const h = norm(cellValue(cell.value))
        if (h && !(h in map)) map[h] = c
      })
      if (map["CODIGO"]) {
        headerRow = r
        cols = map
        break
      }
    }
    if (!headerRow) continue

    const colDesc = cols["DESCRICAO DO ITEM"] ?? cols["DESCRICAO"]
    const colValor = cols["R$"] ?? cols["VALOR UNITARIO"] ?? cols["VALOR"]

    if (cols["QTD ENTRADA"] || cols["QTD SAIDA"]) {
      for (let r = headerRow + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r)
        const codigo = normalizarCodigo(texto(row.getCell(cols["CODIGO"]).value))
        if (!codigo) continue
        const entrada = cols["QTD ENTRADA"] ? numero(row.getCell(cols["QTD ENTRADA"]).value) : null
        const saida = cols["QTD SAIDA"] ? numero(row.getCell(cols["QTD SAIDA"]).value) : null
        const data = cols["DATA"] ? dataISO(row.getCell(cols["DATA"]).value) : null
        const tipo: AlmoxMovimentoTipo | null = entrada && entrada > 0 ? "entrada" : saida && saida > 0 ? "saida" : null
        if (!tipo || !data) {
          avisos.push(`${ws.name}, linha ${r}: sem ${!data ? "data" : "quantidade"}, ignorada.`)
          continue
        }
        linhas.push({
          tipo,
          data,
          nf: semTraco(cols["NF"] ? texto(row.getCell(cols["NF"]).value) : ""),
          codigo,
          descricao: colDesc ? texto(row.getCell(colDesc).value) : "",
          quantidade: (tipo === "entrada" ? entrada : saida) as number,
          destino: semTraco(cols["TECNICO"] ? texto(row.getCell(cols["TECNICO"]).value) : ""),
          observacao: semTraco(cols["OBSERVACAO"] ? texto(row.getCell(cols["OBSERVACAO"]).value) : ""),
        })
      }
    } else if (colDesc && colValor) {
      for (let r = headerRow + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r)
        const codigo = normalizarCodigo(texto(row.getCell(cols["CODIGO"]).value))
        const descricao = texto(row.getCell(colDesc).value)
        if (!codigo || !descricao) continue
        materiais.push({ codigo, descricao, valorUnitario: numero(row.getCell(colValor).value) })
      }
    }
  }

  return { materiais, linhas, avisos }
}
