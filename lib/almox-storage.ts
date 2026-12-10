import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  describeDriveError,
  ensureFolder,
  getDriveClients,
  getDriveRootFolderId,
  readDriveFileContent,
  upsertBinaryFile,
} from "@/lib/google-drive"
import {
  cpfValido,
  formatCpf,
  formatTelefone,
  normalizarCodigo,
  somenteDigitos,
  type AlmoxColaborador,
  type AlmoxColaboradorInput,
  type AlmoxColaboradorTipo,
  type AlmoxAnexo,
  type AlmoxMaterial,
  type AlmoxMaterialInput,
  type AlmoxMovimento,
  type AlmoxMovimentoInput,
  type AlmoxMovimentoTipo,
} from "@/lib/almox-shared"

// Dados do Almoxarifado ficam no Supabase; os arquivos (notas, XML) no Drive, pasta "almoxarifado/notas".
const DRIVE_FOLDER = "almoxarifado"
const ANEXOS_FOLDER = "notas"
const LOCAL_ANEXOS_DIR = path.join(process.cwd(), "data", "almoxarifado", "notas")
const PAGE = 1000

export class AlmoxError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

type MaterialRow = {
  id: string
  codigo: string
  descricao: string
  unidade: string
  categoria: string | null
  valor_unitario: number | string | null
  estoque_minimo: number | string
  ativo: boolean
}

type EstoqueRow = { material_id: string; total_entradas: number | string; total_saidas: number | string; saldo: number | string }

type MovimentoRow = {
  id: string
  tipo: AlmoxMovimentoTipo
  data: string
  nf_numero: string | null
  destino: string | null
  responsavel: string | null
  colaborador_id: string | null
  almox_colaboradores: { nome: string } | null
  observacao: string | null
  anexos: AlmoxAnexo[] | null
  origem: AlmoxMovimento["origem"]
  created_by: string | null
  created_at: string
  almox_movimento_itens: {
    id: string
    material_id: string
    quantidade: number | string
    valor_unitario: number | string | null
    created_at: string
    almox_materiais: { codigo: string; descricao: string; unidade: string } | null
  }[]
}

const num = (v: number | string | null | undefined): number => (v == null || v === "" ? 0 : Number(v))
const numOrNull = (v: number | string | null | undefined): number | null => (v == null || v === "" ? null : Number(v))

function db() {
  return createAdminClient()
}

function failOn(error: { message: string; code?: string } | null, contexto: string) {
  if (!error) return
  if (error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message)) {
    // Situação esperada até o script 029 ser rodado: a tela já mostra o aviso, sem alarme no console.
    console.warn(`[almox] ${contexto}: tabelas do Almoxarifado ainda não criadas (rode scripts/029 e 030).`)
    throw new AlmoxError(
      "As tabelas do Almoxarifado ainda não existem no banco. Rode os scripts 029_create_almoxarifado_tables.sql e 030_create_almox_colaboradores.sql no Supabase.",
      500,
    )
  }
  console.error(`[almox] ${contexto}: ${error.code ?? ""} ${error.message}`)
  if (error.code === "23505") throw new AlmoxError("Já existe um material com esse código.", 409)
  if (error.code === "23503") throw new AlmoxError("Esse material já tem movimentações e não pode ser excluído. Desative-o.", 409)
  throw new AlmoxError(error.message || "Erro no banco de dados.", 500)
}

async function selectAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>, contexto: string) {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1)
    failOn(error, contexto)
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) break
  }
  return rows
}

// ---------- Materiais ----------

export async function listMateriais(): Promise<AlmoxMaterial[]> {
  const supabase = db()
  const [materiais, estoque] = await Promise.all([
    selectAll<MaterialRow>((a, b) => supabase.from("almox_materiais").select("*").order("descricao").range(a, b), "listar materiais"),
    selectAll<EstoqueRow>((a, b) => supabase.from("almox_estoque").select("*").range(a, b), "listar estoque"),
  ])
  const saldoPorMaterial = new Map(estoque.map((row) => [row.material_id, row]))

  return materiais.map((row) => {
    const e = saldoPorMaterial.get(row.id)
    return {
      id: row.id,
      codigo: row.codigo,
      descricao: row.descricao,
      unidade: row.unidade,
      categoria: row.categoria,
      valorUnitario: numOrNull(row.valor_unitario),
      estoqueMinimo: num(row.estoque_minimo),
      ativo: row.ativo,
      totalEntradas: num(e?.total_entradas),
      totalSaidas: num(e?.total_saidas),
      saldo: num(e?.saldo),
    }
  })
}

