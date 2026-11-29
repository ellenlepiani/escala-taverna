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

-- 3. Apaga os dados antigos -----------------------------------------------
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
  ('Kawanny',            'Recepcionista',   'Salão', 'Mulher', null,                 'ativo', null),
  ('Bruna Melo',         'Atendente',       'Salão', 'Mulher', 'Praça 50 - A',       'ativo', null),
  ('Anderson Martins',   'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Carlos',             'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Guilherme Aguiar',   'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Bianca Santos',      'Atendente',       'Salão', 'Mulher', 'Praça 20',           'ativo', null),
  ('Maxell',             'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Marcelo Trevenzoli', 'Atendente líder', 'Salão', 'Homem',  'Boqueta Térreo - A', 'ativo', null),
  ('Daniel Félix',       'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('Vinicius',           'Atendente',       'Salão', 'Homem',  null,                 'ativo', null),
  ('André Cristovam',    'Maitre',          'Salão', 'Homem',  null,                 'ativo', null),
  ('Fabiola Alves',      'Caixa',           'Salão', 'Mulher', null,                 'ativo', null),
  ('Geovane',            'Gerente',         'Salão', 'Homem',  null,                 'ativo', null),
  -- Bar
  ('Douglas Bar',        'Chefe de bar',    'Bar',   'Homem',  null,                 'ativo', null),
  ('Pedro',              'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Carlos Bar',         'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Marcelo Bar',        'Líder de bar',    'Bar',   'Homem',  null,                 'ativo', null),
  ('Leonardo',           'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Jhonatan',           'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  ('Kaique',             'Barman',          'Bar',   'Homem',  null,                 'ativo', null),
  -- Cozinha
  ('Douglas Martins',    'Cozinheiro líder',    'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Juliana',            'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Camila',             'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Bruno',              'Auxiliar de cozinha', 'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Beatriz',            'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Roselia',            'Auxiliar de cozinha', 'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Ana Claudia',        'Cozinheira',          'Cozinha', 'Mulher', null, 'ativo',   null),
  ('Matheus',            'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Allan',              'Auxiliar de cozinha', 'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Victor',             'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Felipe',             'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Alex',               'Cozinheiro',          'Cozinha', 'Homem',  null, 'ativo',   null),
  ('Maria Débora',       'Subchefe',            'Cozinha', 'Mulher', null, 'licenca', '2027-02-01');

-- As folgas e as escalas são montadas pelo botão "Gerar folgas do mês",
-- na tela Folgas do mês.
