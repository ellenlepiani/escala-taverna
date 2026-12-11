// Folgas: período do mês, gerador automático (escala 5x2) e conferência das regras.
// As regras vêm de src/config/restaurante.ts.

import { feriadoEm } from "@/config/feriados";
import {
  cozinha,
  folgasCombinadas,
  naEscalaDeRevezamento,
  posicoes,
  regrasDeFolga,
  type Setor,
} from "@/config/restaurante";

import { paraData, somarDias } from "@/lib/datas";
import type { Afastamento, Funcionario } from "@/lib/tipos";

export const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const diaSemana = (iso: string) => paraData(iso).getDay();
const mesDe = (iso: string) => Number(iso.slice(5, 7));
const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export type Periodo = {
  ano: number;
  mes: number; // 1 a 12
  inicio: string; // segunda da primeira semana
  fim: string; // domingo da última semana
  semanas: string[]; // segundas
  dias: string[];
};

/**
 * O mês da escala é formado pelas semanas (segunda a domingo) que terminam
 * dentro do mês. Assim toda semana fica inteira e os domingos são os do mês.
 */
export function periodoDoMes(ano: number, mes: number): Periodo {
  const primeiro = `${ano}-${String(mes).padStart(2, "0")}-01`;
  const primeiroDomingo = somarDias(primeiro, (7 - diaSemana(primeiro)) % 7);
  const inicio = somarDias(primeiroDomingo, -6);
  const semanas: string[] = [];
  for (let seg = inicio; mesDe(somarDias(seg, 6)) === mes; seg = somarDias(seg, 7)) {
    semanas.push(seg);
  }
  const fim = somarDias(semanas[semanas.length - 1], 6);
  const dias: string[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) dias.push(d);
  return { ano, mes, inicio, fim, semanas, dias };
}

/** Mês da escala a que uma data pertence (o mês do domingo da semana dela). */
export function mesDaData(iso: string): { ano: number; mes: number } {
  const ds = diaSemana(iso);
  const domingo = somarDias(iso, ds === 0 ? 0 : 7 - ds);
  return { ano: Number(domingo.slice(0, 4)), mes: mesDe(domingo) };
}

export function mudarMes(ano: number, mes: number, delta: number) {
  const total = ano * 12 + (mes - 1) + delta;
  return { ano: Math.floor(total / 12), mes: (total % 12) + 1 };
}

/** Segunda da semana do período que contém a data. */
export function semanaDe(iso: string): string {
  const ds = diaSemana(iso);
  return somarDias(iso, ds === 0 ? -6 : 1 - ds);
}

/** Custo de folgar nesta data (menor = mais indicado), considerando feriados. */
export function custoDaFolga(iso: string): number {
  const ds = diaSemana(iso);
  const custo = regrasDeFolga.custoDoDia[ds] ?? 9;
  return feriadoEm(iso) ? Math.max(custo, regrasDeFolga.custoFeriado) : custo;
}

/** Fechamento de fim de ano nesta data (ex.: "Natal") ou null. */
export function fechamentoEm(iso: string): string | null {
  const md = iso.slice(5);
  return regrasDeFolga.fechamentoAnual.datas.includes(md) ? (regrasDeFolga.fechamentoAnual.nomes[md] ?? "Fechado") : null;
}

/** Casa fechada: segunda (folga fixa de todos) ou fechamento de fim de ano. */
export function eDiaFechado(iso: string) {
  return diaSemana(iso) === regrasDeFolga.diaFechado || fechamentoEm(iso) !== null;
}

/** A semana exige a 2ª folga? (escala 5x2 obrigatória a partir de 16/12/2026) */
export function semanaExige5x2(segunda: string): boolean {
  return somarDias(segunda, 6) >= regrasDeFolga.escala5x2APartirDe;
}

/** Folgas combinadas (planilha) que caem no período, a partir de uma data. */
export function folgasCombinadasNoPeriodo(funcionarios: Funcionario[], periodo: Periodo, aPartirDe = ""): Set<string> {
  const chaves = new Set<string>();
  for (const [data, nomes] of Object.entries(folgasCombinadas)) {
    if (data < periodo.inicio || data > periodo.fim || data < aPartirDe) continue;
    for (const n of nomes) {
      const p = funcionarios.find((f) => f.ativo && mesmoNome(f.nome, n));
      if (p) chaves.add(`${p.id}|${data}`);
    }
  }
  return chaves;
}

/** Semana (segunda) com fechamento de fim de ano de terça a domingo: ele é a folga da semana. */
export function semanaComFechamento(segunda: string): boolean {
  return [1, 2, 3, 4, 5, 6].some((k) => fechamentoEm(somarDias(segunda, k)) !== null);
}

