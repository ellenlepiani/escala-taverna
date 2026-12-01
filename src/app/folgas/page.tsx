"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { noSetor, SETORES, type Setor } from "@/config/restaurante";
import { coresPorPessoa } from "@/lib/cores";
import {
  carregarFolgas,
  carregarFuncionarios,
  chave,
  mudarSituacao,
  salvarFolgasCompletadas,
  salvarFolgasGeradas,
  tocarNoDia,
} from "@/lib/dadosFolgas";
import { DIAS_SEMANA_CURTO, diaMes, hojeISO, paraData, somarDias } from "@/lib/datas";
import {
  afastadoEm,
  conferirFolgas,
  eDiaFechado,
  gerarFolgas,
  MESES,
  mesDaData,
  mudarMes,
  nomesDasRegrasSemCadastro,
  periodoDoMes,
  trabalhaNoPeriodo,
} from "@/lib/folgas";
import { resumoDeExtras } from "@/lib/mapa";
import { variaveisConfiguradas } from "@/lib/supabase";
import type { Funcionario } from "@/lib/tipos";

const ROTULO_SITUACAO: Record<string, string> = { ativo: "Ativo", ferias: "Férias", licenca: "Licença" };

export default function FolgasDoMes() {
  const [mes, setMes] = useState(() => mesDaData(somarDias(hojeISO(), 7)));
  const [setor, setSetor] = useState<Setor>("Salão");
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [folgas, setFolgas] = useState<Set<string>>(new Set());
  const [mesCarregado, setMesCarregado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(() =>
    variaveisConfiguradas() ? null : "As variáveis do Supabase não foram configuradas. Veja a tela Início.",
  );
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aberto, setAberto] = useState<Funcionario | null>(null);

  const periodo = useMemo(() => periodoDoMes(mes.ano, mes.mes), [mes]);
  const chaveMes = `${mes.ano}-${mes.mes}`;
  const carregando = variaveisConfiguradas() && mesCarregado !== chaveMes;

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
      .finally(() => valido && setMesCarregado(chaveMes));
    return () => {
      valido = false;
    };
  }, [periodo, chaveMes]);

  const cores = useMemo(() => coresPorPessoa(funcionarios), [funcionarios]);
  const avisos = useMemo(() => conferirFolgas(funcionarios, folgas, periodo), [funcionarios, folgas, periodo]);
  const avisosDoSetor = avisos.filter((a) => a.setores.includes(setor));
  const celulasErro = new Set(avisosDoSetor.filter((a) => a.nivel === "erro").flatMap((a) => a.celulas));
  const celulasAtencao = new Set(avisosDoSetor.filter((a) => a.nivel === "atencao").flatMap((a) => a.celulas));
  const celulasExcecao = new Set(avisosDoSetor.filter((a) => a.nivel === "excecao").flatMap((a) => a.celulas));
  const problemas = avisosDoSetor.filter((a) => a.nivel !== "excecao");
  const excecoes = avisosDoSetor.filter((a) => a.nivel === "excecao");
  const nomesSemCadastro = funcionarios.length ? nomesDasRegrasSemCadastro(funcionarios) : [];

  const doSetor = funcionarios.filter((f) => f.setor === setor && f.ativo);
  const naEscala = doSetor.filter((f) => periodo.dias.some((d) => !eDiaFechado(d) && trabalhaNoPeriodo(f, d)));
  const afastados = doSetor.filter((f) => periodo.dias.some((d) => afastadoEm(f, d)));
  const extras = useMemo(
    () => (funcionarios.length ? resumoDeExtras(funcionarios, folgas, periodo, setor) : null),
    [funcionarios, folgas, periodo, setor],
  );

  // completar = mantém as folgas já marcadas (ex.: domingos combinados) e preenche o resto.
  async function gerar(completar: boolean) {
    const periodoTexto = `${diaMes(periodo.inicio)} a ${diaMes(periodo.fim)}`;
    const pergunta = completar
      ? `Completar as folgas de ${periodoTexto}? As folgas já marcadas ficam como estão; o sistema só preenche o que falta.`
      : `Montar do zero as folgas de ${periodoTexto} para Bar, Salão e Cozinha? Todas as folgas atuais desse período, inclusive domingos combinados, serão apagadas.`;
    if (!confirm(pergunta)) return;
    setOcupado(true);
    setMensagem(null);
    try {
      const { folgas: novas, avisos: av } = gerarFolgas(funcionarios, periodo, completar ? folgas : new Set());
      const salvas = completar
        ? await salvarFolgasCompletadas(funcionarios, folgas, periodo.dias, novas)
        : await salvarFolgasGeradas(funcionarios, periodo.inicio, periodo.fim, periodo.dias, novas);
      setFolgas(salvas);
      const feito = completar ? `${novas.length} folga(s) acrescentada(s)` : "Folgas geradas";
      setMensagem(
        av.length
          ? `${feito}, com ${av.length} ponto(s) para revisar: ${av.join(" ")}`
          : `${feito} seguindo as regras. A escala da semana também foi atualizada.`,
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
    setOcupado(false);
  }

  async function tocar(f: Funcionario, data: string) {
    if (ocupado || eDiaFechado(data) || !trabalhaNoPeriodo(f, data)) return;
    setOcupado(true);
    try {
      setFolgas(await tocarNoDia(funcionarios, folgas, f, data));
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
    setOcupado(false);
  }

  async function salvarSituacao(f: Funcionario, situacao: string, ate: string | null) {
    setOcupado(true);
    try {
      const novo = await mudarSituacao(funcionarios, folgas, f, situacao, ate, periodo.dias);
      setFuncionarios((lista) => lista.map((x) => (x.id === novo.id ? novo : x)));
      setAberto(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
    setOcupado(false);
  }

  const domingos = periodo.semanas.map((s) => somarDias(s, 6));
  const folgasNoMes = (f: Funcionario) => periodo.dias.filter((d) => folgas.has(chave(f.id, d)));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Folgas do mês</h1>

      <div className="cartao space-y-3">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
          <button className="botao-secundario px-4" aria-label="Mês anterior" onClick={() => setMes(mudarMes(mes.ano, mes.mes, -1))}>
            ◀
          </button>
          <div className="text-center">
            <p className="text-lg font-semibold">
              {MESES[mes.mes - 1]} {mes.ano}
            </p>
            <p className="text-sm text-neutral-600">
              {diaMes(periodo.inicio)} a {diaMes(periodo.fim)} · {periodo.semanas.length} semanas
            </p>
          </div>
          <button className="botao-secundario px-4" aria-label="Próximo mês" onClick={() => setMes(mudarMes(mes.ano, mes.mes, 1))}>
            ▶
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button className="botao" onClick={() => gerar(true)} disabled={ocupado || carregando || !funcionarios.length}>
            {ocupado ? "Salvando..." : "Completar folgas"}
          </button>
          <button
            className="botao-secundario"
            onClick={() => gerar(false)}
            disabled={ocupado || carregando || !funcionarios.length}
          >
            Gerar do zero
          </button>
        </div>
        <p className="text-xs text-neutral-600">
          <b>Completar</b> mantém o que já está marcado (como domingos combinados) e preenche o resto. <b>Gerar do zero</b>{" "}
          apaga as folgas do mês e monta tudo de novo. Os dois valem para Bar, Salão e Cozinha.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {SETORES.map((s) => (
          <button key={s} className={s === setor ? "botao" : "botao-secundario"} onClick={() => setSetor(s)}>
            {s}
          </button>
        ))}
      </div>

      {erro && (
        <p className="cartao border-red-300 text-red-700" onClick={() => setErro(null)}>
          {erro}
        </p>
      )}
      {nomesSemCadastro.length > 0 && (
        <p className="cartao border-amber-300 text-sm text-amber-800">
          ⚠ As regras da casa citam nomes que não estão na equipe: <b>{nomesSemCadastro.join(", ")}</b>. Essas regras
          ficam sem efeito até o nome bater (confira a tela Equipe ou rode os arquivos SQL do Supabase).
        </p>
      )}
      {mensagem && (
        <p className="cartao border-green-300 text-green-800" onClick={() => setMensagem(null)}>
          {mensagem}
        </p>
      )}

      {!carregando && funcionarios.length > 0 && (
        <details className={`cartao ${problemas.some((a) => a.nivel === "erro") ? "border-red-300" : ""}`} open={problemas.length > 0 && problemas.length <= 6}>
          <summary className="cursor-pointer font-semibold">
            {problemas.length === 0
              ? `✓ Todas as regras ${noSetor(setor)} estão sendo cumpridas`
              : `⚠ ${problemas.length} aviso(s) ${noSetor(setor)}`}
            {excecoes.length > 0 && (
              <span className="block text-sm font-normal text-sky-800">
                {excecoes.length} exceção(ões) combinada(s), por causa do evento
              </span>
            )}
          </summary>
          <ul className="mt-2 space-y-1 text-sm">
            {problemas.map((a, i) => (
              <li key={i} className={a.nivel === "erro" ? "text-red-700" : "text-amber-700"}>
                {a.nivel === "erro" ? "● " : "○ "}
                {a.mensagem}
              </li>
            ))}
            {excecoes.map((a, i) => (
              <li key={`e${i}`} className="text-sky-800">
                ◆ {a.mensagem}
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-sm text-neutral-600">
        Toque num dia para <b>mudar a folga da semana</b> para ele. Toque numa folga para retirá-la. Toque no nome para
        férias ou licença. Arraste a tabela para o lado para ver o mês inteiro.
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_200px]">
        <div className={`cartao overflow-x-auto p-0 ${carregando ? "opacity-50" : ""}`}>
          <table className="border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] min-w-[150px] bg-white p-2 text-left">{setor}</th>
                {periodo.dias.map((d) => {
                  const ds = paraData(d).getDay();
                  return (
                    <th
                      key={d}
                      className={`p-1 text-center text-xs ${ds === 1 ? "w-6 bg-neutral-200 text-neutral-500" : "min-w-[40px]"} ${ds === 0 ? "bg-amber-50" : ""}`}
                    >
                      <span className="block">{DIAS_SEMANA_CURTO[ds].slice(0, ds === 1 ? 1 : 3)}</span>
                      <span className="block font-normal">{d.slice(8)}</span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {naEscala.map((f) => {
                const cor = cores.get(f.id)!;
                const qtdDomingos = domingos.filter((d) => folgas.has(chave(f.id, d))).length;
                return (
                  <tr key={f.id} className="border-t border-neutral-100">
                    <th className="sticky left-0 z-[1] bg-white p-1 text-left">
                      <button
                        className="w-full rounded-lg border-l-4 px-2 py-1 text-left"
                        style={{ background: cor.fundo, borderColor: cor.forte }}
                        onClick={() => setAberto(f)}
                      >
                        <span className="block leading-tight font-semibold">{f.nome}</span>
                        <span className="block text-xs font-normal text-neutral-700">
                          {f.funcao} · Dom: {qtdDomingos}
                        </span>
                      </button>
                    </th>
                    {periodo.dias.map((d) => {
                      const ds = paraData(d).getDay();
                      if (ds === 1) return <td key={d} className="bg-neutral-200" />;
                      if (!trabalhaNoPeriodo(f, d))
                        return (
                          <td key={d} className="p-0.5 text-center text-xs text-neutral-400">
                            afast.
                          </td>
                        );
                      const folga = folgas.has(chave(f.id, d));
                      const k = chave(f.id, d);
                      const anel = celulasErro.has(k)
                        ? "ring-2 ring-red-600"
                        : celulasAtencao.has(k)
                          ? "ring-2 ring-amber-500"
                          : celulasExcecao.has(k)
                            ? "ring-2 ring-sky-500"
                            : "";
                      return (
                        <td key={d} className={`p-0.5 ${ds === 0 ? "bg-amber-50" : ""}`}>
                          <button
                            className={`h-10 w-full min-w-[36px] rounded-md text-sm font-bold ${anel} ${folga ? "text-white" : "border border-neutral-200 bg-white text-transparent"}`}
                            style={folga ? { background: cor.forte } : undefined}
                            onClick={() => tocar(f, d)}
                            disabled={ocupado}
                            aria-label={`${f.nome} ${diaMes(d)} ${folga ? "folga" : "trabalha"}`}
                          >
                            {folga ? "F" : "·"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              <tr className="border-t-2 border-neutral-300 text-xs">
                <th className="sticky left-0 z-[1] bg-white p-2 text-left">De folga</th>
                {periodo.dias.map((d) => (
                  <td key={d} className={`text-center ${eDiaFechado(d) ? "bg-neutral-200" : ""}`}>
                    {eDiaFechado(d) ? "" : naEscala.filter((f) => folgas.has(chave(f.id, d))).length}
                  </td>
                ))}
              </tr>
              <tr className="text-xs">
                <th className="sticky left-0 z-[1] bg-white p-2 text-left text-orange-700">Extras necessários</th>
                {periodo.dias.map((d) => (
                  <td key={d} className={`text-center font-semibold text-orange-700 ${eDiaFechado(d) ? "bg-neutral-200" : ""}`}>
                    {eDiaFechado(d) ? "" : (extras?.extrasPorDia[d] ?? "")}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          {naEscala.length === 0 && !carregando && (
            <p className="p-4 text-neutral-600">Ninguém {noSetor(setor)} na escala. Confira o setor das pessoas na tela Equipe.</p>
          )}
        </div>

        <aside className="cartao h-fit space-y-2">
          <h2 className="font-semibold">Férias / Licença</h2>
          {afastados.length === 0 && <p className="text-sm text-neutral-600">Ninguém afastado neste mês.</p>}
          {afastados.map((f) => (
            <button key={f.id} className="w-full rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-left" onClick={() => setAberto(f)}>
              <span className="block font-semibold">{f.nome}</span>
              <span className="block text-xs text-neutral-600">
                {f.funcao} · {ROTULO_SITUACAO[f.situacao ?? "ativo"]}
                {f.situacao_ate ? ` · volta em ${diaMes(f.situacao_ate)}/${f.situacao_ate.slice(0, 4)}` : ""}
              </span>
            </button>
          ))}
        </aside>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/posicoes" className="botao-secundario">
          Ver mapa de posições
        </Link>
        <Link href="/equipe" className="botao-secundario">
          Editar equipe
        </Link>
      </div>

      {aberto && (
        <PainelPessoa
          funcionario={aberto}
          folgasNoMes={folgasNoMes(aberto)}
          ocupado={ocupado}
          aoFechar={() => setAberto(null)}
          aoSalvar={salvarSituacao}
        />
      )}
    </div>
  );
}

function PainelPessoa({
  funcionario: f,
  folgasNoMes,
  ocupado,
  aoFechar,
  aoSalvar,
}: {
  funcionario: Funcionario;
  folgasNoMes: string[];
  ocupado: boolean;
  aoFechar: () => void;
  aoSalvar: (f: Funcionario, situacao: string, ate: string | null) => void;
}) {
  const [situacao, setSituacao] = useState(f.situacao ?? "ativo");
  const [ate, setAte] = useState(f.situacao_ate ?? "");
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center" onClick={aoFechar}>
      <div
        className="max-h-[85vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl bg-white p-4 shadow-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="text-xl font-bold">{f.nome}</h2>
          <p className="text-neutral-600">
            {f.funcao} · {f.setor} · {f.sexo ?? "sexo não informado"}
          </p>
        </div>
        <p className="text-sm">
          <b>Folgas no mês</b> (além das segundas):{" "}
          {folgasNoMes.length ? folgasNoMes.map((d) => `${DIAS_SEMANA_CURTO[paraData(d).getDay()]} ${diaMes(d)}`).join(", ") : "nenhuma"}
        </p>
        <div>
          <p className="mb-1 font-medium">Situação</p>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(ROTULO_SITUACAO).map(([valor, rotulo]) => (
              <button
                key={valor}
                className={situacao === valor ? "botao" : "botao-secundario"}
                onClick={() => setSituacao(valor)}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>
        {situacao !== "ativo" && (
          <label className="block">
            <span className="mb-1 block font-medium">Volta ao trabalho em</span>
            <input type="date" className="campo" value={ate} onChange={(e) => setAte(e.target.value)} />
            <span className="text-xs text-neutral-600">Deixe vazio se ainda não tem data.</span>
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button className="botao-secundario" onClick={aoFechar}>
            Cancelar
          </button>
          <button className="botao" disabled={ocupado} onClick={() => aoSalvar(f, situacao, ate || null)}>
            Salvar
          </button>
        </div>
        <p className="text-xs text-neutral-600">
          Quem entra de férias ou licença sai da escala. Depois de mudar, use “Gerar folgas do mês” se quiser redistribuir
          as folgas da equipe.
        </p>
      </div>
    </div>
  );
}
