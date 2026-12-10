"use client"

import { useEffect, useMemo, useState } from "react"
import { HardHat, Loader2, MapPin, Pencil, Plus, Search, Trash2, UserRound, Users, Wallet } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/hooks/use-toast"
import { almoxFetch } from "@/components/almoxarifado/almox-api"
import {
  ALMOX_BASES_SUGERIDAS,
  ALMOX_COLABORADOR_TIPO_LABELS,
  ALMOX_FUNCOES_SUGERIDAS,
  ALMOX_SEGMENTOS,
  cpfValido,
  formatDataBR,
  formatMoeda,
  somenteDigitos,
  type AlmoxColaborador,
  type AlmoxColaboradorTipo,
} from "@/lib/almox-shared"
import { cn } from "@/lib/utils"

type Props = { podeEditar: boolean; initialColaboradores: AlmoxColaborador[]; loadError?: string | null }
type TipoFiltro = "todos" | AlmoxColaboradorTipo
type Status = "ativos" | "inativos" | "todos"

const TIPO_STYLE: Record<AlmoxColaboradorTipo, string> = {
  tecnico: "border-orange-200 bg-orange-50 text-orange-800",
  auxiliar: "border-sky-200 bg-sky-50 text-sky-800",
}

function maskCpf(v: string) {
  const d = somenteDigitos(v).slice(0, 11)
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2")
}

