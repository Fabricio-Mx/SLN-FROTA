"use client"

import { useState } from "react"
import { FileSpreadsheet, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import type { AlmoxMaterial, AlmoxMovimento } from "@/lib/almox-shared"

type Props = {
  materiais: AlmoxMaterial[]
  entradas: AlmoxMovimento[]
  saidas: AlmoxMovimento[]
  usuarioNome?: string | null
}

/** Baixa o relatório de estoque em Excel (painel BI + abas) com os dados já carregados na página. */
export function AlmoxReportButton({ materiais, entradas, saidas, usuarioNome }: Props) {
  const [gerando, setGerando] = useState(false)

  async function gerar() {
    setGerando(true)
    try {
      const { downloadAlmoxReport } = await import("@/lib/almox-report-export")
      await downloadAlmoxReport({ materiais, entradas, saidas, geradoPor: usuarioNome })
      toast({ title: "Relatório gerado", description: "O arquivo Excel foi baixado." })
    } catch (err) {
      toast({ title: "Não foi possível gerar o relatório", description: (err as Error).message, variant: "destructive" })
    } finally {
      setGerando(false)
    }
  }

  return (
    <Button
      variant="outline"
      onClick={gerar}
      disabled={gerando || materiais.length === 0}
      className="gap-2 border-[#7CB342]/60 text-[#4d7f1f] hover:bg-[#7CB342]/10 hover:text-[#4d7f1f]"
    >
      {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
      {gerando ? "Gerando relatório…" : "Exportar relatório"}
    </Button>
  )
}
