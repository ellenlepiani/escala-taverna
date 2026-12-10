-- =====================================================================
-- Taverna Medieval · ajuste da cozinha (dezembro/2026)
-- Cole no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.
-- =====================================================================

-- Felipe passa a Auxiliar de cozinha (pode cobrir a pia quando sobrar).
update funcionarios set funcao = 'Auxiliar de cozinha' where nome = 'Felipe Ramos';

-- Bruno não trabalha mais à noite na sexta: fica no horário de produção.
update funcionarios set modelo_horario = 'cozinha-prod-1' where nome = 'Bruno Chiarini';

-- Mateus não aparece na lista nova da cozinha. Se ele saiu da equipe, rode também a
-- linha abaixo (sem os dois traços do começo). O histórico dele continua guardado.
-- update funcionarios set ativo = false where nome = 'Mateus Santos';
