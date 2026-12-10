-- Almoxarifado: cadastro de Tecnicos e Auxiliares de campo, ligado as saidas de material.
-- Rode depois do 029. Pode rodar mais de uma vez.

create table if not exists public.almox_colaboradores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cpf text,
  tipo text not null default 'tecnico' check (tipo in ('tecnico', 'auxiliar')),
  -- Cargo como aparece no termo (Oficial de Rede, Aux. de Rede...).
  funcao text,
  -- O&M (rede), B2B (cliente com CNPJ) ou B2C (casa do cliente).
  segmento text,
  base text,
  supervisor text,
  telefone text,
  email text,
  matricula text,
  data_admissao date,
  ativo boolean not null default true,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists almox_colaboradores_cpf_key on public.almox_colaboradores (cpf) where cpf is not null;
create index if not exists almox_colaboradores_nome_idx on public.almox_colaboradores (nome);

alter table public.almox_colaboradores enable row level security;

-- Saida: qual tecnico/auxiliar retirou o material.
alter table public.almox_movimentos
  add column if not exists colaborador_id uuid references public.almox_colaboradores(id) on delete set null;

create index if not exists almox_movimentos_colaborador_idx on public.almox_movimentos (colaborador_id);

-- Mesma funcao do 029, agora gravando tambem o colaborador.
create or replace function public.almox_salvar_movimento(p_id uuid, p_mov jsonb, p_itens jsonb, p_usuario text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
begin
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Informe ao menos um item.';
  end if;

  if v_id is null then
    insert into almox_movimentos (tipo, data, nf_numero, destino, responsavel, colaborador_id, observacao, origem, created_by, updated_by)
    values (
      p_mov->>'tipo',
      (p_mov->>'data')::date,
      nullif(p_mov->>'nf_numero', ''),
      nullif(p_mov->>'destino', ''),
      nullif(p_mov->>'responsavel', ''),
      nullif(p_mov->>'colaborador_id', '')::uuid,
      nullif(p_mov->>'observacao', ''),
      coalesce(nullif(p_mov->>'origem', ''), 'manual'),
      p_usuario,
      p_usuario
    )
    returning id into v_id;
  else
    update almox_movimentos set
      data = (p_mov->>'data')::date,
      nf_numero = nullif(p_mov->>'nf_numero', ''),
      destino = nullif(p_mov->>'destino', ''),
      responsavel = nullif(p_mov->>'responsavel', ''),
      colaborador_id = nullif(p_mov->>'colaborador_id', '')::uuid,
      observacao = nullif(p_mov->>'observacao', ''),
      updated_by = p_usuario,
      updated_at = now()
    where id = v_id;

    if not found then
      raise exception 'Lançamento não encontrado.';
    end if;

    delete from almox_movimento_itens where movimento_id = v_id;
  end if;

  insert into almox_movimento_itens (movimento_id, material_id, quantidade, valor_unitario, import_key)
  select
    v_id,
    (item->>'material_id')::uuid,
    (item->>'quantidade')::numeric,
    nullif(item->>'valor_unitario', '')::numeric,
    nullif(item->>'import_key', '')
  from jsonb_array_elements(p_itens) as item;

  return v_id;
end;
$$;

revoke all on function public.almox_salvar_movimento(uuid, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.almox_salvar_movimento(uuid, jsonb, jsonb, text) to service_role;

notify pgrst, 'reload schema';
