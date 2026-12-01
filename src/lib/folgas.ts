// Folgas: período do mês, gerador automático (escala 5x2) e conferência das regras.
// As regras vêm de src/config/restaurante.ts.

import { cozinha, posicoes, regrasDeFolga, type Setor } from "@/config/restaurante";

import { paraData, somarDias } from "@/lib/datas";
import type { Funcionario } from "@/lib/tipos";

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

export function eDiaFechado(iso: string) {
  return diaSemana(iso) === regrasDeFolga.diaFechado;
}

/** Está de férias ou licença nesta data? */
export function afastadoEm(f: Funcionario, iso: string): boolean {
  const s = f.situacao ?? "ativo";
  if (s === "ativo") return false;
  return !f.situacao_ate || iso < f.situacao_ate;
}

/** Entra na escala nesta data? (ativo, não desativado e não afastado) */
export function trabalhaNoPeriodo(f: Funcionario, iso: string): boolean {
  return f.ativo && !afastadoEm(f, iso);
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
  return { mesmoDia, mesmoFds, proibidos, evitar };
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
): { folgas: NovaFolga[]; avisos: string[] } {
  const pessoas = funcionarios.filter((f) => f.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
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
    (regras.proibidos.has(p.id) ? 3 : 0) +
    (regras.evitar.has(p.id) ? 1 : 0) +
    (p.sexo === "Mulher" ? 1 : 0);
  const ordem = [...pessoas].sort((a, b) => peso(b) - peso(a));

  const domingos = periodo.semanas.map((s) => somarDias(s, 6));

  // 0) Folgas já marcadas ficam como estão.
  const jaMarcadas = new Set<string>();
  for (const p of pessoas)
    for (const data of periodo.dias)
      if (existentes.has(`${p.id}|${data}`) && !eDiaFechado(data)) {
        marcar(p, data, semanaDe(data));
        jaMarcadas.add(`${p.id}|${data}`);
      }

  // 1) Domingos do mês: mulheres 2 intercalados, homens 1.
  for (const p of ordem) {
    const jaTem = periodo.semanas
      .map((s, i) => (existentes.has(`${p.id}|${somarDias(s, 6)}`) ? i : -1))
      .filter((i) => i >= 0);
    const precisa = p.sexo === "Mulher" ? regrasDeFolga.domingosMulher : regrasDeFolga.domingosHomemMinimo;
    if (jaTem.length >= precisa) continue;
    const semanasOk = periodo.semanas
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => trabalhaNoPeriodo(p, somarDias(s, 1)))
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
    if (melhorCusto >= 1000) avisos.push(`${p.nome}: não deu para escolher domingos sem quebrar uma regra.`);
    for (const i of melhor) marcar(p, domingos[i], periodo.semanas[i]);
  }

  // 2) Demais semanas: a folga entre terça e sábado (ou domingo extra para homens).
  for (const segunda of periodo.semanas) {
    for (const p of ordem) {
      const terca = somarDias(segunda, 1);
      if (!trabalhaNoPeriodo(p, terca)) continue;
      if (folgasDaPessoaNaSemana.has(`${p.id}|${segunda}`)) continue;
      let melhorData = "";
      let melhorCusto = Infinity;
      for (let k = 1; k <= 6; k++) {
        const data = somarDias(segunda, k);
        const ds = diaSemana(data);
        if (ds === 0 && p.sexo === "Mulher") continue; // mulheres: só os 2 domingos
        if (regras.proibidos.get(p.id)?.dias.includes(ds)) continue;
        let custo = (regrasDeFolga.custoDoDia[ds] ?? 5) * 10;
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
  const pessoas = funcionarios.filter((f) => f.ativo);
  const regras = regrasResolvidas(pessoas);
  const porId = new Map(pessoas.map((p) => [p.id, p]));
  const avisos: Aviso[] = [];
  const tem = (id: string, data: string) => folgasIds.has(`${id}|${data}`);
  const setor = (id: string) => porId.get(id)?.setor ?? "";
  const nome = (id: string) => porId.get(id)?.nome ?? "?";

  for (const p of pessoas) {
    // 2 folgas por semana (segunda + 1)
    for (const segunda of periodo.semanas) {
      if (!trabalhaNoPeriodo(p, somarDias(segunda, 1))) continue;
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
    // Domingos do mês
    const semanasAtivas = periodo.semanas.filter((s) => trabalhaNoPeriodo(p, somarDias(s, 1)));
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
