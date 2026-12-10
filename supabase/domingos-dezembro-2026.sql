-- =====================================================================
-- Taverna Medieval · nomes completos e domingos combinados de dezembro/2026
-- Rode DEPOIS do supabase/dados-taverna.sql (se ainda não rodou aquele, rode-o antes).
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
--
-- O que ele faz:
--   1. Atualiza os nomes para os nomes completos (se já estiverem certos, não muda nada).
--   2. Apaga as folgas da escala de dezembro (30/11 a 27/12).
--   3. Lança os domingos combinados na proposta interna (evento de dezembro).
-- Depois, na tela "Folgas do mês" > Dezembro, toque em "Completar folgas":
-- o sistema mantém estes domingos e monta o restante seguindo as regras.
-- =====================================================================

-- 1. Nomes completos ------------------------------------------------------
update funcionarios set nome = 'Kawanny Batista'    where nome = 'Kawanny';
update funcionarios set nome = 'Carlos Sandes'      where nome = 'Carlos'      and setor = 'Salão';
update funcionarios set nome = 'Vinícius Cabral'    where nome = 'Vinicius';
update funcionarios set nome = 'Douglas David'      where nome = 'Douglas Bar';
update funcionarios set nome = 'Pedro Melo'         where nome = 'Pedro';
update funcionarios set nome = 'Carlos Eduardo'     where nome = 'Carlos Bar';
update funcionarios set nome = 'Marcelo Silva'      where nome = 'Marcelo Bar';
update funcionarios set nome = 'Leonardo Alves'     where nome = 'Leonardo';
update funcionarios set nome = 'Jhonatan Costa'     where nome = 'Jhonatan';
update funcionarios set nome = 'Kaique Medina'      where nome = 'Kaique';
update funcionarios set nome = 'Juliana de Sousa'   where nome = 'Juliana';
update funcionarios set nome = 'Bruno Chiarini'     where nome = 'Bruno';
update funcionarios set nome = 'Beatriz dos Santos' where nome = 'Beatriz';
update funcionarios set nome = 'Roselia Araujo'     where nome = 'Roselia';
update funcionarios set nome = 'Mateus Santos'      where nome = 'Matheus';
update funcionarios set nome = 'Allan Castro'       where nome = 'Allan';
update funcionarios set nome = 'Victor Alexandre'   where nome = 'Victor';
update funcionarios set nome = 'Felipe Ramos'       where nome = 'Felipe';
update funcionarios set nome = 'Alex Alves'         where nome = 'Alex';
update funcionarios set nome = 'Fabíola Alves'      where nome = 'Fabiola Alves';

-- 2. Limpa as folgas da escala de dezembro ------------------------------------
delete from folgas where data between '2026-11-30' and '2026-12-27';

-- 3. Domingos combinados -------------------------------------------------------
-- (Hernane Sobrinho só entra se já estiver cadastrado com esse nome.)
insert into folgas (funcionario_id, data)
select f.id, d.data::date
from (values
  -- 06/12
  ('Bianca Santos',      '2026-12-06'),
  ('Kawanny Batista',    '2026-12-06'),
  ('Carlos Sandes',      '2026-12-06'),
  ('Beatriz dos Santos', '2026-12-06'),
  ('Juliana de Sousa',   '2026-12-06'),
  ('Mateus Santos',      '2026-12-06'),
  ('Felipe Ramos',       '2026-12-06'),
  ('Pedro Melo',         '2026-12-06'),
  -- 13/12
  ('Bruna Melo',         '2026-12-13'),
  ('Anderson Martins',   '2026-12-13'),
  ('Vinícius Cabral',    '2026-12-13'),
  ('Ana Claudia',        '2026-12-13'),
  ('Roselia Araujo',     '2026-12-13'),
  ('Allan Castro',       '2026-12-13'),
  ('Victor Alexandre',   '2026-12-13'),
  ('Douglas David',      '2026-12-13'),
  ('Kaique Medina',      '2026-12-13'),
  ('Fabíola Alves',      '2026-12-13'),
  ('André Cristovam',    '2026-12-13'),
  -- 20/12
  ('Bianca Santos',      '2026-12-20'),
  ('Kawanny Batista',    '2026-12-20'),
  ('Hernane Sobrinho',   '2026-12-20'),
  ('Marcelo Trevenzoli', '2026-12-20'),
  ('Beatriz dos Santos', '2026-12-20'),
  ('Juliana de Sousa',   '2026-12-20'),
  ('Douglas Martins',    '2026-12-20'),
  ('Leonardo Alves',     '2026-12-20'),
  ('Marcelo Silva',      '2026-12-20'),
  -- 27/12
  ('Bruna Melo',         '2026-12-27'),
  ('Daniel Félix',       '2026-12-27'),
  ('Guilherme Aguiar',   '2026-12-27'),
  ('Ana Claudia',        '2026-12-27'),
  ('Roselia Araujo',     '2026-12-27'),
  ('Alex Alves',         '2026-12-27'),
  ('Bruno Chiarini',     '2026-12-27'),
  ('Jhonatan Costa',     '2026-12-27'),
  ('Fabíola Alves',      '2026-12-27'),
  ('Geovane',            '2026-12-27')
) as d (nome, data)
join funcionarios f on f.nome = d.nome
on conflict (funcionario_id, data) do nothing;

-- Maxell, Camila e Carlos Eduardo ficam sem domingo aqui: o botão
-- "Completar folgas" escolhe os domingos deles seguindo as regras.