// ---------------------------------------------------------------------------
// Afastamentos: férias, licença e ausência (falta, atestado)
// ---------------------------------------------------------------------------

/** Afastamento que cobre esta data (férias/licença têm prioridade sobre ausência). */
export function afastamentoEm(f: Funcionario, iso: string): Afastamento | null {
  if (f.afastamentos) {
    const doDia = f.afastamentos.filter((a) => a.inicio <= iso && iso <= a.fim);
    return doDia.find((a) => a.tipo !== "ausencia") ?? doDia[0] ?? null;
  }
  // Compatibilidade: situação antiga, antes de rodar supabase/afastamentos.sql.
  const s = f.situacao ?? "ativo";
  if ((s === "ferias" || s === "licenca") && (!f.situacao_ate || iso < f.situacao_ate)) {
    return {
      id: "antigo",
      funcionario_id: f.id,
      tipo: s,
      inicio: "2000-01-01",
      fim: f.situacao_ate ? somarDias(f.situacao_ate, -1) : "9999-12-31",
      observacao: null,
    };
  }
  return null;
}

/** Fora nesta data por qualquer motivo (férias, licença ou ausência)? */
export function afastadoEm(f: Funcionario, iso: string): boolean {
  return afastamentoEm(f, iso) !== null;
}

/** De férias ou licença nesta data? (a ausência não conta aqui) */
export function emFeriasOuLicenca(f: Funcionario, iso: string): boolean {
  const a = afastamentoEm(f, iso);
  return !!a && a.tipo !== "ausencia";
}

/** Ausente (falta, atestado) nesta data? */
export function ausenteEm(f: Funcionario, iso: string): boolean {
  return afastamentoEm(f, iso)?.tipo === "ausencia";
}

/** Entra na escala nesta data? (ativo, não desativado e não afastado) */
export function trabalhaNoPeriodo(f: Funcionario, iso: string): boolean {
  return f.ativo && !afastadoEm(f, iso);
}

/** Semana sem férias/licença de terça a domingo: só ela exige a 2ª folga. */
export function semanaLivre(f: Funcionario, segunda: string): boolean {
  return f.ativo && [1, 2, 3, 4, 5, 6].every((k) => !emFeriasOuLicenca(f, somarDias(segunda, k)));
}

export type SituacaoDoDomingo = "folga" | "trabalho" | "descanso" | "desconhecido";

/**
 * O que a pessoa fez num domingo: folga, trabalho, descanso (férias, licença ou
 * ausência, que zera a sequência) ou desconhecido (antes do histórico do sistema).
 */
export function situacaoDoDomingo(f: Funcionario, domingo: string, temFolga: boolean): SituacaoDoDomingo {
  if (domingo < regrasDeFolga.domingos.historicoDesde) return "desconhecido";
  if (fechamentoEm(domingo)) return "folga"; // casa fechada: todos descansam no domingo
  if (afastadoEm(f, domingo)) return "descanso";
  return temFolga ? "folga" : "trabalho";
}

/** Quantos domingos seguidos a pessoa trabalhou antes deste (para a regra dos homens). */
export function domingosTrabalhadosAntes(
  f: Funcionario,
  domingo: string,
  temFolga: (d: string) => boolean,
): number {
  let n = 0;
  for (let d = somarDias(domingo, -7); n < 12; d = somarDias(d, -7)) {
    if (situacaoDoDomingo(f, d, temFolga(d)) !== "trabalho") break;
    n++;
  }
  return n;
}

export function mesmoNome(a: string, b: string) {
  return normalizar(a) === normalizar(b);
}

/** Turno do funcionário num dia de trabalho: "Produção" ou "Operação". */
export function turnoDoDia(f: Funcionario, iso: string): "Produção" | "Operação" {
  const ds = diaSemana(iso);
  const naProducao = cozinha.producao.some((n) => mesmoNome(n, f.nome));
  if (!naProducao || !cozinha.diasDeProducao.includes(ds)) return "Operação";
  if (ds === 5 && cozinha.noiteNaSexta.some((n) => mesmoNome(n, f.nome))) return "Operação";
  return "Produção";
}

// ---------------------------------------------------------------------------
// Grupos de regras resolvidos para ids
// ---------------------------------------------------------------------------
type Grupo = { ids: Set<string>; motivo: string };

