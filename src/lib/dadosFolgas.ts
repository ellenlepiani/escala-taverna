// Leitura e gravação de folgas no Supabase, mantendo a tabela de escalas
// (turnos Produção/Operação) sempre de acordo com as folgas.

import { naEscalaDeRevezamento } from "@/config/restaurante";
import { supabase } from "@/lib/supabase";
import { somarDias } from "@/lib/datas";
import { eDiaFechado, semanaDe, trabalhaNoPeriodo, turnoDoDia, type NovaFolga } from "@/lib/folgas";
import type { Afastamento, Funcionario, Turno } from "@/lib/tipos";

export const chave = (id: string, data: string) => `${id}|${data}`;

/** Equipe com os afastamentos (férias, licença, ausência) de cada pessoa. */
export async function carregarFuncionarios(): Promise<Funcionario[]> {
  const db = supabase();
  const [f, a] = await Promise.all([
    db.from("funcionarios").select("*").order("nome"),
    db.from("afastamentos").select("id, funcionario_id, tipo, inicio, fim, observacao, criado_em").order("inicio"),
  ]);
  if (f.error) throw new Error(`Não foi possível carregar a equipe: ${f.error.message}`);
  const funcionarios = (f.data ?? []) as Funcionario[];
  // Sem a tabela afastamentos (SQL ainda não rodou): segue com a situação antiga.
  if (a.error) return funcionarios;
  const porPessoa = new Map<string, Afastamento[]>();
  for (const x of (a.data ?? []) as Afastamento[]) porPessoa.set(x.funcionario_id, [...(porPessoa.get(x.funcionario_id) ?? []), x]);
  return funcionarios.map((p) => ({ ...p, afastamentos: porPessoa.get(p.id) ?? [] }));
}

/** A tabela de afastamentos já existe no banco? */
export async function afastamentosDisponiveis(): Promise<boolean> {
  const { error } = await supabase().from("afastamentos").select("id").limit(1);
  return !error;
}

export async function carregarFolgas(inicio: string, fim: string): Promise<Set<string>> {
  const { data, error } = await supabase()
    .from("folgas")
    .select("funcionario_id, data")
    .gte("data", inicio)
    .lte("data", fim);
  if (error) {
    throw new Error(
      error.message.includes("folgas")
        ? "A tabela de folgas ainda não existe. Rode o arquivo supabase/dados-taverna.sql no SQL Editor do Supabase."
        : `Não foi possível carregar as folgas: ${error.message}`,
    );
  }
  return new Set((data ?? []).map((f) => chave(f.funcionario_id, f.data)));
}

async function turnosPorNome(): Promise<Map<string, string>> {
  const { data, error } = await supabase().from("turnos").select("id, nome");
  if (error) throw new Error(`Não foi possível carregar os turnos: ${error.message}`);
  return new Map((data as Pick<Turno, "id" | "nome">[]).map((t) => [t.nome, t.id]));
}

/** Refaz as escalas destas datas (de todos, ou só das pessoas indicadas). */
async function sincronizarEscalas(
  funcionarios: Funcionario[],
  folgas: Set<string>,
  datas: string[],
  somente?: Funcionario[],
) {
  if (datas.length === 0) return;
  const turnos = await turnosPorNome();
  // O ADM (segunda a sexta) não entra na escala de turnos.
  const pessoas = (somente ?? funcionarios).filter((f) => naEscalaDeRevezamento(f.setor));
  const db = supabase().from("escalas");
  let apagar = db.delete().in("data", datas);
  if (somente) apagar = apagar.in("funcionario_id", somente.map((f) => f.id));
  const { error: e1 } = await apagar;
  if (e1) throw new Error(`Não foi possível atualizar a escala: ${e1.message}`);

  const linhas: { data: string; turno_id: string; funcionario_id: string }[] = [];
  for (const data of datas) {
    if (eDiaFechado(data)) continue;
    for (const f of pessoas) {
      if (!trabalhaNoPeriodo(f, data) || folgas.has(chave(f.id, data))) continue;
      const turno = turnos.get(turnoDoDia(f, data));
      if (turno) linhas.push({ data, turno_id: turno, funcionario_id: f.id });
    }
  }
  if (linhas.length) {
    const { error: e2 } = await supabase().from("escalas").insert(linhas);
    if (e2) throw new Error(`Não foi possível salvar a escala: ${e2.message}`);
  }
}

