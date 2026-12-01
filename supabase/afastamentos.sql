-- =====================================================================
-- Taverna Medieval · férias, licenças e ausências (vários períodos por pessoa)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema (não duplica nada).
-- =====================================================================

-- 1. Tabela nova: um período de afastamento por linha ---------------------
create table if not exists afastamentos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references funcionarios (id) on delete cascade,
  tipo text not null check (tipo in ('ferias', 'licenca', 'ausencia')),
  inicio date not null, -- primeiro dia fora
  fim date not null,    -- último dia fora
  observacao text,      -- ex.: Falta, Atestado, Férias de janeiro
  criado_em timestamptz not null default now(),
  check (fim >= inicio)
);
create index if not exists afastamentos_funcionario_idx on afastamentos (funcionario_id);
create index if not exists afastamentos_datas_idx on afastamentos (inicio, fim);

alter table afastamentos enable row level security;
drop policy if exists "acesso aberto" on afastamentos;
create policy "acesso aberto" on afastamentos for all using (true) with check (true);

-- 2. Passa a situação antiga (férias/licença com data de volta) para a tabela nova
-- A licença da Maria Débora vira: 30/11/2026 a 31/01/2027 (volta em 01/02/2027).
insert into afastamentos (funcionario_id, tipo, inicio, fim, observacao)
select f.id,
       f.situacao,
       least(current_date, date '2026-11-30'),
       coalesce(f.situacao_ate - 1, current_date + 30),
       'Período cadastrado antes (confira as datas)'
from funcionarios f
where f.situacao in ('ferias', 'licenca')
  and coalesce(f.situacao_ate - 1, current_date + 30) >= least(current_date, date '2026-11-30')
  and not exists (select 1 from afastamentos a where a.funcionario_id = f.id);

-- 3. A situação antiga deixa de ser usada (as colunas continuam, só zeradas)
update funcionarios set situacao = 'ativo', situacao_ate = null where situacao <> 'ativo';