function materialRowFromInput(input: AlmoxMaterialInput) {
  const codigo = normalizarCodigo(input.codigo ?? "")
  const descricao = (input.descricao ?? "").trim()
  if (!codigo) throw new AlmoxError("Informe o código do material.")
  if (!descricao) throw new AlmoxError("Informe a descrição do material.")
  const valor = input.valorUnitario == null || Number.isNaN(Number(input.valorUnitario)) ? null : Number(input.valorUnitario)
  if (valor != null && valor < 0) throw new AlmoxError("O valor unitário não pode ser negativo.")
  const minimo = Number(input.estoqueMinimo ?? 0)
  return {
    codigo,
    descricao: descricao.toUpperCase(),
    unidade: (input.unidade || "UN").trim().toUpperCase(),
    categoria: input.categoria?.trim() || null,
    valor_unitario: valor,
    estoque_minimo: Number.isFinite(minimo) && minimo > 0 ? minimo : 0,
    ativo: input.ativo ?? true,
  }
}

export async function createMaterial(input: AlmoxMaterialInput) {
  const { data, error } = await db().from("almox_materiais").insert(materialRowFromInput(input)).select("id").single()
  failOn(error, "criar material")
  return data!.id as string
}

export async function updateMaterial(id: string, input: AlmoxMaterialInput) {
  const { error, count } = await db()
    .from("almox_materiais")
    .update({ ...materialRowFromInput(input), updated_at: new Date().toISOString() }, { count: "exact" })
    .eq("id", id)
  failOn(error, "editar material")
  if (!count) throw new AlmoxError("Material não encontrado.", 404)
}

export async function deleteMaterial(id: string) {
  const { error } = await db().from("almox_materiais").delete().eq("id", id)
  failOn(error, "excluir material")
}

/** Cria os materiais que ainda não existem (pelo código) e devolve o mapa código → id de todos. */
export async function upsertMateriaisPorCodigo(lista: AlmoxMaterialInput[]) {
  const supabase = db()
  const existentes = await selectAll<{ id: string; codigo: string; valor_unitario: number | null }>(
    (a, b) => supabase.from("almox_materiais").select("id, codigo, valor_unitario").range(a, b),
    "listar códigos",
  )
  const porCodigo = new Map(existentes.map((row) => [normalizarCodigo(row.codigo), row]))
  const novos = new Map<string, ReturnType<typeof materialRowFromInput>>()
  let atualizados = 0

  for (const input of lista) {
    const row = materialRowFromInput(input)
    const atual = porCodigo.get(row.codigo)
    if (atual) {
      // Só completa o valor unitário que estiver vazio no cadastro.
      if (atual.valor_unitario == null && row.valor_unitario != null) {
        const { error } = await supabase.from("almox_materiais").update({ valor_unitario: row.valor_unitario }).eq("id", atual.id)
        failOn(error, "atualizar valor")
        atual.valor_unitario = row.valor_unitario
        atualizados++
      }
    } else if (!novos.has(row.codigo)) {
      novos.set(row.codigo, row)
    }
  }

  if (novos.size > 0) {
    const { data, error } = await supabase.from("almox_materiais").insert([...novos.values()]).select("id, codigo, valor_unitario")
    failOn(error, "importar materiais")
    for (const row of data ?? []) porCodigo.set(normalizarCodigo(row.codigo), row)
  }

  return { idPorCodigo: new Map([...porCodigo].map(([codigo, row]) => [codigo, row.id])), criados: novos.size, atualizados }
}

// ---------- Movimentações ----------

