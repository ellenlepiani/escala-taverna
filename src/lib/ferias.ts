// Controle de férias: períodos aquisitivos e concessivos, saldo e alertas.
//
// Regras (CLT):
// - art. 130: 30 dias de férias a cada 12 meses; faltas injustificadas no período reduzem
//   (6 a 14 faltas: 24 dias; 15 a 23: 18; 24 a 32: 12; mais de 32: perde o direito).
// - art. 134: férias concedidas nos 12 meses seguintes ao período aquisitivo (concessivo);
//   §1º até 3 períodos, um com 14 dias corridos ou mais e os outros com 5 ou mais;
//   §3º não podem começar nos 2 dias antes de feriado ou de folga semanal.
// - art. 135: aviso por escrito com 30 dias de antecedência.
// - art. 137 e Súmula 81 do TST: dias gozados depois do prazo são pagos em dobro.
// - art. 136 §2º: menor de 18 anos estudante tira férias junto com as férias escolares.

import { feriadoEm } from "@/config/feriados";
import { naEscalaDeRevezamento } from "@/config/restaurante";
import { hojeISO, paraData, paraISO, somarDias } from "@/lib/datas";
import { fechamentoEm } from "@/lib/folgas";
import type { Afastamento, Funcionario } from "@/lib/tipos";

export type ParteDeFerias = {
  afastamento: Afastamento;
  inicio: string;
  fim: string;
  dias: number;
  situacao: "gozada" | "em-curso" | "programada";
  antecipada: boolean; // começou antes de completar o período aquisitivo
};

export type PeriodoAquisitivo = {
  numero: number;
  inicio: string;
  fim: string;
  concessivoFim: string; // último dia para gozar sem pagar em dobro
  faltas: number;
  direito: number;
  partes: ParteDeFerias[];
  diasUsados: number;
  saldo: number;
  situacao: "em-aquisicao" | "a-gozar" | "quitado" | "vencido";
  comecarAte: string | null; // último dia para começar e terminar dentro do prazo
  avisos: string[];
};

const dataBr = (iso: string) => iso.split("-").reverse().join("/");
const diasEntre = (a: string, b: string) => Math.round((paraData(b).getTime() - paraData(a).getTime()) / 864e5) + 1;

/** Soma anos a uma data (29/02 vira 28/02 em ano não bissexto). */
function somarAnos(iso: string, anos: number): string {
  const d = paraData(iso);
  const alvo = new Date(d.getFullYear() + anos, d.getMonth(), d.getDate());
  if (alvo.getMonth() !== d.getMonth()) alvo.setDate(0);
  return paraISO(alvo);
}

/** Dias de direito conforme as faltas injustificadas (art. 130). */
export function diasDeDireito(faltas: number): number {
  if (faltas <= 5) return 30;
  if (faltas <= 14) return 24;
  if (faltas <= 23) return 18;
  if (faltas <= 32) return 12;
  return 0;
}

/** Ausência que conta como falta injustificada: observação com "falta" (atestado não conta). */
function eFaltaInjustificada(a: Afastamento) {
  const obs = (a.observacao ?? "").toLowerCase();
  return a.tipo === "ausencia" && obs.includes("falta") && !obs.includes("justific") && !obs.includes("atestado");
}

function diasDentro(a: Afastamento, inicio: string, fim: string) {
  const ini = a.inicio > inicio ? a.inicio : inicio;
  const f = a.fim < fim ? a.fim : fim;
  return f < ini ? 0 : diasEntre(ini, f);
}

/** Dias da semana de folga fixa: segunda na escala de revezamento; sábado e domingo no ADM. */
function folgasFixas(f: Funcionario): number[] {
  return naEscalaDeRevezamento(f.setor) ? [1] : [6, 0];
}

/** Aviso sobre o dia de início das férias (art. 134 §3º). */
export function avisoInicioDeFerias(f: Funcionario, inicio: string): string | null {
  for (const k of [1, 2]) {
    const d = somarDias(inicio, k);
    const feriado = feriadoEm(d) ?? fechamentoEm(d);
    if (feriado) return `Férias começando em ${dataBr(inicio)}: fica a menos de 2 dias do feriado ou fechamento (${feriado}, ${dataBr(d)}).`;
    if (folgasFixas(f).includes(paraData(d).getDay()))
      return `Férias começando em ${dataBr(inicio)}: fica a menos de 2 dias da folga semanal (${dataBr(d)}). Pela lei, não podem começar nos 2 dias antes de uma folga.`;
  }
  return null;
}

