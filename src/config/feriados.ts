// Feriados da cidade de São Paulo (nacionais, estadual e municipais).
// Carnaval e Quarta-feira de Cinzas são ponto facultativo, não feriado: não entram.
// Para incluir um feriado avulso (ex.: decretado de última hora), use `extras`.
//
// Fontes: Lei 662/1949 e Lei 10.607/2002 (nacionais), Lei 14.759/2023 (Consciência
// Negra, nacional), Lei Estadual 9.497/1997 (9 de julho) e calendário oficial da
// Prefeitura de São Paulo (25/01, Sexta-feira Santa e Corpus Christi).

const FIXOS: [string, string][] = [
  ["01-01", "Confraternização Universal"],
  ["01-25", "Aniversário de São Paulo"],
  ["04-21", "Tiradentes"],
  ["05-01", "Dia do Trabalho"],
  ["07-09", "Revolução Constitucionalista (SP)"],
  ["09-07", "Independência do Brasil"],
  ["10-12", "Nossa Senhora Aparecida"],
  ["11-02", "Finados"],
  ["11-15", "Proclamação da República"],
  ["11-20", "Consciência Negra"],
  ["12-25", "Natal"],
];

// Feriados avulsos: "AAAA-MM-DD": "nome"
const extras: Record<string, string> = {};

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const cache = new Map<number, Map<string, string>>();

export function feriadosDoAno(ano: number): Map<string, string> {
  if (cache.has(ano)) return cache.get(ano)!;
  const lista = new Map<string, string>();
  for (const [md, nome] of FIXOS) lista.set(`${ano}-${md}`, nome);
  const p = pascoa(ano);
  const sexta = new Date(p);
  sexta.setDate(p.getDate() - 2);
  lista.set(iso(sexta), "Sexta-feira Santa");
  const corpus = new Date(p);
  corpus.setDate(p.getDate() + 60);
  lista.set(iso(corpus), "Corpus Christi");
  for (const [d, nome] of Object.entries(extras)) if (d.startsWith(`${ano}-`)) lista.set(d, nome);
  cache.set(ano, lista);
  return lista;
}

/** Nome do feriado nesta data (ex.: "Natal") ou null. */
export function feriadoEm(dataIso: string): string | null {
  return feriadosDoAno(Number(dataIso.slice(0, 4))).get(dataIso) ?? null;
}