/** Troca todas as folgas do período pelas geradas e refaz a escala. */
export async function salvarFolgasGeradas(
  funcionarios: Funcionario[],
  inicio: string,
  fim: string,
  dias: string[],
  novas: NovaFolga[],
  mantidas: Set<string> = new Set(), // folgas que ficam (ex.: as de dias que já passaram)
  aPartirDe = inicio,
): Promise<Set<string>> {
  // Só apaga de "aPartirDe" em diante: o que já passou fica registrado como foi.
  const desde = aPartirDe > inicio ? aPartirDe : inicio;
  const { error: e1 } = await supabase().from("folgas").delete().gte("data", desde).lte("data", fim);
  if (e1) throw new Error(`Não foi possível apagar as folgas antigas: ${e1.message}`);
  if (novas.length) {
    const { error: e2 } = await supabase().from("folgas").insert(novas);
    if (e2) throw new Error(`Não foi possível salvar as folgas: ${e2.message}`);
  }
  const conjunto = new Set([...mantidas, ...novas.map((f) => chave(f.funcionario_id, f.data))]);
  await sincronizarEscalas(funcionarios, conjunto, dias);
  return conjunto;
}

/** Mantém as folgas atuais, acrescenta as novas e refaz a escala do período. */
export async function salvarFolgasCompletadas(
  funcionarios: Funcionario[],
  atuais: Set<string>,
  dias: string[],
  novas: NovaFolga[],
  remover: string[] = [], // chaves `${funcionario_id}|${data}` que saem
): Promise<Set<string>> {
  for (const k of remover) {
    const [funcionario_id, data] = k.split("|");
    const { error } = await supabase().from("folgas").delete().eq("funcionario_id", funcionario_id).eq("data", data);
    if (error) throw new Error(`Não foi possível ajustar as folgas: ${error.message}`);
  }
  if (novas.length) {
    const { error } = await supabase().from("folgas").insert(novas);
    if (error) throw new Error(`Não foi possível salvar as folgas: ${error.message}`);
  }
  const conjunto = new Set(atuais);
  for (const k of remover) conjunto.delete(k);
  for (const f of novas) conjunto.add(chave(f.funcionario_id, f.data));
  await sincronizarEscalas(funcionarios, conjunto, dias);
  return conjunto;
}

/**
 * Toque num dia:
 * - se já é folga, retira;
 * - se não é, a folga da semana (terça a domingo) muda para este dia.
 */
export async function tocarNoDia(
  funcionarios: Funcionario[],
  folgas: Set<string>,
  f: Funcionario,
  data: string,
): Promise<Set<string>> {
  const nova = new Set(folgas);
  const mudadas: string[] = [data];
  if (nova.has(chave(f.id, data))) {
    const { error } = await supabase().from("folgas").delete().eq("funcionario_id", f.id).eq("data", data);
    if (error) throw new Error(`Não foi possível retirar a folga: ${error.message}`);
    nova.delete(chave(f.id, data));
  } else {
    const segunda = semanaDe(data);
    const antigas = [1, 2, 3, 4, 5, 6].map((k) => somarDias(segunda, k)).filter((d) => nova.has(chave(f.id, d)));
    if (antigas.length) {
      const { error } = await supabase().from("folgas").delete().eq("funcionario_id", f.id).in("data", antigas);
      if (error) throw new Error(`Não foi possível mudar a folga: ${error.message}`);
      for (const d of antigas) {
        nova.delete(chave(f.id, d));
        mudadas.push(d);
      }
    }
    const { error } = await supabase().from("folgas").insert({ funcionario_id: f.id, data });
    if (error) throw new Error(`Não foi possível salvar a folga: ${error.message}`);
    nova.add(chave(f.id, data));
  }
  await sincronizarEscalas(funcionarios, nova, mudadas, [f]);
  return nova;
}

