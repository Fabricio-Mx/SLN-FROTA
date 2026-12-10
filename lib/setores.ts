// Setores do sistema. Cada login pertence a um setor; so o perfil mestre entra nos dois.
// Pode ser importado no cliente e no servidor.

export type Setor = "frota" | "almoxarifado"

export const SETORES: Setor[] = ["frota", "almoxarifado"]

export const SETOR_INFO: Record<Setor, { label: string; titulo: string; descricao: string; home: string }> = {
  frota: {
    label: "Frota",
    titulo: "Sistema de Gestão de Frota",
    descricao: "Controle completo de veículos, colaboradores e operações logísticas.",
    home: "/dashboard",
  },
  almoxarifado: {
    label: "Almoxarifado & Estoque",
    titulo: "Almoxarifado & Estoque",
    descricao: "Entradas, saídas e requisições de material para as equipes de campo.",
    home: "/almoxarifado",
  },
}

export function isSetor(value: unknown): value is Setor {
  return value === "frota" || value === "almoxarifado"
}

// Le o setor gravado no app_metadata do usuario (so o servidor consegue alterar).
// Usuarios antigos, criados antes da divisao, nao tem setor e pertencem a frota.
export function setorFromMetadata(appMetadata: Record<string, unknown> | null | undefined): Setor {
  const value = appMetadata?.setor
  return isSetor(value) ? value : "frota"
}

// Perfis disponiveis em cada setor (o mestre fica fora: ele acessa todos).
export const ALMOX_ROLES = ["administrativo", "consulta"] as const

export const ALMOX_ROLE_LABELS: Record<(typeof ALMOX_ROLES)[number], string> = {
  administrativo: "Almoxarife",
  consulta: "Consulta",
}

export const ALMOX_ROLE_DESCRIPTIONS: Record<(typeof ALMOX_ROLES)[number], string> = {
  administrativo: "Cadastra materiais, registra entradas, saídas, requisições e inventário.",
  consulta: "Apenas visualiza o estoque, as movimentações e os relatórios.",
}

export function isRoleValidaParaSetor(role: string, setor: Setor): boolean {
  if (role === "mestre") return true
  if (setor === "almoxarifado") return (ALMOX_ROLES as readonly string[]).includes(role)
  return true
}