function mapMovimento(row: MovimentoRow): AlmoxMovimento {
  return {
    id: row.id,
    tipo: row.tipo,
    data: row.data,
    nfNumero: row.nf_numero,
    destino: row.destino,
    responsavel: row.responsavel,
    colaboradorId: row.colaborador_id,
    colaboradorNome: row.almox_colaboradores?.nome ?? null,
    observacao: row.observacao,
    anexos: Array.isArray(row.anexos) ? row.anexos : [],
    origem: row.origem,
    createdBy: row.created_by,
    createdAt: row.created_at,
    itens: [...(row.almox_movimento_itens ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((item) => ({
        id: item.id,
        materialId: item.material_id,
        codigo: item.almox_materiais?.codigo ?? "?",
        descricao: item.almox_materiais?.descricao ?? "Material removido",
        unidade: item.almox_materiais?.unidade ?? "UN",
        quantidade: num(item.quantidade),
        valorUnitario: numOrNull(item.valor_unitario),
      })),
  }
}

const MOVIMENTO_SELECT =
  "id, tipo, data, nf_numero, destino, responsavel, colaborador_id, almox_colaboradores(nome), observacao, anexos, origem, created_by, created_at, almox_movimento_itens(id, material_id, quantidade, valor_unitario, created_at, almox_materiais(codigo, descricao, unidade))"

export async function listMovimentos(tipo: AlmoxMovimentoTipo): Promise<AlmoxMovimento[]> {
  const supabase = db()
  const rows = await selectAll<MovimentoRow>(
    (a, b) =>
      supabase
        .from("almox_movimentos")
        .select(MOVIMENTO_SELECT)
        .eq("tipo", tipo)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .range(a, b) as unknown as PromiseLike<{ data: MovimentoRow[] | null; error: { message: string; code?: string } | null }>,
    "listar movimentações",
  )
  return rows.map(mapMovimento)
}

export async function getMovimento(id: string): Promise<AlmoxMovimento | null> {
  const { data, error } = await db().from("almox_movimentos").select(MOVIMENTO_SELECT).eq("id", id).maybeSingle()
  failOn(error, "buscar movimentação")
  return data ? mapMovimento(data as unknown as MovimentoRow) : null
}

function validarMovimento(input: AlmoxMovimentoInput) {
  if (input.tipo !== "entrada" && input.tipo !== "saida") throw new AlmoxError("Tipo de movimentação inválido.")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.data ?? "")) throw new AlmoxError("Informe a data.")
  const itens = (input.itens ?? []).filter((item) => item.materialId)
  if (itens.length === 0) throw new AlmoxError("Adicione ao menos um material.")
  for (const item of itens) {
    const qtd = Number(item.quantidade)
    if (!Number.isFinite(qtd) || qtd <= 0) throw new AlmoxError("Todas as quantidades precisam ser maiores que zero.")
    if (item.valorUnitario != null && Number(item.valorUnitario) < 0) throw new AlmoxError("Valor unitário não pode ser negativo.")
  }
  if (input.tipo === "saida" && !input.destino?.trim()) throw new AlmoxError("Informe o destino da saída (base ou motivo).")
  return itens
}

export async function salvarMovimento(
  id: string | null,
  input: AlmoxMovimentoInput & { origem?: AlmoxMovimento["origem"] },
  usuario: string,
  importKeys?: (string | null)[],
) {
  const itens = validarMovimento(input)
  const { data, error } = await db().rpc("almox_salvar_movimento", {
    p_id: id,
    p_mov: {
      tipo: input.tipo,
      data: input.data,
      nf_numero: input.nfNumero?.trim() ?? "",
      destino: input.destino?.trim() ?? "",
      responsavel: input.responsavel?.trim() ?? "",
      colaborador_id: input.tipo === "saida" ? (input.colaboradorId ?? "") : "",
      observacao: input.observacao?.trim() ?? "",
      origem: input.origem ?? "manual",
    },
    p_itens: itens.map((item, index) => ({
      material_id: item.materialId,
      quantidade: Number(item.quantidade),
      valor_unitario: item.valorUnitario == null || Number.isNaN(Number(item.valorUnitario)) ? "" : Number(item.valorUnitario),
      import_key: importKeys?.[index] ?? "",
    })),
    p_usuario: usuario,
  })
  if (error && /n[aã]o encontrado/i.test(error.message)) throw new AlmoxError("Lançamento não encontrado.", 404)
  if (error?.code === "23503") throw new AlmoxError("Material ou colaborador não encontrado. Recarregue a página.", 409)
  failOn(error, "salvar movimentação")
  return data as string
}

export async function deleteMovimento(id: string) {
  const { error, count } = await db().from("almox_movimentos").delete({ count: "exact" }).eq("id", id)
  failOn(error, "excluir movimentação")
  if (!count) throw new AlmoxError("Lançamento não encontrado.", 404)
}

