"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, Boxes, FileSpreadsheet, Loader2, Pencil, Plus, Search, Trash2, Upload, Wallet } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/hooks/use-toast"
import { almoxFetch } from "@/components/almoxarifado/almox-api"
import { ImportarPlanilhaDialog } from "@/components/almoxarifado/importar-planilha-dialog"
import { ALMOX_UNIDADES, formatMoeda, formatQtd, type AlmoxMaterial, type AlmoxMovimento } from "@/lib/almox-shared"
import { cn } from "@/lib/utils"

type Props = { podeEditar: boolean; initialMateriais: AlmoxMaterial[]; loadError?: string | null; usuarioNome?: string | null }

type Filtro = "todos" | "baixo" | "zerado" | "inativos"

export function MateriaisView({ podeEditar, initialMateriais, loadError, usuarioNome }: Props) {
  const [materiais, setMateriais] = useState(initialMateriais)
  const [busca, setBusca] = useState("")
  const [filtro, setFiltro] = useState<Filtro>("todos")
  const [editando, setEditando] = useState<AlmoxMaterial | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [exportando, setExportando] = useState(false)

  const ativos = materiais.filter((m) => m.ativo)
  const baixo = ativos.filter((m) => m.saldo > 0 && m.estoqueMinimo > 0 && m.saldo <= m.estoqueMinimo)
  const zerados = ativos.filter((m) => m.saldo <= 0)
  const valorEstoque = ativos.reduce((acc, m) => acc + Math.max(m.saldo, 0) * (m.valorUnitario ?? 0), 0)

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return materiais.filter((m) => {
      if (filtro === "inativos" ? m.ativo : !m.ativo) return false
      if (filtro === "baixo" && !(m.saldo > 0 && m.estoqueMinimo > 0 && m.saldo <= m.estoqueMinimo)) return false
      if (filtro === "zerado" && m.saldo > 0) return false
      return !q || m.codigo.toLowerCase().includes(q) || m.descricao.toLowerCase().includes(q) || (m.categoria ?? "").toLowerCase().includes(q)
    })
  }, [materiais, busca, filtro])

  async function recarregar() {
    const res = await almoxFetch<{ materiais: AlmoxMaterial[] }>("/api/almoxarifado/materiais")
    setMateriais(res.materiais)
  }

  async function exportarRelatorio() {
    setExportando(true)
    try {
      const [ent, sai, mats] = await Promise.all([
        almoxFetch<{ movimentos: AlmoxMovimento[] }>("/api/almoxarifado/movimentos?tipo=entrada"),
        almoxFetch<{ movimentos: AlmoxMovimento[] }>("/api/almoxarifado/movimentos?tipo=saida"),
        almoxFetch<{ materiais: AlmoxMaterial[] }>("/api/almoxarifado/materiais"),
      ])
      setMateriais(mats.materiais)
      const { downloadAlmoxReport } = await import("@/lib/almox-report-export")
      await downloadAlmoxReport({ materiais: mats.materiais, entradas: ent.movimentos, saidas: sai.movimentos, geradoPor: usuarioNome })
      toast({ title: "Relatório gerado", description: "O arquivo Excel foi baixado." })
    } catch (err) {
      toast({ title: "Não foi possível gerar o relatório", description: (err as Error).message, variant: "destructive" })
    } finally {
      setExportando(false)
    }
  }

  async function excluir(m: AlmoxMaterial) {
    if (!window.confirm(`Excluir o material ${m.codigo} — ${m.descricao}?`)) return
    try {
      const res = await almoxFetch<{ materiais: AlmoxMaterial[] }>(`/api/almoxarifado/materiais/${m.id}`, { method: "DELETE" })
      setMateriais(res.materiais)
      toast({ title: "Material excluído" })
    } catch (err) {
      toast({ title: "Não foi possível excluir", description: (err as Error).message, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-4">
      {loadError ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</div> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card icon={Boxes} label="Materiais ativos" value={String(ativos.length)} hint={`${materiais.length - ativos.length} inativos`} />
        <Card icon={Wallet} label="Valor em estoque" value={formatMoeda(valorEstoque)} hint="saldo × valor unitário" />
        <Card icon={AlertTriangle} label="Abaixo do mínimo" value={String(baixo.length)} hint="com saldo, mas no limite" tone="amber" onClick={() => setFiltro("baixo")} />
        <Card icon={AlertTriangle} label="Sem saldo" value={String(zerados.length)} hint="zerados ou negativos" tone="red" onClick={() => setFiltro("zerado")} />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por código, descrição ou categoria…" className="pl-8" />
        </div>
        <Select value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
          <SelectTrigger className="w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os ativos</SelectItem>
            <SelectItem value="baixo">Abaixo do mínimo</SelectItem>
            <SelectItem value="zerado">Sem saldo</SelectItem>
            <SelectItem value="inativos">Inativos</SelectItem>
          </SelectContent>
        </Select>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={exportarRelatorio}
            disabled={exportando || materiais.length === 0}
            className="border-[#7CB342]/60 text-[#4d7f1f] hover:bg-[#7CB342]/10 hover:text-[#4d7f1f]"
          >
            {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            {exportando ? "Gerando relatório…" : "Exportar relatório"}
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
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Novo material
            </Button>
          </>
        ) : null}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border bg-[#2b2118] text-left text-[0.7rem] font-semibold uppercase tracking-wide text-white/90">
                <th className="px-3 py-2.5">Código</th>
                <th className="px-3 py-2.5">Descrição do item</th>
                <th className="px-3 py-2.5">Un</th>
                <th className="px-3 py-2.5 text-right">Valor unit.</th>
                <th className="px-3 py-2.5 text-right">Entradas</th>
                <th className="px-3 py-2.5 text-right">Saídas</th>
                <th className="px-3 py-2.5 text-right">Saldo</th>
                <th className="px-3 py-2.5 text-right">Mínimo</th>
                {podeEditar ? <th className="px-3 py-2.5 text-right">Ações</th> : null}
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-14 text-center text-muted-foreground">
                    {materiais.length === 0 ? "Nenhum material cadastrado. Cadastre um a um ou importe a planilha atual." : "Nenhum material com esses filtros."}
                  </td>
                </tr>
              ) : (
                lista.map((m, i) => {
                  const zerado = m.saldo <= 0
                  const noMinimo = !zerado && m.estoqueMinimo > 0 && m.saldo <= m.estoqueMinimo
                  return (
                    <tr key={m.id} className={cn("border-b border-border last:border-0 hover:bg-amber-50/50", i % 2 === 1 && "bg-muted/25")}>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{m.codigo}</td>
                      <td className="px-3 py-2">
                        {m.descricao}
                        {m.categoria ? <span className="ml-2 text-xs text-muted-foreground">{m.categoria}</span> : null}
                        {!m.ativo ? (
                          <Badge variant="outline" className="ml-2 text-[0.65rem]">
                            inativo
                          </Badge>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{m.unidade}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatMoeda(m.valorUnitario)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-emerald-700">{formatQtd(m.totalEntradas)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-[#C47212]">{formatQtd(m.totalSaidas)}</td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={cn(
                            "inline-flex min-w-12 justify-end rounded-md px-2 py-0.5 font-semibold tabular-nums",
                            zerado ? "bg-red-100 text-red-700" : noMinimo ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-800",
                          )}
                        >
                          {formatQtd(m.saldo)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{m.estoqueMinimo ? formatQtd(m.estoqueMinimo) : "—"}</td>
                      {podeEditar ? (
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Editar"
                            onClick={() => {
                              setEditando(m)
                              setFormOpen(true)
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon-sm" variant="ghost" aria-label="Excluir" className="text-muted-foreground hover:text-red-600" onClick={() => excluir(m)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <MaterialFormDialog open={formOpen} onOpenChange={setFormOpen} material={editando} onSaved={setMateriais} />
      <ImportarPlanilhaDialog open={importOpen} onOpenChange={setImportOpen} onImported={recarregar} />
    </div>
  )
}

function Card({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  onClick,
}: {
  icon: typeof Boxes
  label: string
  value: string
  hint: string
  tone?: "amber" | "red"
  onClick?: () => void
}) {
  const Comp = onClick ? "button" : "div"
  return (
    <Comp
      onClick={onClick}
      className={cn("rounded-2xl border border-border bg-card p-4 text-left shadow-sm", onClick && "transition hover:border-[#E0861A]/60")}
    >
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className={cn("h-4 w-4", tone === "red" ? "text-red-600" : tone === "amber" ? "text-amber-600" : "text-[#E0861A]")} />
        {label}
      </div>
      <p className="mt-1.5 truncate text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
    </Comp>
  )
}

function MaterialFormDialog({
  open,
  onOpenChange,
  material,
  onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  material: AlmoxMaterial | null
  onSaved: (lista: AlmoxMaterial[]) => void
}) {
  const [codigo, setCodigo] = useState("")
  const [descricao, setDescricao] = useState("")
  const [unidade, setUnidade] = useState("UN")
  const [categoria, setCategoria] = useState("")
  const [valor, setValor] = useState("")
  const [minimo, setMinimo] = useState("")
  const [ativo, setAtivo] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setCodigo(material?.codigo ?? "")
    setDescricao(material?.descricao ?? "")
    setUnidade(material?.unidade ?? "UN")
    setCategoria(material?.categoria ?? "")
    setValor(material?.valorUnitario != null ? String(material.valorUnitario).replace(".", ",") : "")
    setMinimo(material?.estoqueMinimo ? String(material.estoqueMinimo).replace(".", ",") : "")
    setAtivo(material?.ativo ?? true)
  }, [open, material])

  const parse = (v: string) => {
    const s = v.trim()
    if (!s) return null
    const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s)
    return Number.isFinite(n) ? n : null
  }

  async function salvar() {
    setSaving(true)
    try {
      const payload = { codigo, descricao, unidade, categoria, valorUnitario: parse(valor), estoqueMinimo: parse(minimo) ?? 0, ativo }
      const res = material
        ? await almoxFetch<{ materiais: AlmoxMaterial[] }>(`/api/almoxarifado/materiais/${material.id}`, { method: "PATCH", json: payload })
        : await almoxFetch<{ materiais: AlmoxMaterial[] }>("/api/almoxarifado/materiais", { method: "POST", json: payload })
      onSaved(res.materiais)
      onOpenChange(false)
      toast({ title: material ? "Material atualizado" : "Material cadastrado" })
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const unidades = ALMOX_UNIDADES.includes(unidade) ? ALMOX_UNIDADES : [...ALMOX_UNIDADES, unidade]

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{material ? "Editar material" : "Novo material"}</DialogTitle>
          <DialogDescription>O código é o mesmo usado na nota e na planilha (ex.: 0380-9214-4).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="mat-codigo">Código *</Label>
            <Input id="mat-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} className="font-mono" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="mat-desc">Descrição *</Label>
            <Input id="mat-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Unidade</Label>
            <Select value={unidade} onValueChange={setUnidade}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {unidades.map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mat-valor">Valor unitário (R$)</Label>
            <Input id="mat-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mat-min">Estoque mínimo</Label>
            <Input id="mat-min" inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} placeholder="0" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="mat-cat">Categoria</Label>
            <Input id="mat-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ex.: Cabos, Conectores…" />
          </div>
          <div className="flex items-end gap-2 pb-2">
            <Switch id="mat-ativo" checked={ativo} onCheckedChange={setAtivo} />
            <Label htmlFor="mat-ativo">Ativo</Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button className="bg-[#E0861A] text-white hover:bg-[#C47212]" onClick={salvar} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
