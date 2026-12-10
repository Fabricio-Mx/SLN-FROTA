"use client"

import Image from "next/image"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { Boxes, ChevronDown, LogOut, Menu, Shield, Users } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { SectionNav } from "@/components/dashboard/section-nav"
import { SwitchSetorItem } from "@/components/auth/switch-setor-item"
import {
  ALMOX_NAV_PALETTE_DARK,
  ALMOX_NAV_PALETTE_LIGHT,
  buildAlmoxNavGroups,
  getAlmoxSection,
  type AlmoxSection,
} from "@/components/almoxarifado/almox-nav"
import { ALMOX_ROLE_LABELS } from "@/lib/setores"
import { ROLE_LABELS } from "@/lib/auth-shared"
import type { AppUser } from "@/lib/types"
import { cn } from "@/lib/utils"

const LAST_ACTIVITY_STORAGE_KEY = "app_last_activity_at"

function roleLabel(role: AppUser["role"]): string {
  return ALMOX_ROLE_LABELS[role as keyof typeof ALMOX_ROLE_LABELS] ?? ROLE_LABELS[role] ?? role
}

type AlmoxShellProps = {
  user: AppUser
  section: AlmoxSection
  actions?: ReactNode
  children: ReactNode
}

// Moldura das paginas do Almoxarifado: mesma estrutura da frota, com a cor do setor.
export function AlmoxShell({ user, section, actions, children }: AlmoxShellProps) {
  const isMaster = user.role === "mestre"
  const meta = getAlmoxSection(section)
  const groups = buildAlmoxNavGroups(isMaster)

  return (
    <div className="flex min-h-screen bg-background">
      <AlmoxSidebar groups={groups} activeId={section} />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <AlmoxHeader user={user} groups={groups} activeId={section} />

        <main className="w-full px-4 py-3 sm:px-5 sm:py-4 lg:px-6 lg:py-5 xl:px-8 xl:py-6">
          <div className="w-full space-y-4 sm:space-y-5 lg:space-y-6">
            <div className="w-full rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5 lg:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <h2 className="flex items-center gap-2.5 text-[1.45rem] font-semibold text-foreground sm:text-[1.7rem] xl:text-[2rem]">
                    <meta.icon className="h-6 w-6 shrink-0 text-[#E0861A] sm:h-7 sm:w-7" />
                    {meta.label}
                  </h2>
                  <p className="max-w-4xl text-sm text-muted-foreground sm:text-[0.98rem]">{meta.description}</p>
                </div>
                {actions}
              </div>
            </div>

            <section className="w-full">{children}</section>
          </div>
        </main>
      </div>
    </div>
  )
}

