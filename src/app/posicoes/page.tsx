"use client";

import { useEffect, useMemo, useState } from "react";
import { extras as regraExtras, noSetor, SETORES, type Setor } from "@/config/restaurante";
import { coresPorPessoa } from "@/lib/cores";
import { carregarFolgas, carregarFuncionarios } from "@/lib/dadosFolgas";
import { DIAS_SEMANA_CURTO, diaMes, hojeISO, paraData, somarDias } from "@/lib/datas";
import { eDiaFechado, fechamentoEm, MESES, mesDaData, periodoDoMes, semanaDe } from "@/lib/folgas";
import {
  montarMapaDoDia,
  posicoesDoSetor,
  resumoDeExtras,
  ROTULO_RECOMENDACAO,
  sugestoesDeContratacao,
  type Recomendacao,
} from "@/lib/mapa";
import { variaveisConfiguradas } from "@/lib/supabase";
import { ROTULO_AFASTAMENTO, type Funcionario } from "@/lib/tipos";

const COR_RECOMENDACAO: Record<Recomendacao, string> = {
  contratar: "bg-red-100 text-red-800 border-red-300",
  recorrente: "bg-orange-100 text-orange-800 border-orange-300",
  esporadico: "bg-yellow-50 text-yellow-800 border-yellow-300",
};

