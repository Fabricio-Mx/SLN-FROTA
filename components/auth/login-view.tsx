"use client"

import React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { ArrowLeft, Loader2, Lock, User, Shield, ChevronRight } from "lucide-react"
import { SETOR_INFO, type Setor } from "@/lib/setores"
import { SETOR_THEME } from "@/lib/setor-theme"

const LAST_ACTIVITY_STORAGE_KEY = "app_last_activity_at"

export function LoginView({ setor }: { setor: Setor }) {
  const info = SETOR_INFO[setor]
  const theme = SETOR_THEME[setor]
  const SetorIcon = theme.icon

  const [login, setLogin] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsLoading(true)

    try {
      const { loginAction } = await import("@/app/actions/auth")
      const result = await loginAction(login, password, setor)

      if (!result.success) {
        setError(result.error || "Credenciais inválidas")
        setIsLoading(false)
        return
      }

      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()))
      router.replace(result.redirectTo || info.home)
    } catch {
      setError("Erro ao conectar. Tente novamente.")
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-[100svh] bg-[#FAFAFA] lg:h-[100svh] lg:overflow-hidden">
      {/* Lado esquerdo - Branding */}
      <div
        data-theme-preserve
        className="relative hidden overflow-hidden bg-[#0e100f] lg:flex lg:w-[54%] lg:flex-col xl:w-[55%]"
      >
        {/* Fachada SLN: grafite, juntas verticais, faixas de vidro e brilho na cor do setor */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(180deg,#1a1d1b_0%,#121413_45%,#0b0c0c_100%)]" />
          <div className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(90deg,transparent_0,transparent_119px,#ffffff_119px,#ffffff_120px)]" />
          <div className="absolute inset-x-0 top-[14%] h-14 bg-[linear-gradient(90deg,rgba(255,255,255,0.02),rgba(255,255,255,0.09)_30%,rgba(255,255,255,0.03)_55%,rgba(255,255,255,0.08)_80%,rgba(255,255,255,0.02))]" />
          <div className="absolute inset-x-0 top-[14%] h-px bg-white/15" />
          <div className="absolute inset-x-0 bottom-[16%] h-12 bg-[linear-gradient(90deg,rgba(255,255,255,0.02),rgba(255,255,255,0.07)_25%,rgba(255,255,255,0.02)_50%,rgba(255,255,255,0.06)_75%,rgba(255,255,255,0.02))]" />
          <div
            className="absolute left-1/2 top-[22%] h-[26rem] w-[34rem] -translate-x-1/2 rounded-full opacity-[0.16] blur-3xl"
            style={{ backgroundColor: theme.accent }}
          />
          <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: theme.accent }} />
        </div>

        {/* Conteudo central */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-10 py-8 xl:px-16 xl:py-10">
          <Image
            src="/images/sln-logo-dark.png"
            alt="SLN Construções e Engenharia"
            width={1000}
            height={698}
            className="mb-8 h-auto w-56 drop-shadow-[0_0_28px_rgba(139,190,47,0.25)] xl:mb-10 xl:w-72"
            priority
          />

          <div className="max-w-lg space-y-4 text-center xl:space-y-6">
            <div className="flex items-center justify-center gap-3">
              <div className="h-px w-12 bg-white/25" />
              <SetorIcon className="h-5 w-5 xl:h-6 xl:w-6" style={{ color: theme.accent }} />
              <div className="h-px w-12 bg-white/25" />
            </div>
            <h1 className="text-[2rem] font-bold leading-tight text-white xl:text-4xl">
              {info.titulo}
            </h1>
            <p className="text-base leading-relaxed text-white/60 xl:text-lg">
              {info.descricao}
            </p>

            {/* Features */}
            <div className="grid grid-cols-2 gap-3 pt-2 xl:gap-4 xl:pt-4">
              {theme.features.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 text-xs text-white/70 xl:text-sm"
                >
                  <ChevronRight className="h-4 w-4" style={{ color: theme.accent }} />
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Rodapé branding */}
        <div className="relative z-10 px-10 pb-6 text-center xl:px-16 xl:pb-8">
          <div className="mb-4 h-px bg-white/20 xl:mb-6" />
          <p className="text-xs text-white/50 xl:text-sm">
            SLN Construções e Engenharia
          </p>
        </div>
      </div>

      {/* Lado direito - Login */}
      <div className="flex min-h-[100svh] w-full flex-col bg-[#FAFAFA] lg:h-[100svh] lg:w-[46%] xl:w-[45%]">
        {/* Barra verde mobile */}
        <div className="lg:hidden h-1.5" style={{ backgroundColor: theme.accent }} />

        <div className="flex flex-1 items-center justify-center px-5 py-5 sm:px-8 sm:py-6 lg:px-8 lg:py-5 xl:px-12 xl:py-8">
          <div className="w-full max-w-[21.5rem] sm:max-w-[23rem]">
            {/* Logo mobile */}
            <div className="mb-6 flex justify-center lg:hidden sm:mb-8">
              <div data-theme-preserve className="rounded-2xl border border-gray-100 bg-white p-4 shadow-lg sm:p-5">
                <Image
                  src="/images/sln-logo.png"
                  alt="SLN"
                  width={100}
                  height={100}
                  className="h-20 w-20 object-contain sm:h-24 sm:w-24"
                  priority
                />
              </div>
            </div>

            <Link
              href="/"
              className="mb-5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-gray-500 transition-colors hover:text-gray-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Trocar setor
            </Link>

            {/* Header */}
            <div className="mb-6 sm:mb-7 lg:mb-6 xl:mb-8">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1" style={{ backgroundColor: theme.soft, color: theme.accent }}>
                <SetorIcon className="h-4 w-4" />
                <span className="text-xs font-semibold">{info.label}</span>
              </div>
              <div className="mb-2.5 flex items-center gap-2" style={{ color: theme.accent }}>
                <Shield className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                <span className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] sm:text-xs sm:tracking-widest">
                  Acesso Seguro
                </span>
              </div>
              <h2 className="mb-2 text-[1.9rem] font-bold text-gray-900 sm:text-[2.1rem] xl:text-3xl">
                Painel do Usuário
              </h2>
              <p className="text-sm text-gray-500">
                Insira suas credenciais de {info.label}
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4 sm:space-y-5">
              <div className="space-y-1.5">
                <Label
                  htmlFor="login"
                  className="text-gray-600 text-xs font-semibold uppercase tracking-wider"
                >
                  Usuário / Email
                </Label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-gray-400" />
                  <Input
                    id="login"
                    type="text"
                    placeholder="admin"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    required
                    disabled={isLoading}
                    className="h-11 rounded-xl border-gray-200 bg-white pl-11 text-sm placeholder:text-gray-300 transition-colors focus:border-gray-400 focus:ring-gray-300/40 sm:h-12"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="password"
                  className="text-gray-600 text-xs font-semibold uppercase tracking-wider"
                >
                  Senha
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-gray-400" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="Digite sua senha"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={isLoading}
                    className="h-11 rounded-xl border-gray-200 bg-white pl-11 text-sm placeholder:text-gray-300 transition-colors focus:border-gray-400 focus:ring-gray-300/40 sm:h-12"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 flex items-center gap-2.5">
                  <div className="h-2 w-2 rounded-full bg-red-400 shrink-0" />
                  {error}
                </div>
              )}

              <div className="pt-1.5 sm:pt-2">
                <Button
                  type="submit"
                  className="h-11 w-full rounded-xl text-sm font-semibold text-white shadow-lg transition-all duration-200 hover:opacity-95 hover:shadow-xl active:scale-[0.98] sm:h-12"
                  style={{ backgroundColor: theme.accent }}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Autenticando...
                    </>
                  ) : (
                    "Acessar Sistema"
                  )}
                </Button>
              </div>
            </form>

            {/* Divisor */}
            <div className="my-6 flex items-center gap-4 sm:my-7">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-xs text-gray-400">INFORMAÇÕES</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            {/* Info */}
            <div className="rounded-xl border border-gray-100 bg-white p-3.5 text-center sm:p-4">
              <p className="text-xs text-gray-500 leading-relaxed">
                O acesso a {info.label} é restrito a usuários autorizados deste setor.
                Entre em contato com o administrador para obter suas credenciais.
              </p>
            </div>
          </div>
        </div>

        {/* Copyright */}
        <div className="px-5 pb-4 text-center sm:px-8 sm:pb-5 lg:px-8 xl:px-12 xl:pb-6">
          <p className="text-xs text-gray-300">
            © {new Date().getFullYear()} SLN Construções e Engenharia
          </p>
        </div>
      </div>
    </div>
  )
}