export async function setAnexos(id: string, anexos: AlmoxAnexo[]) {
  const { error } = await db().from("almox_movimentos").update({ anexos, updated_at: new Date().toISOString() }).eq("id", id)
  failOn(error, "salvar anexos")
}

export async function importKeysExistentes(keys: string[]) {
  const existentes = new Set<string>()
  const supabase = db()
  for (let i = 0; i < keys.length; i += 200) {
    const { data, error } = await supabase.from("almox_movimento_itens").select("import_key").in("import_key", keys.slice(i, i + 200))
    failOn(error, "conferir importação")
    for (const row of data ?? []) if (row.import_key) existentes.add(row.import_key)
  }
  return existentes
}

// ---------- Técnicos e Auxiliares ----------

type ColaboradorRow = {
  id: string
  nome: string
  cpf: string | null
  tipo: AlmoxColaboradorTipo
  funcao: string | null
  segmento: string | null
  base: string | null
  supervisor: string | null
  telefone: string | null
  email: string | null
  matricula: string | null
  data_admissao: string | null
  ativo: boolean
  observacao: string | null
}

type SaidaPorColaboradorRow = {
  colaborador_id: string
  data: string
  almox_movimento_itens: { quantidade: number | string; valor_unitario: number | string | null }[]
}

export async function listColaboradores(): Promise<AlmoxColaborador[]> {
  const supabase = db()
  const [rows, saidas] = await Promise.all([
    selectAll<ColaboradorRow>((a, b) => supabase.from("almox_colaboradores").select("*").order("nome").range(a, b), "listar colaboradores"),
    selectAll<SaidaPorColaboradorRow>(
      (a, b) =>
        supabase
          .from("almox_movimentos")
          .select("colaborador_id, data, almox_movimento_itens(quantidade, valor_unitario)")
          .eq("tipo", "saida")
          .not("colaborador_id", "is", null)
          .range(a, b) as unknown as PromiseLike<{ data: SaidaPorColaboradorRow[] | null; error: { message: string; code?: string } | null }>,
      "saídas por colaborador",
    ),
  ])

  const resumo = new Map<string, { total: number; valor: number; ultima: string | null }>()
  for (const s of saidas) {
    const r = resumo.get(s.colaborador_id) ?? { total: 0, valor: 0, ultima: null }
    r.total++
    r.valor += (s.almox_movimento_itens ?? []).reduce((acc, i) => acc + num(i.quantidade) * num(i.valor_unitario), 0)
    if (!r.ultima || s.data > r.ultima) r.ultima = s.data
    resumo.set(s.colaborador_id, r)
  }

  return rows.map((row) => {
    const r = resumo.get(row.id)
    return {
      id: row.id,
      nome: row.nome,
      cpf: row.cpf,
      tipo: row.tipo,
      funcao: row.funcao,
      segmento: row.segmento,
      base: row.base,
      supervisor: row.supervisor,
      telefone: row.telefone,
      email: row.email,
      matricula: row.matricula,
      dataAdmissao: row.data_admissao,
      ativo: row.ativo,
      observacao: row.observacao,
      totalSaidas: r?.total ?? 0,
      valorRetirado: r?.valor ?? 0,
      ultimaRetirada: r?.ultima ?? null,
    }
  })
}

export async function getColaborador(id: string) {
  const { data, error } = await db().from("almox_colaboradores").select("nome, cpf, funcao, tipo").eq("id", id).maybeSingle()
  failOn(error, "buscar colaborador")
  return data as { nome: string; cpf: string | null; funcao: string | null; tipo: AlmoxColaboradorTipo } | null
}

function colaboradorRowFromInput(input: AlmoxColaboradorInput) {
  const nome = (input.nome ?? "").replace(/\s+/g, " ").trim().toUpperCase()
  if (!nome) throw new AlmoxError("Informe o nome.")
  if (input.tipo !== "tecnico" && input.tipo !== "auxiliar") throw new AlmoxError("Escolha Técnico ou Auxiliar.")
  const cpfDigitos = somenteDigitos(input.cpf)
  if (cpfDigitos && !cpfValido(cpfDigitos)) throw new AlmoxError("CPF inválido. Confira os números.")
  const email = input.email?.trim() || null
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AlmoxError("E-mail inválido.")
  const dataAdmissao = input.dataAdmissao?.trim() || null
  if (dataAdmissao && !/^\d{4}-\d{2}-\d{2}$/.test(dataAdmissao)) throw new AlmoxError("Data de admissão inválida.")
  const txt = (v: string | null | undefined) => v?.replace(/\s+/g, " ").trim() || null

  return {
    nome,
    cpf: cpfDigitos ? formatCpf(cpfDigitos) : null,
    tipo: input.tipo,
    funcao: txt(input.funcao),
    segmento: txt(input.segmento),
    base: txt(input.base),
    supervisor: txt(input.supervisor),
    telefone: somenteDigitos(input.telefone) ? formatTelefone(input.telefone) : null,
    email,
    matricula: txt(input.matricula),
    data_admissao: dataAdmissao,
    ativo: input.ativo ?? true,
    observacao: txt(input.observacao),
  }
}

