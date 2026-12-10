// Modelos de horário de trabalho (escala de horários da casa).
// Cada pessoa usa um modelo (coluna modelo_horario da tela Equipe).
//
// Nas planilhas da escala de revezamento, a terça aparece como FOLGA (é o exemplo
// de uma semana com a folga na terça). Quando a folga cai em outro dia e a pessoa
// trabalha na terça, o sistema usa o horário de quarta (marcado como "assumido").

export type Turno = { entrada: string; intervalo: [string, string]; saida: string; assumido?: boolean };
export type DiaDoModelo = Turno | "folga" | "curso";

export type ModeloHorario = {
  id: string;
  nome: string;
  grupo: "Salão/Bar" | "Cozinha" | "ADM" | "Jovem aprendiz";
  dias: Record<number, DiaDoModelo>; // 0 = domingo ... 6 = sábado
  folgasDoExemplo?: number[]; // dias que aparecem como FOLGA na planilha (semana-exemplo)
  aPartirDe?: string; // ex.: "2027-01-01"
  observacao?: string;
};

const t = (entrada: string, saida: string, intervalo: [string, string] = ["17:00", "18:00"], assumido = false): Turno => ({
  entrada,
  intervalo,
  saida,
  assumido,
});

const operacao = (base: Omit<ModeloHorario, "dias"> & { qua: Turno; qui: Turno; sex: Turno; sab: Turno; dom: Turno; ter?: Turno }): ModeloHorario => ({
  ...base,
  folgasDoExemplo: base.folgasDoExemplo ?? [1, 2],
  dias: {
    1: "folga",
    2: base.ter ?? { ...base.qua, assumido: true },
    3: base.qua,
    4: base.qui,
    5: base.sex,
    6: base.sab,
    0: base.dom,
  },
});

const intervaloAprendiz: [string, string] = ["13:00", "13:30"];

export const modelosDeHorario: ModeloHorario[] = [
  operacao({
    id: "salao-bar",
    nome: "Salão/Bar",
    grupo: "Salão/Bar",
    qua: t("15:00", "23:40"),
    qui: t("15:00", "23:40"),
    sex: t("15:00", "23:50"),
    sab: t("13:20", "23:50"),
    dom: t("13:20", "23:40"),
  }),
  operacao({
    id: "salao-abre",
    nome: "Salão abre",
    grupo: "Salão/Bar",
    qua: t("15:00", "23:40"),
    qui: t("15:00", "23:40"),
    sex: t("15:00", "23:50"),
    sab: t("12:30", "23:00"),
    dom: t("12:30", "22:50"),
  }),
  operacao({
    id: "bar-producao",
    nome: "Bar produção",
    grupo: "Salão/Bar",
    folgasDoExemplo: [1, 4],
    ter: t("10:00", "18:40"),
    qua: t("10:00", "18:40"),
    qui: t("15:00", "23:40", ["17:00", "18:00"], true),
    sex: t("15:00", "23:50"),
    sab: t("12:30", "23:00"),
    dom: t("12:30", "22:50"),
    observacao: "Quinta trabalhada: horário do Salão/Bar (assumido).",
  }),
  operacao({
    id: "cozinha-rose",
    nome: "Cozinha (Rose)",
    grupo: "Cozinha",
    qua: t("09:00", "18:20"),
    qui: t("09:00", "18:20"),
    sex: t("09:00", "18:20"),
    sab: t("10:00", "19:30"),
    dom: t("10:00", "19:30"),
  }),
  operacao({
    id: "cozinha-prod-1",
    nome: "Cozinha produção 1",
    grupo: "Cozinha",
    qua: t("09:20", "18:00"),
    qui: t("09:20", "18:00"),
    sex: t("09:20", "18:00"),
    sab: t("13:30", "00:00"),
    dom: t("13:30", "00:00"),
  }),
  operacao({
    id: "cozinha-prod-2",
    nome: "Cozinha produção 2",
    grupo: "Cozinha",
    qua: t("09:40", "18:20"),
    qui: t("09:40", "18:20"),
    sex: t("09:40", "18:20"),
    sab: t("13:30", "00:00"),
    dom: t("13:30", "00:00"),
  }),
  operacao({
    id: "cozinha-prod-noite",
    nome: "Cozinha produção/noite",
    grupo: "Cozinha",
    qua: t("09:20", "18:00"),
    qui: t("09:20", "18:00"),
    sex: t("15:20", "00:00"),
    sab: t("13:30", "00:00"),
    dom: t("13:30", "00:00"),
  }),
  operacao({
    id: "cozinha-noite",
    nome: "Cozinha noite",
    grupo: "Cozinha",
    qua: t("15:20", "00:00"),
    qui: t("15:20", "00:00"),
    sex: t("15:20", "00:00"),
    sab: t("13:30", "00:00"),
    dom: t("13:30", "00:00"),
  }),
  {
    id: "adm-paty",
    nome: "ADM (Paty)",
    grupo: "ADM",
    folgasDoExemplo: [6, 0],
    dias: { 1: t("08:30", "18:00"), 2: t("08:30", "18:00"), 3: t("08:30", "18:00"), 4: t("08:30", "18:00"), 5: t("08:30", "18:00"), 6: "folga", 0: "folga" },
  },
  {
    id: "adm-compras",
    nome: "ADM (Henrique/Compras)",
    grupo: "ADM",
    folgasDoExemplo: [6, 0],
    dias: { 1: t("08:30", "17:30"), 2: t("08:30", "18:00"), 3: t("08:30", "18:00"), 4: t("08:30", "18:00"), 5: t("08:30", "18:00"), 6: "folga", 0: "folga" },
  },
  {
    id: "adm-rh",
    nome: "ADM (RH)",
    grupo: "ADM",
    folgasDoExemplo: [6, 0],
    dias: { 1: t("08:40", "17:00"), 2: t("08:40", "18:20"), 3: t("08:40", "18:20"), 4: t("08:40", "18:20"), 5: t("08:40", "18:20"), 6: "folga", 0: "folga" },
  },
  {
    id: "aprendiz-guilherme",
    nome: "Jovem aprendiz (Guilherme, 23h)",
    grupo: "Jovem aprendiz",
    aPartirDe: "2027-01-01",
    folgasDoExemplo: [6, 0],
    dias: {
      1: t("09:00", "15:15", intervaloAprendiz),
      2: t("09:00", "15:15", intervaloAprendiz),
      3: t("09:00", "15:15", intervaloAprendiz),
      4: "curso",
      5: t("09:00", "15:15", intervaloAprendiz),
      6: "folga",
      0: "folga",
    },
  },
  {
    id: "aprendiz-guilherme-24h",
    nome: "Jovem aprendiz (Guilherme, 24h)",
    grupo: "Jovem aprendiz",
    aPartirDe: "2027-01-01",
    folgasDoExemplo: [6, 0],
    observacao: "A planilha traz dois horários para Guilherme (23h e 24h): confirmar qual vale.",
    dias: {
      1: t("09:00", "15:30", intervaloAprendiz),
      2: t("09:00", "15:30", intervaloAprendiz),
      3: t("09:00", "15:30", intervaloAprendiz),
      4: "curso",
      5: t("09:00", "15:30", intervaloAprendiz),
      6: "folga",
      0: "folga",
    },
  },
  {
    id: "aprendiz-italo",
    nome: "Jovem aprendiz (Italo)",
    grupo: "Jovem aprendiz",
    aPartirDe: "2027-01-01",
    folgasDoExemplo: [6, 0],
    dias: {
      1: "curso",
      2: t("10:30", "16:45", intervaloAprendiz),
      3: t("10:30", "16:45", intervaloAprendiz),
      4: t("10:30", "16:45", intervaloAprendiz),
      5: t("10:30", "16:45", intervaloAprendiz),
      6: "folga",
      0: "folga",
    },
  },
  {
    id: "aprendiz-caua",
    nome: "Jovem aprendiz (Kauã)",
    grupo: "Jovem aprendiz",
    aPartirDe: "2027-01-01",
    folgasDoExemplo: [6, 0],
    dias: {
      1: t("11:00", "17:15", intervaloAprendiz),
      2: t("11:00", "17:15", intervaloAprendiz),
      3: "curso",
      4: t("11:00", "17:15", intervaloAprendiz),
      5: t("11:00", "17:15", intervaloAprendiz),
      6: "folga",
      0: "folga",
    },
  },
  {
    id: "aprendiz-giulia",
    nome: "Jovem aprendiz (Giulia)",
    grupo: "Jovem aprendiz",
    aPartirDe: "2027-01-01",
    folgasDoExemplo: [6, 0],
    dias: {
      1: t("10:45", "17:00", intervaloAprendiz),
      2: t("11:45", "18:00", intervaloAprendiz),
      3: "curso",
      4: t("11:45", "18:00", intervaloAprendiz),
      5: t("11:45", "18:00", intervaloAprendiz),
      6: "folga",
      0: "folga",
    },
  },
];

