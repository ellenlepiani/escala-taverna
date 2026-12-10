"use client";

import { useEffect, useState } from "react";
import { supabase, variaveisConfiguradas } from "@/lib/supabase";
import { EtiquetaAfastamento, PainelAfastamentos, resumoAfastamento } from "@/components/Afastamentos";
import { modeloPorId, modelosDeHorario } from "@/config/horarios";
import { CARGOS_POR_SETOR, posicoes, SETORES_TODOS } from "@/config/restaurante";
import { carregarFuncionarios } from "@/lib/dadosFolgas";
import { FUNCOES_PADRAO, type Funcionario } from "@/lib/tipos";

type Formulario = {
  id: string | null; // null = novo funcionário
  nome: string;
  funcao: string;
  telefone: string;
  setor: string;
  sexo: string;
  posicao_preferida: string;
  data_admissao: string;
  modelo_horario: string;
};

const FORMULARIO_VAZIO: Formulario = {
  id: null,
  nome: "",
  funcao: "",
  telefone: "",
  setor: "",
  sexo: "",
  posicao_preferida: "",
  data_admissao: "",
  modelo_horario: "",
};

const SEM_VARIAVEIS = "As variáveis do Supabase não foram configuradas. Veja a tela Início.";

/** Equipe com férias, licenças e ausências. */
async function buscarFuncionarios(): Promise<{ data: Funcionario[] | null; error: Error | null }> {
  try {
    return { data: await carregarFuncionarios(), error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e : new Error(String(e)) };
  }
}

