"use client";

import { useEffect, useMemo, useState } from "react";
import { EtiquetaAfastamento, FormularioAfastamento } from "@/components/Afastamentos";
import { SETORES_TODOS } from "@/config/restaurante";
import { carregarFuncionarios, salvarAdmissao } from "@/lib/dadosFolgas";
import { alertasDeFerias, avisosDasFerias, periodosDeFerias, type PeriodoAquisitivo } from "@/lib/ferias";
import { variaveisConfiguradas } from "@/lib/supabase";
import type { Funcionario } from "@/lib/tipos";

const dataBr = (iso: string) => iso.split("-").reverse().join("/");

const SITUACAO: Record<PeriodoAquisitivo["situacao"], { texto: string; classe: string }> = {
  "em-aquisicao": { texto: "Em aquisição", classe: "bg-sky-100 text-sky-800" },
  "a-gozar": { texto: "A tirar", classe: "bg-amber-100 text-amber-800" },
  quitado: { texto: "Quitado", classe: "bg-emerald-100 text-emerald-800" },
  vencido: { texto: "Prazo vencido", classe: "bg-red-100 text-red-800" },
};

const SITUACAO_PARTE = { gozada: "gozada", "em-curso": "em curso", programada: "programada" };

export default function ControleDeFerias() {
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(() =>
    variaveisConfiguradas() ? null : "As variáveis do Supabase não foram configuradas. Veja a tela Início.",
  );
  const [setor, setSetor] = useState("Todos");
  const [novoPara, setNovoPara] = useState<string | null>(null);

  async function recarregar() {
    try {
      setFuncionarios(await carregarFuncionarios());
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

  const ativos = funcionarios.filter((f) => f.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const semColuna = carregado && ativos.length > 0 && !ativos.some((f) => "data_admissao" in f);
  const semTabela = carregado && ativos.length > 0 && ativos.every((f) => f.afastamentos === undefined);
  const alertas = useMemo(() => alertasDeFerias(funcionarios), [funcionarios]);
  const semAdmissao = ativos.filter((f) => !f.data_admissao);
  const lista = ativos.filter((f) => setor === "Todos" || f.setor === setor);

  async function mudarAdmissao(f: Funcionario, data: string) {
    try {
      await salvarAdmissao(f.id, data || null);
      await recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Controle de férias</h1>
      <p className="text-neutral-700">
        Com a data de admissão, o sistema calcula os períodos aquisitivos (12 meses de trabalho) e o prazo para tirar
        cada férias (os 12 meses seguintes). Cadastre as férias já tiradas e as programadas: o saldo e os alertas saem
        sozinhos.
      </p>

      {erro && <p className="cartao border-red-300 text-red-700">{erro}</p>}
      {semColuna && (
        <p className="cartao border-amber-300 text-amber-800">
          Para usar a data de admissão, rode primeiro o arquivo <b>supabase/atualizacao-dezembro-2026.sql</b> no Supabase.
        </p>
      )}
      {semTabela && (
        <p className="cartao border-amber-300 text-amber-800">
          Para cadastrar férias, rode primeiro o arquivo <b>supabase/afastamentos.sql</b> no Supabase.
        </p>
      )}

      {carregado && (
        <section className="cartao space-y-2">
          <h2 className="text-lg font-semibold">Alertas de férias</h2>
          {alertas.length === 0 ? (
            <p className="text-sm text-neutral-600">Ninguém com férias para tirar dentro do prazo, pelos dados cadastrados.</p>
          ) : (
            <ul className="space-y-2">
              {alertas.map(({ funcionario: f, periodo: p, urgente }) => (
                <li key={`${f.id}-${p.numero}`} className={`rounded-xl border p-3 ${urgente ? "border-red-300 bg-red-50" : "border-amber-200 bg-amber-50"}`}>
                  <p className="font-semibold">
                    {f.nome} <span className="text-sm font-normal text-neutral-600">· {f.setor}</span>
                  </p>
                  <p className="text-sm">
                    Faltam <b>{p.saldo} dias</b> do período {dataBr(p.inicio)} a {dataBr(p.fim)}. Precisa começar até{" "}
                    <b>{dataBr(p.comecarAte!)}</b> (prazo final {dataBr(p.concessivoFim)}).
                    {urgente && " Menos de 90 dias para o limite."}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {semAdmissao.length > 0 && !semColuna && (
            <p className="text-sm text-neutral-700">
              <b>Sem data de admissão ({semAdmissao.length}):</b>{" "}
              {semAdmissao
                .slice(0, 8)
                .map((f) => f.nome)
                .join(", ")}
              {semAdmissao.length > 8 ? ` e mais ${semAdmissao.length - 8}` : ""}. Preencha em cada nome abaixo.
            </p>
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

      <ul className="space-y-2">
        {lista.map((f) => {
          const periodos = periodosDeFerias(f);
          const visiveis = periodos.filter((p, i) => i >= periodos.length - 3 || p.situacao === "a-gozar");
          const aTirar = periodos.filter((p) => p.situacao === "a-gozar").reduce((s, p) => s + p.saldo, 0);
          const vencidos = periodos.filter((p) => p.situacao === "vencido" && p.concessivoFim >= `${Number(new Date().getFullYear()) - 2}-01-01`);
          const avisos = avisosDasFerias(f);
          const resumo = !f.data_admissao
            ? "sem data de admissão"
            : aTirar > 0
              ? `${aTirar} dias a tirar`
              : "em dia";
          return (
            <li key={f.id}>
              <details className="cartao">
                <summary className="cursor-pointer">
                  <span className="font-semibold">{f.nome}</span>{" "}
                  <span className="text-sm text-neutral-600">
                    · {f.funcao} · {f.setor}
                  </span>
                  <span className={`ml-2 inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${aTirar > 0 ? "bg-amber-100 text-amber-800" : !f.data_admissao ? "bg-neutral-100 text-neutral-700" : "bg-emerald-100 text-emerald-800"}`}>
                    {resumo}
                  </span>
                </summary>
                <div className="mt-3 space-y-3">
                  <label className="block">
                    <span className="mb-1 block font-medium">Data de admissão</span>
                    <input
                      type="date"
                      className="campo"
                      disabled={semColuna}
                      defaultValue={f.data_admissao ?? ""}
                      onBlur={(e) => e.target.value !== (f.data_admissao ?? "") && mudarAdmissao(f, e.target.value)}
                    />
                  </label>

                  {visiveis.map((p) => (
                    <div key={p.numero} className="rounded-xl border border-neutral-200 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${SITUACAO[p.situacao].classe}`}>
                          {SITUACAO[p.situacao].texto}
                        </span>
                        <span className="text-sm font-semibold">
                          Período aquisitivo {dataBr(p.inicio)} a {dataBr(p.fim)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-neutral-700">
                        Direito: {p.direito} dias · Cadastrados: {p.diasUsados} · Saldo: <b>{p.saldo}</b> · Prazo para tirar:
                        até {dataBr(p.concessivoFim)}
                        {p.comecarAte && p.situacao !== "em-aquisicao" ? ` (começar até ${dataBr(p.comecarAte)})` : ""}
                      </p>
                      {p.partes.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-sm">
                          {p.partes.map((x, i) => (
                            <li key={i}>
                              <EtiquetaAfastamento tipo="ferias" texto={SITUACAO_PARTE[x.situacao]} /> {dataBr(x.inicio)} a{" "}
                              {dataBr(x.fim)} ({x.dias} dias){x.antecipada ? " · antecipada" : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                      {p.avisos.map((a, i) => (
                        <p key={i} className="mt-1 text-sm text-amber-800">
                          ⚠ {a}
                        </p>
                      ))}
                    </div>
                  ))}

                  {vencidos.length > 0 && (
                    <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                      Confira: {vencidos.map((p) => `o período ${dataBr(p.inicio)} a ${dataBr(p.fim)} terminou o prazo com ${p.saldo} dias sem registro`).join("; ")}.
                      Se as férias foram tiradas, cadastre-as para acertar o saldo.
                    </p>
                  )}
                  {avisos.map((a, i) => (
                    <p key={i} className="text-sm text-amber-800">
                      ⚠ {a}
                    </p>
                  ))}

                  {!semTabela &&
                    (novoPara === f.id ? (
                      <FormularioAfastamento
                        funcionarios={[f]}
                        aoSalvar={() => {
                          setNovoPara(null);
                          recarregar();
                        }}
                        aoCancelar={() => setNovoPara(null)}
                      />
                    ) : (
                      <button className="botao w-full" onClick={() => setNovoPara(f.id)}>
                        + Cadastrar férias (tiradas ou programadas)
                      </button>
                    ))}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