// ---------------------------------------------------------------------------
// Afastamentos (férias, licença, ausência)
// ---------------------------------------------------------------------------
export type NovoAfastamento = Omit<Afastamento, "id"> & { id?: string };

/**
 * Refaz a escala (turnos) de uma pessoa entre duas datas, só nas semanas que já
 * têm folgas geradas (meses que ainda não foram montados ficam como estão).
 */
async function ressincronizarPessoa(funcionarioId: string, inicio: string, fim: string) {
  const ini = semanaDe(inicio);
  const fimSemana = somarDias(semanaDe(fim), 6);
  const [pessoas, folgas] = await Promise.all([carregarFuncionarios(), carregarFolgas(ini, fimSemana)]);
  const f = pessoas.find((p) => p.id === funcionarioId);
  if (!f || !naEscalaDeRevezamento(f.setor)) return;
  const semanasGeradas = new Set([...folgas].map((k) => semanaDe(k.split("|")[1])));
  const { error } = await supabase()
    .from("escalas")
    .delete()
    .eq("funcionario_id", f.id)
    .gte("data", inicio)
    .lte("data", fim);
  if (error) throw new Error(`Não foi possível atualizar a escala: ${error.message}`);
  const datas: string[] = [];
  for (let d = inicio; d <= fim && datas.length < 400; d = somarDias(d, 1)) if (semanasGeradas.has(semanaDe(d))) datas.push(d);
  if (datas.length === 0) return;
  const turnos = await turnosPorNome();
  const linhas = datas
    .filter((d) => !eDiaFechado(d) && trabalhaNoPeriodo(f, d) && !folgas.has(chave(f.id, d)))
    .map((d) => ({ data: d, turno_id: turnos.get(turnoDoDia(f, d))!, funcionario_id: f.id }))
    .filter((l) => l.turno_id);
  if (linhas.length) {
    const { error: e2 } = await supabase().from("escalas").insert(linhas);
    if (e2) throw new Error(`Não foi possível salvar a escala: ${e2.message}`);
  }
}

/** Cria ou altera um período de afastamento e acerta a escala da pessoa. */
export async function salvarAfastamento(novo: NovoAfastamento, anterior?: Afastamento) {
  if (!novo.inicio || !novo.fim) throw new Error("Informe o primeiro e o último dia fora.");
  if (novo.fim < novo.inicio) throw new Error("O último dia não pode ser antes do primeiro.");
  const dados = {
    funcionario_id: novo.funcionario_id,
    tipo: novo.tipo,
    inicio: novo.inicio,
    fim: novo.fim,
    observacao: novo.observacao?.trim() || null,
  };
  const db = supabase().from("afastamentos");
  const { error } = novo.id ? await db.update(dados).eq("id", novo.id) : await db.insert(dados);
  if (error) {
    throw new Error(
      error.message.includes("afastamentos")
        ? "A tabela de afastamentos ainda não existe. Rode o arquivo supabase/afastamentos.sql no Supabase."
        : `Não foi possível salvar: ${error.message}`,
    );
  }
  const inicio = anterior && anterior.inicio < novo.inicio ? anterior.inicio : novo.inicio;
  const fim = anterior && anterior.fim > novo.fim ? anterior.fim : novo.fim;
  await ressincronizarPessoa(novo.funcionario_id, inicio, fim);
}

export async function excluirAfastamento(a: Afastamento) {
  const { error } = await supabase().from("afastamentos").delete().eq("id", a.id);
  if (error) throw new Error(`Não foi possível excluir: ${error.message}`);
  await ressincronizarPessoa(a.funcionario_id, a.inicio, a.fim);
}

/** Grava a data de admissão (base do período aquisitivo de férias). */
export async function salvarAdmissao(funcionarioId: string, data: string | null) {
  const { error } = await supabase().from("funcionarios").update({ data_admissao: data || null }).eq("id", funcionarioId);
  if (error) {
    throw new Error(
      error.message.includes("data_admissao")
        ? "A coluna de data de admissão ainda não existe. Rode o arquivo supabase/atualizacao-dezembro-2026.sql no Supabase."
        : `Não foi possível salvar: ${error.message}`,
    );
  }
}