function resolverGrupos(
  grupos: { nomes?: string[]; cargo?: string; motivo: string }[],
  pessoas: Funcionario[],
): Grupo[] {
  return grupos.map((g) => ({
    motivo: g.motivo,
    ids: new Set(
      pessoas
        .filter((p) =>
          g.cargo
            ? mesmoNome(p.funcao, g.cargo)
            : (g.nomes ?? []).some((n) => mesmoNome(n, p.nome)),
        )
        .map((p) => p.id),
    ),
  }));
}

function regrasResolvidas(pessoas: Funcionario[]) {
  const mesmoDia = resolverGrupos(regrasDeFolga.naoFolgamNoMesmoDia, pessoas);
  const mesmoFds = resolverGrupos(regrasDeFolga.naoFolgamNoMesmoFimDeSemana, pessoas);
  const mesmoDomingo = resolverGrupos(regrasDeFolga.naoFolgamNoMesmoDomingo, pessoas);
  const limiteDia = regrasDeFolga.limiteNoMesmoDia.map((g) => ({
    ...resolverGrupos([g], pessoas)[0],
    maximo: g.maximo,
  }));
  const preferidos = new Map<string, { dias: number[]; motivo: string }>();
  for (const r of regrasDeFolga.diasPreferidos) {
    const p = pessoas.find((x) => mesmoNome(x.nome, r.nome));
    if (p) preferidos.set(p.id, { dias: r.dias, motivo: r.motivo });
  }
  const proibidos = new Map<string, { dias: number[]; motivo: string }>();
  for (const r of regrasDeFolga.diasProibidos) {
    const p = pessoas.find((x) => mesmoNome(x.nome, r.nome));
    if (p) proibidos.set(p.id, { dias: r.dias, motivo: r.motivo });
  }
  const evitar = new Map<string, { dias: number[]; motivo: string }>();
  for (const r of regrasDeFolga.diasEvitar) {
    for (const n of r.nomes) {
      const p = pessoas.find((x) => mesmoNome(x.nome, n));
      if (p) evitar.set(p.id, { dias: r.dias, motivo: r.motivo });
    }
  }
  return { mesmoDia, mesmoFds, mesmoDomingo, limiteDia, preferidos, proibidos, evitar };
}

// ---------------------------------------------------------------------------
// Gerador
// ---------------------------------------------------------------------------
export type NovaFolga = { funcionario_id: string; data: string };

/**
 * Monta as folgas do período.
 * Com `existentes`, completa: mantém as folgas já marcadas (ex.: domingos combinados)
 * e só preenche o que falta. Devolve apenas as folgas novas.
 */