function maskTelefone(v: string) {
  const d = somenteDigitos(v).slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function ColaboradoresView({ podeEditar, initialColaboradores, loadError }: Props) {
  const [lista, setLista] = useState(initialColaboradores)
  const [busca, setBusca] = useState("")
  const [tipo, setTipo] = useState<TipoFiltro>("todos")
  const [base, setBase] = useState("todas")
  const [status, setStatus] = useState<Status>("ativos")
  const [formOpen, setFormOpen] = useState(false)
  const [editando, setEditando] = useState<AlmoxColaborador | null>(null)
  const [novoTipo, setNovoTipo] = useState<AlmoxColaboradorTipo>("tecnico")

  const ativos = lista.filter((c) => c.ativo)
  const bases = useMemo(
    () => [...new Set(lista.map((c) => c.base).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [lista],
  )
  const supervisores = useMemo(
    () => [...new Set(lista.map((c) => c.supervisor).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [lista],
  )

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    const qDigitos = somenteDigitos(q)
    return lista.filter((c) => {
      if (status === "ativos" && !c.ativo) return false
      if (status === "inativos" && c.ativo) return false
      if (tipo !== "todos" && c.tipo !== tipo) return false
      if (base !== "todas" && c.base !== base) return false
      if (!q) return true
      return (
        [c.nome, c.funcao, c.base, c.supervisor, c.matricula, c.segmento].some((v) => v?.toLowerCase().includes(q)) ||
        (qDigitos.length >= 3 && somenteDigitos(c.cpf).includes(qDigitos))
      )
    })
  }, [lista, busca, tipo, base, status])

  function abrirNovo(t: AlmoxColaboradorTipo) {
    setEditando(null)
    setNovoTipo(t)
    setFormOpen(true)
  }

  async function excluir(c: AlmoxColaborador) {
    if (!window.confirm(`Excluir ${c.nome}? Se ele já retirou material, desative em vez de excluir.`)) return
    try {
      const res = await almoxFetch<{ colaboradores: AlmoxColaborador[] }>(`/api/almoxarifado/colaboradores/${c.id}`, { method: "DELETE" })
      setLista(res.colaboradores)
      toast({ title: "Cadastro excluído" })
    } catch (err) {
      toast({ title: "Não foi possível excluir", description: (err as Error).message, variant: "destructive" })
    }
  }

  const contagemTipo = (t: AlmoxColaboradorTipo) => ativos.filter((c) => c.tipo === t).length

  return (
    <div className="space-y-4">
      {loadError ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</div> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={HardHat} label="Técnicos ativos" value={String(contagemTipo("tecnico"))} hint="Oficiais / técnicos de rede" onClick={() => setTipo("tecnico")} active={tipo === "tecnico"} />
        <Kpi icon={UserRound} label="Auxiliares ativos" value={String(contagemTipo("auxiliar"))} hint="Auxiliares de rede" iconClass="text-sky-600" onClick={() => setTipo("auxiliar")} active={tipo === "auxiliar"} />
        <Kpi icon={MapPin} label="Bases" value={String(new Set(ativos.map((c) => c.base).filter(Boolean)).size)} hint={bases.slice(0, 3).join(", ") || "nenhuma informada"} />
        <Kpi icon={Wallet} label="Material entregue" value={formatMoeda(lista.reduce((a, c) => a + c.valorRetirado, 0))} hint="saídas ligadas aos cadastros" />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="flex rounded-lg border border-border bg-muted/40 p-0.5">
          {(["todos", "tecnico", "auxiliar"] as TipoFiltro[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTipo(t)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition",
                tipo === t ? "bg-[#E0861A] text-white shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t === "todos" ? "Todos" : t === "tecnico" ? "Técnicos" : "Auxiliares"}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, CPF, base, supervisor…" className="pl-8" />
        </div>
        <Select value={base} onValueChange={setBase}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as bases</SelectItem>
            {bases.map((b) => (
              <SelectItem key={b} value={b}>
                {b}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
          <SelectTrigger className="w-[130px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="inativos">Inativos</SelectItem>
            <SelectItem value="todos">Todos</SelectItem>
          </SelectContent>
        </Select>
        {podeEditar ? (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => abrirNovo("auxiliar")}>
              <Plus className="h-4 w-4" /> Novo auxiliar
            </Button>
            <Button className="bg-[#E0861A] text-white hover:bg-[#C47212]" onClick={() => abrirNovo("tecnico")}>
              <Plus className="h-4 w-4" /> Novo técnico
            </Button>
          </div>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead>
              <tr className="border-b border-border bg-[#2b2118] text-left text-[0.7rem] font-semibold uppercase tracking-wide text-white/90">
                <th className="px-3 py-2.5">Nome</th>
                <th className="px-3 py-2.5">Tipo</th>
                <th className="px-3 py-2.5">Função</th>
                <th className="px-3 py-2.5">Segmento</th>
                <th className="px-3 py-2.5">Base</th>
                <th className="px-3 py-2.5">Supervisor</th>
                <th className="px-3 py-2.5">Telefone</th>
                <th className="px-3 py-2.5 text-right">Retiradas</th>
                {podeEditar ? <th className="px-3 py-2.5 text-right">Ações</th> : null}
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-14 text-center text-muted-foreground">
                    {lista.length === 0
                      ? "Nenhum técnico ou auxiliar cadastrado ainda. Use “Novo técnico” ou “Novo auxiliar”."
                      : "Ninguém encontrado com esses filtros."}
                  </td>
                </tr>
              ) : (
                filtrados.map((c, i) => (
                  <tr key={c.id} className={cn("border-b border-border last:border-0 hover:bg-amber-50/50", i % 2 === 1 && "bg-muted/25", !c.ativo && "opacity-60")}>
                    <td className="px-3 py-2">
                      <p className="font-medium">
                        {c.nome}
                        {!c.ativo ? (
                          <Badge variant="outline" className="ml-2 text-[0.65rem]">
                            inativo
                          </Badge>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {c.cpf ? `CPF ${c.cpf}` : "CPF não informado"}
                        {c.matricula ? ` · Mat. ${c.matricula}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <span className={cn("inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold", TIPO_STYLE[c.tipo])}>
                        {ALMOX_COLABORADOR_TIPO_LABELS[c.tipo]}
                      </span>
                    </td>
                    <td className="px-3 py-2">{c.funcao || "—"}</td>
                    <td className="px-3 py-2">{c.segmento || "—"}</td>
                    <td className="px-3 py-2">
                      {c.base ? <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{c.base}</span> : "—"}
                    </td>
                    <td className="px-3 py-2">{c.supervisor || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2">{c.telefone || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {c.totalSaidas ? (
                        <>
                          <p className="font-semibold tabular-nums">{formatMoeda(c.valorRetirado)}</p>
                          <p className="text-xs text-muted-foreground">
                            {c.totalSaidas} saída{c.totalSaidas > 1 ? "s" : ""} · última {formatDataBR(c.ultimaRetirada)}
                          </p>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">nenhuma</span>
                      )}
                    </td>
                    {podeEditar ? (
                      <td className="whitespace-nowrap px-2 py-1.5 text-right">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Editar"
                          onClick={() => {
                            setEditando(c)
                            setFormOpen(true)
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon-sm" variant="ghost" aria-label="Excluir" className="text-muted-foreground hover:text-red-600" onClick={() => excluir(c)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          <Users className="mr-1 inline h-3.5 w-3.5" />
          {filtrados.length} de {lista.length} cadastros
        </div>
      </div>

      <ColaboradorFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        colaborador={editando}
        tipoInicial={novoTipo}
        bases={bases}
        supervisores={supervisores}
        onSaved={setLista}
      />
    </div>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  iconClass = "text-[#E0861A]",
  onClick,
  active,
}: {
  icon: typeof Users
  label: string
  value: string
  hint: string
  iconClass?: string
  onClick?: () => void
  active?: boolean
}) {
  const Comp = onClick ? "button" : "div"
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "rounded-2xl border bg-card p-4 text-left shadow-sm",
        active ? "border-[#E0861A]" : "border-border",
        onClick && "transition hover:border-[#E0861A]/60",
      )}
    >
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className={cn("h-4 w-4", iconClass)} />
        {label}
      </div>
      <p className="mt-1.5 truncate text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
    </Comp>
  )
}

function ColaboradorFormDialog({
  open,
  onOpenChange,
  colaborador,
  tipoInicial,
  bases,
  supervisores,
  onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  colaborador: AlmoxColaborador | null
  tipoInicial: AlmoxColaboradorTipo
  bases: string[]
  supervisores: string[]
  onSaved: (lista: AlmoxColaborador[]) => void
}) {
  const [tipo, setTipo] = useState<AlmoxColaboradorTipo>("tecnico")
  const [nome, setNome] = useState("")
  const [cpf, setCpf] = useState("")
  const [funcao, setFuncao] = useState("")
  const [segmento, setSegmento] = useState("")
  const [base, setBase] = useState("")
  const [supervisor, setSupervisor] = useState("")
  const [telefone, setTelefone] = useState("")
  const [email, setEmail] = useState("")
  const [matricula, setMatricula] = useState("")
  const [dataAdmissao, setDataAdmissao] = useState("")
  const [observacao, setObservacao] = useState("")
  const [ativo, setAtivo] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const c = colaborador
    const t = c?.tipo ?? tipoInicial
    setTipo(t)
    setNome(c?.nome ?? "")
    setCpf(c?.cpf ?? "")
    setFuncao(c?.funcao ?? (c ? "" : ALMOX_FUNCOES_SUGERIDAS[t][0]))
    setSegmento(c?.segmento ?? "")
    setBase(c?.base ?? "")
    setSupervisor(c?.supervisor ?? "")
    setTelefone(c?.telefone ?? "")
    setEmail(c?.email ?? "")
    setMatricula(c?.matricula ?? "")
    setDataAdmissao(c?.dataAdmissao ?? "")
    setObservacao(c?.observacao ?? "")
    setAtivo(c?.ativo ?? true)
  }, [open, colaborador, tipoInicial])

  function trocarTipo(t: AlmoxColaboradorTipo) {
    setTipo(t)
    // Troca a função sugerida junto, se ainda estiver com a sugestão do outro tipo.
    if (!funcao || ALMOX_FUNCOES_SUGERIDAS[t === "tecnico" ? "auxiliar" : "tecnico"].includes(funcao)) {
      setFuncao(ALMOX_FUNCOES_SUGERIDAS[t][0])
    }
  }

  const cpfDigitos = somenteDigitos(cpf)
  const cpfErro = cpfDigitos.length > 0 && (cpfDigitos.length < 11 || !cpfValido(cpfDigitos))

  async function salvar() {
    if (!nome.trim()) return toast({ title: "Informe o nome.", variant: "destructive" })
    if (cpfErro) return toast({ title: "CPF inválido", description: "Confira os números ou deixe em branco.", variant: "destructive" })
    setSaving(true)
    try {
      const payload = { tipo, nome, cpf, funcao, segmento, base, supervisor, telefone, email, matricula, dataAdmissao, observacao, ativo }
      const res = colaborador
        ? await almoxFetch<{ colaboradores: AlmoxColaborador[] }>(`/api/almoxarifado/colaboradores/${colaborador.id}`, { method: "PATCH", json: payload })
        : await almoxFetch<{ colaboradores: AlmoxColaborador[] }>("/api/almoxarifado/colaboradores", { method: "POST", json: payload })
      onSaved(res.colaboradores)
      onOpenChange(false)
      toast({ title: colaborador ? "Cadastro atualizado" : `${ALMOX_COLABORADOR_TIPO_LABELS[tipo]} cadastrado` })
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const basesSugeridas = [...new Set([...ALMOX_BASES_SUGERIDAS, ...bases])]

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{colaborador ? "Editar cadastro" : `Novo ${tipo === "tecnico" ? "técnico" : "auxiliar"}`}</DialogTitle>
          <DialogDescription>Esses dados aparecem nas saídas de material e no termo de responsabilidade.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          {(["tecnico", "auxiliar"] as AlmoxColaboradorTipo[]).map((t) => {
            const Icon = t === "tecnico" ? HardHat : UserRound
            const sel = tipo === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => trocarTipo(t)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition",
                  sel ? (t === "tecnico" ? "border-[#E0861A] bg-orange-50" : "border-sky-500 bg-sky-50") : "border-border hover:bg-muted/40",
                )}
              >
                <Icon className={cn("h-5 w-5", t === "tecnico" ? "text-[#E0861A]" : "text-sky-600")} />
                <span>
                  <span className="block text-sm font-semibold">{ALMOX_COLABORADOR_TIPO_LABELS[t]}</span>
                  <span className="block text-xs text-muted-foreground">{t === "tecnico" ? "Responsável pela equipe" : "Apoio ao técnico"}</span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-6">
          <Field label="Nome completo *" className="sm:col-span-4" id="col-nome">
            <Input id="col-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como no documento" />
          </Field>
          <Field label="CPF" className="sm:col-span-2" id="col-cpf" erro={cpfErro ? "CPF inválido" : undefined}>
            <Input id="col-cpf" inputMode="numeric" value={cpf} onChange={(e) => setCpf(maskCpf(e.target.value))} placeholder="000.000.000-00" aria-invalid={cpfErro || undefined} />
          </Field>

          <Field label="Função" className="sm:col-span-2" id="col-funcao">
            <Input id="col-funcao" list="almox-funcoes" value={funcao} onChange={(e) => setFuncao(e.target.value)} />
            <datalist id="almox-funcoes">
              {ALMOX_FUNCOES_SUGERIDAS[tipo].map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </Field>
          <Field label="Segmento" className="sm:col-span-2" id="col-seg">
            <Select value={segmento || "nenhum"} onValueChange={(v) => setSegmento(v === "nenhum" ? "" : v)}>
              <SelectTrigger id="col-seg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nenhum">Não informado</SelectItem>
                {ALMOX_SEGMENTOS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Base" className="sm:col-span-2" id="col-base">
            <Input id="col-base" list="almox-bases" value={base} onChange={(e) => setBase(e.target.value)} placeholder="Ex.: Vinhedo" />
            <datalist id="almox-bases">
              {basesSugeridas.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </Field>

          <Field label="Supervisor" className="sm:col-span-3" id="col-sup">
            <Input id="col-sup" list="almox-supervisores" value={supervisor} onChange={(e) => setSupervisor(e.target.value)} placeholder="Ex.: Jefferson" />
            <datalist id="almox-supervisores">
              {supervisores.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="Telefone" className="sm:col-span-3" id="col-tel">
            <Input id="col-tel" inputMode="tel" value={telefone} onChange={(e) => setTelefone(maskTelefone(e.target.value))} placeholder="(19) 90000-0000" />
          </Field>

          <Field label="E-mail" className="sm:col-span-3" id="col-email">
            <Input id="col-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Opcional" />
          </Field>
          <Field label="Matrícula" className="sm:col-span-1" id="col-mat">
            <Input id="col-mat" value={matricula} onChange={(e) => setMatricula(e.target.value)} />
          </Field>
          <Field label="Admissão" className="sm:col-span-2" id="col-adm">
            <Input id="col-adm" type="date" value={dataAdmissao} onChange={(e) => setDataAdmissao(e.target.value)} />
          </Field>

          <Field label="Observação" className="sm:col-span-6" id="col-obs">
            <Textarea id="col-obs" rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Opcional" />
          </Field>
          <div className="flex items-center gap-2 sm:col-span-6">
            <Switch id="col-ativo" checked={ativo} onCheckedChange={setAtivo} />
            <Label htmlFor="col-ativo">Ativo {ativo ? "" : "— não aparece para novas saídas"}</Label>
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

function Field({ label, id, className, erro, children }: { label: string; id: string; className?: string; erro?: string; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="flex items-center justify-between">
        {label}
        {erro ? <span className="text-xs font-normal text-red-600">{erro}</span> : null}
      </Label>
      {children}
    </div>
  )
}
