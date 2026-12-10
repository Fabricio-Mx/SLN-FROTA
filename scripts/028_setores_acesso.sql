-- Divisao do sistema por setor (Frota x Almoxarifado).
-- O setor de cada login fica em auth.users.app_metadata.setor, que so o servidor consegue alterar.
-- Logins sem setor (criados antes da divisao) pertencem a frota. O perfil mestre acessa todos.

create or replace function public.current_user_setor()
returns text
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'setor', 'frota')
$$;

grant execute on function public.current_user_setor() to authenticated;

create or replace function public.can_access_frota()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_profile_role() = 'mestre' or public.current_user_setor() = 'frota'
$$;

grant execute on function public.can_access_frota() to authenticated;

-- Politicas restritivas: valem junto com as que ja existem (AND), sem precisar reescrever cada uma.
do $$
declare
  t text;
begin
  foreach t in array array[
    'fleet_vehicles',
    'fleet_colaboradores',
    'fleet_multas',
    'fleet_driver_links',
    'fleet_fornecedores',
    'fleet_ordens_servico',
    'fleet_vehicle_assignments'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists %I on public.%I', t || '_somente_setor_frota', t);
      execute format(
        'create policy %I on public.%I as restrictive for all to authenticated using (public.can_access_frota()) with check (public.can_access_frota())',
        t || '_somente_setor_frota',
        t
      );
    end if;
  end loop;
end $$;

-- Perfis: qualquer usuario logado podia alterar o proprio perfil (e se dar o perfil mestre)
-- pelo navegador. A gestao de usuarios ja e feita pelo servidor com a chave de servico,
-- entao a escrita fica so com ela.
drop policy if exists authenticated_can_insert_profiles on public.profiles;
drop policy if exists authenticated_can_update_profiles on public.profiles;
drop policy if exists authenticated_can_delete_profiles on public.profiles;
