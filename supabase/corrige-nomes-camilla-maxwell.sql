-- =====================================================================
-- Taverna Medieval · acerta os nomes da Camilla e do Maxwell
-- Resolve o aviso "As regras da casa citam nomes que não estão na equipe".
-- Pega qualquer grafia (Camila, Camilla, Camila Tavares, com espaço sobrando...).
-- Cole no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.
-- =====================================================================
update funcionarios set nome = 'Camilla Tavares' where setor = 'Cozinha' and nome ilike 'camil%';
update funcionarios set nome = 'Maxwell' where setor = 'Salão' and nome ilike 'max%';

-- Confere o resultado (deve aparecer uma linha para cada um):
select nome, setor, funcao, ativo from funcionarios
where nome in ('Camilla Tavares', 'Maxwell');
