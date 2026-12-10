"use client"

import { useMemo, useState } from "react"
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  FileCode2,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Loader2,
  Package,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/hooks/use-toast"
import { almoxFetch } from "@/components/almoxarifado/almox-api"
import { MovimentoDialog } from "@/components/almoxarifado/movimento-dialog"
import { ImportarPlanilhaDialog } from "@/components/almoxarifado/importar-planilha-dialog"
import {
  formatDataBR,
  formatMoeda,
  formatQtd,
  valorTotalItem,
  valorTotalMovimento,
  type AlmoxColaborador,
  type AlmoxMaterial,
  type AlmoxMovimento,
  type AlmoxMovimentoTipo,
} from "@/lib/almox-shared"
import { cn } from "@/lib/utils"

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
const PAGE = 60

type Props = {
  tipo: AlmoxMovimentoTipo
  podeEditar: boolean
  initialMovimentos: AlmoxMovimento[]
  initialMateriais: AlmoxMaterial[]
  initialColaboradores: AlmoxColaborador[]
  loadError?: string | null
}

const sortMov = (a: AlmoxMovimento, b: AlmoxMovimento) => b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt)

export function MovimentosView({ tipo, podeEditar, initialMovimentos, initialMateriais, initialColaboradores, loadError }: Props) {
  const isEntrada = tipo === "entrada"
  const [movimentos, setMovimentos] = useState(initialMovimentos)
  const [materiais, setMateriais] = useState(initialMateriais)
  const [busca, setBusca] = useState("")
  const [mes, setMes] = useState("todos")
  const [destinoFiltro, setDestinoFiltro] = useState("todos")
  const [limite, setLimite] = useState(PAGE)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editando, setEditando] = useState<AlmoxMovimento | null>(null)
  const [excluindo, setExcluindo] = useState<AlmoxMovimento | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  const meses = useMemo(() => [...new Set(movimentos.map((m) => m.data.slice(0, 7)))].sort().reverse(), [movimentos])
  const destinos = useMemo(
    () => [...new Set(movimentos.map((m) => m.destino).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [movimentos],
  )
  const responsaveis = useMemo(
    () => [...new Set(movimentos.map((m) => m.colaboradorNome ?? m.responsavel).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [movimentos],
  )

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return movimentos.filter((m) => {
      if (mes !== "todos" && !m.data.startsWith(mes)) return false
      if (!isEntrada && destinoFiltro !== "todos" && m.destino !== destinoFiltro) return false
      if (!q) return true
      const campos = [m.nfNumero, m.destino, m.responsavel, m.colaboradorNome, m.observacao, ...m.itens.flatMap((i) => [i.codigo, i.descricao])]
      return campos.some((c) => c?.toLowerCase().includes(q))
    })
  }, [movimentos, busca, mes, destinoFiltro, isEntrada])

  const resumo = useMemo(() => {
    let itens = 0
    let quantidade = 0
    let valor = 0
    for (const m of filtrados) {
      itens += m.itens.length
      quantidade += m.itens.reduce((a, i) => a + i.quantidade, 0)
      valor += valorTotalMovimento(m)
    }
    const comNota = filtrados.filter((m) => m.anexos.length > 0).length
    const nfs = new Set(filtrados.map((m) => m.nfNumero).filter(Boolean)).size
    return { itens, quantidade, valor, comNota, nfs, destinos: new Set(filtrados.map((m) => m.destino).filter(Boolean)).size }
  }, [filtrados])

  async function recarregarMateriais() {
    try {
      const res = await almoxFetch<{ materiais: AlmoxMaterial[] }>("/api/almoxarifado/materiais")
      setMateriais(res.materiais)
    } catch {
      // Saldo some só na próxima abertura; não bloqueia o lançamento.
    }
  }

  async function recarregarTudo() {
    const res = await almoxFetch<{ movimentos: AlmoxMovimento[] }>(`/api/almoxarifado/movimentos?tipo=${tipo}`)
    setMovimentos(res.movimentos)
    await recarregarMateriais()
  }

  function onSaved(mov: AlmoxMovimento) {
    setMovimentos((prev) => [mov, ...prev.filter((m) => m.id !== mov.id)].sort(sortMov))
    void recarregarMateriais()
  }

  async function confirmarExclusao() {
    if (!excluindo) return
    setDeleting(true)
    try {
      await almoxFetch(`/api/almoxarifado/movimentos/${excluindo.id}`, { method: "DELETE" })
      setMovimentos((prev) => prev.filter((m) => m.id !== excluindo.id))
      void recarregarMateriais()
      toast({ title: "Lançamento excluído" })
      setExcluindo(null)
    } catch (err) {
      toast({ title: "Não foi possível excluir", description: (err as Error).message, variant: "destructive" })
    } finally {
      setDeleting(false)
    }
  }

  async function exportarExcel() {
    setExporting(true)
    try {
      const ExcelJS = (await import("exceljs")).default
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet(isEntrada ? "Entradas" : "Saídas")
      const header = isEntrada
        ? ["DATA", "NF", "CÓDIGO", "DESCRIÇÃO DO ITEM", "UN", "QTD ENTRADA", "VALOR UNIT.", "VALOR TOTAL", "MÊS", "ANO", "OBSERVAÇÃO"]
        : ["DATA", "CÓDIGO", "DESCRIÇÃO DO ITEM", "UN", "QTD SAÍDA", "VALOR UNIT.", "VALOR TOTAL", "MÊS", "ANO", "DESTINO", "RETIRADO POR", "OBSERVAÇÃO"]
      ws.addRow(header)
      for (const m of [...filtrados].reverse()) {
        const [ano, mesNum] = m.data.split("-").map(Number)
        const dt = new Date(Date.UTC(ano, mesNum - 1, Number(m.data.slice(8, 10))))
        for (const i of m.itens) {
          ws.addRow(
            isEntrada
              ? [dt, m.nfNumero ?? "", i.codigo, i.descricao, i.unidade, i.quantidade, i.valorUnitario, valorTotalItem(i), MESES[mesNum - 1], ano, m.observacao ?? ""]
              : [dt, i.codigo, i.descricao, i.unidade, i.quantidade, i.valorUnitario, valorTotalItem(i), MESES[mesNum - 1], ano, m.destino ?? "", m.colaboradorNome ?? m.responsavel ?? "", m.observacao ?? ""],
          )
        }
      }
      const headerRow = ws.getRow(1)
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } }
      headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE0861A" } }
      ws.columns.forEach((col, idx) => {
        const h = header[idx]
        col.width = h.startsWith("DESCRI") ? 48 : h === "OBSERVAÇÃO" || h === "RETIRADO POR" ? 30 : 14
        if (h === "DATA") col.numFmt = "dd/mm/yyyy"
        if (h.startsWith("VALOR")) col.numFmt = '"R$" #,##0.00'
      })
      ws.views = [{ state: "frozen", ySplit: 1 }]
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: header.length } }

      const buffer = await wb.xlsx.writeBuffer()
      const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `almoxarifado-${isEntrada ? "entradas" : "saidas"}${mes !== "todos" ? `-${mes}` : ""}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast({ title: "Não foi possível exportar", description: (err as Error).message, variant: "destructive" })
    } finally {
      setExporting(false)
    }
  }

  const accent = isEntrada ? "text-emerald-600" : "text-[#E0861A]"
  const visiveis = filtrados.slice(0, limite)

  return (
    <div className="space-y-4">
      {loadError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</div>
      ) : null}

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={isEntrada ? ArrowDownToLine : ArrowUpFromLine} label="Lançamentos" value={String(filtrados.length)} hint={mes === "todos" ? "em todo o período" : "no mês filtrado"} iconClass={accent} />
        <Kpi icon={Package} label={isEntrada ? "Quantidade recebida" : "Quantidade entregue"} value={formatQtd(resumo.quantidade)} hint={`${resumo.itens} linhas de material`} iconClass={accent} />
        <Kpi icon={Wallet} label="Valor total" value={formatMoeda(resumo.valor)} hint="pelo valor unitário do item" iconClass={accent} />
        {isEntrada ? (
          <Kpi icon={Receipt} label="Notas fiscais" value={String(resumo.nfs)} hint={`${resumo.comNota} lançamentos com nota anexada`} iconClass={accent} />
        ) : (
          <Kpi icon={Receipt} label="Destinos" value={String(resumo.destinos)} hint="bases / motivos diferentes" iconClass={accent} />
        )}
      </div>

      {/* Filtros e ações */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value)
              setLimite(PAGE)
            }}
            placeholder={isEntrada ? "Buscar por código, descrição ou NF…" : "Buscar por código, descrição, destino ou quem retirou…"}
            className="pl-8"
          />
        </div>
        <Select
          value={mes}
          onValueChange={(v) => {
            setMes(v)
            setLimite(PAGE)
          }}
        >
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os meses</SelectItem>
            {meses.map((m) => (
              <SelectItem key={m} value={m}>
                {MESES[Number(m.slice(5, 7)) - 1]} / {m.slice(0, 4)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!isEntrada ? (
          <Select value={destinoFiltro} onValueChange={setDestinoFiltro}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os destinos</SelectItem>
              {destinos.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportarExcel} disabled={exporting || filtrados.length === 0}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            Exportar Excel
          </Button>
          {podeEditar ? (
            <>
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" /> Importar planilha
              </Button>
              <Button
                className="bg-[#E0861A] text-white hover:bg-[#C47212]"
                onClick={() => {
                  setEditando(null)
                  setDialogOpen(true)
                }}
              >
                <Plus className="h-4 w-4" /> {isEntrada ? "Nova entrada" : "Nova saída"}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {/* Tabela no formato da planilha: uma linha por material, agrupada por lançamento */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-border bg-[#2b2118] text-left text-[0.7rem] font-semibold uppercase tracking-wide text-white/90">
                <th className="px-3 py-2.5">Data</th>
                {isEntrada ? <th className="px-3 py-2.5">NF</th> : <th className="px-3 py-2.5">Destino</th>}
                <th className="px-3 py-2.5">Código</th>
                <th className="px-3 py-2.5">Descrição do item</th>
                <th className="px-3 py-2.5 text-right">{isEntrada ? "Qtd entrada" : "Qtd saída"}</th>
                <th className="px-3 py-2.5 text-right">Valor unit.</th>
                <th className="px-3 py-2.5 text-right">Valor total</th>
                {!isEntrada ? <th className="px-3 py-2.5">Retirado por</th> : null}
                <th className="px-3 py-2.5">Observação</th>
                <th className="px-3 py-2.5 text-center">{isEntrada ? "Nota" : "Termo / docs"}</th>
                {podeEditar ? <th className="px-3 py-2.5 text-right">Ações</th> : null}
              </tr>
            </thead>
            {visiveis.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={12} className="px-3 py-14 text-center text-muted-foreground">
                    {movimentos.length === 0
                      ? isEntrada
                        ? "Nenhuma entrada registrada ainda. Use “Nova entrada” ou importe a planilha atual."
                        : "Nenhuma saída registrada ainda. Use “Nova saída” ou importe a planilha atual."
                      : "Nenhum lançamento com esses filtros."}
                  </td>
                </tr>
              </tbody>
            ) : (
              visiveis.map((m, mi) => (
                <tbody key={m.id} className={cn("border-b border-border", mi % 2 === 1 && "bg-muted/25")}>
                  {m.itens.map((item, ii) => {
                    const span = ii === 0 ? m.itens.length : undefined
                    return (
                      <tr key={item.id} className="align-top hover:bg-amber-50/50">
                        {ii === 0 ? (
                          <>
                            <td rowSpan={span} className="whitespace-nowrap px-3 py-2 font-medium">
                              {formatDataBR(m.data)}
                              {m.origem !== "manual" ? (
                                <Badge variant="outline" className="ml-1.5 px-1 py-0 text-[0.6rem] font-normal text-muted-foreground">
                                  {m.origem === "planilha" ? "planilha" : "xml"}
                                </Badge>
                              ) : null}
                            </td>
                            <td rowSpan={span} className="px-3 py-2">
                              {isEntrada ? (
                                <span className="font-mono text-xs">{m.nfNumero || "—"}</span>
                              ) : (
                                <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{m.destino || "—"}</span>
                              )}
                            </td>
                          </>
                        ) : null}
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-muted-foreground">{item.codigo}</td>
                        <td className="px-3 py-2">{item.descricao}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">
                          {formatQtd(item.quantidade)} <span className="text-xs font-normal text-muted-foreground">{item.unidade}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground">{formatMoeda(item.valorUnitario)}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{item.valorUnitario == null ? "—" : formatMoeda(valorTotalItem(item))}</td>
                        {ii === 0 ? (
                          <>
                            {!isEntrada ? (
                              <td rowSpan={span} className="px-3 py-2">
                                {m.colaboradorNome ?? m.responsavel ?? "—"}
                              </td>
                            ) : null}
                            <td rowSpan={span} className="max-w-[220px] px-3 py-2 text-muted-foreground">
                              {m.observacao || "—"}
                            </td>
                            <td rowSpan={span} className="px-3 py-2 text-center">
                              {!isEntrada ? (
                                <a
                                  href={`/api/almoxarifado/movimentos/${m.id}/termo`}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Gerar termo de responsabilidade em PDF"
                                  className="mb-1 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#E0861A]/50 bg-orange-50 px-1.5 py-0.5 text-xs font-medium text-[#C47212] hover:bg-orange-100"
                                >
                                  <FileSignature className="h-3.5 w-3.5" />
                                  Termo
                                </a>
                              ) : null}
                              {m.anexos.length ? (
                                <div className="flex flex-col items-center gap-1">
                                  {m.anexos.map((a) => (
                                    <a
                                      key={a.id}
                                      href={`/api/almoxarifado/movimentos/${m.id}/anexos?anexo=${a.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      title={a.nomeOriginal}
                                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-[#C47212] hover:bg-amber-100"
                                    >
                                      {a.tipo === "xml" ? <FileCode2 className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                                      {a.tipo === "xml" ? "XML" : "PDF"}
                                    </a>
                                  ))}
                                </div>
                              ) : isEntrada ? (
                                <span className="text-xs text-muted-foreground">—</span>
                              ) : null}
                            </td>
                            {podeEditar ? (
                              <td rowSpan={span} className="whitespace-nowrap px-2 py-1.5 text-right">
                                <Button
                                  size="icon-sm"
                                  variant="ghost"
                                  aria-label="Editar"
                                  onClick={() => {
                                    setEditando(m)
                                    setDialogOpen(true)
                                  }}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="icon-sm"
                                  variant="ghost"
                                  aria-label="Excluir"
                                  className="text-muted-foreground hover:text-red-600"
                                  onClick={() => setExcluindo(m)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </td>
                            ) : null}
                          </>
                        ) : null}
                      </tr>
                    )
                  })}
                </tbody>
              ))
            )}
          </table>
        </div>
        {filtrados.length > limite ? (
          <div className="border-t border-border p-3 text-center">
            <Button variant="ghost" onClick={() => setLimite((l) => l + PAGE)}>
              Mostrar mais ({filtrados.length - limite} lançamentos)
            </Button>
          </div>
        ) : null}
      </div>

      <MovimentoDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tipo={tipo}
        materiais={materiais}
        colaboradores={initialColaboradores}
        movimento={editando}
        sugestoesDestino={destinos}
        sugestoesResponsavel={responsaveis}
        onSaved={onSaved}
      />

      <ImportarPlanilhaDialog open={importOpen} onOpenChange={setImportOpen} onImported={recarregarTudo} />

      <AlertDialog open={!!excluindo} onOpenChange={(v) => !v && !deleting && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {excluindo
                ? `${isEntrada ? "Entrada" : "Saída"} de ${formatDataBR(excluindo.data)} com ${excluindo.itens.length} ${excluindo.itens.length === 1 ? "item" : "itens"}. O saldo do estoque será recalculado.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void confirmarExclusao()
              }}
              disabled={deleting}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  iconClass,
}: {
  icon: typeof Package
  label: string
  value: string
  hint: string
  iconClass: string
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className={cn("h-4 w-4", iconClass)} />
        {label}
      </div>
      <p className="mt-1.5 truncate text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}
