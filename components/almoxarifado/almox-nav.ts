import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardCheck,
  ClipboardList,
  HardHat,
  LayoutDashboard,
  PackageSearch,
  UserCog,
  type LucideIcon,
} from "lucide-react"
import type { SectionNavGroup, SectionNavPalette } from "@/components/dashboard/section-nav"

export type AlmoxSection =
  | "painel"
  | "materiais"
  | "colaboradores"
  | "entradas"
  | "saidas"
  | "requisicoes"
  | "inventario"

export type AlmoxSectionItem = {
  id: AlmoxSection
  href: string
  label: string
  description: string
  icon: LucideIcon
}

export const ALMOX_SECTIONS: AlmoxSectionItem[] = [
  {
    id: "painel",
    href: "/almoxarifado",
    label: "Dashboard",
    description: "Saldo do estoque, movimentações do mês e materiais abaixo do mínimo.",
    icon: LayoutDashboard,
  },
  {
    id: "materiais",
    href: "/almoxarifado/materiais",
    label: "Materiais",
    description: "Cadastro de materiais com código, descrição, unidade, valor unitário e estoque mínimo.",
    icon: PackageSearch,
  },
  {
    id: "colaboradores",
    href: "/almoxarifado/colaboradores",
    label: "Técnicos e Auxiliares",
    description: "Cadastro dos colaboradores que retiram material: técnicos, auxiliares e supervisores.",
    icon: HardHat,
  },
  {
    id: "entradas",
    href: "/almoxarifado/entradas",
    label: "Entrada de Materiais",
    description: "Recebimento de material com nota fiscal, quantidades e valores.",
    icon: ArrowDownToLine,
  },
  {
    id: "saidas",
    href: "/almoxarifado/saidas",
    label: "Saída de Materiais",
    description: "Saída de material para as equipes, com termo de responsabilidade do técnico.",
    icon: ArrowUpFromLine,
  },
  {
    id: "requisicoes",
    href: "/almoxarifado/requisicoes",
    label: "Requisição",
    description: "Pedidos de material por obra e ordem de serviço, com aprovação e atendimento.",
    icon: ClipboardList,
  },
  {
    id: "inventario",
    href: "/almoxarifado/inventario",
    label: "Inventário",
    description: "Contagem física do estoque e ajuste das diferenças.",
    icon: ClipboardCheck,
  },
]

export function getAlmoxSection(id: AlmoxSection): AlmoxSectionItem {
  return ALMOX_SECTIONS.find((section) => section.id === id) ?? ALMOX_SECTIONS[0]
}

export function buildAlmoxNavGroups(isMaster: boolean): SectionNavGroup[] {
  const groups: SectionNavGroup[] = [
    { items: ALMOX_SECTIONS.filter((s) => s.id === "painel") },
    { title: "Cadastros", items: ALMOX_SECTIONS.filter((s) => s.id === "materiais" || s.id === "colaboradores") },
    {
      title: "Movimentação",
      items: ALMOX_SECTIONS.filter((s) => ["entradas", "saidas", "requisicoes", "inventario"].includes(s.id)),
    },
  ]

  if (isMaster) {
    groups.push({
      title: "Configurações",
      items: [{ id: "usuarios", label: "Usuários", icon: UserCog, href: "/admin/usuarios" }],
    })
  }

  return groups
}

const ALMOX_DARK_COLORS = {
  active: "border-transparent bg-[#E0861A] text-white hover:bg-[#ec9630]",
  inactive: "border-transparent bg-transparent text-white/75 hover:bg-white/10 hover:text-white",
}

const ALMOX_LIGHT_COLORS = {
  active: "border-[#E0861A] bg-[#E0861A] text-white hover:bg-[#C47212] hover:border-[#C47212]",
  inactive: "border-transparent bg-transparent text-[#8a5410] hover:bg-[#fff5e8] hover:border-[#f6dcb5]",
}

const NAV_IDS = [...ALMOX_SECTIONS.map((s) => s.id), "usuarios"]

export const ALMOX_NAV_PALETTE_DARK: SectionNavPalette = Object.fromEntries(NAV_IDS.map((id) => [id, ALMOX_DARK_COLORS]))
export const ALMOX_NAV_PALETTE_LIGHT: SectionNavPalette = Object.fromEntries(NAV_IDS.map((id) => [id, ALMOX_LIGHT_COLORS]))
