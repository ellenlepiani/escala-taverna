-- =====================================================================
-- Taverna Medieval · domingos de dezembro/2026 (planilha nova, substitui a anterior)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez.
--
-- O que ele faz:
--   1. Acerta o nome da Camilla (Camilla Tavares).
--   2. Tira todas as folgas dos domingos 13, 20 e 27/12 e lança os da planilha nova.
--      O domingo 06/12 já passou e fica como foi registrado.
--   3. Quem ganhou um domingo numa semana em que já tinha outra folga marcada
--      (de 11/12 em diante) perde essa outra folga: o domingo passa a ser a folga da semana.
--   As outras folgas da semana (já divulgadas) não mudam.
--
-- Depois, na tela "Folgas do mês" > Dezembro, toque em "Completar folgas": o sistema dá
-- a folga da semana a quem perdeu o domingo (ex.: Geovane) e escolhe o domingo de quem
-- não está na planilha, sempre de hoje em diante.
-- =====================================================================

-- 1. Nome
update funcionarios set nome = 'Camilla Tavares' where nome in ('Camila', 'Camila Tavares');

-- 2. Domingos da planilha nova
delete from folgas where data in ('2026-12-13', '2026-12-20', '2026-12-27');

insert into folgas (funcionario_id, data)
select f.id, d.data::date
from (values
  -- 13/12
  ('Anderson Martins',   '2026-12-13'),
  ('Bruna Melo',         '2026-12-13'),
  ('Ana Claudia',        '2026-12-13'),
  ('Roselia Araujo',     '2026-12-13'),
  ('Allan Castro',       '2026-12-13'),
  ('Camilla Tavares',    '2026-12-13'),
  ('Victor Alexandre',   '2026-12-13'),
  ('Douglas David',      '2026-12-13'),
  ('Kaique Medina',      '2026-12-13'),
  ('André Cristovam',    '2026-12-13'),
  ('Fabíola Alves',      '2026-12-13'),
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
  ('Camilla Tavares',    '2026-12-27'),
  ('Carlos Eduardo',     '2026-12-27'),
  ('Jhonatan Costa',     '2026-12-27'),
  ('Pedro Melo',         '2026-12-27'),
  ('Fabíola Alves',      '2026-12-27')
) as d (nome, data)
join funcionarios f on f.nome = d.nome
on conflict (funcionario_id, data) do nothing;

-- 3. Domingo novo + outra folga na mesma semana (de 11/12 em diante): fica só o domingo
delete from folgas f
where f.data between '2026-12-11' and '2026-12-26'
  and extract(isodow from f.data) between 2 and 6
  and exists (
    select 1 from folgas s
    where s.funcionario_id = f.funcionario_id
      and s.data = (date_trunc('week', f.data)::date + 6)
      and s.data in ('2026-12-13', '2026-12-20', '2026-12-27')
  );