export function gerarFolgas(
  funcionarios: Funcionario[],
  periodo: Periodo,
  existentes: Set<string> = new Set(),
  aPartirDe = "", // não cria folgas antes desta data (ex.: hoje): o passado não muda
): { folgas: NovaFolga[]; avisos: string[] } {
  // Só quem está na escala de revezamento (o ADM trabalha de segunda a sexta).
  const pessoas = funcionarios
    .filter((f) => f.ativo && naEscalaDeRevezamento(f.setor))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const regras = regrasResolvidas(pessoas);
  const avisos: string[] = [];

  const porData = new Map<string, Set<string>>(); // data -> ids de folga
  const carga = new Map<string, number>(); // `${setor}|${data}` -> nº de folgas
  const folgasDaPessoaNaSemana = new Map<string, string>(); // `${id}|${segunda}` -> data

  const setorDe = (p: Funcionario) => (p.setor ?? "Sem setor") as Setor | string;
  // Grupo de carga: setor + turno do dia (na cozinha, produção e operação contam separado).
  const grupo = (p: Funcionario, data: string) => `${setorDe(p)}|${turnoDoDia(p, data)}|${data}`;

  // Quantas pessoas da operação o setor tem no dia e quantas posições precisa preencher.
  const disponiveis = new Map<string, number>();
  for (const p of pessoas)
    for (const data of periodo.dias)
      if (trabalhaNoPeriodo(p, data)) {
        const k = grupo(p, data);
        disponiveis.set(k, (disponiveis.get(k) ?? 0) + 1);
      }
  const necessarias = (setor: string, data: string) =>
    posicoes.filter(
      (x) => x.setor === setor && x.dias.includes(diaSemana(data)) && !x.podeFecharEm?.includes(diaSemana(data)),
    ).length;
  /** A folga desta pessoa neste dia obriga a chamar um Extra? */
  function criaExtra(p: Funcionario, data: string): boolean {
    if (turnoDoDia(p, data) !== "Operação") return false;
    const k = grupo(p, data);
    return (disponiveis.get(k) ?? 0) - (carga.get(k) ?? 0) - 1 < necessarias(setorDe(p), data);
  }

  function marcar(p: Funcionario, data: string, segunda: string) {
    if (!porData.has(data)) porData.set(data, new Set());
    porData.get(data)!.add(p.id);
    const k = grupo(p, data);
    carga.set(k, (carga.get(k) ?? 0) + 1);
    folgasDaPessoaNaSemana.set(`${p.id}|${segunda}`, data);
  }

  function conflitos(p: Funcionario, data: string, segunda: string): number {
    let n = 0;
    const deFolga = porData.get(data) ?? new Set<string>();
    for (const g of regras.mesmoDia) {
      if (!g.ids.has(p.id)) continue;
      for (const id of g.ids) if (id !== p.id && deFolga.has(id)) n++;
    }
    if (diaSemana(data) === 0) {
      for (const g of regras.mesmoDomingo) {
        if (!g.ids.has(p.id)) continue;
        for (const id of g.ids) if (id !== p.id && deFolga.has(id)) n++;
      }
    } else {
      for (const g of regras.limiteDia) {
        if (!g.ids.has(p.id)) continue;
        const outros = [...g.ids].filter((id) => id !== p.id && deFolga.has(id)).length;
        if (outros >= g.maximo) n++;
      }
    }
    if (regrasDeFolga.diasDoFimDeSemana.includes(diaSemana(data))) {
      for (const g of regras.mesmoFds) {
        if (!g.ids.has(p.id)) continue;
        for (const id of g.ids) {
          if (id === p.id) continue;
          const outra = folgasDaPessoaNaSemana.get(`${id}|${segunda}`);
          if (outra && regrasDeFolga.diasDoFimDeSemana.includes(diaSemana(outra))) n++;
        }
      }
    }
    return n;
  }

  // Quanto mais regras a pessoa tem, antes ela escolhe.
  const peso = (p: Funcionario) =>
    regras.mesmoDia.filter((g) => g.ids.has(p.id)).length * 2 +
    regras.mesmoFds.filter((g) => g.ids.has(p.id)).length * 2 +
    regras.mesmoDomingo.filter((g) => g.ids.has(p.id)).length * 2 +
    (regras.proibidos.has(p.id) ? 3 : 0) +
    (regras.evitar.has(p.id) ? 1 : 0) +
    (p.sexo === "Mulher" ? 1 : 0);
  const ordem = [...pessoas].sort((a, b) => peso(b) - peso(a));

  const domingos = periodo.semanas.map((s) => somarDias(s, 6));

  // 0) Folgas já marcadas ficam como estão.
  const jaMarcadas = new Set<string>();
  for (const p of pessoas)
    for (const data of periodo.dias)
      if (existentes.has(`${p.id}|${data}`) && !eDiaFechado(data) && !emFeriasOuLicenca(p, data)) {
        marcar(p, data, semanaDe(data));
        jaMarcadas.add(`${p.id}|${data}`);
      }

  // 1) Domingos (lei), em sequência com o mês anterior:
  //    homens folgam depois de 2 domingos trabalhados seguidos; mulheres, domingo sim, domingo não.
  const regraDom = regrasDeFolga.domingos;
  const folgaEm = (p: Funcionario, d: string) =>
    d < periodo.inicio ? existentes.has(`${p.id}|${d}`) && !emFeriasOuLicenca(p, d) : !!porData.get(d)?.has(p.id);
  const situacao = (p: Funcionario, d: string) => situacaoDoDomingo(p, d, folgaEm(p, d));
  const dmCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  for (const [i, d] of domingos.entries()) {
    if (d < regraDom.valemAPartirDe || d < aPartirDe || fechamentoEm(d)) continue;
    const seg = periodo.semanas[i];
    const anterior = somarDias(d, -7);
    const obrigados: Funcionario[] = [];
    const opcionais: Funcionario[] = []; // podem folgar já (equilibra os domingos)
    const trabalhamHoje: Funcionario[] = [];
    for (const p of ordem) {
      if (!semanaLivre(p, seg) || afastadoEm(p, d) || folgaEm(p, d)) continue;
      if (p.sexo === "Mulher" && regraDom.mulheresDomingoSimDomingoNao) {
        const antes = situacao(p, anterior);
        if (antes === "trabalho") obrigados.push(p);
        else if (antes === "desconhecido") opcionais.push(p);
        else trabalhamHoje.push(p); // folgou (ou estava fora) no domingo anterior: trabalha este
      } else {
        const antes = domingosTrabalhadosAntes(p, d, (x) => folgaEm(p, x));
        if (antes >= regraDom.homensMaxTrabalhadosSeguidos) obrigados.push(p);
        else if (antes === regraDom.homensMaxTrabalhadosSeguidos - 1) opcionais.push(p);
      }
    }
    for (const p of obrigados) {
      if (folgasDaPessoaNaSemana.has(`${p.id}|${seg}`)) {
        avisos.push(`${p.nome}: precisa folgar no domingo ${dmCurto(d)} (lei), mas a semana já tem outra folga marcada.`);
        continue;
      }
      if (conflitos(p, d, seg) > 0)
        avisos.push(`${p.nome}: a folga no domingo ${dmCurto(d)} é obrigatória pela lei, mesmo batendo com uma regra da casa.`);
      marcar(p, d, seg);
    }
    // Semana com fechamento de fim de ano: o dia fechado já é a folga; no domingo, só quem a lei obriga.
    if (semanaComFechamento(seg)) continue;
    // Antecipa a folga de quem bateria com outra pessoa do mesmo grupo no próximo domingo
    // (ex.: dois chapas obrigados no mesmo domingo): um deles folga já, se não bater com ninguém hoje.
    const obrigadosNoProximo = new Set([
      ...opcionais.map((p) => p.id),
      ...trabalhamHoje.filter((p) => p.sexo === "Mulher").map((p) => p.id),
    ]);
    for (const g of [...regras.mesmoDia, ...regras.mesmoDomingo]) {
      let juntos = [...g.ids].filter((id) => obrigadosNoProximo.has(id)).length;
      if (juntos < 2) continue;
      for (const p of opcionais) {
        if (juntos <= 1) break;
        if (!g.ids.has(p.id) || folgasDaPessoaNaSemana.has(`${p.id}|${seg}`) || conflitos(p, d, seg) > 0) continue;
        marcar(p, d, seg);
        obrigadosNoProximo.delete(p.id);
        juntos--;
      }
    }
    // Equilíbrio: quem ficaria obrigado no próximo domingo pode folgar já, se este estiver mais vazio.
    const setores = new Set(opcionais.map((p) => setorDe(p)));
    for (const setor of setores) {
      const doSetor = (lista: Funcionario[]) => lista.filter((p) => setorDe(p) === setor);
      const agora = doSetor(obrigados).length;
      const candidatos = doSetor(opcionais).sort(
        (a, b) =>
          regras.mesmoDomingo.filter((g) => g.ids.has(b.id)).length - regras.mesmoDomingo.filter((g) => g.ids.has(a.id)).length,
      );
      const proximo = candidatos.length + doSetor(trabalhamHoje).filter((p) => p.sexo === "Mulher").length;
      let marcados = agora + candidatos.filter((p) => folgaEm(p, d)).length;
      for (const p of candidatos) {
        if (marcados >= Math.ceil((agora + proximo) / 2)) break;
        if (folgasDaPessoaNaSemana.has(`${p.id}|${seg}`) || conflitos(p, d, seg) > 0) continue;
        marcar(p, d, seg);
        marcados++;
      }
    }
  }

  // Dobradinha dos homens: folgas na terça (segunda + terça seguidas) já marcadas no período.
  const dobradinha = regrasDeFolga.dobradinhaHomens;
  const tercas = new Map<string, number>();
  for (const [data, ids] of porData)
    if (diaSemana(data) === dobradinha.dia) for (const id of ids) tercas.set(id, (tercas.get(id) ?? 0) + 1);

  // 2) Demais semanas: a folga entre terça e sábado (ou domingo extra para homens).
  for (const [indiceSemana, segunda] of periodo.semanas.entries()) {
    for (const p of ordem) {
      if (!semanaLivre(p, segunda)) continue; // semana com férias/licença não exige folga
      if (!semanaExige5x2(segunda)) continue; // antes de 16/12/2026 a 6x1 ainda era permitida
      if (folgasDaPessoaNaSemana.has(`${p.id}|${segunda}`)) continue;
      if (semanaComFechamento(segunda)) continue; // o fechamento de fim de ano é a folga da semana
      let melhorData = "";
      let melhorCusto = Infinity;
      for (let k = 1; k <= 6; k++) {
        const data = somarDias(segunda, k);
        if (data < aPartirDe || eDiaFechado(data)) continue; // dia que já passou ou casa fechada
        const ds = diaSemana(data);
        // Mulheres: o domingo segue o "domingo sim, domingo não" (passo 1), nunca entra aqui.
        if (ds === 0 && p.sexo === "Mulher") continue;
        if (ausenteEm(p, data)) continue; // não gasta a folga num dia de ausência
        if (regras.proibidos.get(p.id)?.dias.includes(ds)) continue;
        let custo = custoDaFolga(data) * 10;
        // Homem sem dobradinha no mês: a terça passa na frente (mais forte nas últimas semanas).
        if (
          ds === dobradinha.dia &&
          p.sexo === "Homem" &&
          !regras.preferidos.has(p.id) && // quem tem dia preferido fica com ele
          (tercas.get(p.id) ?? 0) < dobradinha.porMes
        ) {
          custo -= indiceSemana === periodo.semanas.length - 1 ? 40 : 14;
        }
        // Terça de preferência para os homens.
        if (regrasDeFolga.tercaParaHomens && ds === dobradinha.dia && p.sexo === "Mulher") custo += 8;
        // Dia preferido da pessoa (ex.: Douglas Martins na sexta).
        // (no feriado não vale: todos trabalham no feriado)
        if (regras.preferidos.get(p.id)?.dias.includes(ds) && !feriadoEm(data)) custo -= 50;
        custo += (carga.get(grupo(p, data)) ?? 0) * 6;
        if (criaExtra(p, data)) custo += 30; // folga que abre vaga para Extra pesa mais
        if (regras.evitar.get(p.id)?.dias.includes(ds)) custo += 25;
        custo += conflitos(p, data, segunda) * 1000;
        if (custo < melhorCusto) {
          melhorCusto = custo;
          melhorData = data;
        }
      }
      if (!melhorData) continue;
      if (melhorCusto >= 1000) avisos.push(`${p.nome}: a folga da semana de ${segunda} quebra uma regra.`);
      marcar(p, melhorData, segunda);
      if (diaSemana(melhorData) === dobradinha.dia) tercas.set(p.id, (tercas.get(p.id) ?? 0) + 1);
    }
  }

  const folgas: NovaFolga[] = [];
  for (const [data, ids] of porData)
    for (const id of ids) if (!jaMarcadas.has(`${id}|${data}`)) folgas.push({ funcionario_id: id, data });
  return { folgas, avisos };
}

