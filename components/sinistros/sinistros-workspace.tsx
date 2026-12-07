"use client"

import { useMemo, useState, type ReactNode } from "react"
import { Camera, Download, Eye, FileText, Loader2, Pencil, Phone, Plus, Search, Trash2, TriangleAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SinistroFormDialog } from "@/components/sinistros/sinistro-form-dialog"
import { toast } from "@/hooks/use-toast"
import { useSinistros, type ArquivoPendente } from "@/hooks/use-sinistros"
import {
  SINISTRO_ANEXO_LABELS,
  SINISTRO_ANEXO_TIPOS,
  SINISTRO_RESPONSABILIDADE_LABELS,
  SINISTRO_STATUS_LABELS,
  SINISTRO_STATUS_ORDER,
  sinistroAnexoUrl,
  type Sinistro,
  type SinistroCampos,
  type SinistroStatus,
} from "@/lib/sinistros-shared"
import { cn } from "@/lib/utils"

const STATUS_STYLES: Record<SinistroStatus, string> = {
  aberto: "border-red-200 bg-red-50 text-red-700",
  em_andamento: "border-amber-200 bg-amber-50 text-amber-700",
  acionado_seguro: "border-sky-200 bg-sky-50 text-sky-700",
  finalizado: "border-emerald-200 bg-emerald-50 text-emerald-700",
}

function formatDateTime(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/)
  if (!match) return value || "—"
  const [, y, m, d, hh, mm] = match
  return hh ? `${d}/${m}/${y} ${hh}:${mm}` : `${d}/${m}/${y}`
}