export default function MapaDePosicoes() {
  const [segunda, setSegunda] = useState(() => semanaDe(somarDias(hojeISO(), 1)));
  const [setor, setSetor] = useState<Setor>("Salão");
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [folgas, setFolgas] = useState<Set<string>>(new Set());
  const [carregado, setCarregado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(() =>
    variaveisConfiguradas() ? null : "As variáveis do Supabase não foram configuradas. Veja a tela Início.",
  );

  const mes = mesDaData(somarDias(segunda, 6));
  const periodo = useMemo(() => periodoDoMes(mes.ano, mes.mes), [mes.ano, mes.mes]);
  const carregando = variaveisConfiguradas() && carregado !== periodo.inicio;

  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    let valido = true;
    Promise.all([carregarFuncionarios(), carregarFolgas(periodo.inicio, periodo.fim)])
      .then(([f, fo]) => {
        if (!valido) return;
        setFuncionarios(f);
        setFolgas(fo);
        setErro(null);
      })
      .catch((e: Error) => valido && setErro(e.message))
      .finally(() => valido && setCarregado(periodo.inicio));
    return () => {
      valido = false;
    };
  }, [periodo]);

  const dias = [1, 2, 3, 4, 5, 6].map((k) => somarDias(segunda, k)); // terça a domingo
  const cores = useMemo(() => coresPorPessoa(funcionarios), [funcionarios]);
  const mapas = useMemo(
    () => dias.map((d) => montarMapaDoDia(funcionarios, folgas, d, setor)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [funcionarios, folgas, setor, segunda],
  );
  const resumo = useMemo(
    () => (funcionarios.length ? resumoDeExtras(funcionarios, folgas, periodo, setor) : null),
    [funcionarios, folgas, periodo, setor],
  );
  const contratacoes = useMemo(() => (resumo ? sugestoesDeContratacao(resumo, periodo) : null), [resumo, periodo]);
  const recomendacaoDe = new Map(resumo?.linhas.map((l) => [l.posicao.nome, l.recomendacao]) ?? []);
  const linhasPosicoes = posicoesDoSetor(setor).filter((p) => dias.some((d) => p.dias.includes(paraData(d).getDay())));
  const semFolgas = !carregando && funcionarios.length > 0 && folgas.size === 0;

  function Pessoa({ f, extra }: { f: Funcionario; extra?: string }) {
    const cor = cores.get(f.id);
    return (
      <span
        className="block rounded-md border-l-4 px-1.5 py-1 text-xs leading-tight font-semibold"
        style={{ background: cor?.fundo, borderColor: cor?.forte }}
      >
        {f.nome}
        {extra && <span className="block font-normal text-neutral-700">{extra}</span>}
      </span>
    );
  }

  const listaPorDia = (titulo: string, pegar: (i: number) => { f: Funcionario; extra?: string }[]) => (
    <tr className="border-t border-neutral-200 bg-neutral-50">
      <th className="sticky left-0 z-[1] bg-neutral-50 p-2 text-left align-top text-xs">{titulo}</th>
      {dias.map((d, i) => (
        <td key={d} className="space-y-1 p-1 align-top">
          {pegar(i).map(({ f, extra }) => (
            <Pessoa key={f.id} f={f} extra={extra} />
          ))}
        </td>
      ))}
    </tr>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Mapa de posições</h1>

      <div className="cartao space-y-3">
        <p className="text-center text-lg font-semibold">
          {diaMes(dias[0])} a {diaMes(dias[5])}
          <span className="block text-sm font-normal text-neutral-600">Segunda: casa fechada · escala de {MESES[mes.mes - 1]}</span>
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button className="botao-secundario px-2" onClick={() => setSegunda(somarDias(segunda, -7))}>
            ◀ Anterior
          </button>
          <button
            className="botao-secundario px-2"
            onClick={() => setSegunda(semanaDe(somarDias(hojeISO(), 1)))}
            disabled={segunda === semanaDe(somarDias(hojeISO(), 1))}
          >
            Atual
          </button>
          <button className="botao-secundario px-2" onClick={() => setSegunda(somarDias(segunda, 7))}>
            Próxima ▶
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {SETORES.map((s) => (
          <button key={s} className={s === setor ? "botao" : "botao-secundario"} onClick={() => setSetor(s)}>
            {s}
          </button>
        ))}
      </div>

      {erro && <p className="cartao border-red-300 text-red-700">{erro}</p>}
      {semFolgas && (
        <p className="cartao border-amber-300 text-amber-800">
          As folgas de {MESES[mes.mes - 1]} ainda não foram geradas. Abra “Folgas do mês” e toque em “Gerar folgas do mês”.
        </p>
      )}

      <p className="text-sm text-neutral-600">
        O mapa segue as folgas: mudou uma folga, o mapa muda junto. <b className="text-orange-700">EXTRA</b> = posição sem
        funcionário. ↺ = alguém cobrindo outra função.
      </p>

      <div className={`cartao overflow-x-auto p-0 ${carregando ? "opacity-50" : ""}`}>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-[1] min-w-[120px] bg-white p-2 text-left">Posição</th>
              {dias.map((d) => (
                <th key={d} className={`min-w-[104px] p-2 text-center ${paraData(d).getDay() === 0 ? "bg-amber-50" : ""}`}>
                  <span className="block">{DIAS_SEMANA_CURTO[paraData(d).getDay()]}</span>
                  <span className="block font-normal text-neutral-600">{diaMes(d)}</span>
                  {eDiaFechado(d) && (
                    <span className="block text-xs font-bold text-neutral-600">Fechado{fechamentoEm(d) ? ` (${fechamentoEm(d)})` : ""}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhasPosicoes.map((pos) => {
              const rec = recomendacaoDe.get(pos.nome);
              return (
                <tr key={pos.nome} className="border-t border-neutral-200">
                  <th className="sticky left-0 z-[1] bg-white p-2 text-left align-top text-xs">{pos.nome}</th>
                  {mapas.map((m) => {
                    const linha = m.linhas.find((l) => l.posicao === pos);
                    if (!linha) return <td key={m.data} className="bg-neutral-100 text-center text-xs text-neutral-400">—</td>;
                    if (linha.fechada)
                      return (
                        <td key={m.data} className="p-1 text-center text-xs text-neutral-500">
                          fechado
                        </td>
                      );
                    if (!linha.funcionario)
                      return (
                        <td key={m.data} className="p-1">
                          <span
                            className={`block rounded-md border px-1.5 py-1 text-center text-xs font-bold ${rec ? COR_RECOMENDACAO[rec] : "bg-orange-100 text-orange-800"}`}
                          >
                            EXTRA
                          </span>
                        </td>
                      );
                    return (
                      <td key={m.data} className="p-1">
                        <Pessoa f={linha.funcionario} extra={linha.cobrindo ? `↺ ${linha.funcionario.funcao}` : undefined} />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {setor === "Cozinha" &&
              listaPorDia("Produção (manhã)", (i) =>
                mapas[i].outros.filter((o) => o.papel.startsWith("Produção")).map((o) => ({ f: o.funcionario })),
              )}
            {listaPorDia("Apoio / outros", (i) =>
              mapas[i].outros.filter((o) => !o.papel.startsWith("Produção")).map((o) => ({ f: o.funcionario, extra: o.papel })),
            )}
            {listaPorDia("De folga", (i) => mapas[i].folga.map((f) => ({ f })))}
            {listaPorDia("Fora hoje (férias, licença, ausência)", (i) =>
              mapas[i].fora.map(({ funcionario, afastamento }) => ({
                f: funcionario,
                extra: `${ROTULO_AFASTAMENTO[afastamento.tipo]}${afastamento.observacao ? ` · ${afastamento.observacao}` : ""}`,
              })),
            )}
            <tr className="border-t-2 border-neutral-300">
              <th className="sticky left-0 z-[1] bg-white p-2 text-left text-xs text-orange-700">Extras no dia</th>
              {mapas.map((m) => (
                <td key={m.data} className="p-2 text-center font-bold text-orange-700">
                  {m.linhas.filter((l) => !l.funcionario && !l.fechada).length}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {resumo && (
        <section className="cartao space-y-3">
          <h2 className="text-lg font-semibold">
            Extras de {MESES[mes.mes - 1]} {noSetor(setor)}
          </h2>
          <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-3">
            <div className="rounded-xl bg-neutral-100 p-3">
              <p className="text-2xl font-bold">{resumo.totalExtras}</p>
              <p className="text-xs text-neutral-600">diárias de Extra no mês</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3">
              <p className="text-2xl font-bold text-red-800">{contratacoes?.sugestoes.length ?? 0}</p>
              <p className="text-xs text-neutral-600">contratações sugeridas</p>
            </div>
            <div className="col-span-2 rounded-xl bg-neutral-100 p-3 sm:col-span-1">
              <p className="text-2xl font-bold">{resumo.equivalenteTempoIntegral.toFixed(1).replace(".", ",")}</p>
              <p className="text-xs text-neutral-600">pessoas fixas equivalentes (5 dias/semana)</p>
            </div>
          </div>
          {contratacoes && contratacoes.sugestoes.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-semibold">Sugestão de contratação</h3>
              <p className="text-sm text-neutral-700">
                O sistema junta os Extras que se repetem toda semana em perfis de uma pessoa fixa (5 dias por semana, escala
                5x2). Quando os dias se completam, junta posições diferentes, inclusive em <b>função mista</b> (parte
                atendimento, parte recepção).
              </p>
              <ol className="space-y-2">
                {contratacoes.sugestoes.map((c, i) => (
                  <li key={i} className="rounded-xl border border-red-200 bg-red-50 p-3">
                    <p className="font-semibold text-red-900">
                      {i + 1}. {c.cargo}
                      {c.mista && (
                        <span className="mt-1 block w-fit rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-red-800">
                          função mista: parte atendimento, parte recepção
                        </span>
                      )}
                    </p>
                    <ul className="mt-1 space-y-0.5 text-sm">
                      {c.dias.map((d) => (
                        <li key={d.ds} className={d.folga ? "text-neutral-500" : ""}>
                          <b>{DIAS_SEMANA_CURTO[d.ds]}</b>: {d.posicao}
                          {c.mista && !d.folga ? ` (${d.familia.toLowerCase()})` : ""}
                          {d.folga ? " · dia da folga dele (continua com Extra)" : ""}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs text-neutral-700">Elimina cerca de {c.diariasNoMes} diárias de Extra no mês.</p>
                  </li>
                ))}
              </ol>
              <p className="text-sm text-neutral-700">
                Com essas contratações, o mês cairia de <b>{resumo.totalExtras}</b> para cerca de{" "}
                <b>{contratacoes.diariasRestantes}</b> diárias de Extra (o que sobra é de fim de semana ou esporádico).
              </p>
            </div>
          )}
          <ul className="space-y-1 text-xs text-neutral-700">
            <li>
              <b className="text-red-800">Contratar</b>: Extra em {regraExtras.contratarAPartirDe} dias ou mais por semana. Sai
              mais barato e mais seguro ter alguém fixo.
            </li>
            <li>
              <b className="text-orange-800">Extra recorrente</b>: {regraExtras.recorrenteAPartirDe} ou{" "}
              {regraExtras.contratarAPartirDe - 1} dias por semana (ex.: todo fim de semana). Vale ter um freelancer fixo ou
              intermitente.
            </li>
            <li>
              <b className="text-yellow-800">Extra esporádico</b>: menos de {regraExtras.recorrenteAPartirDe} dias por semana.
              Chamar só quando precisar.
            </li>
          </ul>
          {resumo.linhas.filter((l) => l.diasExtra > 0).length === 0 ? (
            <p className="text-green-700">Nenhum Extra necessário neste mês. 🎉</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-neutral-600">
                    <th className="p-1">Posição</th>
                    <th className="p-1 text-center">Dias com Extra</th>
                    <th className="p-1 text-center">Por semana</th>
                    <th className="p-1">Recomendação</th>
                  </tr>
                </thead>
                <tbody>
                  {resumo.linhas
                    .filter((l) => l.diasExtra > 0)
                    .sort((a, b) => b.porSemana - a.porSemana)
                    .map((l) => (
                      <tr key={l.posicao.nome} className="border-t border-neutral-100">
                        <td className="p-1">{l.posicao.nome}</td>
                        <td className="p-1 text-center">
                          {l.diasExtra} de {l.diasAbertos}
                        </td>
                        <td className="p-1 text-center">{l.porSemana.toFixed(1).replace(".", ",")}</td>
                        <td className="p-1">
                          <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-semibold ${COR_RECOMENDACAO[l.recomendacao!]}`}>
                            {ROTULO_RECOMENDACAO[l.recomendacao!]}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
