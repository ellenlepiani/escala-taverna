-- =====================================================================
-- Taverna Medieval · atualização de dezembro/2026
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema (não duplica nem apaga ninguém).
--
-- O que ele faz:
--   1. Cria o setor ADM (administrativo e jovens aprendizes).
--   2. Cria duas colunas em funcionários: data de admissão e modelo de horário.
--   3. Atualiza a equipe do Salão conforme a lista nova.
--   4. Cadastra o ADM e os jovens aprendizes.
--   5. Liga cada pessoa ao seu modelo de horário (só onde ainda estiver vazio).
-- =====================================================================

-- 1. Setor ADM ---------------------------------------------------------------
alter table funcionarios drop constraint if exists funcionarios_setor_check;
alter table funcionarios add constraint funcionarios_setor_check
  check (setor in ('Salão', 'Bar', 'Cozinha', 'ADM'));

-- 2. Colunas novas -------------------------------------------------------------
alter table funcionarios add column if not exists data_admissao date;
alter table funcionarios add column if not exists modelo_horario text;

-- 3. Salão: lista nova ------------------------------------------------------------
update funcionarios set nome = 'Maxwel' where nome = 'Maxell';
update funcionarios set nome = 'Fabíola Alves' where nome = 'Fabiola Alves';
update funcionarios set funcao = 'Líder de praça', posicao_preferida = 'Praça 20' where nome = 'Bianca Santos';
update funcionarios set funcao = 'Líder de praça', posicao_preferida = 'Bruxa' where nome = 'Bruna Melo';
update funcionarios set funcao = 'Líder de praça' where nome = 'Marcelo Trevenzoli';
-- Vinícius Cabral não está na lista nova: fica desativado (o histórico continua guardado).
update funcionarios set ativo = false where nome = 'Vinícius Cabral';

-- Hernane Sobrinho e José Lucas (se já existirem, só acerta setor, cargo e sexo)
update funcionarios set setor = 'Salão', sexo = 'Homem', ativo = true
where lower(nome) in ('hernane sobrinho', 'josé lucas', 'jose lucas');
insert into funcionarios (nome, funcao, setor, sexo, situacao)
select n, 'Atendente', 'Salão', 'Homem', 'ativo'
from (values ('Hernane Sobrinho'), ('José Lucas')) as v (n)
where not exists (select 1 from funcionarios f where lower(f.nome) = lower(v.n));

-- 4. ADM e jovens aprendizes ------------------------------------------------------
insert into funcionarios (nome, funcao, setor, situacao, modelo_horario)
select v.nome, v.funcao, 'ADM', 'ativo', v.modelo
from (values
  ('Caroline Carmo',     'Gerente Administrativo',    null),
  ('Érika Gomes',        'Coordenadora de RH',        'adm-rh'),
  ('Patricia Rodrigues', 'Analista Administrativo',   'adm-paty'),
  ('Henrique Siqueira',  'Estoquista',                'adm-compras'),
  ('Amanda Cruz',        'Assistente Administrativa', null),
  ('Ana Carolina',       'Compradora',                'adm-compras'),
  ('Italo Moreira',      'Jovem Aprendiz',            'aprendiz-italo'),
  ('Guilherme Ramalho',  'Jovem Aprendiz',            'aprendiz-guilherme'),
  ('Giulia Berardi',     'Jovem Aprendiz',            'aprendiz-giulia'),
  ('José Cauã',          'Jovem Aprendiz',            'aprendiz-caua')
) as v (nome, funcao, modelo)
where not exists (select 1 from funcionarios f where lower(f.nome) = lower(v.nome));

-- 5. Modelos de horário (só onde ainda não foi escolhido) -------------------------
update funcionarios set modelo_horario = 'bar-producao'
where nome = 'Marcelo Silva' and modelo_horario is null;
update funcionarios set modelo_horario = 'cozinha-rose'
where nome = 'Roselia Araujo' and modelo_horario is null;
update funcionarios set modelo_horario = 'cozinha-prod-noite'
where nome = 'Juliana de Sousa' and modelo_horario is null;
update funcionarios set modelo_horario = 'cozinha-prod-1'
where nome = 'Bruno Chiarini' and modelo_horario is null;
update funcionarios set modelo_horario = 'cozinha-prod-1'
where nome in ('Douglas Martins', 'Beatriz dos Santos') and modelo_horario is null;
update funcionarios set modelo_horario = 'cozinha-prod-1'
where nome in ('Camila', 'Camila Tavares', 'Camilla Tavares') and modelo_horario is null;
update funcionarios set modelo_horario = 'cozinha-noite'
where setor = 'Cozinha' and nome in ('Ana Claudia', 'Mateus Santos', 'Allan Castro', 'Victor Alexandre', 'Felipe Ramos', 'Alex Alves')
  and modelo_horario is null;
update funcionarios set modelo_horario = 'salao-bar'
where setor in ('Salão', 'Bar') and modelo_horario is null;