export function periodosDeFerias(f: Funcionario, hoje = hojeISO()): PeriodoAquisitivo[] {
  if (!f.data_admissao) return [];
  const afast = f.afastamentos ?? [];
  const periodos: PeriodoAquisitivo[] = [];
  for (let k = 0; ; k++) {
    const inicio = somarAnos(f.data_admissao, k);
    if (inicio > hoje && k > 0) break;
    const fim = somarDias(somarAnos(f.data_admissao, k + 1), -1);
    const concessivoFim = somarDias(somarAnos(f.data_admissao, k + 2), -1);
    const faltas = afast.filter(eFaltaInjustificada).reduce((s, a) => s + diasDentro(a, inicio, fim), 0);
    periodos.push({
      numero: k + 1,
      inicio,
      fim,
      concessivoFim,
      faltas,
      direito: diasDeDireito(faltas),
      partes: [],
      diasUsados: 0,
      saldo: 0,
      situacao: "em-aquisicao",
      comecarAte: null,
      avisos: [],
    });
    if (k > 80) break;
  }

  // Distribui as férias cadastradas: cada uma vai para o período cujo prazo está correndo
  // no dia em que começa (o mais antigo, se houver mais de um); se não houver, para o
  // período mais antigo com saldo (férias antecipadas ou registro antigo).
  const ferias = afast.filter((a) => a.tipo === "ferias").sort((a, b) => a.inicio.localeCompare(b.inicio));
  const usado = new Map<number, number>();
  const livre = (p: PeriodoAquisitivo) => p.direito - (usado.get(p.numero) ?? 0);
  for (const a of ferias) {
    let restante = diasEntre(a.inicio, a.fim);
    let cursor = a.inicio;
    while (restante > 0) {
      const p =
        periodos.find((x) => livre(x) > 0 && x.fim < cursor && cursor <= x.concessivoFim) ??
        periodos.find((x) => livre(x) > 0 && x.inicio <= cursor);
      if (!p) break;
      const dias = Math.min(livre(p), restante);
      const fimParte = somarDias(cursor, dias - 1);
      p.partes.push({
        afastamento: a,
        inicio: cursor,
        fim: fimParte,
        dias,
        situacao: fimParte < hoje ? "gozada" : cursor <= hoje ? "em-curso" : "programada",
        antecipada: cursor <= p.fim,
      });
      usado.set(p.numero, (usado.get(p.numero) ?? 0) + dias);
      restante -= dias;
      cursor = somarDias(fimParte, 1);
    }
  }
  for (const p of periodos) p.partes.sort((x, y) => x.inicio.localeCompare(y.inicio));

  for (const p of periodos) {
    p.diasUsados = usado.get(p.numero) ?? 0;
    p.saldo = Math.max(0, p.direito - p.diasUsados);
    p.situacao = hoje <= p.fim ? "em-aquisicao" : p.saldo === 0 ? "quitado" : hoje <= p.concessivoFim ? "a-gozar" : "vencido";
    p.comecarAte = p.saldo > 0 ? somarDias(p.concessivoFim, -(p.saldo - 1)) : null;
    // Fracionamento (art. 134 §1º)
    const partes = new Set(p.partes.map((x) => x.afastamento.id)).size;
    if (partes > 3) p.avisos.push(`Férias divididas em ${partes} períodos: o máximo são 3.`);
    if (p.partes.some((x) => x.dias < 5)) p.avisos.push("Há período de férias com menos de 5 dias corridos.");
    if (p.saldo === 0 && p.direito >= 14 && !p.partes.some((x) => x.dias >= 14))
      p.avisos.push("Nenhum dos períodos tem 14 dias corridos ou mais (um deles precisa ter).");
    if (p.partes.some((x) => x.fim > p.concessivoFim))
      p.avisos.push(`Há dias de férias depois de ${dataBr(p.concessivoFim)} (fim do prazo): esses dias são pagos em dobro.`);
    if (p.faltas > 5) p.avisos.push(`${p.faltas} faltas sem justificativa no período: direito de ${p.direito} dias (art. 130).`);
  }
  return periodos;
}

/** Avisos de cada período de férias cadastrado (início e aviso de 30 dias). */
export function avisosDasFerias(f: Funcionario): string[] {
  const avisos: string[] = [];
  for (const a of f.afastamentos ?? []) {
    if (a.tipo !== "ferias") continue;
    const inicio = avisoInicioDeFerias(f, a.inicio);
    if (inicio) avisos.push(inicio);
    const criado = a.criado_em?.slice(0, 10);
    if (criado && criado <= a.inicio && diasEntre(criado, a.inicio) - 1 < 30)
      avisos.push(`Férias de ${dataBr(a.inicio)} cadastradas com menos de 30 dias de antecedência: o aviso por escrito precisa ser dado 30 dias antes.`);
  }
  if (/aprendiz/i.test(f.funcao))
    avisos.push("Jovem aprendiz menor de 18 anos e estudante: as férias devem coincidir com as férias escolares.");
  return avisos;
}

export type AlertaDeFerias = { funcionario: Funcionario; periodo: PeriodoAquisitivo; urgente: boolean };

/** Quem ainda precisa tirar férias dentro do prazo (o mais urgente primeiro). */
export function alertasDeFerias(funcionarios: Funcionario[], hoje = hojeISO()): AlertaDeFerias[] {
  const alertas: AlertaDeFerias[] = [];
  for (const f of funcionarios.filter((x) => x.ativo)) {
    for (const p of periodosDeFerias(f, hoje)) {
      if (p.situacao !== "a-gozar") continue;
      alertas.push({ funcionario: f, periodo: p, urgente: !!p.comecarAte && diasEntre(hoje, p.comecarAte) <= 90 });
    }
  }
  return alertas.sort((a, b) => (a.periodo.comecarAte ?? "").localeCompare(b.periodo.comecarAte ?? ""));
}
