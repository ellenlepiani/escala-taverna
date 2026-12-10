// Mapa de posições: quem fica em cada posição em cada dia, e onde entra Extra.
// Usa as posições e habilidades de src/config/restaurante.ts.

import {
  apoioEmOutraFuncao,
  cozinha,
  extras as regraExtras,
  papelSemPosicao,
  posicoes,
  regrasDeFolga,
  restricoesDePosicao,
  type Posicao,
  type Setor,
} from "@/config/restaurante";
import { paraData } from "@/lib/datas";
import { afastamentoEm, eDiaFechado, mesmoNome, trabalhaNoPeriodo, turnoDoDia, type Periodo } from "@/lib/folgas";
import type { Afastamento, Funcionario } from "@/lib/tipos";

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
  fora: { funcionario: Funcionario; afastamento: Afastamento }[]; // férias, licença, ausência
};

const diaSemana = (iso: string) => paraData(iso).getDay();

export function posicoesDoSetor(setor: Setor) {
  return posicoes.filter((p) => p.setor === setor);
}

/** Lista de candidatos de uma posição, em ordem de preferência. */
/** Restrição de posição da pessoa (ex.: gestante só em Praça 20, Bruxa ou Reposição). */
function restricaoDe(p: Funcionario) {
  return restricoesDePosicao.find((r) => mesmoNome(r.nome, p.nome)) ?? null;
}

function candidatos(pos: Posicao, pessoas: Funcionario[], data: string, presentes: Funcionario[] = pessoas): Funcionario[] {
  if (pos.setor !== "Cozinha") {
    const ds = diaSemana(data);
    const lista: Funcionario[] = [];
    for (const cargo of pos.cargos ?? []) {
      for (const p of pessoas) if (mesmoNome(p.funcao, cargo) && !lista.includes(p)) lista.push(p);
    }
    // Apoio em outra função (ex.: maitre na praça de terça a quinta, com o gerente na casa).
    for (const a of apoioEmOutraFuncao) {
      if (!a.dias.includes(ds) || !a.cargosDaPosicao.some((c) => pos.cargos?.[0] === c)) continue;
      if (a.exigePresente && !presentes.some((p) => mesmoNome(p.funcao, a.exigePresente!))) continue;
      for (const p of pessoas) if (mesmoNome(p.funcao, a.cargo) && !lista.includes(p)) lista.push(p);
    }
    // Posições por pessoa (gestantes): primeiro nas posições indicadas; nas outras, só se faltar
    // gente (preferência) ou nunca (obrigatória).
    const indicada = (p: Funcionario) => !!restricaoDe(p)?.posicoes.some((n) => mesmoNome(n, pos.nome));
    const permitidos = lista.filter((p) => !restricaoDe(p)?.obrigatoria || indicada(p));
    return [
      ...permitidos.filter((p) => restricaoDe(p) && indicada(p)),
      ...permitidos.filter((p) => !restricaoDe(p)),
      ...permitidos.filter((p) => restricaoDe(p) && !indicada(p)),
    ];
  }
  const ds = diaSemana(data);
  const fds = cozinha.diasDuasCozinhas.includes(ds);
  const habil = (p: Funcionario) => {
    const chave = Object.keys(cozinha.habilidades).find((n) => mesmoNome(n, p.nome));
    if (!chave) return [];
    const h = cozinha.habilidades[chave];
    if (ds === 0 && h.domingo) return h.domingo;
    return fds ? h.fimDeSemana : h.semana;
  };
  // "Chapa" vale para qualquer cozinha; "Chapa@Térreo" só para a do térreo.
  const indice = (p: Funcionario) =>
    habil(p).findIndex((x) => x === pos.funcao || x === `${pos.funcao}@${pos.cozinha}`);
  const cobertura = (p: Funcionario) => cozinha.somenteCobertura.some((n) => mesmoNome(n, p.nome));
  return pessoas
    .filter((p) => indice(p) >= 0)
    .sort((a, b) => indice(a) - indice(b) || Number(cobertura(a)) - Number(cobertura(b)));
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
  const listas = new Map(abertas.map((p) => [p, candidatos(p, pessoas, data, pessoas)]));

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
  if (eDiaFechado(data)) return { data, fechado: true, linhas: [], outros: [], folga: [], fora: [] };
  const fora = funcionarios
    .filter((f) => f.setor === setor && f.ativo)
    .map((f) => ({ funcionario: f, afastamento: afastamentoEm(f, data) }))
    .filter((x): x is MapaDoDia["fora"][number] => x.afastamento !== null)
    .sort((a, b) => a.funcionario.nome.localeCompare(b.funcionario.nome, "pt-BR"));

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
    if (pos && candidatos(pos, [f], data, presentes).length) fixas.set(pos, f);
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
    // Cobrindo: ocupada por alguém que não é o titular natural (ex.: maitre no caixa ou na praça).
    const indice = f && pos.cargos ? pos.cargos.findIndex((c) => mesmoNome(c, f.funcao)) : 0;
    const mesmaFuncao = ["Líder de praça", "Atendente líder", "Atendente e recepcionista"];
    return {
      posicao: pos,
      funcionario: f,
      cobrindo:
        cobrindo.has(pos) ||
        indice === -1 ||
        (indice > 0 && !mesmaFuncao.includes(f?.funcao ?? "")) ||
        (!!f && cozinha.somenteCobertura.some((n) => mesmoNome(n, f.nome))),
      fechada: !f && !!pos.podeFecharEm?.includes(ds),
    };
  });

  for (const f of presentes) {
    if (usados.has(f.id)) continue;
    outros.push({ funcionario: f, papel: papelSemPosicao[f.funcao] ?? "Volante / apoio" });
  }
  return { data, fechado: false, linhas, outros, folga, fora };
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
  datasExtra: string[];
};