// ---------------------------------------------------------------------------
// Conferência (vale para a escala gerada e para as mudanças feitas à mão)
// ---------------------------------------------------------------------------
export type Aviso = {
  nivel: "erro" | "atencao" | "excecao"; // excecao = combinada (ex.: evento), não é erro
  mensagem: string;
  celulas: string[]; // `${funcionario_id}|${data}`
  setores: string[];
};

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function conferirFolgas(
  funcionarios: Funcionario[],
  folgasIds: Set<string>, // `${funcionario_id}|${data}`
  periodo: Periodo,
): Aviso[] {
  const pessoas = funcionarios.filter((f) => f.ativo && naEscalaDeRevezamento(f.setor));
  const regras = regrasResolvidas(pessoas);
  const porId = new Map(pessoas.map((p) => [p.id, p]));
  const avisos: Aviso[] = [];
  // Folga dentro de férias/licença não conta (a pessoa já está fora).
  const tem = (id: string, data: string) => {
    const p = porId.get(id);
    return folgasIds.has(`${id}|${data}`) && !!p && !emFeriasOuLicenca(p, data);
  };
  const setor = (id: string) => porId.get(id)?.setor ?? "";
  const nome = (id: string) => porId.get(id)?.nome ?? "?";

  for (const p of pessoas) {
    // 2 folgas por semana (segunda + 1)
    for (const segunda of periodo.semanas) {
      if (!semanaLivre(p, segunda)) continue; // semana com férias/licença não exige a 2ª folga
      if (!semanaExige5x2(segunda)) continue; // antes de 16/12/2026 a 6x1 ainda era permitida
      if (semanaComFechamento(segunda)) {
        // O fechamento de fim de ano já é a folga da semana: folga de terça a sábado sobra.
        const sobrando = [1, 2, 3, 4, 5]
          .map((k) => somarDias(segunda, k))
          .filter((d) => tem(p.id, d) && !eDiaFechado(d));
        if (sobrando.length)
          avisos.push({
            nivel: "atencao",
            mensagem: `${p.nome} tem folga em ${sobrando.map(dm).join(", ")}, mas nesta semana a folga já é o fechamento de fim de ano.`,
            celulas: sobrando.map((d) => `${p.id}|${d}`),
            setores: [p.setor ?? ""],
          });
        continue;
      }
      const datas = [1, 2, 3, 4, 5, 6]
        .map((k) => somarDias(segunda, k))
        .filter((d) => tem(p.id, d) && !eDiaFechado(d));
      if (datas.length !== 1) {
        avisos.push({
          nivel: "erro",
          mensagem:
            datas.length === 0
              ? `${p.nome} está sem a 2ª folga na semana de ${dm(segunda)}.`
              : `${p.nome} tem ${datas.length + 1} folgas na semana de ${dm(segunda)} (o certo são 2, contando a segunda).`,
          celulas: datas.map((d) => `${p.id}|${d}`),
          setores: [p.setor ?? ""],
        });
      }
    }
    // Folga que cai num dia de ausência (falta, atestado)
    for (const d of periodo.dias) {
      if (tem(p.id, d) && ausenteEm(p, d)) {
        avisos.push({
          nivel: "atencao",
          mensagem: `${dm(d)}: a folga de ${p.nome} cai num dia de ausência (${afastamentoEm(p, d)?.observacao || "ausência"}). Vale mudar a folga para outro dia da semana.`,
          celulas: [`${p.id}|${d}`],
          setores: [p.setor ?? ""],
        });
      }
    }
    // Domingos (lei), em sequência com o mês anterior
    const regraDom = regrasDeFolga.domingos;
    const temFolga = (d: string) => tem(p.id, d);
    for (const segunda of periodo.semanas) {
      const d = somarDias(segunda, 6);
      if (d < regraDom.valemAPartirDe) continue;
      const hoje = situacaoDoDomingo(p, d, temFolga(d));
      const anterior = somarDias(d, -7);
      const antes = situacaoDoDomingo(p, anterior, temFolga(anterior));
      if (p.sexo === "Mulher" && regraDom.mulheresDomingoSimDomingoNao) {
        if (hoje === "trabalho" && antes === "trabalho")
          avisos.push({
            nivel: "erro",
            mensagem: `${p.nome} trabalha dois domingos seguidos (${dm(anterior)} e ${dm(d)}). Mulheres: domingo sim, domingo não (CLT art. 386).`,
            celulas: [`${p.id}|${d}`],
            setores: [p.setor ?? ""],
          });
        if (hoje === "folga" && antes === "folga")
          avisos.push({
            nivel: "atencao",
            mensagem: `${p.nome} folga dois domingos seguidos (${dm(anterior)} e ${dm(d)}); a regra é domingo sim, domingo não.`,
            celulas: [`${p.id}|${d}`],
            setores: [p.setor ?? ""],
          });
      } else if (
        hoje === "trabalho" &&
        domingosTrabalhadosAntes(p, d, temFolga) >= regraDom.homensMaxTrabalhadosSeguidos
      ) {
        avisos.push({
          nivel: "erro",
          mensagem: `${p.nome} trabalha o ${regraDom.homensMaxTrabalhadosSeguidos + 1}º domingo seguido em ${dm(d)}. Pela lei, a folga cai no domingo pelo menos a cada 3 semanas.`,
          celulas: [`${p.id}|${d}`],
          setores: [p.setor ?? ""],
        });
      }
    }
  }

  // Folga de domingo que a lei obriga (homem com 2 domingos trabalhados antes; mulher que trabalhou o anterior).
  const obrigadoNoDomingo = (id: string, d: string) => {
    const p = porId.get(id);
    if (!p || diaSemana(d) !== 0 || d < regrasDeFolga.domingos.valemAPartirDe) return false;
    const temFolga = (x: string) => tem(id, x);
    if (p.sexo === "Mulher" && regrasDeFolga.domingos.mulheresDomingoSimDomingoNao)
      return situacaoDoDomingo(p, somarDias(d, -7), temFolga(somarDias(d, -7))) === "trabalho";
    return domingosTrabalhadosAntes(p, d, temFolga) >= regrasDeFolga.domingos.homensMaxTrabalhadosSeguidos;
  };
  const nivelDoConflito = (ids: string[], d: string): Aviso["nivel"] =>
    ids.every((id) => obrigadoNoDomingo(id, d)) ? "atencao" : "erro";
  const notaLei = (ids: string[], d: string) =>
    nivelDoConflito(ids, d) === "atencao" ? " Inevitável: a lei obriga a folga de todos neste domingo." : "";

  for (const data of periodo.dias) {
    const ds = diaSemana(data);
    if (eDiaFechado(data)) continue;
    // Mesmo dia
    for (const g of regras.mesmoDia) {
      const ids = [...g.ids].filter((id) => tem(id, data));
      if (ids.length > 1) {
        avisos.push({
          nivel: nivelDoConflito(ids, data),
          mensagem: `${dm(data)}: ${ids.map(nome).join(" e ")} de folga juntos. ${g.motivo}.${notaLei(ids, data)}`,
          celulas: ids.map((id) => `${id}|${data}`),
          setores: ids.map(setor),
        });
      }
    }
    // Mesmo domingo
    if (ds === 0) {
      for (const g of regras.mesmoDomingo) {
        const ids = [...g.ids].filter((id) => tem(id, data));
        if (ids.length > 1) {
          avisos.push({
            nivel: nivelDoConflito(ids, data),
            mensagem: `${dm(data)}: ${ids.map(nome).join(" e ")} de folga no mesmo domingo. ${g.motivo}.${notaLei(ids, data)}`,
            celulas: ids.map((id) => `${id}|${data}`),
            setores: ids.map(setor),
          });
        }
      }
    } else {
      for (const g of regras.limiteDia) {
        const ids = [...g.ids].filter((id) => tem(id, data));
        if (ids.length > g.maximo) {
          avisos.push({
            nivel: "erro",
            mensagem: `${dm(data)}: ${ids.map(nome).join(", ")} de folga no mesmo dia (máximo ${g.maximo}). ${g.motivo}.`,
            celulas: ids.map((id) => `${id}|${data}`),
            setores: ids.map(setor),
          });
        }
      }
    }
    // Dias proibidos e dias a evitar
    for (const [id, r] of regras.proibidos) {
      if (r.dias.includes(ds) && tem(id, data)) {
        avisos.push({ nivel: "erro", mensagem: `${dm(data)}: ${r.motivo}.`, celulas: [`${id}|${data}`], setores: [setor(id)] });
      }
    }
    for (const [id, r] of regras.evitar) {
      if (r.dias.includes(ds) && tem(id, data)) {
        avisos.push({
          nivel: "atencao",
          mensagem: `${dm(data)}: ${nome(id)} de folga. ${r.motivo}.`,
          celulas: [`${id}|${data}`],
          setores: [setor(id)],
        });
      }
    }
  }

  // Mesmo fim de semana
  for (const segunda of periodo.semanas) {
    const fds = [4, 5, 6].map((k) => somarDias(segunda, k)).filter((d) =>
      regrasDeFolga.diasDoFimDeSemana.includes(diaSemana(d)),
    );
    for (const g of regras.mesmoFds) {
      const celulas: string[] = [];
      const ids = new Set<string>();
      for (const id of g.ids)
        for (const d of fds)
          if (tem(id, d)) {
            celulas.push(`${id}|${d}`);
            ids.add(id);
          }
      if (ids.size > 1) {
        avisos.push({
          nivel: "erro",
          mensagem: `Fim de semana de ${dm(fds[fds.length - 1])}: ${[...ids].map(nome).join(" e ")} de folga. ${g.motivo}.`,
          celulas,
          setores: [...ids].map(setor),
        });
      }
    }
  }

  // Exceções combinadas: o aviso continua aparecendo, mas como exceção (não erro).
  const excecoes = regrasDeFolga.excecoes.map((e) => ({
    ...e,
    ids: new Set(pessoas.filter((p) => e.nomes.some((n) => mesmoNome(n, p.nome))).map((p) => p.id)),
  }));
  for (const a of avisos) {
    if (a.celulas.length === 0) continue;
    const exc = excecoes.find((e) =>
      a.celulas.every((c) => {
        const [id, data] = c.split("|");
        return e.datas.includes(data) && e.ids.has(id);
      }),
    );
    if (exc) {
      a.nivel = "excecao";
      a.mensagem += ` Exceção combinada: ${exc.motivo}.`;
    }
  }
  return avisos;
}