function failOnColaborador(error: { message: string; code?: string } | null, contexto: string) {
  if (error?.code === "23505") throw new AlmoxError("Já existe um colaborador cadastrado com esse CPF.", 409)
  failOn(error, contexto)
}

export async function createColaborador(input: AlmoxColaboradorInput) {
  const { data, error } = await db().from("almox_colaboradores").insert(colaboradorRowFromInput(input)).select("id").single()
  failOnColaborador(error, "criar colaborador")
  return data!.id as string
}

export async function updateColaborador(id: string, input: AlmoxColaboradorInput) {
  const { error, count } = await db()
    .from("almox_colaboradores")
    .update({ ...colaboradorRowFromInput(input), updated_at: new Date().toISOString() }, { count: "exact" })
    .eq("id", id)
  failOnColaborador(error, "editar colaborador")
  if (!count) throw new AlmoxError("Colaborador não encontrado.", 404)
}

/** Exclui só quem nunca retirou material; quem já tem saídas deve ser desativado para manter o histórico. */
export async function deleteColaborador(id: string) {
  const supabase = db()
  const { count, error: countError } = await supabase
    .from("almox_movimentos")
    .select("id", { count: "exact", head: true })
    .eq("colaborador_id", id)
  failOn(countError, "conferir saídas do colaborador")
  if (count) throw new AlmoxError(`Esse colaborador tem ${count} saída(s) registrada(s). Desative-o em vez de excluir.`, 409)
  const { error } = await supabase.from("almox_colaboradores").delete().eq("id", id)
  failOn(error, "excluir colaborador")
}

// ---------- Arquivos (Drive com espelho local) ----------

function isReadonlyFilesystemError(error: unknown): boolean {
  if (!(error instanceof Error) || !("code" in error)) return false
  const code = (error as NodeJS.ErrnoException).code
  return code === "EROFS" || code === "EPERM" || code === "EACCES" || code === "ENOENT"
}

export async function saveAlmoxAnexo(fileName: string, buffer: Buffer, mimeType: string) {
  let driveId: string | null = null
  let driveError: string | null = null

  try {
    const rootId = getDriveRootFolderId()
    for (const drive of await getDriveClients()) {
      try {
        const almoxFolderId = await ensureFolder(drive, DRIVE_FOLDER, rootId)
        const folderId = await ensureFolder(drive, ANEXOS_FOLDER, almoxFolderId)
        const response = await upsertBinaryFile(drive, folderId, fileName, buffer, mimeType)
        driveId = response.data.id ?? null
        driveError = null
        break
      } catch (error) {
        driveError = describeDriveError(error)
      }
    }
  } catch (error) {
    driveError = describeDriveError(error)
  }

  let localSaved = false
  try {
    await mkdir(LOCAL_ANEXOS_DIR, { recursive: true })
    await writeFile(path.join(LOCAL_ANEXOS_DIR, fileName), buffer)
    localSaved = true
  } catch (error) {
    if (!isReadonlyFilesystemError(error)) throw error
  }

  return { driveId, driveError, localSaved }
}

export async function readAlmoxAnexo(anexo: Pick<AlmoxAnexo, "arquivo" | "driveId">): Promise<Buffer | null> {
  if (anexo.driveId) {
    try {
      for (const drive of await getDriveClients()) {
        try {
          return await readDriveFileContent(drive, anexo.driveId)
        } catch {
          // Tenta o próximo cliente.
        }
      }
    } catch {
      // Drive indisponível: usa o espelho local.
    }
  }
  try {
    return await readFile(path.join(LOCAL_ANEXOS_DIR, path.basename(anexo.arquivo)))
  } catch {
    return null
  }
}