export default function Equipe() {
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [carregando, setCarregando] = useState(variaveisConfiguradas);
  const [erro, setErro] = useState<string | null>(() =>
    variaveisConfiguradas() ? null : SEM_VARIAVEIS,
  );
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [painelId, setPainelId] = useState<string | null>(null);
  const painel = funcionarios.find((f) => f.id === painelId) ?? null;

  async function carregar() {
    const { data, error } = await buscarFuncionarios();
    if (error) setErro(`Não foi possível carregar a equipe: ${error.message}`);
    else {
      setFuncionarios(data ?? []);
      setErro(null);
    }
    setCarregando(false);
  }

  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    let valido = true;
    buscarFuncionarios().then(({ data, error }) => {
      if (!valido) return;
      if (error) setErro(`Não foi possível carregar a equipe: ${error.message}`);
      else setFuncionarios(data ?? []);
      setCarregando(false);
    });
    return () => {
      valido = false;
    };
  }, []);

  // Cargos sugeridos: os do setor escolhido, mais os que já existem no banco.
  const cargosDoSetor = formulario?.setor
    ? CARGOS_POR_SETOR[formulario.setor as keyof typeof CARGOS_POR_SETOR] ?? []
    : FUNCOES_PADRAO;
  const funcoes = Array.from(
    new Set([
      ...cargosDoSetor,
      ...funcionarios.filter((f) => !formulario?.setor || f.setor === formulario.setor).map((f) => f.funcao),
      ...(formulario?.funcao ? [formulario.funcao] : []),
    ]),
  );
  const posicoesDoSetor = posicoes.filter((p) => p.setor === formulario?.setor && p.setor !== "Cozinha");

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!formulario) return;
    const nome = formulario.nome.trim();
    const funcao = formulario.funcao.trim();
    if (!nome || !funcao) {
      setErro("Preencha o nome e a função.");
      return;
    }
    setSalvando(true);
    const dados = {
      nome,
      funcao,
      telefone: formulario.telefone.trim() || null,
      setor: formulario.setor || null,
      sexo: formulario.sexo || null,
      posicao_preferida: formulario.posicao_preferida || null,
      // Colunas novas (supabase/atualizacao-dezembro-2026.sql): só envia se já existirem.
      ...(temColunasNovas
        ? { data_admissao: formulario.data_admissao || null, modelo_horario: formulario.modelo_horario || null }
        : {}),
    };
    const db = supabase().from("funcionarios");
    const { error } = formulario.id
      ? await db.update(dados).eq("id", formulario.id)
      : await db.insert(dados);
    setSalvando(false);
    if (error) {
      setErro(`Não foi possível salvar: ${error.message}`);
      return;
    }
    setFormulario(null);
    await carregar();
  }

  const temColunasNovas = funcionarios.some((f) => "data_admissao" in f);

  async function alternarAtivo(f: Funcionario) {
    if (f.ativo && !confirm(`Desativar ${f.nome}? A pessoa deixa de aparecer na escala.`)) return;
    const { error } = await supabase()
      .from("funcionarios")
      .update({ ativo: !f.ativo })
      .eq("id", f.id);
    if (error) setErro(`Não foi possível alterar: ${error.message}`);
    else await carregar();
  }

  const ativos = funcionarios.filter((f) => f.ativo);
  const inativos = funcionarios.filter((f) => !f.ativo);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Equipe</h1>
        {!formulario && (
          <button className="botao" onClick={() => setFormulario(FORMULARIO_VAZIO)}>
            + Adicionar
          </button>
        )}
      </div>

      {erro && <p className="cartao border-red-300 text-red-700">{erro}</p>}

      {formulario && (
        <form onSubmit={salvar} className="cartao space-y-3">
          <h2 className="text-lg font-semibold">
            {formulario.id ? "Editar funcionário" : "Novo funcionário"}
          </h2>
          <label className="block">
            <span className="mb-1 block font-medium">Nome</span>
            <input
              className="campo"
              value={formulario.nome}
              onChange={(e) => setFormulario({ ...formulario, nome: e.target.value })}
              autoFocus
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block font-medium">Setor</span>
              <select
                className="campo"
                value={formulario.setor}
                onChange={(e) => setFormulario({ ...formulario, setor: e.target.value, posicao_preferida: "" })}
              >
                <option value="">Escolha</option>
                {SETORES_TODOS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block font-medium">Sexo</span>
              <select
                className="campo"
                value={formulario.sexo}
                onChange={(e) => setFormulario({ ...formulario, sexo: e.target.value })}
              >
                <option value="">Escolha</option>
                <option value="Mulher">Mulher</option>
                <option value="Homem">Homem</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block font-medium">Cargo</span>
            <select
              className="campo"
              value={formulario.funcao}
              onChange={(e) => setFormulario({ ...formulario, funcao: e.target.value })}
            >
              <option value="">Escolha o cargo</option>
              {funcoes.map((fn) => (
                <option key={fn} value={fn}>
                  {fn}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block font-medium">Data de admissão</span>
              <input
                type="date"
                className="campo"
                disabled={!temColunasNovas}
                value={formulario.data_admissao}
                onChange={(e) => setFormulario({ ...formulario, data_admissao: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-medium">Horário</span>
              <select
                className="campo"
                disabled={!temColunasNovas}
                value={formulario.modelo_horario}
                onChange={(e) => setFormulario({ ...formulario, modelo_horario: e.target.value })}
              >
                <option value="">Não definido</option>
                {modelosDeHorario.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!temColunasNovas && (
            <p className="text-xs text-amber-700">
              Admissão e horário ficam disponíveis depois de rodar supabase/atualizacao-dezembro-2026.sql no Supabase.
            </p>
          )}
          <label className="block">
            <span className="mb-1 block font-medium">Telefone</span>
            <input
              className="campo"
              type="tel"
              inputMode="tel"
              placeholder="(11) 90000-0000"
              value={formulario.telefone}
              onChange={(e) => setFormulario({ ...formulario, telefone: e.target.value })}
            />
          </label>
          {posicoesDoSetor.length > 0 && (
            <label className="block">
              <span className="mb-1 block font-medium">Posição preferida (opcional)</span>
              <select
                className="campo"
                value={formulario.posicao_preferida}
                onChange={(e) => setFormulario({ ...formulario, posicao_preferida: e.target.value })}
              >
                <option value="">Nenhuma</option>
                {posicoesDoSetor.map((p) => (
                  <option key={p.nome} value={p.nome}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              className="botao-secundario"
              onClick={() => setFormulario(null)}
            >
              Cancelar
            </button>
            <button type="submit" className="botao" disabled={salvando}>
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      )}

      {carregando ? (
        <p className="text-neutral-600">Carregando...</p>
      ) : (
        <>
          {[...SETORES_TODOS, "Sem setor"].map((nomeSetor) => {
            const lista = ativos.filter((f) => (f.setor ?? "Sem setor") === nomeSetor);
            if (lista.length === 0) return null;
            return (
              <section key={nomeSetor} className="space-y-3">
                <h2 className="pt-2 text-lg font-semibold">
                  {nomeSetor} <span className="text-sm font-normal text-neutral-600">({lista.length})</span>
                </h2>
          <ul className="space-y-3">
            {lista.map((f) => (
              <CartaoFuncionario
                key={f.id}
                funcionario={f}
                aoEditar={() =>
                  setFormulario({
                    id: f.id,
                    nome: f.nome,
                    funcao: f.funcao,
                    telefone: f.telefone ?? "",
                    setor: f.setor ?? "",
                    sexo: f.sexo ?? "",
                    posicao_preferida: f.posicao_preferida ?? "",
                    data_admissao: f.data_admissao ?? "",
                    modelo_horario: f.modelo_horario ?? "",
                  })
                }
                aoAlternar={() => alternarAtivo(f)}
                aoAfastamentos={() => setPainelId(f.id)}
              />
            ))}
          </ul>
              </section>
            );
          })}
          {ativos.length === 0 && <p className="text-neutral-600">Nenhum funcionário ativo.</p>}

          {inativos.length > 0 && (
            <section className="space-y-3">
              <h2 className="pt-2 text-lg font-semibold text-neutral-600">Desativados</h2>
              <ul className="space-y-3 opacity-70">
                {inativos.map((f) => (
                  <CartaoFuncionario
                    key={f.id}
                    funcionario={f}
                    aoAlternar={() => alternarAtivo(f)}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {painel && <PainelAfastamentos funcionario={painel} aoMudou={carregar} aoFechar={() => setPainelId(null)} />}
    </div>
  );
}

function CartaoFuncionario({
  funcionario: f,
  aoEditar,
  aoAlternar,
  aoAfastamentos,
}: {
  funcionario: Funcionario;
  aoEditar?: () => void;
  aoAlternar: () => void;
  aoAfastamentos?: () => void;
}) {
  const fora = resumoAfastamento(f);
  return (
    <li className="cartao">
      <p className="text-lg font-semibold">{f.nome}</p>
      <p className="text-neutral-700">
        {f.funcao}
        {f.sexo ? ` · ${f.sexo}` : ""}
        {f.posicao_preferida ? ` · prefere ${f.posicao_preferida}` : ""}
        {modeloPorId(f.modelo_horario) ? ` · horário ${modeloPorId(f.modelo_horario)!.nome}` : ""}
        {f.data_admissao ? ` · admissão ${f.data_admissao.split("-").reverse().join("/")}` : ""}
      </p>
      {fora && (
        <p className="mt-1">
          <EtiquetaAfastamento tipo={fora.tipo} texto={fora.texto} />
        </p>
      )}
      {f.telefone && (
        <a href={`tel:${f.telefone.replace(/\D/g, "")}`} className="text-neutral-700 underline">
          {f.telefone}
        </a>
      )}
      <div className={`mt-3 grid gap-3 ${aoEditar ? "grid-cols-2" : "grid-cols-1"}`}>
        {aoEditar && (
          <button className="botao-secundario" onClick={aoEditar}>
            Editar
          </button>
        )}
        <button className="botao-secundario" onClick={aoAlternar}>
          {f.ativo ? "Desativar" : "Reativar"}
        </button>
        {aoAfastamentos && (
          <button className="botao-secundario col-span-2" onClick={aoAfastamentos}>
            Férias e ausências
          </button>
        )}
      </div>
    </li>
  );
}
