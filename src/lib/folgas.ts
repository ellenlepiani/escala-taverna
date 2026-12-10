// Folgas: período do mês, gerador automático (escala 5x2) e conferência das regras.
// As regras vêm de src/config/restaurante.ts.

import { feriadoEm } from "@/config/feriados";
import { cozinha, naEscalaDeRevezamento, posicoes, regrasDeFolga, type Setor } from "@/config/restaurante";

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

export function eDiaFechado(iso: string) {
  return diaSemana(iso) === regrasDeFolga.diaFechado;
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

/**
 * Volta de férias: os primeiros domingos depois da volta são trabalhados e o
 * seguinte é folga (ex.: trabalha 3, folga no 4º), no mesmo mês ou no próximo.
 * Devolve null se a regra não afeta este período.
 */
export function domingosAposFerias(
  f: Funcionario,
  periodo: Periodo,
): { volta: string; bloqueados: string[]; obrigatorios: string[] } | null {
  const regra = regrasDeFolga.domingosAposFerias;
  const voltas = (f.afastamentos ?? [])
    .filter((a) => regra.tipos.includes(a.tipo))
    .map((a) => somarDias(a.fim, 1))
    .sort();
  if (voltas.length === 0) return null;
  const domingos = periodo.semanas.map((s) => somarDias(s, 6));
  const bloqueados: string[] = [];
  const obrigatorios: string[] = [];
  let voltaUsada = "";
  let afeta = false;
  for (const domingo of domingos) {
    const volta = [...voltas].reverse().find((v) => v <= domingo);
    if (!volta) continue;
    const primeiroDomingo = somarDias(volta, (7 - diaSemana(volta)) % 7);
    const n = Math.round((paraData(domingo).getTime() - paraData(primeiroDomingo).getTime()) / (7 * 864e5)) + 1;
    if (n <= regra.domingosTrabalhados) {
      bloqueados.push(domingo);
      afeta = true;
      voltaUsada = volta;
    } else if (n === regra.domingosTrabalhados + 1) {
      obrigatorios.push(domingo);
      afeta = true;
      voltaUsada = volta;
    } else if (afeta && f.sexo === "Mulher" && n === regra.domingosTrabalhados + 3) {
      obrigatorios.push(domingo); // mulheres: o próximo, intercalado, no mesmo mês
    }
  }
  return afeta ? { volta: voltaUsada, bloqueados, obrigatorios } : null;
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

  // Volta de férias: domingos bloqueados e o domingo obrigatório de cada um.
  const posFerias = new Map(pessoas.map((p) => [p.id, domingosAposFerias(p, periodo)]));

  // 1) Domingos do mês: mulheres 2 intercalados, homens 1.
  for (const p of ordem) {
    const pf = posFerias.get(p.id);
    if (pf) {
      // Voltou de férias: só o(s) domingo(s) obrigatório(s) neste mês.
      for (const d of pf.obrigatorios) {
        if (d < aPartirDe) continue;
        const seg = semanaDe(d);
        if (semanaLivre(p, seg) && !ausenteEm(p, d) && !folgasDaPessoaNaSemana.has(`${p.id}|${seg}`)) marcar(p, d, seg);
      }
      continue;
    }
    const jaTem = periodo.semanas
      .map((s, i) => (existentes.has(`${p.id}|${somarDias(s, 6)}`) ? i : -1))
      .filter((i) => i >= 0);
    const precisa = p.sexo === "Mulher" ? regrasDeFolga.domingosMulher : regrasDeFolga.domingosHomemMinimo;
    if (jaTem.length >= precisa) continue;
    const semanasOk = periodo.semanas
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => semanaLivre(p, s) && !ausenteEm(p, somarDias(s, 6)) && somarDias(s, 6) >= aPartirDe)
      .filter(({ s }) => !folgasDaPessoaNaSemana.has(`${p.id}|${s}`)) // semana ainda sem folga
      .filter(({ i }) => jaTem.every((j) => Math.abs(i - j) >= 2)); // intercalado com o que já tem
    if (semanasOk.length === 0) continue;
    const opcoes: number[][] = [];
    if (p.sexo === "Mulher" && jaTem.length === 0 && semanasOk.length >= 2) {
      for (const a of semanasOk)
        for (const b of semanasOk) if (b.i - a.i >= 2) opcoes.push([a.i, b.i]);
    }
    if (opcoes.length === 0) {
      for (const a of semanasOk) opcoes.push([a.i]); // homens (ou o 2º domingo delas): 1 domingo
    }
    let melhor = opcoes[0];
    let melhorCusto = Infinity;
    for (const op of opcoes) {
      let custo = 0;
      for (const i of op) {
        custo += conflitos(p, domingos[i], periodo.semanas[i]) * 1000;
        custo += carga.get(grupo(p, domingos[i])) ?? 0;
      }
      if (custo < melhorCusto) {
        melhorCusto = custo;
        melhor = op;
      }
    }
    if (melhorCusto >= 1000) {
      // Não força um domingo que quebra regra: a folga da semana vai para outro dia.
      avisos.push(`${p.nome}: ficou sem domingo de folga neste mês para não quebrar uma regra.`);
      continue;
    }
    for (const i of melhor) marcar(p, domingos[i], periodo.semanas[i]);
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
      if (folgasDaPessoaNaSemana.has(`${p.id}|${segunda}`)) continue;
      const pf = posFerias.get(p.id);
      let melhorData = "";
      let melhorCusto = Infinity;
      for (let k = 1; k <= 6; k++) {
        const data = somarDias(segunda, k);
        if (data < aPartirDe) continue; // dia que já passou
        const ds = diaSemana(data);
        if (ds === 0 && p.sexo === "Mulher") continue; // mulheres: só os 2 domingos
        if (ds === 0 && pf) continue; // voltou de férias: domingos seguem a regra da volta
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
      const datas = [1, 2, 3, 4, 5, 6].map((k) => somarDias(segunda, k)).filter((d) => tem(p.id, d));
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
    // Domingos após a volta das férias
    const pf = domingosAposFerias(p, periodo);
    if (pf) {
      const n = regrasDeFolga.domingosAposFerias.domingosTrabalhados;
      for (const d of pf.bloqueados)
        if (tem(p.id, d))
          avisos.push({
            nivel: "atencao",
            mensagem: `${p.nome} voltou de férias em ${dm(pf.volta)}: trabalha os ${n} primeiros domingos (folga em ${dm(d)} não deveria acontecer).`,
            celulas: [`${p.id}|${d}`],
            setores: [p.setor ?? ""],
          });
      for (const d of pf.obrigatorios)
        if (!tem(p.id, d) && !afastadoEm(p, d))
          avisos.push({
            nivel: "atencao",
            mensagem: `${p.nome} voltou de férias em ${dm(pf.volta)}: deve folgar no domingo ${dm(d)} (${n + 1}º domingo depois da volta).`,
            celulas: [],
            setores: [p.setor ?? ""],
          });
      continue; // a cota normal de domingos não vale no mês da volta
    }
    // Domingos do mês
    const semanasAtivas = periodo.semanas.filter((s) => semanaLivre(p, s));
    if (semanasAtivas.length === periodo.semanas.length) {
      const idx = periodo.semanas
        .map((s, i) => (tem(p.id, somarDias(s, 6)) ? i : -1))
        .filter((i) => i >= 0);
      const celulas = idx.map((i) => `${p.id}|${somarDias(periodo.semanas[i], 6)}`);
      if (p.sexo === "Mulher") {
        if (idx.length !== regrasDeFolga.domingosMulher) {
          avisos.push({
            nivel: "atencao",
            mensagem: `${p.nome} folga ${idx.length} domingo(s) no mês; mulheres folgam ${regrasDeFolga.domingosMulher}, intercalados.`,
            celulas,
            setores: [p.setor ?? ""],
          });
        } else if (idx[1] - idx[0] < 2) {
          avisos.push({
            nivel: "atencao",
            mensagem: `${p.nome} folga em domingos seguidos; o certo é intercalar.`,
            celulas,
            setores: [p.setor ?? ""],
          });
        }
      } else if (idx.length < regrasDeFolga.domingosHomemMinimo) {
        avisos.push({
          nivel: "atencao",
          mensagem: `${p.nome} não folga nenhum domingo no mês (mínimo ${regrasDeFolga.domingosHomemMinimo}).`,
          celulas: [],
          setores: [p.setor ?? ""],
        });
      }
    }
  }

  for (const data of periodo.dias) {
    const ds = diaSemana(data);
    if (ds === regrasDeFolga.diaFechado) continue;
    // Mesmo dia
    for (const g of regras.mesmoDia) {
      const ids = [...g.ids].filter((id) => tem(id, data));
      if (ids.length > 1) {
        avisos.push({
          nivel: "erro",
          mensagem: `${dm(data)}: ${ids.map(nome).join(" e ")} de folga juntos. ${g.motivo}.`,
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
            nivel: "erro",
            mensagem: `${dm(data)}: ${ids.map(nome).join(" e ")} de folga no mesmo domingo. ${g.motivo}.`,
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