// ---------------------------------------------------------------------------
// Limites legais de jornada (EC 141/2026, Decreto 13.173/2026, Portaria MTE 2.041/2026)
// ---------------------------------------------------------------------------
export const limitesDeJornada = {
  horasPorDia: 8, // sem acordo de compensação, o que passar de 8h é hora extra
  semanal: [
    { aPartirDe: "2026-12-16", horas: 42 },
    { aPartirDe: "2027-12-16", horas: 40 },
  ],
  semanalAntes: 44,
  aprendizHorasPorDia: 6, // CLT art. 432 (sem horas extras nem compensação)
};

export function limiteSemanalEm(dataIso: string): number {
  let limite = limitesDeJornada.semanalAntes;
  for (const l of limitesDeJornada.semanal) if (dataIso >= l.aPartirDe) limite = l.horas;
  return limite;
}

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Minutos trabalhados num turno (descontado o intervalo; "00:00" na saída = meia-noite). */
export function minutosDoTurno(turno: Turno): number {
  let fim = minutos(turno.saida);
  const ini = minutos(turno.entrada);
  if (fim <= ini) fim += 24 * 60;
  return fim - ini - (minutos(turno.intervalo[1]) - minutos(turno.intervalo[0]));
}

/** Hora de término em minutos desde a meia-noite do próprio dia (pode passar de 24h). */
export function fimDoTurno(turno: Turno): number {
  const ini = minutos(turno.entrada);
  let fim = minutos(turno.saida);
  if (fim <= ini) fim += 24 * 60;
  return fim;
}

export function inicioDoTurno(turno: Turno): number {
  return minutos(turno.entrada);
}

export const formatarMinutos = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;

export function modeloPorId(id: string | null | undefined): ModeloHorario | null {
  return modelosDeHorario.find((m) => m.id === id) ?? null;
}

/** Total da semana-exemplo da planilha (com as folgas do exemplo). */
export function totalDaSemanaExemplo(m: ModeloHorario): number {
  let total = 0;
  for (const [d, dia] of Object.entries(m.dias)) {
    if (typeof dia === "string" || m.folgasDoExemplo?.includes(Number(d))) continue;
    total += minutosDoTurno(dia);
  }
  return total;
}
