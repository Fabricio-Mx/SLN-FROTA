-- Almoxarifado & Estoque: cadastro de materiais e movimentacoes (entradas e saidas).
-- As tabelas so sao acessadas pelas rotas do servidor (service role), que conferem o setor
-- da sessao. Por isso o RLS fica ligado sem nenhuma policy para usuarios autenticados.

create extension if not exists "pgcrypto";

create table if not exists public.almox_materiais (
  id uuid primary key default gen_random_uuid(),
  codigo text not null,
  descricao text not null,
  unidade text not null default 'UN',
  categoria text,
  valor_unitario numeric(14, 4),
  estoque_minimo numeric(14, 3) not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists almox_materiais_codigo_key on public.almox_materiais (upper(codigo));
create index if not exists almox_materiais_descricao_idx on public.almox_materiais (descricao);

-- Cabecalho de cada lancamento: uma NF de entrada ou uma retirada de material.
create table if not exists public.almox_movimentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('entrada', 'saida')),
  data date not null,
  nf_numero text,
  -- Saida: base/cidade ou motivo (Vinhedo, Socorro, Devolucao de sobras, Retirado pela Vivo...).
  destino text,
  -- Saida: quem retirou (tecnico ou supervisor).
  responsavel text,
  observacao text,
  -- Arquivos anexados (nota em PDF/imagem, XML da NF-e, termo assinado) guardados no Drive.
  anexos jsonb not null default '[]'::jsonb,
  origem text not null default 'manual' check (origem in ('manual', 'planilha', 'xml')),
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists almox_movimentos_tipo_data_idx on public.almox_movimentos (tipo, data desc);
create index if not exists almox_movimentos_nf_idx on public.almox_movimentos (nf_numero);

create table if not exists public.almox_movimento_itens (
  id uuid primary key default gen_random_uuid(),
  movimento_id uuid not null references public.almox_movimentos(id) on delete cascade,
  material_id uuid not null references public.almox_materiais(id) on delete restrict,
  quantidade numeric(14, 3) not null check (quantidade > 0),
  valor_unitario numeric(14, 4),
  -- Chave da linha da planilha importada, para nao importar a mesma linha duas vezes.
  import_key text,
  created_at timestamptz not null default now()
);

create index if not exists almox_movimento_itens_movimento_idx on public.almox_movimento_itens (movimento_id);
create index if not exists almox_movimento_itens_material_idx on public.almox_movimento_itens (material_id);
create unique index if not exists almox_movimento_itens_import_key on public.almox_movimento_itens (import_key) where import_key is not null;

-- Saldo de cada material: entradas menos saidas.
create or replace view public.almox_estoque as
select
  m.id as material_id,
  coalesce(sum(case when mv.tipo = 'entrada' then i.quantidade end), 0) as total_entradas,
  coalesce(sum(case when mv.tipo = 'saida' then i.quantidade end), 0) as total_saidas,
  coalesce(sum(case when mv.tipo = 'entrada' then i.quantidade when mv.tipo = 'saida' then -i.quantidade end), 0) as saldo
from public.almox_materiais m
left join public.almox_movimento_itens i on i.material_id = m.id
left join public.almox_movimentos mv on mv.id = i.movimento_id
group by m.id;

-- Grava (ou substitui) um lancamento com todos os itens numa unica transacao.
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
    insert into almox_movimentos (tipo, data, nf_numero, destino, responsavel, observacao, origem, created_by, updated_by)
    values (
      p_mov->>'tipo',
      (p_mov->>'data')::date,
      nullif(p_mov->>'nf_numero', ''),
      nullif(p_mov->>'destino', ''),
      nullif(p_mov->>'responsavel', ''),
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

alter table public.almox_materiais enable row level security;
alter table public.almox_movimentos enable row level security;
alter table public.almox_movimento_itens enable row level security;

revoke all on public.almox_estoque from anon, authenticated;
grant select on public.almox_estoque to service_role;

-- Faz a API do Supabase enxergar as tabelas novas na hora.
notify pgrst, 'reload schema';
