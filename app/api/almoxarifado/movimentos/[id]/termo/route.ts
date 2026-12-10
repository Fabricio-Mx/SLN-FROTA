import { NextResponse } from "next/server"
import { AlmoxError, getColaborador, getMovimento } from "@/lib/almox-storage"
import { gerarTermoMaterialPdf } from "@/lib/almox-termo-pdf"
import { nomeUsuario, withAlmoxSession } from "../../../_shared"

export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

/** PDF do termo de responsabilidade de uma saída (`?download=1` para baixar). */
export async function GET(req: Request, { params }: Ctx) {
  return withAlmoxSession(false, async (session) => {
    const { id } = await params
    const movimento = await getMovimento(id)
    if (!movimento) throw new AlmoxError("Saída não encontrada.", 404)
    if (movimento.tipo !== "saida") throw new AlmoxError("O termo só é gerado para saídas de material.")

    const colaborador = movimento.colaboradorId ? await getColaborador(movimento.colaboradorId) : null
    const pdf = await gerarTermoMaterialPdf({
      movimento,
      colaboradorNome: colaborador?.nome ?? movimento.responsavel,
      colaboradorCpf: colaborador?.cpf ?? null,
      colaboradorFuncao: colaborador?.funcao ?? null,
      entreguePor: nomeUsuario(session),
    })

    const nome = (colaborador?.nome ?? movimento.responsavel ?? "material").normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_")
    const fileName = `Termo_${nome}_${movimento.data}.pdf`
    const disposition = new URL(req.url).searchParams.get("download") === "1" ? "attachment" : "inline"
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    })
  })
}