function AlmoxSidebar({ groups, activeId }: { groups: ReturnType<typeof buildAlmoxNavGroups>; activeId: string }) {
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <div
      className="sticky top-0 z-40 hidden h-screen w-[72px] shrink-0 lg:block"
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
    >
      <aside
        data-theme-preserve
        className={cn(
          "absolute inset-y-0 left-0 flex h-screen flex-col border-r border-black/20 bg-[linear-gradient(180deg,#2b2118_0%,#1c150f_100%)] transition-[width] duration-200 ease-out",
          isExpanded ? "w-[248px] shadow-[0_18px_45px_rgba(0,0,0,0.35)] xl:w-[268px]" : "w-[72px]"
        )}
      >
        <div className={cn("flex shrink-0 items-center gap-2.5 border-b border-white/10 py-4", isExpanded ? "px-5" : "justify-center px-0")}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-1">
            <Image src="/images/sln-logo.png" alt="SLN Construções e Engenharia" width={40} height={40} className="h-full w-full object-contain" priority />
          </div>
          {isExpanded ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-extrabold leading-tight tracking-wide font-[family-name:var(--font-nunito)]">
                <span className="text-[#9ccc65]">S</span>
                <span className="text-white">ln</span>
              </p>
              <p className="truncate text-[0.68rem] leading-tight text-[#f3b766]">almoxarifado & estoque</p>
            </div>
          ) : null}
        </div>

        <div className={cn("flex-1 overflow-y-auto py-4", isExpanded ? "px-3" : "px-2")}>
          <SectionNav groups={groups} activeId={activeId} palette={ALMOX_NAV_PALETTE_DARK} tone="dark" collapsed={!isExpanded} />
        </div>

        <div className={cn("border-t border-white/10", isExpanded ? "p-3" : "p-2")}>
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5",
              isExpanded ? "px-3.5 py-3" : "justify-center px-0 py-2"
            )}
            title={isExpanded ? undefined : "Setor Almoxarifado"}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E0861A]/25 text-[#f8c98a]">
              <Boxes className="h-4 w-4" />
            </div>
            {isExpanded ? (
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight text-white">Almoxarifado</p>
                <p className="truncate text-xs leading-tight text-white/60">Controle de estoque</p>
              </div>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  )
}

function AlmoxHeader({
  user,
  groups,
  activeId,
}: {
  user: AppUser
  groups: ReturnType<typeof buildAlmoxNavGroups>
  activeId: string
}) {
  const [isNavSheetOpen, setIsNavSheetOpen] = useState(false)
  const isMaster = user.role === "mestre"
  const userInitial = (user.nome || user.email || "U").charAt(0).toUpperCase()

  const handleLogout = async () => {
    localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY)
    const { logoutAction } = await import("@/app/actions/auth")
    await logoutAction()
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card">
      <div className="h-1 bg-[linear-gradient(90deg,#E99A2C,#B9650F)]" />
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Sheet open={isNavSheetOpen} onOpenChange={setIsNavSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="shrink-0 rounded-xl shadow-sm lg:hidden" aria-label="Abrir menu de navegação">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="border-b border-border p-4">
                <SheetTitle className="flex items-center gap-2">
                  <Image src="/images/sln-logo.png" alt="SLN" width={28} height={28} className="h-7 w-7 object-contain" />
                  Almoxarifado
                </SheetTitle>
              </SheetHeader>
              <div className="overflow-y-auto p-3">
                <SectionNav groups={groups} activeId={activeId} palette={ALMOX_NAV_PALETTE_LIGHT} onNavigate={() => setIsNavSheetOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>

          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">Almoxarifado & Estoque</h1>
            <p className="truncate text-xs text-muted-foreground sm:text-sm">Controle de materiais das equipes de campo</p>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex cursor-pointer items-center gap-2 rounded-2xl border border-border bg-card px-2.5 py-1.5 shadow-sm transition-colors hover:bg-muted sm:gap-3 sm:px-3 sm:py-2">
              <Avatar className="h-8 w-8 ring-2 ring-[#f6dcb5] sm:h-9 sm:w-9">
                <AvatarImage src={user.avatarUrl || undefined} alt={user.nome || "Usuário"} className="object-cover" />
                <AvatarFallback className="bg-[#E0861A] text-sm font-bold text-white">{userInitial}</AvatarFallback>
              </Avatar>
              <div className="hidden flex-col items-start gap-0.5 md:flex">
                <span className="text-sm font-medium leading-tight text-foreground">{user.nome || "Usuário"}</span>
                <Badge variant="outline" className="h-4 border-[#f6dcb5] bg-[#fff5e8] px-1.5 py-0 text-[10px] text-[#9a5a0c]">
                  {isMaster && <Shield className="mr-0.5 h-2.5 w-2.5" />}
                  {roleLabel(user.role)}
                </Badge>
              </div>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <div className="border-b border-border px-4 py-3">
              <p className="text-sm font-semibold">{user.nome || "Usuário"}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
              <p className="text-xs text-muted-foreground">
                {roleLabel(user.role)} · Almoxarifado
              </p>
            </div>
            {isMaster ? (
              <>
                <SwitchSetorItem destino="frota" />
                <DropdownMenuItem asChild>
                  <Link href="/admin/usuarios" className="flex cursor-pointer items-center gap-2">
                    <Users className="h-4 w-4" />
                    Gerenciar Usuários
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuItem onClick={handleLogout} className="flex cursor-pointer items-center gap-2 text-destructive">
              <LogOut className="h-4 w-4" />
              Sair do Sistema
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
