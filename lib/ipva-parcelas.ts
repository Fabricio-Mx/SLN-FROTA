// Calendário de parcelas do IPVA (pago antes do licenciamento) por final de placa.
//
// SP: cada final de placa vence no mesmo dia de janeiro a maio (1ª a 5ª parcela). Quando o dia cai em
// fim de semana ou feriado bancário, vence no próximo dia útil. A Sefaz-SP publica um decreto por ano;
// ao sair o calendário de um ano novo, acrescente-o em IPVA_SP_DIA_POR_FINAL.

/** Dia do vencimento por final de placa, por exercício. Fonte 2027: Decreto SP nº 70.960/2026. */
const IPVA_SP_DIA_POR_FINAL: Record<number, Record<number, number>> = {
  2027: { 1: 11, 2: 12, 3: 13, 4: 14, 5: 15, 6: 18, 7: 19, 8: 20, 9: 21, 0: 22 },
}

const IPVA_SP_MESES = [1, 2, 3, 4, 5]

// Feriados nacionais e carnaval (sem expediente bancário) entre janeiro e maio. Formato YYYY-MM-DD.
const FERIADOS_BANCARIOS = new Set([
  "2027-01-01",
  "2027-02-08",
  "2027-02-09",
  "2027-03-26",
  "2027-04-21",
  "2027-05-01",
])

export type IpvaParcela = {
  numero: number
  vencimento: Date
  /** Vencimento original antes de ser adiado por fim de semana/feriado. */
  adiadoDe: Date | null
  situacao: "passada" | "proxima" | "futura"
}

export type IpvaParcelas =
  | { disponivel: true; exercicio: number; parcelas: IpvaParcela[] }
  | { disponivel: false; mensagem: string }

function isoDate(value: Date): string {
  const m = String(value.getMonth() + 1).padStart(2, "0")
  const d = String(value.getDate()).padStart(2, "0")
  return `${value.getFullYear()}-${m}-${d}`
}

function proximoDiaUtil(value: Date): Date {
  const date = new Date(value)
  while (date.getDay() === 0 || date.getDay() === 6 || FERIADOS_BANCARIOS.has(isoDate(date))) {
    date.setDate(date.getDate() + 1)
  }
  return date
}

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

function montarParcelas(exercicio: number, dia: number, hoje: Date): IpvaParcela[] {
  const base = IPVA_SP_MESES.map((mes, index) => {
    const original = new Date(exercicio, mes - 1, dia)
    const vencimento = proximoDiaUtil(original)
    return { numero: index + 1, vencimento, adiadoDe: vencimento.getTime() === original.getTime() ? null : original }
  })

  const proxima = base.find((item) => item.vencimento >= hoje)
  return base.map((item) => ({
    ...item,
    situacao: item.vencimento < hoje ? "passada" : item === proxima ? "proxima" : "futura",
  }))
}

/**
 * Parcelas do IPVA do exercício em andamento (ou do próximo, se as do ano atual já passaram).
 * Hoje só há calendário de SP; outras UFs retornam indisponível.
 */
export function getIpvaParcelas(placa: string, uf: string | null | undefined, hojeInput: Date = new Date()): IpvaParcelas {
  if (uf && uf !== "SP") return { disponivel: false, mensagem: `Calendário de parcelas não cadastrado para ${uf}` }

  const finalPlaca = Number(placa.replace(/[^A-Za-z0-9]/g, "").slice(-1))
  if (!Number.isInteger(finalPlaca)) return { disponivel: false, mensagem: "Final da placa inválido" }

  const hoje = startOfDay(hojeInput)
  const anoAtual = hoje.getFullYear()

  for (const exercicio of [anoAtual, anoAtual + 1]) {
    const calendario = IPVA_SP_DIA_POR_FINAL[exercicio]
    if (!calendario) continue
    const parcelas = montarParcelas(exercicio, calendario[finalPlaca], hoje)
    // Mostra o ano atual enquanto houver parcela por vencer; depois passa para o próximo.
    if (exercicio === anoAtual + 1 || parcelas.some((item) => item.situacao !== "passada")) {
      return { disponivel: true, exercicio, parcelas }
    }
  }

  return { disponivel: false, mensagem: `Calendário do IPVA ${anoAtual + 1} ainda não cadastrado` }
}
