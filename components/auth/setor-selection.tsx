import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ShieldCheck } from "lucide-react"
import { SETORES, SETOR_INFO } from "@/lib/setores"
import { SETOR_THEME } from "@/lib/setor-theme"

// Primeira tela do sistema: a pessoa escolhe o setor e so depois informa o login.
// Visual inspirado na fachada da SLN: grafite escuro, faixas de vidro e o verde da marca.
export function SetorSelection() {
  return (
    <div
      data-theme-preserve
      className="relative flex min-h-[100svh] flex-col overflow-hidden bg-[#0e100f] text-white"
    >
      {/* Fachada: paineis escuros, juntas verticais e faixas de vidro */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#1a1d1b_0%,#121413_45%,#0b0c0c_100%)]" />
        <div className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(90deg,transparent_0,transparent_119px,#ffffff_119px,#ffffff_120px)]" />
        <div className="absolute inset-x-0 top-[17%] h-14 bg-[linear-gradient(90deg,rgba(255,255,255,0.02),rgba(255,255,255,0.09)_30%,rgba(255,255,255,0.03)_55%,rgba(255,255,255,0.08)_80%,rgba(255,255,255,0.02))] sm:h-16" />
        <div className="absolute inset-x-0 top-[17%] h-px bg-white/15" />
        <div className="absolute inset-x-0 bottom-[19%] h-12 bg-[linear-gradient(90deg,rgba(255,255,255,0.02),rgba(255,255,255,0.07)_25%,rgba(255,255,255,0.02)_50%,rgba(255,255,255,0.06)_75%,rgba(255,255,255,0.02))] sm:h-14" />
        <div className="absolute inset-x-0 bottom-[19%] h-px bg-white/10" />
        <div className="absolute left-1/2 top-[-12rem] h-[30rem] w-[46rem] -translate-x-1/2 rounded-full bg-[#8bbe2f]/[0.13] blur-3xl lg:left-[26%]" />
        <div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#8bbe2f,#b6dd5f,#8bbe2f)]" />
      </div>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-10">
        {/* Marca */}
        <section className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <Image
            src="/images/sln-logo-dark.png"
            alt="SLN Construções e Engenharia"
            width={1000}
            height={698}
            priority
            className="h-auto w-44 drop-shadow-[0_0_28px_rgba(139,190,47,0.25)] sm:w-56 lg:w-72 xl:w-80"
          />

          <div className="mt-6 flex items-center gap-3 lg:mt-9">
            <span className="h-px w-8 bg-[#8bbe2f]" />
            <span className="text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-[#a9d356]">
              Sistema de Gestão
            </span>
          </div>
          <h1 className="mt-3 max-w-md text-2xl font-bold leading-tight sm:text-3xl xl:text-[2.4rem]">
            Escolha o setor que você quer acessar
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/80 sm:text-base">
            Cada área da SLN com o seu painel, seus dados e seus acessos.
          </p>
        </section>

        {/* Setores */}
        <section className="flex flex-col gap-4">
          {SETORES.map((setor) => {
            const info = SETOR_INFO[setor]
            const theme = SETOR_THEME[setor]
            const Icon = theme.icon

            return (
              <Link
                key={setor}
                href={`/auth/login?setor=${setor}`}
                className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 outline-none backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:bg-white/[0.07] hover:shadow-[0_18px_40px_-18px_var(--accent)] focus-visible:border-[var(--accent)] sm:gap-5 sm:p-5"
                style={{ ["--accent" as string]: theme.accent }}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 w-1 opacity-80 transition-opacity group-hover:opacity-100"
                  style={{ backgroundColor: theme.accent }}
                />
                <span
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl sm:h-16 sm:w-16"
                  style={{ backgroundColor: `${theme.accent}22`, color: theme.accent, boxShadow: `inset 0 0 0 1px ${theme.accent}55` }}
                >
                  <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-white/70">Setor</span>
                  <span className="block text-lg font-bold leading-tight sm:text-xl">{info.label}</span>
                  <span className="mt-1 block text-[0.8rem] leading-relaxed text-white/85 sm:text-sm">{info.descricao}</span>
                  <span className="mt-2.5 flex flex-wrap gap-1.5">
                    {theme.features.map((feature) => (
                      <span
                        key={feature}
                        className="rounded-md border px-2 py-0.5 text-[0.72rem] font-semibold"
                        style={{
                          color: theme.light,
                          backgroundColor: `${theme.accent}26`,
                          borderColor: `${theme.accent}66`,
                        }}
                      >
                        {feature}
                      </span>
                    ))}
                  </span>
                </span>

                <span
                  className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-transform group-hover:translate-x-1 sm:flex"
                  style={{ backgroundColor: theme.accent }}
                >
                  <ArrowRight className="h-5 w-5" />
                </span>
              </Link>
            )
          })}

          <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed text-white/75">
            <ShieldCheck className="mt-px h-4 w-4 shrink-0 text-[#8bbe2f]" />
            Cada login tem acesso somente ao seu setor. Para obter acesso, fale com o administrador do sistema.
          </p>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/5 py-4 text-center text-xs text-white/60">
        © {new Date().getFullYear()} SLN Construções e Engenharia
      </footer>
    </div>
  )
}