function formatCurrency(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

function whatsappLink(phone: string): string | null {
  const digits = phone.replace(/\D/g, "")
  return digits.length >= 10 ? `https://wa.me/55${digits}` : null
}

function StatusBadge({ status }: { status: SinistroStatus }) {
  return (
    <Badge variant="outline" className={cn("font-medium", STATUS_STYLES[status])}>
      {SINISTRO_STATUS_LABELS[status]}
    </Badge>
  )
}

function SummaryCard({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className={cn("rounded-2xl border p-4 shadow-sm", className)}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-sm font-medium opacity-80">{label}</div>
    </div>
  )
}

function Info({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="whitespace-pre-wrap text-sm text-slate-800">{value || "—"}</div>
    </div>
  )
}

function SinistroDetailDialog({ sinistro, onOpenChange }: { sinistro: Sinistro | null; onOpenChange: (open: boolean) => void }) {
  const whatsapp = sinistro ? whatsappLink(sinistro.terceiroTelefone) : null

  return (
    <Dialog open={!!sinistro} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        {sinistro ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                Sinistro · {sinistro.placa} <StatusBadge status={sinistro.status} />
              </DialogTitle>
              <DialogDescription>
                Registrado em {formatDateTime(sinistro.criadoEm.slice(0, 16))}
                {sinistro.criadoPor ? ` por ${sinistro.criadoPor}` : ""}
                {sinistro.editadoEm ? ` · editado em ${formatDateTime(sinistro.editadoEm.slice(0, 16))}` : ""}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              <section className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-3">
                <Info label="Data e hora" value={formatDateTime(sinistro.dataOcorrencia)} />
                <Info label="Veículo" value={[sinistro.placa, sinistro.modelo].filter(Boolean).join(" · ")} />
                <Info label="Condutor" value={sinistro.condutor} />
                <Info label="Local" value={sinistro.local} className="sm:col-span-3" />
                <Info label="O que aconteceu" value={sinistro.descricao} className="sm:col-span-3" />
                <Info label="Nº do BO" value={sinistro.numeroBo} />
                <Info label="Responsabilidade" value={SINISTRO_RESPONSABILIDADE_LABELS[sinistro.responsabilidade]} />
                <Info label="Valor estimado" value={formatCurrency(sinistro.valorEstimado)} />
                <Info label="Houve vítimas" value={sinistro.houveVitimas ? "Sim" : "Não"} />
              </section>

              <section className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Terceiro</h4>
                <div className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-3">
                  <Info label="Nome" value={sinistro.terceiroNome} />
                  <Info
                    label="Telefone"
                    value={
                      sinistro.terceiroTelefone ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <a href={`tel:${sinistro.terceiroTelefone.replace(/\D/g, "")}`} className="text-emerald-700 hover:underline">
                            {sinistro.terceiroTelefone}
                          </a>
                          {whatsapp ? (
                            <a href={whatsapp} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline">
                              WhatsApp
                            </a>
                          ) : null}
                        </span>
                      ) : null
                    }
                  />
                  <Info label="CPF" value={sinistro.terceiroCpf} />
                  <Info label="Nº da CNH" value={sinistro.terceiroCnh} />
                  <Info label="Veículo" value={[sinistro.terceiroPlaca, sinistro.terceiroVeiculo].filter(Boolean).join(" · ")} />
                  <Info label="Seguradora" value={sinistro.terceiroSeguradora} />
                </div>
              </section>

              {SINISTRO_ANEXO_TIPOS.map((tipo) => {
                const anexos = sinistro.anexos.filter((anexo) => anexo.tipo === tipo)
                return (
                  <section key={tipo} className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      {SINISTRO_ANEXO_LABELS[tipo]} ({anexos.length})
                    </h4>
                    {anexos.length === 0 ? (
                      <p className="text-sm text-slate-500">Nenhum arquivo anexado.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {anexos.map((anexo) => {
                          const url = sinistroAnexoUrl(sinistro.id, anexo.id)
                          const isPreviewable = /^image\/(jpeg|png|webp)$/.test(anexo.mimeType)
                          return (
                            <div key={anexo.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                              <a href={url} target="_blank" rel="noreferrer" className="block aspect-[4/3] bg-slate-100">
                                {isPreviewable ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={url} alt={anexo.nomeOriginal} loading="lazy" className="h-full w-full object-cover" />
                                ) : (
                                  <div className="flex h-full flex-col items-center justify-center gap-1 text-slate-500">
                                    <FileText className="h-8 w-8" />
                                    <span className="text-xs">{anexo.mimeType === "application/pdf" ? "PDF" : "Arquivo"}</span>
                                  </div>
                                )}
                              </a>
                              <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                                <span className="truncate text-xs text-slate-600" title={anexo.nomeOriginal}>
                                  {anexo.nomeOriginal}
                                </span>
                                <a href={sinistroAnexoUrl(sinistro.id, anexo.id, true)} title="Baixar" className="text-slate-400 hover:text-slate-700">
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </section>
                )
              })}

              {sinistro.observacoes ? <Info label="Observações" value={sinistro.observacoes} /> : null}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function SinistrosWorkspace({ canManage }: { canManage: boolean }) {
  const { sinistros, warning, error, isLoading, saveSinistro, deleteSinistro, uploadAnexos, removeAnexo } = useSinistros()
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<SinistroStatus | "todos">("todos")
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Busca pelo id para que a tela reflita na hora os anexos adicionados/removidos.
  const editing = useMemo(() => sinistros.find((item) => item.id === editingId) ?? null, [sinistros, editingId])
  const viewing = useMemo(() => sinistros.find((item) => item.id === viewingId) ?? null, [sinistros, viewingId])

  const counts = useMemo(() => {
    const result: Record<SinistroStatus, number> = { aberto: 0, em_andamento: 0, acionado_seguro: 0, finalizado: 0 }
    for (const item of sinistros) result[item.status] += 1
    return result
  }, [sinistros])

  const filtered = useMemo(() => {
    const term = normalize(search.trim())
    return sinistros
      .filter((item) => statusFilter === "todos" || item.status === statusFilter)
      .filter((item) => {
        if (!term) return true
        return normalize(
          [item.placa, item.modelo, item.condutor, item.local, item.numeroBo, item.terceiroNome, item.terceiroPlaca, item.terceiroTelefone].join(" "),
        ).includes(term)
      })
      .sort((a, b) => b.dataOcorrencia.localeCompare(a.dataOcorrencia))
  }, [sinistros, search, statusFilter])

  const openNew = () => {
    setEditingId(null)
    setFormOpen(true)
  }

  const openEdit = (id: string) => {
    setEditingId(id)
    setFormOpen(true)
  }

  const handleSubmit = async (campos: SinistroCampos, pendentes: ArquivoPendente[]) => {
    const saved = await saveSinistro(campos, editingId ?? undefined)
    // Depois de criado, o formulário passa a editar o mesmo sinistro (evita duplicar se o envio de anexos falhar).
    setEditingId(saved.id)

    let driveError = saved.driveError
    if (pendentes.length > 0) {
      const upload = await uploadAnexos(saved.id, pendentes)
      driveError = driveError ?? upload.driveError
      if (upload.erros.length > 0) {
        toast({
          title: "Sinistro salvo, mas alguns anexos falharam",
          description: upload.erros.join(" "),
          variant: "destructive",
        })
        return
      }
    }

    if (driveError) {
      toast({ title: "Salvo apenas localmente", description: driveError, variant: "destructive" })
    } else {
      toast({ title: editingId ? "Sinistro atualizado" : "Sinistro registrado" })
    }
  }

  const handleDelete = async (sinistro: Sinistro) => {
    if (!window.confirm(`Excluir o sinistro do veículo ${sinistro.placa} de ${formatDateTime(sinistro.dataOcorrencia)}?`)) return
    setDeletingId(sinistro.id)
    try {
      await deleteSinistro(sinistro.id)
      toast({ title: "Sinistro excluído" })
    } catch (err) {
      toast({ title: "Falha ao excluir", description: err instanceof Error ? err.message : "Erro desconhecido", variant: "destructive" })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SummaryCard label="Abertos" value={counts.aberto} className="border-red-200 bg-red-50/70 text-red-800" />
        <SummaryCard label="Em andamento" value={counts.em_andamento} className="border-amber-200 bg-amber-50/70 text-amber-800" />
        <SummaryCard label="Acionado seguro" value={counts.acionado_seguro} className="border-sky-200 bg-sky-50/70 text-sky-800" />
        <SummaryCard label="Finalizados" value={counts.finalizado} className="border-emerald-200 bg-emerald-50/70 text-emerald-800" />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por placa, condutor, terceiro, telefone ou BO"
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as SinistroStatus | "todos")}>
            <SelectTrigger className="md:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {SINISTRO_STATUS_ORDER.map((status) => (
                <SelectItem key={status} value={status}>
                  {SINISTRO_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canManage ? (
            <Button onClick={openNew} className="bg-[#7CB342] text-white hover:bg-[#6d9d39]">
              <Plus className="mr-1.5 h-4 w-4" />
              Novo sinistro
            </Button>
          ) : null}
        </div>

        {warning ? <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">{warning}</p> : null}
        {error ? <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

        <div className="mt-4 space-y-2">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando sinistros...
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-slate-500">
              <TriangleAlert className="h-8 w-8 text-slate-300" />
              {sinistros.length === 0 ? "Nenhum sinistro registrado ainda." : "Nenhum sinistro encontrado com esses filtros."}
            </div>
          ) : (
            filtered.map((item) => {
              const fotos = item.anexos.filter((anexo) => anexo.tipo === "imagem").length
              const tem = (tipo: string) => item.anexos.some((anexo) => anexo.tipo === tipo)
              const documentos = [
                { label: "BO", ok: tem("bo") },
                { label: "AVS", ok: tem("avs") },
                { label: "CNH condutor", ok: tem("cnh_condutor") },
                { label: "CNH terceiro", ok: tem("cnh_terceiro") },
              ]
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 transition-colors hover:bg-slate-50 md:flex-row md:items-center"
                >
                  <button type="button" className="flex-1 text-left" onClick={() => setViewingId(item.id)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{item.placa}</span>
                      {item.modelo ? <span className="text-sm text-slate-500">{item.modelo}</span> : null}
                      <StatusBadge status={item.status} />
                      {item.houveVitimas ? (
                        <Badge variant="outline" className="border-red-300 bg-red-100 text-red-800">
                          Com vítimas
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-1 text-sm text-slate-600">
                      {formatDateTime(item.dataOcorrencia)}
                      {item.condutor ? ` · ${item.condutor}` : ""}
                      {item.local ? ` · ${item.local}` : ""}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>Terceiro: {item.terceiroNome || "—"}</span>
                      {item.terceiroTelefone ? (
                        <span className="flex items-center gap-1">
                          <Phone className="h-3 w-3" /> {item.terceiroTelefone}
                        </span>
                      ) : null}
                      <span className="flex items-center gap-1">
                        <Camera className="h-3 w-3" /> {fotos} foto{fotos === 1 ? "" : "s"}
                      </span>
                      {documentos.map((doc) => (
                        <span key={doc.label} className={doc.ok ? "text-emerald-700" : ""} title={doc.ok ? "Anexado" : "Pendente"}>
                          {doc.ok ? "✓" : "○"} {doc.label}
                        </span>
                      ))}
                    </div>
                  </button>
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setViewingId(item.id)} title="Ver detalhes">
                      <Eye className="h-4 w-4" />
                    </Button>
                    {canManage ? (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(item.id)} title="Editar">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          disabled={deletingId === item.id}
                          onClick={() => handleDelete(item)}
                          title="Excluir"
                        >
                          {deletingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      <SinistroFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        record={editing}
        onSubmit={handleSubmit}
        onRemoveAnexo={async (anexoId) => {
          if (editingId) await removeAnexo(editingId, anexoId)
        }}
      />
      <SinistroDetailDialog sinistro={viewing} onOpenChange={(open) => !open && setViewingId(null)} />
    </div>
  )
}
