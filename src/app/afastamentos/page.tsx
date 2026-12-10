"use client";

import { useEffect, useMemo, useState } from "react";
import { EtiquetaAfastamento, FormularioAfastamento, textoPeriodo } from "@/components/Afastamentos";
import { SETORES_TODOS } from "@/config/restaurante";
import { excluirAfastamento, carregarFuncionarios } from "@/lib/dadosFolgas";
import { hojeISO } from "@/lib/datas";
import { MESES } from "@/lib/folgas";
import { variaveisConfiguradas } from "@/lib/supabase";
import { ROTULO_AFASTAMENTO, type Afastamento, type Funcionario, type TipoAfastamento } from "@/lib/tipos";

const FILTROS_TIPO: (TipoAfastamento | "todos")[] = ["todos", "ferias", "licenca", "ausencia"];

export default function FeriasEAusencias() {
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(() =>
    variaveisConfiguradas() ? null : "As variáveis do Supabase não foram configuradas. Veja a tela Início.",
  );
  const [setor, setSetor] = useState<string>("Todos");
  const [tipo, setTipo] = useState<TipoAfastamento | "todos">("todos");
  const [mostrarEncerrados, setMostrarEncerrados] = useState(false);
  const [editando, setEditando] = useState<Afastamento | "novo" | null>(null);

  async function recarregar() {
    try {
      setFuncionarios(await carregarFuncionarios());
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    let valido = true;
    carregarFuncionarios()
      .then((f) => valido && setFuncionarios(f))
      .catch((e: Error) => valido && setErro(e.message))
      .finally(() => valido && setCarregado(true));
    return () => {
      valido = false;
    };
  }, []);

  const hoje = hojeISO();
  const porId = useMemo(() => new Map(funcionarios.map((f) => [f.id, f])), [funcionarios]);
  const semTabela = carregado && funcionarios.length > 0 && funcionarios.every((f) => f.afastamentos === undefined);
  const todos = funcionarios.flatMap((f) => f.afastamentos ?? []);
  const lista = todos
    .filter((a) => mostrarEncerrados || a.fim >= hoje)
    .filter((a) => tipo === "todos" || a.tipo === tipo)
    .filter((a) => setor === "Todos" || porId.get(a.funcionario_id)?.setor === setor)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));

  // Agrupa por mês de início.
  const grupos = new Map<string, Afastamento[]>();
  for (const a of lista) {
    const k = a.inicio.slice(0, 7);
    grupos.set(k, [...(grupos.get(k) ?? []), a]);
  }

  /** Outras pessoas do mesmo setor fora em algum dia do mesmo período. */
  function aoMesmoTempo(a: Afastamento) {
    const setorDela = porId.get(a.funcionario_id)?.setor;
    return todos.filter(
      (b) =>
        b.id !== a.id &&
        b.funcionario_id !== a.funcionario_id &&
        porId.get(b.funcionario_id)?.setor === setorDela &&
        b.inicio <= a.fim &&
        b.fim >= a.inicio,
    );
  }

  async function excluir(a: Afastamento) {
    const nome = porId.get(a.funcionario_id)?.nome ?? "";
    if (!confirm(`Excluir ${ROTULO_AFASTAMENTO[a.tipo].toLowerCase()} de ${nome}, ${textoPeriodo(a)}?`)) return;
    try {
      await excluirAfastamento(a);
      await recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  const agora = todos.filter((a) => a.inicio <= hoje && hoje <= a.fim);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Férias e ausências</h1>
      <p className="text-neutral-700">
        Cadastre férias, licenças e ausências (faltas e atestados), quantos períodos precisar, inclusive com antecedência.
        Quem está fora sai da escala, do mapa de posições e das folgas nesses dias.
      </p>

      {erro && <p className="cartao border-red-300 text-red-700">{erro}</p>}
      {semTabela && (
        <p className="cartao border-amber-300 text-amber-800">
          Para cadastrar períodos, rode primeiro o arquivo <b>supabase/afastamentos.sql</b> no SQL Editor do Supabase.
        </p>
      )}

      {carregado && !semTabela && (
        <section className="cartao space-y-3">
          {editando ? (
            <>
              <h2 className="text-lg font-semibold">{editando === "novo" ? "Novo período" : "Editar período"}</h2>
              <FormularioAfastamento
                funcionarios={editando === "novo" ? funcionarios : funcionarios.filter((f) => f.id === editando.funcionario_id)}
                inicial={editando === "novo" ? undefined : editando}
                aoSalvar={() => {
                  setEditando(null);
                  recarregar();
                }}
                aoCancelar={() => setEditando(null)}
              />
            </>
          ) : (
            <>
              <button className="botao w-full" onClick={() => setEditando("novo")}>
                + Novo período
              </button>
              <p className="text-sm text-neutral-600">
                Fora hoje: {agora.length === 0 ? "ninguém" : agora.map((a) => porId.get(a.funcionario_id)?.nome).join(", ")}
              </p>
            </>
          )}
        </section>
      )}

      <div className="grid grid-cols-5 gap-2">
        {["Todos", ...SETORES_TODOS].map((s) => (
          <button key={s} className={`${s === setor ? "botao" : "botao-secundario"} px-1 text-sm`} onClick={() => setSetor(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {FILTROS_TIPO.map((t) => (
          <button key={t} className={`${t === tipo ? "botao" : "botao-secundario"} px-1 text-sm`} onClick={() => setTipo(t)}>
            {t === "todos" ? "Todos" : ROTULO_AFASTAMENTO[t]}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-3 text-base">
        <input
          type="checkbox"
          className="h-6 w-6"
          checked={mostrarEncerrados}
          onChange={(e) => setMostrarEncerrados(e.target.checked)}
        />
        Mostrar também os períodos já encerrados
      </label>

      {carregado && lista.length === 0 && <p className="text-neutral-600">Nenhum período para mostrar.</p>}

      {[...grupos].map(([mes, periodos]) => (
        <section key={mes} className="space-y-2">
          <h2 className="pt-2 text-lg font-semibold">
            {MESES[Number(mes.slice(5, 7)) - 1]} {mes.slice(0, 4)}
          </h2>
          <ul className="space-y-2">
            {periodos.map((a) => {
              const f = porId.get(a.funcionario_id);
              const juntos = aoMesmoTempo(a);
              const situacao = a.fim < hoje ? "Encerrado" : a.inicio <= hoje ? "Agora" : "Programado";
              return (
                <li key={a.id} className={`cartao space-y-1 ${a.fim < hoje ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <EtiquetaAfastamento tipo={a.tipo} />
                    <span className="text-xs font-semibold text-neutral-600">{situacao}</span>
                  </div>
                  <p className="text-lg font-semibold">{f?.nome ?? "?"}</p>
                  <p className="text-sm text-neutral-600">
                    {f?.funcao} · {f?.setor}
                  </p>
                  <p>{textoPeriodo(a)}</p>
                  {a.observacao && <p className="text-sm text-neutral-700">{a.observacao}</p>}
                  {juntos.length > 0 && (
                    <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
                      Também fora {f?.setor === "Cozinha" ? "na Cozinha" : `no ${f?.setor}`} nesse período:{" "}
                      {juntos
                        .map((b) => `${porId.get(b.funcionario_id)?.nome} (${ROTULO_AFASTAMENTO[b.tipo].toLowerCase()}, ${textoPeriodo(b)})`)
                        .join("; ")}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      className="botao-secundario py-2"
                      onClick={() => {
                        setEditando(a);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Editar
                    </button>
                    <button className="botao-secundario py-2" onClick={() => excluir(a)}>
                      Excluir
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
