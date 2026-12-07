import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@pizzaria/db";
import type { Logger } from "pino";
import { criarAgenteImpressao } from "./agente";
import type { Impressora } from "./impressora";
import type { PedidoParaImprimir } from "./repositorio";
import * as repositorio from "./repositorio";

vi.mock("./repositorio", () => ({
  buscarFilaDeImpressao: vi.fn(),
  buscarDadosLoja: vi.fn(async () => ({ nomePizzaria: "Vianna", fusoHorario: "America/Sao_Paulo" })),
  reivindicarImpressao: vi.fn(async () => true),
  marcarImpresso: vi.fn(async () => undefined),
}));

function pedido(status: string, reimpressaoSolicitadaEm: string | null = null): PedidoParaImprimir {
  return {
    id: `id-${status}`,
    status,
    reimpressaoSolicitadaEm,
    jaImpresso: reimpressaoSolicitadaEm !== null,
    cupom: {
      numero: 1,
      criadoEm: new Date("2026-12-07T20:00:00Z"),
      canal: "whatsapp",
      clienteNome: "Cliente",
      clienteTelefone: "5547999999999",
      tipoEntrega: "retirada",
      enderecoTexto: null,
      formaPagamento: "dinheiro",
      trocoParaCentavos: null,
      subtotalCentavos: 5000,
      taxaEntregaCentavos: 0,
      totalCentavos: 5000,
      observacoes: null,
      itens: [{ quantidade: 1, descricao: "Pizza", observacao: null, subtotalCentavos: 5000 }],
    },
  };
}

function montar() {
  const canal = { on: () => canal, subscribe: () => canal };
  const db = {
    auth: { getSession: async () => ({ data: { session: {} } }) },
    channel: () => canal,
    removeChannel: async () => undefined,
  } as unknown as Db;
  const logger = { info() {}, warn() {}, error() {}, debug() {}, child: () => logger } as unknown as Logger;
  const impressora: Impressora = { imprimir: vi.fn(async () => undefined), status: async () => "Normal" };
  const agente = criarAgenteImpressao({
    db,
    impressora,
    logger,
    credenciais: { email: "x", senha: "y" },
    colunas: 32,
    vias: 1,
    varreduraMs: 3_600_000,
  });
  return { agente, impressora };
}

describe("agente de impressão", () => {
  beforeEach(() => vi.clearAllMocks());

  it("tira da fila sem imprimir o pedido já concluído que nunca foi impresso", async () => {
    vi.mocked(repositorio.buscarFilaDeImpressao).mockResolvedValue([pedido("concluido"), pedido("novo")]);
    const { agente, impressora } = montar();
    await agente.iniciar();
    await agente.parar();

    expect(impressora.imprimir).toHaveBeenCalledTimes(1);
    expect(repositorio.marcarImpresso).toHaveBeenCalledWith(expect.anything(), "id-concluido", null);
    expect(repositorio.marcarImpresso).toHaveBeenCalledWith(expect.anything(), "id-novo", null);
  });

  it("reimpressão pedida de pedido concluído imprime", async () => {
    vi.mocked(repositorio.buscarFilaDeImpressao).mockResolvedValue([pedido("concluido", "2026-12-07T21:00:00Z")]);
    const { agente, impressora } = montar();
    await agente.iniciar();
    await agente.parar();

    expect(impressora.imprimir).toHaveBeenCalledTimes(1);
  });
});
