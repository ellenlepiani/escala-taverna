-- =====================================================================
-- Taverna Medieval · fechamento de fim de ano 2026/2027
-- 24/12, 25/12, 31/12 e 01/01: a casa não abre. Nas semanas em que esses dias caem,
-- o dia fechado é a folga da semana, então saem as folgas de terça a sábado já
-- marcadas nessas semanas. As folgas de domingo ficam (seguem a regra dos domingos).
-- Cole no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.
-- =====================================================================

-- Semana de 21 a 27/12 (terça 22 a sábado 26)
delete from folgas where data between '2026-12-22' and '2026-12-26';

-- Semana de 28/12 a 03/01 (terça 29 a sábado 02)
delete from folgas where data between '2026-12-29' and '2027-01-02';

-- Ninguém escalado nos dias fechados
delete from escalas where data in ('2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01');
