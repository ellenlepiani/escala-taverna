// Leitura e gravação de folgas no Supabase, mantendo a tabela de escalas
// (turnos Produção/Operação) sempre de acordo com as folgas.

import { supabase } from "@/lib/supabase";
import { somarDias } from "@/lib/datas";
import { eDiaFechado, semanaDe, trabalhaNoPeriodo, turnoDoDia, type NovaFolga } from "@/lib/folgas";
import type { Funcionario, Turno } from "@/lib/tipos";

export const chave = (id: string, data: string) => `${id}|${data}`;

export async function carregarFuncionarios(): Promise<Funcionario[]> {
  const { data, error } = await supabase().from("funcionarios").select("*").order("nome");
  if (error) throw new Error(`Não foi possível carregar a equipe: ${error.message}`);
  return data ?? [];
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
  const pessoas = somente ?? funcionarios;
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
): Promise<Set<string>> {
  const { error: e1 } = await supabase().from("folgas").delete().gte("data", inicio).lte("data", fim);
  if (e1) throw new Error(`Não foi possível apagar as folgas antigas: ${e1.message}`);
  if (novas.length) {
    const { error: e2 } = await supabase().from("folgas").insert(novas);
    if (e2) throw new Error(`Não foi possível salvar as folgas: ${e2.message}`);
  }
  const conjunto = new Set(novas.map((f) => chave(f.funcionario_id, f.data)));
  await sincronizarEscalas(funcionarios, conjunto, dias);
  return conjunto;
}

/** Mantém as folgas atuais, acrescenta as novas e refaz a escala do período. */
export async function salvarFolgasCompletadas(
  funcionarios: Funcionario[],
  atuais: Set<string>,
  dias: string[],
  novas: NovaFolga[],
): Promise<Set<string>> {
  if (novas.length) {
    const { error } = await supabase().from("folgas").insert(novas);
    if (error) throw new Error(`Não foi possível salvar as folgas: ${error.message}`);
  }
  const conjunto = new Set(atuais);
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

/** Muda férias/licença de alguém e refaz a escala dessa pessoa no período. */
export async function mudarSituacao(
  funcionarios: Funcionario[],
  folgas: Set<string>,
  f: Funcionario,
  situacao: string,
  ate: string | null,
  dias: string[],
): Promise<Funcionario> {
  const { error } = await supabase()
    .from("funcionarios")
    .update({ situacao, situacao_ate: situacao === "ativo" ? null : ate })
    .eq("id", f.id);
  if (error) throw new Error(`Não foi possível salvar: ${error.message}`);
  const atualizado = { ...f, situacao, situacao_ate: situacao === "ativo" ? null : ate };
  await sincronizarEscalas(funcionarios, folgas, dias, [atualizado]);
  return atualizado;
}
