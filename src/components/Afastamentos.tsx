"use client";

// Férias, licença e ausência: formulário e painel de uma pessoa.
// Usado nas telas Férias e ausências, Folgas do mês e Equipe.

import { useState } from "react";
import { excluirAfastamento, salvarAfastamento, type NovoAfastamento } from "@/lib/dadosFolgas";
import { hojeISO, paraData } from "@/lib/datas";
import { avisoInicioDeFerias } from "@/lib/ferias";
import { ROTULO_AFASTAMENTO, type Afastamento, type Funcionario, type TipoAfastamento } from "@/lib/tipos";

export const COR_AFASTAMENTO: Record<TipoAfastamento, { fundo: string; texto: string; curto: string }> = {
  ferias: { fundo: "#D1FAE5", texto: "#065F46", curto: "Fér" },
  licenca: { fundo: "#EDE9FE", texto: "#5B21B6", curto: "Lic" },
  ausencia: { fundo: "#FFE4E6", texto: "#9F1239", curto: "Aus" },
};

const TIPOS: TipoAfastamento[] = ["ferias", "licenca", "ausencia"];
const ATALHOS_AUSENCIA = ["Falta", "Atestado"];

const dataBr = (iso: string) => iso.split("-").reverse().join("/");

/** "05/01/2027 a 20/01/2027 (16 dias)" ou "09/12/2026 (1 dia)" */
export function textoPeriodo(a: Pick<Afastamento, "inicio" | "fim">) {
  const dias = Math.round((paraData(a.fim).getTime() - paraData(a.inicio).getTime()) / 864e5) + 1;
  const datas = a.inicio === a.fim ? dataBr(a.inicio) : `${dataBr(a.inicio)} a ${dataBr(a.fim)}`;
  return `${datas} (${dias} ${dias === 1 ? "dia" : "dias"})`;
}

export function EtiquetaAfastamento({ tipo, texto }: { tipo: TipoAfastamento; texto?: string }) {
  const cor = COR_AFASTAMENTO[tipo];
  return (
    <span
      className="inline-block rounded-md px-2 py-0.5 text-xs font-semibold"
      style={{ background: cor.fundo, color: cor.texto }}
    >
      {texto ?? ROTULO_AFASTAMENTO[tipo]}
    </span>
  );
}

/** Situação de hoje: "De férias até 20/01" ou o próximo período programado. */
export function resumoAfastamento(f: Funcionario): { tipo: TipoAfastamento; texto: string } | null {
  const hoje = hojeISO();
  const lista = [...(f.afastamentos ?? [])].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const agora = lista.find((a) => a.inicio <= hoje && hoje <= a.fim);
  if (agora) return { tipo: agora.tipo, texto: `${ROTULO_AFASTAMENTO[agora.tipo]} até ${dataBr(agora.fim)}` };
  const proximo = lista.find((a) => a.inicio > hoje);
  if (proximo) return { tipo: proximo.tipo, texto: `${ROTULO_AFASTAMENTO[proximo.tipo]} a partir de ${dataBr(proximo.inicio)}` };
  return null;
}

