"use client"

import { useEffect, useRef, useState } from "react"
import { CheckCircle2, FileSpreadsheet, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "@/hooks/use-toast"
import { almoxFetch } from "@/components/almoxarifado/almox-api"

type Resumo = {
  materiaisNaPlanilha: number
  linhasEntrada: number
  linhasSaida: number
  lancamentos: number
  jaImportadas: number
  avisos: string[]
  materiaisCriados?: number
  materiaisAtualizados?: number
}

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onImported: () => Promise<void> | void }

/** Importa a planilha de controle atual (materiais + entradas e saídas), com conferência antes de gravar. */
export function ImportarPlanilhaDialog({ open, onOpenChange, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const [feito, setFeito] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setFile(null)
      setResumo(null)
      setFeito(false)
    }
  }, [open])

  async function enviar(arquivo: File, confirmar: boolean) {
    setBusy(true)
    try {
      const form = new FormData()
      form.append("file", arquivo)
      if (confirmar) form.append("confirmar", "1")
      const res = await almoxFetch<{ preview: boolean; resumo: Resumo }>("/api/almoxarifado/importar-planilha", { method: "POST", body: form })
      setResumo(res.resumo)
      if (confirmar) {
        setFeito(true)
        await onImported()
        toast({ title: "Planilha importada", description: `${res.resumo.lancamentos} lançamentos gravados.` })
      }
    } catch (err) {
      toast({ title: "Não foi possível importar", description: (err as Error).message, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const nada = resumo && resumo.linhasEntrada + resumo.linhasSaida === 0

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar planilha de controle</DialogTitle>
          <DialogDescription>
            Envie a planilha “Entradas e Saídas” (.xlsx). O sistema lê a aba de valores unitários (cadastro de materiais) e a aba de
            entradas e saídas. Linhas já importadas antes não entram de novo.
          </DialogDescription>
        </DialogHeader>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy || feito}
          className="flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-4 text-left transition hover:bg-amber-50 disabled:opacity-60"
        >
          <FileSpreadsheet className="h-8 w-8 shrink-0 text-[#E0861A]" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{file ? file.name : "Escolher planilha .xlsx"}</span>
            <span className="block text-xs text-muted-foreground">{file ? "Clique para trocar o arquivo" : "Ex.: VIVO - Entradas e Saídas - V2.xlsx"}</span>
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (!f) return
            setFile(f)
            setResumo(null)
            void enviar(f, false)
          }}
        />

        {busy && !resumo ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Lendo a planilha…
          </p>
        ) : null}

        {resumo ? (
          <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3 text-sm">
            {feito ? (
              <p className="flex items-center gap-2 font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Importação concluída
              </p>
            ) : (
              <p className="font-semibold">Encontrado na planilha:</p>
            )}
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
              <li>Materiais: <b>{resumo.materiaisNaPlanilha}</b></li>
              <li>Lançamentos: <b>{resumo.lancamentos}</b></li>
              <li>Linhas de entrada: <b>{resumo.linhasEntrada}</b></li>
              <li>Linhas de saída: <b>{resumo.linhasSaida}</b></li>
              {resumo.jaImportadas ? <li className="col-span-2 text-muted-foreground">{resumo.jaImportadas} linhas já estavam importadas e serão puladas.</li> : null}
              {feito && resumo.materiaisCriados != null ? (
                <li className="col-span-2 text-muted-foreground">
                  {resumo.materiaisCriados} materiais novos cadastrados
                  {resumo.materiaisAtualizados ? `, ${resumo.materiaisAtualizados} com valor unitário completado` : ""}.
                </li>
              ) : null}
            </ul>
            {resumo.avisos.length ? (
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">{resumo.avisos.length} linhas ignoradas</summary>
                <ul className="mt-1 list-disc pl-4">
                  {resumo.avisos.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </details>
            ) : null}
            {nada && !feito ? <p className="text-xs text-amber-700">Não há linhas novas para importar.</p> : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {feito ? "Fechar" : "Cancelar"}
          </Button>
          {!feito ? (
            <Button
              className="bg-[#E0861A] text-white hover:bg-[#C47212]"
              disabled={!file || !resumo || busy || Boolean(nada && resumo.materiaisNaPlanilha === 0)}
              onClick={() => file && enviar(file, true)}
            >
              {busy && resumo ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirmar importação
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
