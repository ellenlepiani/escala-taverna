-- =====================================================================
-- Sistema de escala · estrutura do banco de dados (Supabase / Postgres)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

create extension if not exists "pgcrypto";

-- Funcionários do restaurante
create table if not exists funcionarios (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  funcao text not null,
  telefone text,
  cpf text unique,
  ativo boolean not null default true,
  setor text check (setor in ('Salão', 'Bar', 'Cozinha', 'ADM')),
  sexo text check (sexo in ('Homem', 'Mulher')),
  -- situacao e situacao_ate: não são mais usadas (férias/licença/ausência ficam em afastamentos)
  situacao text not null default 'ativo' check (situacao in ('ativo', 'ferias', 'licenca')),
  situacao_ate date,
  posicao_preferida text,
  data_admissao date,   -- base do período aquisitivo de férias
  modelo_horario text,  -- modelo de horário (src/config/horarios.ts)
  criado_em timestamptz not null default now()
);

-- Turnos de trabalho (ex.: Almoço, Jantar)
create table if not exists turnos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  hora_inicio time not null,
  hora_fim time not null,
  ordem int not null default 0
);

-- Escala: quem trabalha em qual turno em qual dia
create table if not exists escalas (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  turno_id uuid not null references turnos (id) on delete cascade,
  funcionario_id uuid not null references funcionarios (id) on delete cascade,
  criado_em timestamptz not null default now(),
  unique (data, turno_id, funcionario_id)
);
create index if not exists escalas_data_idx on escalas (data);

-- Folgas: uma linha por folga (a segunda é folga fixa e não entra aqui)
create table if not exists folgas (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references funcionarios (id) on delete cascade,
  data date not null,
  criado_em timestamptz not null default now(),
  unique (funcionario_id, data)
);
create index if not exists folgas_data_idx on folgas (data);

-- Férias, licenças e ausências: vários períodos por pessoa
create table if not exists afastamentos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references funcionarios (id) on delete cascade,
  tipo text not null check (tipo in ('ferias', 'licenca', 'ausencia')),
  inicio date not null, -- primeiro dia fora
  fim date not null,    -- último dia fora
  observacao text,      -- ex.: Falta, Atestado
  criado_em timestamptz not null default now(),
  check (fim >= inicio)
);
create index if not exists afastamentos_funcionario_idx on afastamentos (funcionario_id);
create index if not exists afastamentos_datas_idx on afastamentos (inicio, fim);

-- Regras da casa: mínimo de pessoas por turno e função
-- dia_semana: 0 = domingo ... 6 = sábado; null = vale para todos os dias
create table if not exists regras (
  id uuid primary key default gen_random_uuid(),
  dia_semana smallint check (dia_semana between 0 and 6),
  turno_id uuid not null references turnos (id) on delete cascade,
  funcao text not null,
  minimo int not null default 1
);

-- Configurações gerais (chave e valor em texto)
create table if not exists configuracoes (
  chave text primary key,
  valor text not null
);

-- ---------------------------------------------------------------------
-- Acesso: liberado para a chave pública (anon). O app ainda não tem login.
-- Quando adicionar login, troque estas políticas por regras por usuário.
-- ---------------------------------------------------------------------
alter table funcionarios enable row level security;
alter table turnos enable row level security;
alter table escalas enable row level security;
alter table regras enable row level security;
alter table configuracoes enable row level security;
alter table folgas enable row level security;
alter table afastamentos enable row level security;

drop policy if exists "acesso aberto" on funcionarios;
drop policy if exists "acesso aberto" on turnos;
drop policy if exists "acesso aberto" on escalas;
drop policy if exists "acesso aberto" on regras;
drop policy if exists "acesso aberto" on configuracoes;
drop policy if exists "acesso aberto" on folgas;
drop policy if exists "acesso aberto" on afastamentos;

create policy "acesso aberto" on funcionarios for all using (true) with check (true);
create policy "acesso aberto" on turnos for all using (true) with check (true);
create policy "acesso aberto" on escalas for all using (true) with check (true);
create policy "acesso aberto" on regras for all using (true) with check (true);
create policy "acesso aberto" on configuracoes for all using (true) with check (true);
create policy "acesso aberto" on folgas for all using (true) with check (true);
create policy "acesso aberto" on afastamentos for all using (true) with check (true);

-- ---------------------------------------------------------------------
-- Dados: a equipe, os turnos e as colunas novas da Taverna Medieval estão em
-- supabase/dados-taverna.sql (rode depois deste arquivo).
-- ---------------------------------------------------------------------
insert into configuracoes (chave, valor) values
  ('folgas_minimas_semana', '1'),
  ('bloquear_fechar_e_abrir', 'true'),
  ('tolerancia_atraso_minutos', '10'),
  ('hora_extra_minutos', '30')
on conflict (chave) do nothing;
