import { createHash } from "node:crypto"
import ExcelJS from "exceljs"
import { lerPlanilha, norm } from "@/lib/almox-planilha"
import { NextResponse } from "next/server"
import { AlmoxError, importKeysExistentes, salvarMovimento, upsertMateriaisPorCodigo } from "@/lib/almox-storage"
import { nomeUsuario, withAlmoxSession } from "../_shared"

export const runtime = "nodejs"
export const maxDuration = 60

// Importa a planilha de controle atual. Linhas já importadas são reconhecidas pela chave e não entram de novo.

export async function POST(req: Request) {
  return withAlmoxSession(true, async (session) => {
    const form = await req.formData()
    const file = form.get("file")
    const confirmar = form.get("confirmar") === "1"
    if (!(file instanceof File) || file.size === 0) throw new AlmoxError("Selecione a planilha (.xlsx).")
    if (!file.name.toLowerCase().endsWith(".xlsx")) throw new AlmoxError("Envie a planilha em formato .xlsx.")
    if (file.size > 15 * 1024 * 1024) throw new AlmoxError("Planilha maior que 15 MB.")

    const wb = new ExcelJS.Workbook()
    try {
      await wb.xlsx.load((await file.arrayBuffer()) as ArrayBuffer)
    } catch {
      throw new AlmoxError("Não consegui abrir a planilha. Confira se é um arquivo .xlsx válido.")
    }

    const { materiais, linhas, avisos } = lerPlanilha(wb)
    if (materiais.length === 0 && linhas.length === 0) {
      throw new AlmoxError("Não encontrei a aba de materiais (CODIGO / DESCRIÇÃO / R$) nem a de entradas e saídas.")
    }

    // Materiais citados nas movimentações que não estão na aba de valores também são cadastrados.
    const catalogo = new Map(materiais.map((m) => [m.codigo, m]))
    for (const linha of linhas) {
      if (!catalogo.has(linha.codigo)) {
        catalogo.set(linha.codigo, { codigo: linha.codigo, descricao: linha.descricao || linha.codigo, valorUnitario: null })
      }
    }

    // Chave de cada linha pelo conteúdo; linhas idênticas recebem um contador.
    const vistos = new Map<string, number>()
    const chaves = linhas.map((l) => {
      const base = [l.tipo, l.data, l.nf, l.codigo, l.quantidade, norm(l.destino), norm(l.observacao)].join("|")
      const n = (vistos.get(base) ?? 0) + 1
      vistos.set(base, n)
      return "planilha:" + createHash("sha1").update(`${base}|${n}`).digest("hex")
    })
    const jaImportadas = await importKeysExistentes(chaves)
    const novas = linhas.map((l, i) => ({ ...l, key: chaves[i] })).filter((l) => !jaImportadas.has(l.key))

    // Agrupa as linhas novas em lançamentos (mesma data, tipo, NF, destino e observação).
    const grupos = new Map<string, typeof novas>()
    for (const l of novas) {
      const g = [l.tipo, l.data, l.nf, norm(l.destino), norm(l.observacao)].join("|")
      grupos.set(g, [...(grupos.get(g) ?? []), l])
    }

    const resumo = {
      materiaisNaPlanilha: catalogo.size,
      linhasEntrada: novas.filter((l) => l.tipo === "entrada").length,
      linhasSaida: novas.filter((l) => l.tipo === "saida").length,
      lancamentos: grupos.size,
      jaImportadas: linhas.length - novas.length,
      avisos: avisos.slice(0, 20),
    }

    if (!confirmar) return NextResponse.json({ preview: true, resumo })

    const { idPorCodigo, criados, atualizados } = await upsertMateriaisPorCodigo([...catalogo.values()])
    const precoPorCodigo = new Map([...catalogo.values()].map((m) => [m.codigo, m.valorUnitario ?? null]))
    const usuario = nomeUsuario(session)

    let lancamentos = 0
    for (const itens of grupos.values()) {
      const first = itens[0]
      await salvarMovimento(
        null,
        {
          tipo: first.tipo,
          data: first.data,
          nfNumero: first.nf || null,
          destino: first.tipo === "saida" ? first.destino || "Não informado" : first.destino || null,
          responsavel: null,
          observacao: first.observacao || null,
          origem: "planilha",
          itens: itens.map((l) => ({
            materialId: idPorCodigo.get(l.codigo)!,
            quantidade: l.quantidade,
            valorUnitario: precoPorCodigo.get(l.codigo) ?? null,
          })),
        },
        usuario,
        itens.map((l) => l.key),
      )
      lancamentos++
    }

    return NextResponse.json({ preview: false, resumo: { ...resumo, lancamentos, materiaisCriados: criados, materiaisAtualizados: atualizados } })
  })
}