export function resumoDeExtras(
  funcionarios: Funcionario[],
  folgasIds: Set<string>,
  periodo: Periodo,
  setor: Setor,
) {
  const linhas = new Map<Posicao, LinhaResumo>(
    posicoesDoSetor(setor).map((p) => [
      p,
      { posicao: p, diasAbertos: 0, diasExtra: 0, porSemana: 0, recomendacao: null, datasExtra: [] },
    ]),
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
        r.datasExtra.push(data);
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

// ---------------------------------------------------------------------------
// Sugestões de contratação
// Junta as necessidades de Extra que se repetem toda semana em perfis de uma
// pessoa fixa (5 dias por semana). Pode juntar posições diferentes cujos dias se
// completam, inclusive funções mistas (ex.: atendimento ter–qui + recepção sex–dom).
// ---------------------------------------------------------------------------
const ORDEM_DIAS = [2, 3, 4, 5, 6, 0];

export type DiaDaSugestao = { ds: number; posicao: string; familia: string; folga?: boolean };

export type SugestaoContratacao = {
  cargo: string;
  mista: boolean;
  dias: DiaDaSugestao[]; // em ordem de terça a domingo
  diariasNoMes: number; // diárias de Extra que a contratação elimina (estimativa)
};

/** Família de contratação da posição (ex.: Atendente, Recepcionista, Auxiliar de cozinha). */
export function familiaDaPosicao(pos: Posicao): string {
  if (pos.setor === "Cozinha") return regraExtras.familiaCozinha[pos.funcao ?? ""] ?? regraExtras.familiaCozinhaPadrao;
  return pos.cargos?.[0] ?? pos.nome;
}

function cargoDoGrupo(familias: Set<string>): { cargo: string; mista: boolean } | null {
  if (familias.size === 1) return { cargo: [...familias][0], mista: false };
  const mista = regraExtras.funcoesMistas.find((m) => [...familias].every((f) => m.funcoes.includes(f)));
  return mista ? { cargo: mista.cargo, mista: true } : null;
}

export function sugestoesDeContratacao(resumo: ReturnType<typeof resumoDeExtras>, periodo: Periodo) {
  const semanas = periodo.semanas.length;
  type Unidade = { pos: Posicao; familia: string; porDia: Map<number, number>; dias: number[] };

  // 1) Para cada posição, os dias da semana em que o Extra se repete.
  const unidades: Unidade[] = [];
  for (const l of resumo.linhas) {
    if (l.datasExtra.length === 0) continue;
    const porDia = new Map<number, number>();
    for (const d of l.datasExtra) porDia.set(diaSemana(d), (porDia.get(diaSemana(d)) ?? 0) + 1);
    const dias = ORDEM_DIAS.filter((ds) => (porDia.get(ds) ?? 0) / semanas >= regraExtras.diaRecorrenteAPartirDe);
    if (dias.length) unidades.push({ pos: l.posicao, familia: familiaDaPosicao(l.posicao), porDia, dias });
  }

  const sugestoes: SugestaoContratacao[] = [];
  let livres = [...unidades];

  function registrar(grupo: Unidade[]) {
    const tipo = cargoDoGrupo(new Set(grupo.map((u) => u.familia)))!;
    const dias: DiaDaSugestao[] = [];
    for (const ds of ORDEM_DIAS) {
      // Dia que duas posições disputam: fica com a que entrou para completar (bloco de dias contínuo).
      const u = [...grupo].reverse().find((x) => x.dias.includes(ds));
      if (u) dias.push({ ds, posicao: u.pos.nome, familia: u.familia });
    }
    // Escala 5x2: com 6 dias, a folga fica no dia de menor movimento (esse dia continua com Extra).
    if (dias.length > 5) {
      const folga = [...dias].sort(
        (a, b) => (regrasDeFolga.custoDoDia[a.ds] ?? 9) - (regrasDeFolga.custoDoDia[b.ds] ?? 9),
      )[0];
      folga.folga = true;
    }
    const diariasNoMes = dias
      .filter((d) => !d.folga)
      .reduce((soma, d) => soma + (grupo.find((u) => u.pos.nome === d.posicao)!.porDia.get(d.ds) ?? 0), 0);
    sugestoes.push({ ...tipo, dias, diariasNoMes });
    livres = livres.filter((u) => !grupo.includes(u));
  }

  const compativeis = (grupo: Unidade[], v: Unidade) =>
    cargoDoGrupo(new Set([...grupo.map((u) => u.familia), v.familia])) !== null;
  // Quantas posições combinam com esta (as mais difíceis de encaixar escolhem primeiro).
  const parceiros = (u: Unidade) => livres.filter((v) => v !== u && compativeis([u], v)).length;
  const DIAS_DE_TRABALHO = 5; // escala 5x2

  /** Completa o grupo com posições cujos dias faltam, até 5 dias de trabalho. */
  function estender(grupo: Unidade[]): { grupo: Unidade[]; dias: Set<number> } {
    const dias = new Set(grupo.flatMap((u) => u.dias));
    while (dias.size < DIAS_DE_TRABALHO) {
      let melhor: Unidade | null = null;
      let melhorNovos = 0;
      for (const v of livres) {
        if (grupo.includes(v) || !compativeis(grupo, v)) continue;
        const novos = v.dias.filter((d) => !dias.has(d)).length;
        if (novos > melhorNovos || (novos === melhorNovos && novos > 0 && melhor && parceiros(v) < parceiros(melhor))) {
          melhor = v;
          melhorNovos = novos;
        }
      }
      if (!melhor) break;
      grupo.push(melhor);
      melhor.dias.forEach((d) => dias.add(d));
    }
    return { grupo, dias };
  }

  // 2) Posições que sozinhas já pedem uma pessoa fixa (completadas até 5 dias, se der).
  const sementes = livres.filter((u) => u.dias.length >= regraExtras.contratarAPartirDe).sort((a, b) => b.dias.length - a.dias.length);
  for (const u of sementes) if (livres.includes(u)) registrar(estender([u]).grupo);

  // 3) Juntar posições cujos dias se completam (mesma função ou função mista permitida).
  for (;;) {
    const ordem = [...livres].sort((a, b) => parceiros(a) - parceiros(b) || b.dias.length - a.dias.length);
    let montou = false;
    for (const u of ordem) {
      const { grupo, dias } = estender([u]);
      if (grupo.length > 1 && dias.size >= regraExtras.contratarAPartirDe) {
        registrar(grupo);
        montou = true;
        break;
      }
    }
    if (!montou) break;
  }

  const eliminadas = sugestoes.reduce((s, x) => s + x.diariasNoMes, 0);
  return { sugestoes, diariasRestantes: Math.max(0, resumo.totalExtras - eliminadas) };
}
