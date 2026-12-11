"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { COR_AFASTAMENTO, EtiquetaAfastamento, PainelAfastamentos, textoPeriodo } from "@/components/Afastamentos";
import { feriadoEm } from "@/config/feriados";
import { noSetor, SETORES, type Setor } from "@/config/restaurante";
import { coresPorPessoa } from "@/lib/cores";
import {
  carregarFolgas,
  carregarFuncionarios,
  chave,
  salvarFolgasCompletadas,
  salvarFolgasGeradas,
  tocarNoDia,
} from "@/lib/dadosFolgas";
import { DIAS_SEMANA_CURTO, diaMes, hojeISO, paraData, somarDias } from "@/lib/datas";
import {
  afastamentoEm,
  conferirFolgas,
  emFeriasOuLicenca,
  fechamentoEm,
  eDiaFechado,
  gerarFolgas,
  MESES,
  mesDaData,
  mudarMes,
  nomesDasRegrasSemCadastro,
  periodoDoMes,
  semanaDe,
  folgasCombinadasNoPeriodo,
  trabalhaNoPeriodo,
} from "@/lib/folgas";
import { resumoDeExtras } from "@/lib/mapa";
import { variaveisConfiguradas } from "@/lib/supabase";
import { ROTULO_AFASTAMENTO, type Funcionario } from "@/lib/tipos";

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
  const [abertoId, setAbertoId] = useState<string | null>(null);

  const periodo = useMemo(() => periodoDoMes(mes.ano, mes.mes), [mes]);
  const chaveMes = `${mes.ano}-${mes.mes}`;
  const carregando = variaveisConfiguradas() && mesCarregado !== chaveMes;

  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    let valido = true;
    // Carrega também as 6 semanas anteriores: as regras de domingo emendam um mês no outro.
    Promise.all([carregarFuncionarios(), carregarFolgas(somarDias(periodo.inicio, -42), periodo.fim)])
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
  // Períodos de férias, licença e ausência que tocam o mês, por pessoa do setor.
  const afastadosNoMes = doSetor
    .map((f) => ({
      f,
      periodos: (f.afastamentos ?? []).filter((a) => a.inicio <= periodo.fim && a.fim >= periodo.inicio),
      antigo: !f.afastamentos && periodo.dias.some((d) => afastamentoEm(f, d)),
    }))
    .filter((x) => x.periodos.length > 0 || x.antigo);
  const aberto = funcionarios.find((f) => f.id === abertoId) ?? null;

  async function recarregarEquipe() {
    try {
      setFuncionarios(await carregarFuncionarios());
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }
  const extras = useMemo(
    () => (funcionarios.length ? resumoDeExtras(funcionarios, folgas, periodo, setor) : null),
    [funcionarios, folgas, periodo, setor],
  );

  // completar = mantém as folgas já marcadas e preenche o resto;
  // refazer = refaz o mês, mantendo só a planilha combinada;
  // zero = apaga tudo (inclusive a planilha) e gera de novo.
  // Em todos, dias que já passaram não mudam.
  async function gerar(modo: "completar" | "refazer" | "zero") {
    const completar = modo === "completar";
    const hoje = hojeISO();
    const desde = hoje > periodo.inicio ? hoje : periodo.inicio;
    if (desde > periodo.fim) {
      setErro("Esse mês já passou: as folgas dele ficam como foram registradas.");
      return;
    }
    const periodoTexto = `${diaMes(desde)} a ${diaMes(periodo.fim)}`;
    const pergunta =
      modo === "completar"
        ? `Completar as folgas de ${periodoTexto}? As folgas já marcadas ficam como estão; o sistema só preenche o que falta (e recoloca a planilha combinada, se faltar).`
        : modo === "refazer"
          ? `Refazer as folgas de ${periodoTexto} para Bar, Salão e Cozinha? Tudo é montado de novo, menos a planilha combinada (que continua). Dias que já passaram não mudam.`
          : `Apagar TODAS as folgas de ${periodoTexto}, inclusive a planilha combinada, e gerar do zero? Dias que já passaram não mudam.`;
    if (!confirm(pergunta)) return;
    setOcupado(true);
    setMensagem(null);
    try {
      // Folgas de dias que já passaram ficam sempre; as combinadas (planilha) entram sempre.
      const passadas = new Set([...folgas].filter((k) => k.split("|")[1] < desde));
      // No "Apagar tudo e gerar do zero", a planilha combinada também sai.
      const combinadas = modo === "zero" ? new Set<string>() : folgasCombinadasNoPeriodo(funcionarios, periodo, desde);
      // Completar: folga de terça a sábado na semana de um domingo combinado que ainda não estava marcado sai
      // (o domingo vira a folga da semana).
      const remover: string[] = [];
      if (completar) {
        for (const k of combinadas) {
          if (folgas.has(k)) continue;
          const [id, domingo] = k.split("|");
          for (let n = 1; n <= 5; n++) {
            const d = somarDias(semanaDe(domingo), n);
            if (d >= desde && folgas.has(`${id}|${d}`) && !combinadas.has(`${id}|${d}`)) remover.push(`${id}|${d}`);
          }
        }
      }
      const atuais = new Set([...folgas].filter((k) => !remover.includes(k)));
      const base = new Set([...(completar ? atuais : passadas), ...combinadas]);
      const { folgas: geradas, avisos: av } = gerarFolgas(funcionarios, periodo, base, desde);
      const jaNoBanco = completar ? atuais : passadas;
      const novas = [
        ...[...combinadas]
          .filter((k) => !jaNoBanco.has(k))
          .map((k) => ({ funcionario_id: k.split("|")[0], data: k.split("|")[1] })),
        ...geradas,
      ];
      const salvas = completar
        ? await salvarFolgasCompletadas(funcionarios, folgas, periodo.dias, novas, remover)
        : await salvarFolgasGeradas(funcionarios, periodo.inicio, periodo.fim, periodo.dias, novas, passadas, desde);
      setFolgas(salvas);
      const feito = completar
        ? `${novas.length} folga(s) acrescentada(s)`
        : modo === "refazer"
          ? "Mês refeito (planilha combinada mantida)"
          : "Folgas geradas do zero";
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

  const domingos = periodo.semanas.map((s) => somarDias(s, 6));
  // Folga que cai dentro de férias/licença não conta (a pessoa já está fora).
  const folgasNoMes = (f: Funcionario) => periodo.dias.filter((d) => folgas.has(chave(f.id, d)) && !emFeriasOuLicenca(f, d));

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
        <button className="botao w-full" onClick={() => gerar("completar")} disabled={ocupado || carregando || !funcionarios.length}>
          {ocupado ? "Salvando..." : "Completar folgas"}
        </button>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            className="botao-secundario"
            onClick={() => gerar("refazer")}
            disabled={ocupado || carregando || !funcionarios.length}
          >
            Refazer o mês (mantém a planilha)
          </button>
          <button
            className="botao-secundario"
            style={{ borderColor: "#fca5a5", color: "#991b1b" }}
            onClick={() => gerar("zero")}
            disabled={ocupado || carregando || !funcionarios.length}
          >
            Apagar tudo e gerar do zero
          </button>
        </div>
        <ul className="space-y-1 text-xs text-neutral-600">
          <li>
            <b>Completar</b>: mantém o que já está marcado e só preenche o que falta.
          </li>
          <li>
            <b>Refazer o mês</b>: monta tudo de novo, mas mantém as folgas combinadas da planilha (ex.: domingos do evento).
          </li>
          <li>
            <b>Apagar tudo</b>: apaga todas as folgas, inclusive a planilha, e gera do zero.
          </li>
          <li>Os três valem para Bar, Salão e Cozinha e nunca mudam dias que já passaram.</li>
        </ul>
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
        cadastrar férias, licença ou ausência. Arraste a tabela para o lado para ver o mês inteiro. <b>FER</b> = feriado
        (todos trabalham e recebem em dobro). <b>FECH</b> = casa fechada no fim de ano (é a folga da semana).{" "}
        <b>Dobr.</b> = folgas coladas na segunda (domingo ou terça).
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_200px]">
        <div className={`cartao overflow-x-auto p-0 ${carregando ? "opacity-50" : ""}`}>
          <table className="border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] min-w-[150px] bg-white p-2 text-left">{setor}</th>
                {periodo.dias.map((d) => {
                  const ds = paraData(d).getDay();
                  const fechamento = fechamentoEm(d);
                  const feriado = fechamento ? null : feriadoEm(d);
                  return (
                    <th
                      key={d}
                      title={fechamento ?? feriado ?? undefined}
                      className={`p-1 text-center text-xs ${ds === 1 ? "w-6 bg-neutral-200 text-neutral-500" : "min-w-[40px]"} ${ds === 0 ? "bg-amber-50" : ""} ${feriado && ds !== 1 ? "bg-violet-100 text-violet-900" : ""} ${fechamento && ds !== 1 ? "bg-neutral-300 text-neutral-700" : ""}`}
                    >
                      <span className="block">{DIAS_SEMANA_CURTO[ds].slice(0, ds === 1 ? 1 : 3)}</span>
                      <span className="block font-normal">{d.slice(8)}</span>
                      {fechamento && ds !== 1 && <span className="block text-[10px] font-bold">FECH</span>}
                      {feriado && <span className="block text-[10px] font-bold">FER</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {naEscala.map((f) => {
                const cor = cores.get(f.id)!;
                const qtdDomingos = domingos.filter((d) => folgas.has(chave(f.id, d))).length;
                // Dobradinha: folga no domingo ou na terça, colada na segunda (2 dias seguidos).
                const qtdDobradinhas = folgasNoMes(f).filter((d) => [0, 2].includes(paraData(d).getDay())).length;
                return (
                  <tr key={f.id} className="border-t border-neutral-100">
                    <th className="sticky left-0 z-[1] bg-white p-1 text-left">
                      <button
                        className="w-full rounded-lg border-l-4 px-2 py-1 text-left"
                        style={{ background: cor.fundo, borderColor: cor.forte }}
                        onClick={() => setAbertoId(f.id)}
                      >
                        <span className="block leading-tight font-semibold">{f.nome}</span>
                        <span className="block text-xs font-normal text-neutral-700">
                          {f.funcao} · Dom: {qtdDomingos} · Dobr.: {qtdDobradinhas}
                        </span>
                      </button>
                    </th>
                    {periodo.dias.map((d) => {
                      const ds = paraData(d).getDay();
                      if (ds === 1) return <td key={d} className="bg-neutral-200" />;
                      if (eDiaFechado(d))
                        return (
                          <td key={d} className="bg-neutral-300 p-0.5 text-center text-[10px] font-bold text-neutral-600" title={fechamentoEm(d) ?? undefined}>
                            FECH
                          </td>
                        );
                      const fora = afastamentoEm(f, d);
                      if (fora) {
                        const corFora = COR_AFASTAMENTO[fora.tipo];
                        return (
                          <td key={d} className="p-0.5">
                            <button
                              className="h-10 w-full min-w-[36px] rounded-md text-xs font-bold"
                              style={{ background: corFora.fundo, color: corFora.texto }}
                              onClick={() => setAbertoId(f.id)}
                              title={`${ROTULO_AFASTAMENTO[fora.tipo]}${fora.observacao ? `: ${fora.observacao}` : ""}`}
                              aria-label={`${f.nome} ${diaMes(d)} ${ROTULO_AFASTAMENTO[fora.tipo]}`}
                            >
                              {corFora.curto}
                            </button>
                          </td>
                        );
                      }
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
          <h2 className="font-semibold">Férias / Licença / Ausência</h2>
          {afastadosNoMes.length === 0 && <p className="text-sm text-neutral-600">Ninguém fora neste mês.</p>}
          {afastadosNoMes.map(({ f, periodos }) => (
            <button
              key={f.id}
              className="w-full space-y-1 rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-left"
              onClick={() => setAbertoId(f.id)}
            >
              <span className="block font-semibold">{f.nome}</span>
              {periodos.map((a) => (
                <span key={a.id} className="block text-xs text-neutral-700">
                  <EtiquetaAfastamento tipo={a.tipo} /> {textoPeriodo(a)}
                  {a.observacao ? ` · ${a.observacao}` : ""}
                </span>
              ))}
              {periodos.length === 0 && <span className="block text-xs text-neutral-600">{f.funcao} · afastado</span>}
            </button>
          ))}
          <Link href="/afastamentos" className="block pt-1 text-sm font-semibold underline">
            Ver todas as férias e ausências
          </Link>
        </aside>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/posicoes" className="botao-secundario">
          Ver mapa de posições
        </Link>
        <Link href="/exportar" className="botao-secundario">
          Exportar próximas 4 semanas
        </Link>
        <Link href="/equipe" className="botao-secundario">
          Editar equipe
        </Link>
      </div>

      {aberto && (
        <PainelAfastamentos funcionario={aberto} aoMudou={recarregarEquipe} aoFechar={() => setAbertoId(null)}>
          <p className="text-sm">
            <b>Folgas no mês</b> (além das segundas):{" "}
            {folgasNoMes(aberto).length
              ? folgasNoMes(aberto)
                  .map((d) => `${DIAS_SEMANA_CURTO[paraData(d).getDay()]} ${diaMes(d)}`)
                  .join(", ")
              : "nenhuma"}
          </p>
        </PainelAfastamentos>
      )}
    </div>
  );
}