/** Nomes citados nas regras que não existem na equipe (ex.: alguém foi renomeado). */
export function nomesDasRegrasSemCadastro(funcionarios: Funcionario[]): string[] {
  const nomes = new Set<string>([
    ...regrasDeFolga.naoFolgamNoMesmoDia.flatMap((g) => g.nomes ?? []),
    ...regrasDeFolga.naoFolgamNoMesmoFimDeSemana.flatMap((g) => g.nomes ?? []),
    ...regrasDeFolga.naoFolgamNoMesmoDomingo.flatMap((g) => g.nomes ?? []),
    ...regrasDeFolga.limiteNoMesmoDia.flatMap((g) => g.nomes ?? []),
    ...regrasDeFolga.diasPreferidos.map((r) => r.nome),
    ...Object.values(folgasCombinadas).flat(),
    ...regrasDeFolga.diasProibidos.map((r) => r.nome),
    ...regrasDeFolga.diasEvitar.flatMap((r) => r.nomes),
    ...regrasDeFolga.excecoes.flatMap((e) => e.nomes),
    ...cozinha.producao,
    ...cozinha.noiteNaSexta,
    ...Object.keys(cozinha.habilidades),
    ...cozinha.somenteCobertura,
  ]);
  return [...nomes].filter((n) => !funcionarios.some((f) => mesmoNome(f.nome, n)));
}
