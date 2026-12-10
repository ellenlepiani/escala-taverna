-- =====================================================================
-- Taverna Medieval · ajustes de 10/12/2026
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez.
-- =====================================================================

-- 1. Grafia dos nomes
update funcionarios set nome = 'Camilla Tavares' where nome in ('Camila', 'Camila Tavares');
update funcionarios set nome = 'Maxwell' where nome in ('Maxwel', 'Maxell');

-- 2. Horários: produção da cozinha num só modelo (terça 11h–19h40; quarta a sexta 9h20–18h)
--    e jovem aprendiz Guilherme no horário de 23h.
update funcionarios set modelo_horario = 'cozinha-prod-1' where modelo_horario = 'cozinha-prod-2';
update funcionarios set modelo_horario = 'aprendiz-guilherme' where modelo_horario = 'aprendiz-guilherme-24h';

-- 3. Geovane folga no domingo 27/12 (decisão da casa, mesmo batendo com a regra
--    gerente/caixa/maitre). A outra folga dele nessa semana sai: o domingo vira a folga.
delete from folgas f using funcionarios p
where f.funcionario_id = p.id and p.nome = 'Geovane' and f.data between '2026-12-22' and '2026-12-26';
insert into folgas (funcionario_id, data)
select id, '2026-12-27' from funcionarios where nome = 'Geovane'
on conflict (funcionario_id, data) do nothing;
