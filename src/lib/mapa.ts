// Mapa de posições: quem fica em cada posição em cada dia, e onde entra Extra.
// Usa as posições e habilidades de src/config/restaurante.ts.

import {
  cozinha,
  extras as regraExtras,
  papelSemPosicao,
  posicoes,
  type Posicao,
  type Setor,
} from "@/config/restaurante";
import { paraData } from "@/lib/datas";
import { eDiaFechado, mesmoNome, trabalhaNoPeriodo, turnoDoDia, type Periodo } from "@/lib/folgas";
import type { Funcionario } from "@/lib/tipos";

export type LinhaMapa = {
  posicao: Posicao;
  funcionario: Funcionario | null; // null = Extra (ou fechada)
  cobrindo?: boolean; // pessoa de outra função cobrindo
  fechada?: boolean;
};

export type MapaDoDia = {
  data: string;
  fechado: boolean; // segunda
  linhas: LinhaMapa[];
  outros: { funcionario: Funcionario; papel: string }[];
  folga: Funcionario[];
};

const diaSemana = (iso: string) => paraData(iso).getDay();

export function posicoesDoSetor(setor: Setor) {
  return posicoes.filter((p) => p.setor === setor);
}

/** Lista de candidatos de uma posição, em ordem de preferência. */
function candidatos(pos: Posicao, pessoas: Funcionario[], data: string): Funcionario[] {
  if (pos.setor !== "Cozinha") {
    const lista: Funcionario[] = [];
    for (const cargo of pos.cargos ?? []) {
      for (const p of pessoas) if (mesmoNome(p.funcao, cargo) && !lista.includes(p)) lista.push(p);
    }
    return lista;
  }
  const fds = cozinha.diasDuasCozinhas.includes(diaSemana(data));
  const habil = (p: Funcionario) => {
    const chave = Object.keys(cozinha.habilidades).find((n) => mesmoNome(n, p.nome));
    if (!chave) return [];
    return fds ? cozinha.habilidades[chave].fimDeSemana : cozinha.habilidades[chave].semana;
  };
  const cobertura = (p: Funcionario) => cozinha.somenteCobertura.some((n) => mesmoNome(n, p.nome));
  return pessoas
    .filter((p) => habil(p).includes(pos.funcao ?? ""))
    .sort(
      (a, b) =>
        habil(a).indexOf(pos.funcao!) - habil(b).indexOf(pos.funcao!) ||
        Number(cobertura(a)) - Number(cobertura(b)),
    );
}

/**
 * Distribui as pessoas nas posições (emparelhamento máximo, respeitando a ordem:
 * as primeiras posições nunca perdem quem já ganharam).
 */
function distribuir(abertas: Posicao[], pessoas: Funcionario[], data: string, fixas: Map<Posicao, Funcionario>) {
  const dono = new Map<string, Posicao>(); // funcionario_id -> posição
  const ocupante = new Map<Posicao, Funcionario>();
  for (const [pos, f] of fixas) {
    dono.set(f.id, pos);
    ocupante.set(pos, f);
  }
  const listas = new Map(abertas.map((p) => [p, candidatos(p, pessoas, data)]));

  function tentar(pos: Posicao, visitados: Set<string>): boolean {
    for (const f of listas.get(pos) ?? []) {
      if (visitados.has(f.id)) continue;
      visitados.add(f.id);
      const atual = dono.get(f.id);
      if (atual && fixas.has(atual)) continue;
      if (!atual || tentar(atual, visitados)) {
        dono.set(f.id, pos);
        ocupante.set(pos, f);
        return true;
      }
    }
    return false;
  }
  for (const pos of abertas) if (!ocupante.has(pos)) tentar(pos, new Set());
  return ocupante;
}