export function FormularioAfastamento({
  funcionarios,
  inicial,
  aoSalvar,
  aoCancelar,
}: {
  funcionarios: Funcionario[]; // com uma pessoa só, o campo de pessoa não aparece
  inicial?: Afastamento;
  aoSalvar: () => void;
  aoCancelar: () => void;
}) {
  const [dados, setDados] = useState<NovoAfastamento>(
    inicial ?? {
      funcionario_id: funcionarios.length === 1 ? funcionarios[0].id : "",
      tipo: "ferias",
      inicio: "",
      fim: "",
      observacao: "",
    },
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!dados.funcionario_id) return setErro("Escolha a pessoa.");
    setSalvando(true);
    setErro(null);
    try {
      await salvarAfastamento({ ...dados, fim: dados.fim || dados.inicio }, inicial);
      aoSalvar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
    setSalvando(false);
  }

  const setores = ["Salão", "Bar", "Cozinha", "ADM"];
  return (
    <form onSubmit={salvar} className="space-y-3">
      {funcionarios.length > 1 && (
        <label className="block">
          <span className="mb-1 block font-medium">Pessoa</span>
          <select
            className="campo"
            value={dados.funcionario_id}
            onChange={(e) => setDados({ ...dados, funcionario_id: e.target.value })}
          >
            <option value="">Escolha</option>
            {setores.map((s) => (
              <optgroup key={s} label={s}>
                {funcionarios
                  .filter((f) => f.setor === s && f.ativo)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      <div>
        <span className="mb-1 block font-medium">Tipo</span>
        <div className="grid grid-cols-3 gap-2">
          {TIPOS.map((t) => (
            <button
              key={t}
              type="button"
              className={dados.tipo === t ? "botao px-2" : "botao-secundario px-2"}
              onClick={() => setDados({ ...dados, tipo: t })}
            >
              {ROTULO_AFASTAMENTO[t]}
            </button>
          ))}
        </div>
        {dados.tipo === "ausencia" && (
          <p className="mt-1 text-xs text-neutral-600">Para faltas e atestados. As folgas da pessoa não mudam.</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block font-medium">Primeiro dia fora</span>
          <input
            type="date"
            className="campo"
            required
            value={dados.inicio}
            onChange={(e) =>
              setDados({ ...dados, inicio: e.target.value, fim: dados.fim && dados.fim >= e.target.value ? dados.fim : e.target.value })
            }
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Último dia fora</span>
          <input
            type="date"
            className="campo"
            required
            min={dados.inicio || undefined}
            value={dados.fim}
            onChange={(e) => setDados({ ...dados, fim: e.target.value })}
          />
        </label>
      </div>
      {dados.tipo === "ferias" && dados.inicio && (() => {
        const pessoa = funcionarios.find((f) => f.id === dados.funcionario_id);
        const aviso = pessoa ? avisoInicioDeFerias(pessoa, dados.inicio) : null;
        return aviso ? <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">⚠ {aviso}</p> : null;
      })()}
      <div>
        <span className="mb-1 block font-medium">Observação (opcional)</span>
        {dados.tipo === "ausencia" && (
          <div className="mb-2 flex gap-2">
            {ATALHOS_AUSENCIA.map((t) => (
              <button
                key={t}
                type="button"
                className={dados.observacao === t ? "botao px-3 py-2" : "botao-secundario px-3 py-2"}
                onClick={() => setDados({ ...dados, observacao: t })}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        <input
          className="campo"
          aria-label="Observação"
          placeholder={dados.tipo === "ausencia" ? "Ex.: atestado de 2 dias" : "Ex.: férias de janeiro"}
          value={dados.observacao ?? ""}
          onChange={(e) => setDados({ ...dados, observacao: e.target.value })}
        />
      </div>
      {erro && <p className="text-red-700">{erro}</p>}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="botao-secundario" onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" className="botao" disabled={salvando}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </form>
  );
}

/** Lista de períodos de uma pessoa, com editar e excluir. */
export function ListaAfastamentos({
  afastamentos,
  aoEditar,
  aoMudou,
  nomes,
}: {
  afastamentos: Afastamento[];
  aoEditar: (a: Afastamento) => void;
  aoMudou: () => void;
  nomes?: Map<string, string>; // mostra o nome da pessoa (tela geral)
}) {
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const hoje = hojeISO();
  async function excluir(a: Afastamento) {
    if (!confirm(`Excluir ${ROTULO_AFASTAMENTO[a.tipo].toLowerCase()} de ${textoPeriodo(a)}?`)) return;
    setExcluindo(a.id);
    try {
      await excluirAfastamento(a);
      aoMudou();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
    setExcluindo(null);
  }
  if (afastamentos.length === 0) return <p className="text-sm text-neutral-600">Nenhum período cadastrado.</p>;
  return (
    <ul className="space-y-2">
      {afastamentos.map((a) => {
        const situacao = a.fim < hoje ? "Encerrado" : a.inicio <= hoje ? "Agora" : "Programado";
        return (
          <li key={a.id} className={`rounded-xl border border-neutral-200 p-3 ${a.fim < hoje ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <EtiquetaAfastamento tipo={a.tipo} />
              <span className="text-xs font-semibold text-neutral-600">{situacao}</span>
            </div>
            {nomes && <p className="mt-1 font-semibold">{nomes.get(a.funcionario_id) ?? "?"}</p>}
            <p className="mt-1">{textoPeriodo(a)}</p>
            {a.observacao && <p className="text-sm text-neutral-600">{a.observacao}</p>}
            {a.id !== "antigo" && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="botao-secundario py-2" onClick={() => aoEditar(a)}>
                  Editar
                </button>
                <button className="botao-secundario py-2" disabled={excluindo === a.id} onClick={() => excluir(a)}>
                  Excluir
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Painel (folha que sobe da parte de baixo) com os períodos de uma pessoa. */
export function PainelAfastamentos({
  funcionario,
  aoMudou,
  aoFechar,
  children,
}: {
  funcionario: Funcionario;
  aoMudou: () => void;
  aoFechar: () => void;
  children?: React.ReactNode;
}) {
  const [editando, setEditando] = useState<Afastamento | "novo" | null>(null);
  const lista = [...(funcionario.afastamentos ?? [])].sort((a, b) => b.inicio.localeCompare(a.inicio));
  const semTabela = funcionario.afastamentos === undefined;
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center" onClick={aoFechar}>
      <div
        className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl bg-white p-4 shadow-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="text-xl font-bold">{funcionario.nome}</h2>
          <p className="text-neutral-600">
            {funcionario.funcao} · {funcionario.setor ?? "sem setor"} · {funcionario.sexo ?? "sexo não informado"}
          </p>
        </div>
        {children}
        <h3 className="font-semibold">Férias, licenças e ausências</h3>
        {semTabela ? (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Para cadastrar períodos, rode primeiro o arquivo supabase/afastamentos.sql no Supabase.
          </p>
        ) : editando ? (
          <FormularioAfastamento
            funcionarios={[funcionario]}
            inicial={editando === "novo" ? undefined : editando}
            aoSalvar={() => {
              setEditando(null);
              aoMudou();
            }}
            aoCancelar={() => setEditando(null)}
          />
        ) : (
          <>
            <button className="botao w-full" onClick={() => setEditando("novo")}>
              + Novo período
            </button>
            <ListaAfastamentos afastamentos={lista} aoEditar={setEditando} aoMudou={aoMudou} />
          </>
        )}
        <button className="botao-secundario w-full" onClick={aoFechar}>
          Fechar
        </button>
      </div>
    </div>
  );
}
