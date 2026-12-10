"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, FileCode2, FileText, Loader2, Paperclip, Plus, Trash2, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { toast } from "@/hooks/use-toast"
import { MaterialPicker } from "@/components/almoxarifado/material-picker"
import { almoxFetch } from "@/components/almoxarifado/almox-api"
import {
  ALMOX_ANEXO_MAX_BYTES,
  ALMOX_DESTINOS_SUGERIDOS,
  formatMoeda,
  formatQtd,
  hojeISO,
  type AlmoxColaborador,
  type AlmoxMaterial,
  type AlmoxMovimento,
  type AlmoxMovimentoTipo,
} from "@/lib/almox-shared"
import { cn } from "@/lib/utils"

type ItemForm = { key: string; materialId: string; quantidade: string; valorUnitario: string }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  tipo: AlmoxMovimentoTipo
  materiais: AlmoxMaterial[]
  colaboradores?: AlmoxColaborador[]
  movimento: AlmoxMovimento | null
  sugestoesDestino: string[]
  sugestoesResponsavel: string[]
  onSaved: (movimento: AlmoxMovimento) => void
}

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.xml,application/pdf,image/*,application/xml,text/xml"
let keySeq = 0
const novaKey = () => `i${++keySeq}`
const novoItem = (): ItemForm => ({ key: novaKey(), materialId: "", quantidade: "", valorUnitario: "" })

function parseNum(v: string): number | null {
  const s = v.trim()
  if (!s) return null
  // "1.234,56" (padrão BR) ou "2.5" (ponto decimal).
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s)
  return Number.isFinite(n) ? n : null
}

function numToInput(n: number | null | undefined): string {
  return n == null ? "" : String(n).replace(".", ",")
}

export function MovimentoDialog({
  open,
  onOpenChange,
  tipo,
  materiais,
  colaboradores = [],
  movimento,
  sugestoesDestino,
  sugestoesResponsavel,
  onSaved,
}: Props) {
  const isEntrada = tipo === "entrada"
  const [data, setData] = useState(hojeISO())
  const [nf, setNf] = useState("")
  const [destino, setDestino] = useState("")
  const [responsavel, setResponsavel] = useState("")
  const [colaboradorId, setColaboradorId] = useState("")
  const [observacao, setObservacao] = useState("")
  const [itens, setItens] = useState<ItemForm[]>([novoItem()])
  const [arquivos, setArquivos] = useState<File[]>([])
  const [anexosAtuais, setAnexosAtuais] = useState<AlmoxMovimento["anexos"]>([])
  const [saving, setSaving] = useState(false)
  const [tentouSalvar, setTentouSalvar] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setTentouSalvar(false)
    setArquivos([])
    if (movimento) {
      setData(movimento.data)
      setNf(movimento.nfNumero ?? "")
      setDestino(movimento.destino ?? "")
      setResponsavel(movimento.responsavel ?? "")
      setColaboradorId(movimento.colaboradorId ?? "")
      setObservacao(movimento.observacao ?? "")
      setAnexosAtuais(movimento.anexos)
      setItens(
        movimento.itens.map((item) => ({
          key: novaKey(),
          materialId: item.materialId,
          quantidade: numToInput(item.quantidade),
          valorUnitario: numToInput(item.valorUnitario),
        })),
      )
    } else {
      setData(hojeISO())
      setNf("")
      setDestino("")
      setResponsavel("")
      setColaboradorId("")
      setObservacao("")
      setAnexosAtuais([])
      setItens([novoItem()])
    }
  }, [open, movimento])

  const materialPorId = useMemo(() => new Map(materiais.map((m) => [m.id, m])), [materiais])

  // Saída: confere se a quantidade pedida cabe no saldo (somando o que este lançamento já tinha tirado).
  const faltas = useMemo(() => {
    if (isEntrada) return new Map<string, number>()
    const pedido = new Map<string, number>()
    for (const item of itens) {
      const qtd = parseNum(item.quantidade)
      if (item.materialId && qtd) pedido.set(item.materialId, (pedido.get(item.materialId) ?? 0) + qtd)
    }
    const result = new Map<string, number>()
    for (const [materialId, qtd] of pedido) {
      const material = materialPorId.get(materialId)
      if (!material) continue
      const jaRetirado = movimento?.itens.filter((i) => i.materialId === materialId).reduce((a, i) => a + i.quantidade, 0) ?? 0
      const disponivel = material.saldo + jaRetirado
      if (qtd > disponivel) result.set(materialId, disponivel)
    }
    return result
  }, [isEntrada, itens, materialPorId, movimento])

  const total = itens.reduce((acc, item) => acc + (parseNum(item.quantidade) ?? 0) * (parseNum(item.valorUnitario) ?? 0), 0)

  function updateItem(key: string, patch: Partial<ItemForm>) {
    setItens((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)))
  }

  function addArquivos(files: FileList | null) {
    if (!files) return
    const aceitos: File[] = []
    for (const file of Array.from(files)) {
      if (file.size > ALMOX_ANEXO_MAX_BYTES) {
        toast({ title: "Arquivo grande demais", description: `"${file.name}" passa de 4 MB.`, variant: "destructive" })
      } else {
        aceitos.push(file)
      }
    }
    setArquivos((prev) => [...prev, ...aceitos])
  }

  async function removerAnexoAtual(anexoId: string) {
    if (!movimento) return
    try {
      const res = await almoxFetch<{ movimento: AlmoxMovimento }>(
        `/api/almoxarifado/movimentos/${movimento.id}/anexos?anexo=${encodeURIComponent(anexoId)}`,
        { method: "DELETE" },
      )
      setAnexosAtuais(res.movimento.anexos)
      onSaved(res.movimento)
    } catch (err) {
      toast({ title: "Não foi possível remover", description: (err as Error).message, variant: "destructive" })
    }
  }

  const itensValidos = itens.filter((item) => item.materialId || item.quantidade)
  const itemInvalido = (item: ItemForm) => !item.materialId || !(parseNum(item.quantidade)! > 0)

  async function salvar(gerarTermo = false) {
    setTentouSalvar(true)
    if (!data) return toast({ title: "Informe a data.", variant: "destructive" })
    if (!isEntrada && !destino.trim()) return toast({ title: "Informe o destino da saída.", variant: "destructive" })
    if (itensValidos.length === 0 || itensValidos.some(itemInvalido)) {
      return toast({ title: "Confira os itens", description: "Escolha o material e uma quantidade maior que zero.", variant: "destructive" })
    }

    // A aba do termo é aberta já no clique; abrir depois do salvamento seria bloqueado pelo navegador.
    const janelaTermo = gerarTermo ? window.open("", "_blank") : null
    setSaving(true)
    try {
      const payload = {
        tipo,
        data,
        nfNumero: nf,
        destino: isEntrada ? null : destino,
        responsavel: isEntrada ? null : responsavel,
        colaboradorId: isEntrada ? null : colaboradorId || null,
        observacao,
        itens: itensValidos.map((item) => ({
          materialId: item.materialId,
          quantidade: parseNum(item.quantidade),
          valorUnitario: parseNum(item.valorUnitario),
        })),
      }
      const res = movimento
        ? await almoxFetch<{ movimento: AlmoxMovimento }>(`/api/almoxarifado/movimentos/${movimento.id}`, { method: "PUT", json: payload })
        : await almoxFetch<{ movimento: AlmoxMovimento }>("/api/almoxarifado/movimentos", { method: "POST", json: payload })

      let salvo = res.movimento
      const falhas: string[] = []
      for (const file of arquivos) {
        const form = new FormData()
        form.append("file", file)
        try {
          const up = await almoxFetch<{ movimento: AlmoxMovimento }>(`/api/almoxarifado/movimentos/${salvo.id}/anexos`, {
            method: "POST",
            body: form,
          })
          salvo = up.movimento
        } catch (err) {
          falhas.push(`${file.name}: ${(err as Error).message}`)
        }
      }

      if (janelaTermo) janelaTermo.location.href = `/api/almoxarifado/movimentos/${salvo.id}/termo`
      onSaved(salvo)
      onOpenChange(false)
      toast({
        title: movimento ? "Lançamento atualizado" : isEntrada ? "Entrada registrada" : "Saída registrada",
        description: falhas.length ? `O lançamento foi salvo, mas houve erro nos anexos: ${falhas.join("; ")}` : undefined,
        variant: falhas.length ? "destructive" : undefined,
      })
    } catch (err) {
      janelaTermo?.close()
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const destinos = [...new Set([...ALMOX_DESTINOS_SUGERIDOS, ...sugestoesDestino])]

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {movimento ? "Editar " : "Nova "}
            {isEntrada ? "entrada de material" : "saída de material"}
          </DialogTitle>
          <DialogDescription>
            {isEntrada
              ? "Registre o material que chegou ao estoque, com o número da nota fiscal."
              : "Registre o material entregue para a base ou equipe de campo."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="mov-data">Data *</Label>
            <Input id="mov-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          {isEntrada ? (
            <div className="space-y-1.5">
              <Label htmlFor="mov-nf">Nº da nota fiscal</Label>
              <Input id="mov-nf" value={nf} onChange={(e) => setNf(e.target.value)} placeholder="Ex.: 4978841071" />
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="mov-destino">Destino (base / motivo) *</Label>
                <Input
                  id="mov-destino"
                  list="almox-destinos"
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Ex.: Vinhedo"
                  aria-invalid={tentouSalvar && !destino.trim() ? true : undefined}
                />
                <datalist id="almox-destinos">
                  {destinos.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mov-resp">Retirado por</Label>
                <Select
                  value={colaboradorId || "outro"}
                  onValueChange={(v) => {
                    if (v === "outro") {
                      setColaboradorId("")
                      return
                    }
                    const c = colaboradores.find((x) => x.id === v)
                    setColaboradorId(v)
                    setResponsavel(c?.nome ?? "")
                    if (c?.base && !destino.trim()) setDestino(c.base)
                  }}
                >
                  <SelectTrigger id="mov-resp" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="outro">Outra pessoa</SelectItem>
                    {(["tecnico", "auxiliar"] as const).map((t) => {
                      const grupo = colaboradores.filter((c) => c.tipo === t && (c.ativo || c.id === colaboradorId))
                      if (grupo.length === 0) return null
                      return (
                        <SelectGroup key={t}>
                          <SelectLabel>{t === "tecnico" ? "Técnicos" : "Auxiliares"}</SelectLabel>
                          {grupo.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.nome}
                              {c.base ? <span className="text-muted-foreground"> · {c.base}</span> : null}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )
                    })}
                  </SelectContent>
                </Select>
                {!colaboradorId ? (
                  <>
                    <Input
                      list="almox-responsaveis"
                      value={responsavel}
                      onChange={(e) => setResponsavel(e.target.value)}
                      placeholder="Nome de quem retirou"
                      aria-label="Nome de quem retirou"
                    />
                    <datalist id="almox-responsaveis">
                      {sugestoesResponsavel.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </>
                ) : null}
              </div>
            </>
          )}
          <div className={cn("space-y-1.5", isEntrada ? "sm:col-span-2" : "sm:col-span-1")}>
            <Label htmlFor="mov-obs">Observação</Label>
            <Input id="mov-obs" value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Opcional" />
          </div>
        </div>

        {/* Itens */}
        <div className="rounded-xl border border-border">
          <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2">
            <p className="text-sm font-semibold">Materiais ({itensValidos.length})</p>
            <Button type="button" size="sm" variant="ghost" onClick={() => setItens((prev) => [...prev, novoItem()])}>
              <Plus className="h-4 w-4" /> Adicionar item
            </Button>
          </div>
          <div className="hidden grid-cols-[minmax(0,1fr)_96px_120px_110px_36px] gap-2 px-3 pt-2 text-xs font-medium text-muted-foreground sm:grid">
            <span>Material</span>
            <span>Quantidade</span>
            <span>Valor unit. (R$)</span>
            <span className="text-right">Total</span>
            <span />
          </div>
          <div className="space-y-2 p-3">
            {itens.map((item) => {
              const material = materialPorId.get(item.materialId)
              const falta = faltas.get(item.materialId)
              const subtotal = (parseNum(item.quantidade) ?? 0) * (parseNum(item.valorUnitario) ?? 0)
              return (
                <div key={item.key} className="space-y-1">
                  <div className="grid grid-cols-[minmax(0,1fr)_36px] gap-2 sm:grid-cols-[minmax(0,1fr)_96px_120px_110px_36px] sm:items-center">
                    <div className="col-span-2 sm:col-span-1">
                      <MaterialPicker
                        materiais={materiais}
                        value={item.materialId}
                        invalid={tentouSalvar && !item.materialId}
                        onChange={(m) =>
                          updateItem(item.key, {
                            materialId: m.id,
                            // Trocar o material sempre traz o valor unitário do novo material.
                            valorUnitario: m.id === item.materialId ? item.valorUnitario : numToInput(m.valorUnitario),
                          })
                        }
                      />
                    </div>
                    <div className="relative">
                      <Input
                        inputMode="decimal"
                        value={item.quantidade}
                        onChange={(e) => updateItem(item.key, { quantidade: e.target.value })}
                        placeholder="Qtd"
                        className="pr-9"
                        aria-invalid={tentouSalvar && !(parseNum(item.quantidade)! > 0) ? true : undefined}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[0.7rem] text-muted-foreground">
                        {material?.unidade ?? ""}
                      </span>
                    </div>
                    <Input
                      inputMode="decimal"
                      value={item.valorUnitario}
                      onChange={(e) => updateItem(item.key, { valorUnitario: e.target.value })}
                      placeholder="0,00"
                    />
                    <span className="text-right text-sm tabular-nums">{subtotal ? formatMoeda(subtotal) : "—"}</span>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-red-600"
                      onClick={() => setItens((prev) => (prev.length > 1 ? prev.filter((i) => i.key !== item.key) : [novoItem()]))}
                      aria-label="Remover item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {material && !isEntrada ? (
                    <p className={cn("pl-1 text-xs", falta !== undefined ? "font-medium text-red-600" : "text-muted-foreground")}>
                      {falta !== undefined ? (
                        <>
                          <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                          Saldo insuficiente: disponível {formatQtd(falta)} {material.unidade}
                        </>
                      ) : (
                        <>
                          Saldo em estoque: {formatQtd(material.saldo)} {material.unidade}
                        </>
                      )}
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>
          <div className="flex justify-end border-t border-border px-3 py-2 text-sm">
            Valor total: <span className="ml-2 font-semibold tabular-nums">{formatMoeda(total)}</span>
          </div>
        </div>

        {faltas.size > 0 ? (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Algum item está saindo com quantidade maior que o saldo registrado. Dá para salvar assim, mas o estoque ficará negativo
            até a entrada correspondente ser lançada.
          </p>
        ) : null}

        {/* Anexos */}
        <div className="rounded-xl border border-dashed border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">{isEntrada ? "Nota fiscal" : "Documentos"}</p>
              <p className="text-xs text-muted-foreground">
                {isEntrada ? "Anexe a nota em PDF/foto ou o arquivo XML." : "Anexe a requisição ou o termo assinado."} Até 4 MB por arquivo; fica
                guardado no Drive.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <Paperclip className="h-4 w-4" /> Anexar arquivo
              </Button>
              {isEntrada ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0}>
                      <Button type="button" size="sm" variant="outline" disabled>
                        <FileCode2 className="h-4 w-4" /> Preencher pelo XML
                        <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[0.65rem]">
                          em breve
                        </Badge>
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    Vai ler o XML da NF-e e preencher todos os itens de uma vez. Será ativado depois de analisarmos um XML real dos
                    seus fornecedores.
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                addArquivos(e.target.files)
                e.target.value = ""
              }}
            />
          </div>

          {anexosAtuais.length > 0 || arquivos.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {anexosAtuais.map((anexo) => (
                <li key={anexo.id} className="flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1.5 text-sm">
                  {anexo.tipo === "xml" ? <FileCode2 className="h-4 w-4 text-sky-600" /> : <FileText className="h-4 w-4 text-[#E0861A]" />}
                  <a
                    href={`/api/almoxarifado/movimentos/${movimento?.id}/anexos?anexo=${anexo.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {anexo.nomeOriginal}
                  </a>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-red-600"
                    onClick={() => removerAnexoAtual(anexo.id)}
                    aria-label="Remover anexo"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </li>
              ))}
              {arquivos.map((file, index) => (
                <li key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-md bg-amber-50 px-2 py-1.5 text-sm">
                  <Paperclip className="h-4 w-4 text-[#E0861A]" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <span className="text-xs text-muted-foreground">será enviado ao salvar</span>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-red-600"
                    onClick={() => setArquivos((prev) => prev.filter((_, i) => i !== index))}
                    aria-label="Tirar arquivo"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          {!isEntrada ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => salvar(true)}
              disabled={saving}
              className="border-[#E0861A] text-[#C47212] hover:bg-orange-50 hover:text-[#C47212]"
            >
              <FileText className="h-4 w-4" />
              {movimento ? "Salvar e gerar termo" : "Registrar e gerar termo"}
            </Button>
          ) : null}
          <Button type="button" onClick={() => salvar()} disabled={saving} className="bg-[#E0861A] text-white hover:bg-[#C47212]">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {movimento ? "Salvar alterações" : isEntrada ? "Registrar entrada" : "Registrar saída"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