export function montarMapaDoDia(
  funcionarios: Funcionario[],
  folgasIds: Set<string>,
  data: string,
  setor: Setor,
): MapaDoDia {
  const doSetor = funcionarios
    .filter((f) => f.setor === setor && trabalhaNoPeriodo(f, data))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  if (eDiaFechado(data)) return { data, fechado: true, linhas: [], outros: [], folga: [] };

  const ds = diaSemana(data);
  const folga = doSetor.filter((f) => folgasIds.has(`${f.id}|${data}`));
  let presentes = doSetor.filter((f) => !folgasIds.has(`${f.id}|${data}`));
  const outros: MapaDoDia["outros"] = [];

  // Cozinha: quem está na produção da manhã não entra na operação.
  if (setor === "Cozinha") {
    for (const f of presentes) if (turnoDoDia(f, data) === "Produção") outros.push({ funcionario: f, papel: "Produção (manhã)" });
    presentes = presentes.filter((f) => turnoDoDia(f, data) === "Operação");
  }

  const abertas = posicoesDoSetor(setor).filter((p) => p.dias.includes(ds));

  // Posição preferida de cada um entra primeiro.
  const fixas = new Map<Posicao, Funcionario>();
  for (const f of presentes) {
    if (!f.posicao_preferida) continue;
    const pos = abertas.find((p) => mesmoNome(p.nome, f.posicao_preferida!) && !fixas.has(p));
    if (pos && candidatos(pos, [f], data).length) fixas.set(pos, f);
  }

  const ocupante = distribuir(abertas, presentes, data, fixas);

  // Quem sobrou cobre as posições com reserva (ex.: Apoio e Pia da cozinha).
  const usados = new Set([...ocupante.values()].map((f) => f.id));
  const cobrindo = new Set<Posicao>();
  for (const pos of abertas) {
    if (ocupante.has(pos) || !pos.reserva) continue;
    const livre = presentes.find(
      (f) => !usados.has(f.id) && (pos.reserva!.includes("*") || pos.reserva!.some((c) => mesmoNome(c, f.funcao))),
    );
    if (livre) {
      ocupante.set(pos, livre);
      usados.add(livre.id);
      cobrindo.add(pos);
    }
  }

  const linhas: LinhaMapa[] = abertas.map((pos) => {
    const f = ocupante.get(pos) ?? null;
    // Cobrindo: ocupada por alguém que não é o titular natural (ex.: maitre no caixa).
    const indice = f && pos.cargos ? pos.cargos.findIndex((c) => mesmoNome(c, f.funcao)) : 0;
    return {
      posicao: pos,
      funcionario: f,
      cobrindo:
        cobrindo.has(pos) ||
        (indice > 0 && f?.funcao !== "Atendente líder") ||
        (!!f && cozinha.somenteCobertura.some((n) => mesmoNome(n, f.nome))),
      fechada: !f && !!pos.podeFecharEm?.includes(ds),
    };
  });

  for (const f of presentes) {
    if (usados.has(f.id)) continue;
    outros.push({ funcionario: f, papel: papelSemPosicao[f.funcao] ?? "Volante / apoio" });
  }
  return { data, fechado: false, linhas, outros, folga };
}

// ---------------------------------------------------------------------------
// Resumo de Extras do mês
// ---------------------------------------------------------------------------
export type Recomendacao = "contratar" | "recorrente" | "esporadico";

export const ROTULO_RECOMENDACAO: Record<Recomendacao, string> = {
  contratar: "Contratar",
  recorrente: "Extra recorrente",
  esporadico: "Extra esporádico",
};

export type LinhaResumo = {
  posicao: Posicao;
  diasAbertos: number;
  diasExtra: number;
  porSemana: number;
  recomendacao: Recomendacao | null;
};

export function resumoDeExtras(
  funcionarios: Funcionario[],
  folgasIds: Set<string>,
  periodo: Periodo,
  setor: Setor,
) {
  const linhas = new Map<Posicao, LinhaResumo>(
    posicoesDoSetor(setor).map((p) => [p, { posicao: p, diasAbertos: 0, diasExtra: 0, porSemana: 0, recomendacao: null }]),
  );
  const extrasPorDia: Record<string, number> = {};
  for (const data of periodo.dias) {
    const mapa = montarMapaDoDia(funcionarios, folgasIds, data, setor);
    extrasPorDia[data] = 0;
    for (const l of mapa.linhas) {
      if (l.fechada) continue;
      const r = linhas.get(l.posicao)!;
      r.diasAbertos++;
      if (!l.funcionario) {
        r.diasExtra++;
        extrasPorDia[data]++;
      }
    }
  }
  const semanas = periodo.semanas.length;
  for (const r of linhas.values()) {
    r.porSemana = r.diasExtra / semanas;
    r.recomendacao =
      r.diasExtra === 0
        ? null
        : r.porSemana >= regraExtras.contratarAPartirDe
          ? "contratar"
          : r.porSemana >= regraExtras.recorrenteAPartirDe
            ? "recorrente"
            : "esporadico";
  }
  const lista = [...linhas.values()];
  const totalExtras = lista.reduce((s, r) => s + r.diasExtra, 0);
  return {
    linhas: lista,
    extrasPorDia,
    totalExtras,
    contratar: lista.filter((r) => r.recomendacao === "contratar").length,
    // Uma pessoa fixa trabalha 5 dias por semana (escala 5x2).
    equivalenteTempoIntegral: totalExtras / (5 * semanas),
  };
}
