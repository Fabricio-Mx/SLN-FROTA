import Link from "next/link"
import type { ReactNode } from "react"
import { ArrowRight, type LucideIcon } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

// Blocos visuais dos painéis (Frota e Almoxarifado): cartão de gráfico, estado vazio, "ver tudo" e ranking.

export function moedaCurta(v: number) {
  if (Math.abs(v) >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`
  if (Math.abs(v) >= 1_000) return `R$ ${(v / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
  return `R$ ${Math.round(v).toLocaleString("pt-BR")}`
}

export function BiCard({
  icon: Icon,
  iconColor,
  title,
  description,
  action,
  className,
  children,
}: {
  icon: LucideIcon
  iconColor: string
  title: string
  description: ReactNode
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={cn("overflow-hidden rounded-[1.6rem] border-border shadow-sm", className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="min-w-0 space-y-1">
          <CardTitle className="flex items-center gap-2 text-base text-slate-900">
            <Icon className="h-4.5 w-4.5 shrink-0" style={{ color: iconColor }} />
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

export function BiEmpty({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-[220px] items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground", className)}>
      {children}
    </div>
  )
}

export function BiSeeAll({ href, color, label = "Ver tudo" }: { href: string; color: string; label?: string }) {
  return (
    <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold hover:underline" style={{ color }}>
      {label} <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  )
}

/** Barra horizontal simples (lista ranqueada), mais legível que gráfico quando os nomes são longos. */
export function BiRanking({
  itens,
  cor,
  formatar,
}: {
  itens: { nome: string; valor: number; extra?: string }[]
  cor: string
  formatar: (v: number) => string
}) {
  const max = Math.max(...itens.map((i) => i.valor), 1)
  return (
    <ol className="space-y-2.5">
      {itens.map((item, idx) => (
        <li key={item.nome} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-[0.8rem]">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="w-4 shrink-0 text-right text-[0.7rem] font-bold text-slate-400">{idx + 1}</span>
              <span className="truncate font-medium text-slate-700" title={item.nome}>
                {item.nome}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatar(item.valor)}</span>
          </div>
          <div className="ml-6 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${Math.max((item.valor / max) * 100, 2)}%`, backgroundColor: cor }} />
          </div>
          {item.extra ? <p className="ml-6 text-[0.7rem] text-slate-500">{item.extra}</p> : null}
        </li>
      ))}
    </ol>
  )
}
