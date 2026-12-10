import { Boxes, Car, type LucideIcon } from "lucide-react"
import type { Setor } from "@/lib/setores"

// Identidade visual de cada setor nas telas de entrada.
export const SETOR_THEME: Record<
  Setor,
  {
    icon: LucideIcon
    accent: string
    accentHover: string
    gradient: string
    soft: string
    /** Tom claro do setor para textos/etiquetas sobre fundo escuro. */
    light: string
    features: string[]
  }
> = {
  frota: {
    icon: Car,
    accent: "#7CB342",
    accentHover: "#689F38",
    gradient: "linear-gradient(135deg,#7CB342 0%,#558B2F 100%)",
    soft: "#f1f8e9",
    light: "#CDE8A4",
    features: ["Frota Veicular", "Multas e Sinistros", "Combustível", "Documentos"],
  },
  almoxarifado: {
    icon: Boxes,
    accent: "#E0861A",
    accentHover: "#C47212",
    gradient: "linear-gradient(135deg,#E99A2C 0%,#B9650F 100%)",
    soft: "#fff5e8",
    light: "#FFD49A",
    features: ["Materiais", "Entradas e Saídas", "Requisições", "Inventário"],
  },
}
