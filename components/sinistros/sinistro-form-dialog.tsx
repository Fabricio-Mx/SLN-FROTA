"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { FileText, ImagePlus, Loader2, Paperclip, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useColaboradores } from "@/hooks/use-colaboradores"
import type { ArquivoPendente } from "@/hooks/use-sinistros"
import { useVehicles } from "@/hooks/use-vehicles"
import {
  SINISTRO_ANEXO_LABELS,
  SINISTRO_ANEXO_TIPOS,
  SINISTRO_RESPONSABILIDADE_LABELS,
  SINISTRO_STATUS_LABELS,
  SINISTRO_STATUS_ORDER,
  sinistroAnexoUrl,
  type Sinistro,
  type SinistroAnexoTipo,
  type SinistroCampos,
  type SinistroResponsabilidade,
  type SinistroStatus,
} from "@/lib/sinistros-shared"

type FormState = Omit<SinistroCampos, "valorEstimado"> & { valorEstimado: string }

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.heic,.heif"

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

function formatCpf(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11)
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2")
}

function parseMoney(value: string): number | null {
  const text = value.trim().replace(/[R$\s]/g, "")
  if (!text) return null
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function buildInitialState(record: Sinistro | null): FormState {
  return {
    status: record?.status ?? "aberto",
    dataOcorrencia: record?.dataOcorrencia ?? "",
    placa: record?.placa ?? "",
    modelo: record?.modelo ?? "",
    condutor: record?.condutor ?? "",
    local: record?.local ?? "",
    descricao: record?.descricao ?? "",
    houveVitimas: record?.houveVitimas ?? false,
    numeroBo: record?.numeroBo ?? "",
    responsabilidade: record?.responsabilidade ?? "nao_definida",
    valorEstimado: record?.valorEstimado === null || record?.valorEstimado === undefined ? "" : record.valorEstimado.toFixed(2).replace(".", ","),
    terceiroNome: record?.terceiroNome ?? "",
    terceiroCpf: record?.terceiroCpf ?? "",
    terceiroTelefone: record?.terceiroTelefone ?? "",
    terceiroCnh: record?.terceiroCnh ?? "",
    terceiroPlaca: record?.terceiroPlaca ?? "",
    terceiroVeiculo: record?.terceiroVeiculo ?? "",
    terceiroSeguradora: record?.terceiroSeguradora ?? "",
    observacoes: record?.observacoes ?? "",
  }
}

function Field({ label, htmlFor, className, children }: { label: string; htmlFor?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </Label>
      {children}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{title}</h4>
      {children}
    </section>
  )
}

function AnexoPicker({
  sinistroId,
  tipo,
  existentes,
  pendentes,
  onAdd,
  onRemovePendente,
  onRemoveExistente,
  disabled,
}: {
  sinistroId: string
  tipo: SinistroAnexoTipo
  existentes: Sinistro["anexos"]
  pendentes: ArquivoPendente[]
  onAdd: (files: File[]) => void
  onRemovePendente: (file: File) => void
  onRemoveExistente: (anexoId: string) => void
  disabled: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const Icon = tipo === "imagem" ? ImagePlus : tipo === "bo" || tipo === "avs" ? FileText : Paperclip

  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-medium text-slate-700">{SINISTRO_ANEXO_LABELS[tipo]}</div>
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => inputRef.current?.click()}>
          <Icon className="mr-1.5 h-4 w-4" />
          Anexar
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple={tipo === "imagem"}
          className="hidden"
          onChange={(event) => {
            onAdd(Array.from(event.target.files ?? []))
            event.target.value = ""
          }}
        />
      </div>

      {existentes.length + pendentes.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">Nenhum arquivo. Aceita fotos (JPG, PNG, HEIC) ou PDF.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {existentes.map((anexo) => (
            <li key={anexo.id} className="flex items-center justify-between gap-2 rounded-md bg-white px-2 py-1 text-xs">
              <a
                href={sinistroAnexoUrl(sinistroId, anexo.id)}
                target="_blank"
                rel="noreferrer"
                className="truncate text-slate-700 hover:text-emerald-700 hover:underline"
                title={anexo.nomeOriginal}
              >
                {anexo.nomeOriginal}
              </a>
              <button
                type="button"
                className="text-slate-400 hover:text-red-600 disabled:opacity-40"
                title="Remover anexo"
                disabled={disabled}
                onClick={() => onRemoveExistente(anexo.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
          {pendentes.map((item, index) => (
            <li key={`${item.file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-md bg-emerald-50 px-2 py-1 text-xs">
              <span className="truncate text-emerald-800" title={item.file.name}>
                {item.file.name} <span className="text-emerald-600">(novo)</span>
              </span>
              <button
                type="button"
                className="text-emerald-500 hover:text-red-600 disabled:opacity-40"
                title="Tirar da lista"
                disabled={disabled}
                onClick={() => onRemovePendente(item.file)}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

type SinistroFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sinistro a editar; `null` cadastra um novo. */
  record: Sinistro | null
  onSubmit: (campos: SinistroCampos, pendentes: ArquivoPendente[]) => Promise<void>
  onRemoveAnexo: (anexoId: string) => Promise<void>
}

export function SinistroFormDialog({ open, onOpenChange, record, onSubmit, onRemoveAnexo }: SinistroFormDialogProps) {
  const { vehicles } = useVehicles(open)
  const { colaboradores } = useColaboradores(open)
  const [form, setForm] = useState<FormState>(() => buildInitialState(record))
  const [pendentes, setPendentes] = useState<ArquivoPendente[]>([])
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setForm(buildInitialState(record))
      setPendentes([])
      setFormError(null)
    }
    // Só reinicia ao abrir ou trocar de sinistro; atualizações de anexos não podem apagar o que foi digitado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }))

  const handlePlaca = (value: string) => {
    const placa = value.toUpperCase().replace(/[^A-Z0-9]/g, "")
    const vehicle = vehicles.find((item) => item.placa.toUpperCase().replace(/[^A-Z0-9]/g, "") === placa)
    setForm((current) => ({ ...current, placa, modelo: vehicle && !current.modelo ? vehicle.modelo : current.modelo }))
  }

  const handleRemoveExistente = async (anexoId: string) => {
    if (!window.confirm("Remover este anexo do sinistro?")) return
    setFormError(null)
    try {
      await onRemoveAnexo(anexoId)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível remover o anexo.")
    }
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setFormError(null)

    if (!form.dataOcorrencia) return setFormError("Informe a data do sinistro.")
    if (!form.placa) return setFormError("Informe a placa do veículo.")
    if (!form.descricao.trim()) return setFormError("Descreva o que aconteceu.")

    setSaving(true)
    try {
      await onSubmit({ ...form, valorEstimado: parseMoney(form.valorEstimado) }, pendentes)
      onOpenChange(false)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível salvar o sinistro.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => !saving && onOpenChange(value)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{record ? `Editar sinistro · ${record.placa}` : "Novo sinistro"}</DialogTitle>
          <DialogDescription>
            Registre o que aconteceu, os dados do terceiro envolvido e anexe as fotos, o BO, o AVS e as CNHs do condutor e do terceiro.
          </DialogDescription>
        </DialogHeader>

        <form id="sinistro-form" onSubmit={handleSubmit} className="space-y-5">
          <Section title="Ocorrência">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Data e hora *" htmlFor="sin-data" className="sm:col-span-2">
                <Input
                  id="sin-data"
                  type="datetime-local"
                  value={form.dataOcorrencia}
                  onChange={(event) => set("dataOcorrencia", event.target.value)}
                />
              </Field>
              <Field label="Status" className="sm:col-span-2">
                <Select value={form.status} onValueChange={(value) => set("status", value as SinistroStatus)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SINISTRO_STATUS_ORDER.map((status) => (
                      <SelectItem key={status} value={status}>
                        {SINISTRO_STATUS_LABELS[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Placa do nosso veículo *" htmlFor="sin-placa">
                <Input id="sin-placa" list="sin-placas" value={form.placa} onChange={(event) => handlePlaca(event.target.value)} />
                <datalist id="sin-placas">
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.placa}>
                      {vehicle.modelo}
                    </option>
                  ))}
                </datalist>
              </Field>
              <Field label="Modelo" htmlFor="sin-modelo">
                <Input id="sin-modelo" value={form.modelo} onChange={(event) => set("modelo", event.target.value)} />
              </Field>
              <Field label="Condutor" htmlFor="sin-condutor" className="sm:col-span-2">
                <Input id="sin-condutor" list="sin-condutores" value={form.condutor} onChange={(event) => set("condutor", event.target.value)} />
                <datalist id="sin-condutores">
                  {colaboradores.map((colaborador) => (
                    <option key={colaborador.id} value={colaborador.nome} />
                  ))}
                </datalist>
              </Field>
              <Field label="Local" htmlFor="sin-local" className="sm:col-span-4">
                <Input
                  id="sin-local"
                  value={form.local}
                  onChange={(event) => set("local", event.target.value)}
                  placeholder="Rua, número, bairro, cidade"
                />
              </Field>
              <Field label="O que aconteceu *" htmlFor="sin-descricao" className="sm:col-span-4">
                <Textarea id="sin-descricao" rows={4} value={form.descricao} onChange={(event) => set("descricao", event.target.value)} />
              </Field>
              <Field label="Nº do BO" htmlFor="sin-bo">
                <Input id="sin-bo" value={form.numeroBo} onChange={(event) => set("numeroBo", event.target.value)} />
              </Field>
              <Field label="Responsabilidade">
                <Select value={form.responsabilidade} onValueChange={(value) => set("responsabilidade", value as SinistroResponsabilidade)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SINISTRO_RESPONSABILIDADE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Valor estimado do dano (R$)" htmlFor="sin-valor">
                <Input
                  id="sin-valor"
                  inputMode="decimal"
                  value={form.valorEstimado}
                  onChange={(event) => set("valorEstimado", event.target.value)}
                  placeholder="0,00"
                />
              </Field>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <Checkbox checked={form.houveVitimas} onCheckedChange={(value) => set("houveVitimas", value === true)} />
                  Houve vítimas
                </label>
              </div>
            </div>
          </Section>

          <Section title="Dados do terceiro">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Nome" htmlFor="sin-t-nome" className="sm:col-span-2">
                <Input id="sin-t-nome" value={form.terceiroNome} onChange={(event) => set("terceiroNome", event.target.value)} />
              </Field>
              <Field label="Telefone" htmlFor="sin-t-tel">
                <Input
                  id="sin-t-tel"
                  type="tel"
                  inputMode="tel"
                  value={form.terceiroTelefone}
                  onChange={(event) => set("terceiroTelefone", formatPhone(event.target.value))}
                  placeholder="(00) 00000-0000"
                />
              </Field>
              <Field label="CPF" htmlFor="sin-t-cpf">
                <Input
                  id="sin-t-cpf"
                  inputMode="numeric"
                  value={form.terceiroCpf}
                  onChange={(event) => set("terceiroCpf", formatCpf(event.target.value))}
                  placeholder="000.000.000-00"
                />
              </Field>
              <Field label="Nº da CNH" htmlFor="sin-t-cnh">
                <Input id="sin-t-cnh" value={form.terceiroCnh} onChange={(event) => set("terceiroCnh", event.target.value)} />
              </Field>
              <Field label="Placa do terceiro" htmlFor="sin-t-placa">
                <Input
                  id="sin-t-placa"
                  value={form.terceiroPlaca}
                  onChange={(event) => set("terceiroPlaca", event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                />
              </Field>
              <Field label="Veículo do terceiro" htmlFor="sin-t-veiculo">
                <Input
                  id="sin-t-veiculo"
                  value={form.terceiroVeiculo}
                  onChange={(event) => set("terceiroVeiculo", event.target.value)}
                  placeholder="Marca / modelo / cor"
                />
              </Field>
              <Field label="Seguradora do terceiro" htmlFor="sin-t-seg">
                <Input id="sin-t-seg" value={form.terceiroSeguradora} onChange={(event) => set("terceiroSeguradora", event.target.value)} />
              </Field>
            </div>
          </Section>

          <Section title="Anexos">
            <div className="grid gap-3 sm:grid-cols-2">
              {SINISTRO_ANEXO_TIPOS.map((tipo) => (
                <AnexoPicker
                  key={tipo}
                  sinistroId={record?.id ?? ""}
                  tipo={tipo}
                  disabled={saving}
                  existentes={record?.anexos.filter((anexo) => anexo.tipo === tipo) ?? []}
                  pendentes={pendentes.filter((item) => item.tipo === tipo)}
                  onAdd={(files) => setPendentes((current) => [...current, ...files.map((file) => ({ tipo, file }))])}
                  onRemovePendente={(file) => setPendentes((current) => current.filter((item) => item.file !== file))}
                  onRemoveExistente={handleRemoveExistente}
                />
              ))}
            </div>
          </Section>

          <Section title="Observações">
            <Textarea rows={3} value={form.observacoes} onChange={(event) => set("observacoes", event.target.value)} />
          </Section>

          {formError ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p> : null}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="sinistro-form" disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {saving && pendentes.length > 0 ? "Salvando e enviando anexos..." : "Salvar sinistro"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
