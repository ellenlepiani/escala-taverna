-- =====================================================================
-- Taverna Medieval · estrutura nova e equipe real
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
--
-- ATENÇÃO: este arquivo APAGA todos os funcionários, escalas, folgas,
-- turnos e regras que existem hoje e cadastra a equipe da Taverna.
-- Pode rodar de novo: ele sempre recomeça do zero.
-- =====================================================================

-- 1. Colunas novas em funcionários --------------------------------------
alter table funcionarios add column if not exists setor text;
alter table funcionarios add column if not exists sexo text;
alter table funcionarios add column if not exists situacao text not null default 'ativo';
alter table funcionarios add column if not exists situacao_ate date;
alter table funcionarios add column if not exists posicao_preferida text;

alter table funcionarios drop constraint if exists funcionarios_setor_check;
alter table funcionarios add constraint funcionarios_setor_check
  check (setor in ('Salão', 'Bar', 'Cozinha'));
alter table funcionarios drop constraint if exists funcionarios_sexo_check;
alter table funcionarios add constraint funcionarios_sexo_check
  check (sexo in ('Homem', 'Mulher'));
alter table funcionarios drop constraint if exists funcionarios_situacao_check;
alter table funcionarios add constraint funcionarios_situacao_check
  check (situacao in ('ativo', 'ferias', 'licenca'));

-- 2. Tabela nova: folgas (uma linha por folga; a segunda é fixa e não entra aqui)
create table if not exists folgas (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references funcionarios (id) on delete cascade,
  data date not null,
  criado_em timestamptz not null default now(),
  unique (funcionario_id, data)
);
create index if not exists folgas_data_idx on folgas (data);

alter table folgas enable row level security;
drop policy if exists "acesso aberto" on folgas;
create policy "acesso aberto" on folgas for all using (true) with check (true);

-- 2b. Tabela nova: afastamentos (férias, licença, ausência)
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

alter table afastamentos enable row level security;
drop policy if exists "acesso aberto" on afastamentos;
create policy "acesso aberto" on afastamentos for all using (true) with check (true);

-- 3. Apaga os dados antigos -----------------------------------------------
delete from afastamentos;
delete from folgas;
delete from escalas;
delete from funcionarios;
delete from regras;
delete from turnos;

-- 4. Turnos ---------------------------------------------------------------
insert into turnos (nome, hora_inicio, hora_fim, ordem) values
  ('Produção', '08:00', '16:00', 1),
  ('Operação', '17:00', '00:00', 2);

-- 5. Equipe ---------------------------------------------------------------
insert into funcionarios (nome, funcao, setor, sexo, posicao_preferida, situacao, situacao_ate) values
  -- Salão
  ('Kawanny Batista',    'Recepcionista',   'Salão', 'Mulher', null,                 'ativo', null),
  ('Bruna Melo',         'Atendente',       'Salão', 'Mulher', 'Praça 50 - A',       'ativo', null),
  ('Anderson Martins',   'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Carlos Sandes',      'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Guilherme Aguiar',   'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Bianca Santos',      'Atendente',       'Salão', 'Mulher', 'Praça 20',           'ativo', null),
  ('Maxell',             'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Marcelo Trevenzoli', 'Atendente líder', 'Salão', 'Homem',  'Boqueta Térreo - A', 'ativo', null),
  ('Daniel Félix',       'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Vinícius Cabral',    'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('André Cristovam',    'Maitre',          'Salão', 'Homem',  null,                 'ativo', null),
  ('Fabiola Alves',      'Caixa',           'Salão', 'Mulher', null,                 'ativo', null),
  ('Geovane',            'Gerente',         'Salão', 'Homem',  null,                 'ativo', null),
  -- Bar
  ('Douglas David',      'Chefe de bar',    'Bar',   'Homem',  null,                 'ativo', null),
  ('Pedro Melo',         'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Carlos Eduardo',     'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Marcelo Silva',      'Líder de bar',    'Bar',   'Homem',  null,                 'ativo', null),
  ('Leonardo Alves',     'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Jhonatan Costa',     'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Kaique Medina',      'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  -- Cozinha
  ('Douglas Martins',    'Cozinheiro líder',    'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Juliana de Sousa',   'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Camila',             'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Bruno Chiarini',     'Auxiliar de cozinha', 'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Beatriz dos Santos', 'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Roselia Araujo',     'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Ana Claudia',        'Cozinheira',          'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Mateus Santos',      'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Allan Castro',       'Auxiliar de cozinha', 'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Victor Alexandre',   'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Felipe Ramos',       'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Alex Alves',         'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Maria Débora',       'Subchefe',            'Cozinha', 'Mulher', null, 'ativo',   null);

-- 6. Afastamentos -----------------------------------------------------------
insert into afastamentos (funcionario_id, tipo, inicio, fim, observacao)
select id, 'licenca', '2026-11-30', '2027-01-31', 'Licença maternidade'
from funcionarios where nome = 'Maria Débora';

-- As folgas e as escalas são montadas pelo botão "Gerar folgas do mês",
-- na tela Folgas do mês.
