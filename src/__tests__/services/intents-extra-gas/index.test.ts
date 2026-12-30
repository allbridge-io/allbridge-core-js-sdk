import { Transaction as SuiTransaction } from "@mysten/sui/transactions";
import nock, { cleanAll as nockCleanAll } from "nock";
import { Web3 } from "web3";
import { ChainSymbol, ChainType } from "../../../chains/chain.enums";
import {
  LifiIntentsOrderResponse,
  NearIntentsDepositDetailsDTO,
  NearIntentsQuoteResponse,
} from "../../../client/core-api/core-api.model";
import { AllbridgeCoreClient } from "../../../client/core-api/core-client-base";
import {
  AllbridgeCoreSdk,
  AllbridgeCoreSdkOptions,
  FeePaymentMethod,
  IntentsExtraGasNotAvailableError,
  IntentsExtraGasDeposit,
  IntentsExtraGasParams,
  InvalidAmountError,
  InvalidGasFeePaymentOptionError,
  Messenger,
  RawEvmTransaction,
  SdkError,
  TokenWithChainDetails,
} from "../../../index";
import { NodeRpcUrlsConfig } from "../../../services";
import { DefaultBridgeService } from "../../../services/bridge";
import { SrbBridgeService } from "../../../services/bridge/srb";
import { SuiBridgeService } from "../../../services/bridge/sui";
import { getExtraGasMaxLimits, getGasFeeOptions } from "../../../services/bridge/utils";
import { DefaultLifiIntentsService } from "../../../services/lifi-intents";
import { DefaultNearIntentsService } from "../../../services/near-intents";
import { TokenService } from "../../../services/token";
import tokenInfoResponse from "../../mock/core-api/token-info.json";
import { initChainsWithTestnet } from "../../mock/utils";

initChainsWithTestnet();

const sender = "0x01237296aaF2ba01AC9a819813E260Bb4Ad6642d";
const recipient = "TKzxdSv2FZKQrEqkKVgp5DcwEXBEKMg2Ax"; // cSpell:disable-line
const depositAddress = "0x76b4c56085ED136a8744D52bE956396624a730E8";
const gasDepositAddress = "0xc5F40962983d41c2551139181EF3B2f73a4168be";
const bridgeAddress = "0x0000000000000000000000000000000000000b1d";
const nativeSentinel = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

const txCostAmount = { maxAmount: "0", swap: "2000000", transfer: "1000000" };

const nativeDestinationToken = {
  chainSymbol: ChainSymbol.TRX,
  chainType: ChainType.TRX,
  allbridgeChainId: 4,
  decimals: 6,
  symbol: "TRX",
  tokenAddress: "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb", // cSpell:disable-line
  nearIntents: { assetId: "nep141:tron.omft.near" },
  isNative: true,
  usdPrice: "0.3",
  txCostAmount,
} as TokenWithChainDetails;
const destinationToken = {
  ...nativeDestinationToken,
  symbol: "USDT",
  tokenAddress: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", // cSpell:disable-line
  nearIntents: { assetId: "nep141:tron-d28a.omft.near" },
  isNative: undefined,
  usdPrice: "1",
} as TokenWithChainDetails;
const sourceToken = {
  chainSymbol: "GRL" as ChainSymbol,
  chainType: ChainType.EVM,
  allbridgeChainId: 2,
  decimals: 6,
  symbol: "USDC",
  tokenAddress: "0xc7dbc4a896b34b7a10dda2ef72052145a9122f43",
  nearIntents: { assetId: "nep141:eth-0xc7db.omft.near" },
  lifiIntents: { bridgeAddress, destinations: { [ChainSymbol.TRX]: [destinationToken.tokenAddress] } },
  usdPrice: "0.999",
} as unknown as TokenWithChainDetails;
const nativeSourceToken = {
  ...sourceToken,
  decimals: 18,
  symbol: "ETH",
  tokenAddress: nativeSentinel,
  nearIntents: { assetId: "nep141:eth.omft.near" },
  isNative: true,
  usdPrice: "3000",
} as TokenWithChainDetails;

const mainDeposit: NearIntentsDepositDetailsDTO = {
  depositAddress,
  amountIn: "1500000",
  amountOut: "1490000",
  minAmountOut: "1475100",
  deadline: "2099-01-01T00:00:00.000Z",
  timeEstimate: 25,
};
const gasDeposit: NearIntentsDepositDetailsDTO = {
  depositAddress: gasDepositAddress,
  depositMemo: "gas-memo",
  amountIn: "1000000000000000",
  amountOut: "9900000",
  minAmountOut: "9800000",
  deadline: "2099-02-01T00:00:00.000Z",
  timeWhenInactive: "2099-02-02T00:00:00.000Z",
  timeEstimate: 15,
};
const mappedGasDeposit = {
  depositAddress: gasDepositAddress,
  depositMemo: "gas-memo",
  amountIn: "0.001",
  amountOut: "9.9",
  minAmountOut: "9.8",
  deadline: new Date("2099-02-01T00:00:00.000Z"),
  timeWhenInactive: new Date("2099-02-02T00:00:00.000Z"),
  timeEstimate: 15,
  sourceToken: nativeSourceToken,
  destinationToken: nativeDestinationToken,
};
const quoteResponse: NearIntentsQuoteResponse = {
  amountIn: "1000000000000000",
  amountOut: "9900000",
  minAmountOut: "9800000",
  timeEstimate: 15,
  estimated: true,
  amountInUsd: "3",
  amountOutUsd: "2.97",
};
const orderResponse: LifiIntentsOrderResponse = {
  amountIn: "1500000",
  amountOut: "1490000",
  fee: "1500",
  timeEstimate: 30,
  orderId: "0x" + "ab".repeat(32),
  validUntil: 4070908800,
  fillDeadline: 4070909400,
  tx: { contractAddress: bridgeAddress, value: "0", tx: "0xdeadbeef" },
};

const options = { coreApiUrl: "http://localhost", sorobanNetworkPassphrase: "p" } as AllbridgeCoreSdkOptions;
const nodeRpcUrlsConfig = new NodeRpcUrlsConfig({ GRL: "http://localhost/" });

describe("Extra gas of intent transfers", () => {
  let tokens: TokenWithChainDetails[];
  let api: {
    getChainTokens: jest.Mock;
    getNearIntentsQuote: jest.Mock;
    createNearIntentsDeposit: jest.Mock;
    createLifiIntentsOrder: jest.Mock;
    getReceiveTransactionCost: jest.Mock;
  };
  let client: AllbridgeCoreClient;
  let nearIntents: DefaultNearIntentsService;
  let lifiIntents: DefaultLifiIntentsService;

  beforeEach(() => {
    tokens = [sourceToken, nativeSourceToken, destinationToken, nativeDestinationToken];
    api = {
      getChainTokens: jest.fn((chainSymbol: string) =>
        Promise.resolve(tokens.filter((token) => String(token.chainSymbol) === chainSymbol))
      ),
      getNearIntentsQuote: jest.fn().mockResolvedValue(quoteResponse),
      createNearIntentsDeposit: jest.fn().mockResolvedValue({ ...mainDeposit, extraGas: gasDeposit }),
      createLifiIntentsOrder: jest.fn().mockResolvedValue({ ...orderResponse, extraGas: gasDeposit }),
      getReceiveTransactionCost: jest.fn().mockResolvedValue({ fee: "0", extraGasMaxUsd: "10" }),
    };
    client = api as unknown as AllbridgeCoreClient;
    nearIntents = new DefaultNearIntentsService(client, nodeRpcUrlsConfig, options);
    lifiIntents = new DefaultLifiIntentsService(client, nodeRpcUrlsConfig, options);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const params = {
    amount: "1.5",
    sourceToken,
    destinationToken,
    fromAccountAddress: sender,
    toAccountAddress: recipient,
  };

  describe.each([
    {
      name: "nearIntents.createDeposit",
      create: (extraGas?: IntentsExtraGasParams) => nearIntents.createDeposit({ ...params, extraGas }),
      request: () => api.createNearIntentsDeposit,
      response: mainDeposit,
    },
    {
      name: "lifiIntents.createOrder",
      create: (extraGas?: IntentsExtraGasParams) => lifiIntents.createOrder({ ...params, extraGas }),
      request: () => api.createLifiIntentsOrder,
      response: orderResponse,
    },
  ])("$name", ({ create, request, response }) => {
    test("☀ native currency and EXACT_INPUT by default; maps the gas deposit", async () => {
      const actual = await create({ amount: "0.001" });

      expect(request()).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceToken: sourceToken.tokenAddress,
          amount: "1500000",
          extraGas: { amount: "1000000000000000", sourceToken: nativeSentinel, swapType: "EXACT_INPUT" },
        })
      );
      expect(actual.amountIn).toEqual("1.5");
      expect(actual.extraGas).toEqual(mappedGasDeposit);
    });

    test("☀ EXACT_OUTPUT is in the destination native units", async () => {
      await create({ amount: "9.9", swapType: "EXACT_OUTPUT" });

      expect(request().mock.calls[0][0].extraGas).toEqual({
        amount: "9900000",
        sourceToken: nativeSentinel,
        swapType: "EXACT_OUTPUT",
      });
    });

    test("☀ WITH_STABLECOIN pays with the source token", async () => {
      request().mockResolvedValueOnce({ ...response, extraGas: { ...gasDeposit, amountIn: "3000000" } });

      const actual = await create({ amount: "3", paymentMethod: FeePaymentMethod.WITH_STABLECOIN });

      expect(request().mock.calls[0][0].extraGas).toEqual({
        amount: "3000000",
        sourceToken: sourceToken.tokenAddress,
        swapType: "EXACT_INPUT",
      });
      expect(actual.extraGas).toMatchObject({ amountIn: "3", amountOut: "9.9", sourceToken });
    });

    test("☀ without extraGas neither the request nor the result has it and no tokens are requested", async () => {
      request().mockResolvedValueOnce(response);

      const actual = await create();

      expect(Object.keys(request().mock.calls[0][0])).not.toContain("extraGas");
      expect(Object.keys(actual)).not.toContain("extraGas");
      expect(api.getChainTokens).not.toHaveBeenCalled();
    });

    test("☁ no native token to pay with or to deliver: IntentsExtraGasNotAvailableError without a request", async () => {
      tokens = [sourceToken, destinationToken, nativeDestinationToken];
      await expect(create({ amount: "0.001" })).rejects.toBeInstanceOf(IntentsExtraGasNotAvailableError);

      tokens = [nativeSourceToken, { ...nativeDestinationToken, nearIntents: undefined }];
      await expect(create({ amount: "0.001" })).rejects.toBeInstanceOf(IntentsExtraGasNotAvailableError);

      expect(request()).not.toHaveBeenCalled();
    });

    test("☁ rejects ABR, a zero amount and too many decimals without a request", async () => {
      await expect(create({ amount: "1", paymentMethod: FeePaymentMethod.WITH_ABR })).rejects.toBeInstanceOf(
        InvalidGasFeePaymentOptionError
      );
      await expect(create({ amount: "0" })).rejects.toBeInstanceOf(InvalidAmountError);
      await expect(create({ amount: "0.0000001", paymentMethod: FeePaymentMethod.WITH_STABLECOIN })).rejects.toThrow(
        "'extraGas.amount' decimals '7' cannot be greater than '6'"
      );
      await expect(create({ amount: "0.0000001", swapType: "EXACT_OUTPUT" })).rejects.toThrow(
        "cannot be greater than '6'"
      );
      expect(request()).not.toHaveBeenCalled();
    });

    test("☁ an answer without the requested gas deposit (older server) is an error", async () => {
      request().mockResolvedValueOnce(response);

      await expect(create({ amount: "0.001" })).rejects.toBeInstanceOf(IntentsExtraGasNotAvailableError);
    });
  });

  test("☁ WITH_STABLECOIN needs nearIntents on the source token (a LI.FI-only token)", async () => {
    await expect(
      lifiIntents.createOrder({
        ...params,
        sourceToken: { ...sourceToken, nearIntents: undefined },
        extraGas: { amount: "1", paymentMethod: FeePaymentMethod.WITH_STABLECOIN },
      })
    ).rejects.toBeInstanceOf(IntentsExtraGasNotAvailableError);
    expect(api.createLifiIntentsOrder).not.toHaveBeenCalled();
  });

  describe("buildSendTransaction", () => {
    const nativeGasTransaction = { from: sender, to: gasDepositAddress, value: "1000000000000000" };

    test("☀ NEAR Intents: the main transfer and the native gas transfer", async () => {
      const actual = await nearIntents.buildSendTransaction({ ...params, extraGas: { amount: "0.001" } });

      expect(actual.rawTransaction).toMatchObject({ to: sourceToken.tokenAddress, value: "0" });
      expect(actual.deposit.depositAddress).toEqual(depositAddress);
      expect(actual.extraGas).toEqual({ rawTransaction: nativeGasTransaction, deposit: mappedGasDeposit });
    });

    test("☀ LI.FI Intents: the order transaction as served and the native gas transfer", async () => {
      const actual = await lifiIntents.buildSendTransaction({ ...params, extraGas: { amount: "0.001" } });

      expect(actual.rawTransaction).toEqual({ from: sender, to: bridgeAddress, value: "0", data: "0xdeadbeef" });
      expect(actual.extraGas).toEqual({ rawTransaction: nativeGasTransaction, deposit: mappedGasDeposit });
    });

    test("☀ LI.FI Intents: a gas transfer paid with the source token, built with the passed provider", async () => {
      api.createLifiIntentsOrder.mockResolvedValueOnce({
        ...orderResponse,
        extraGas: { ...gasDeposit, amountIn: "3000000" },
      });
      const service = new DefaultLifiIntentsService(client, new NodeRpcUrlsConfig({}), options);

      const actual = await service.buildSendTransaction(
        { ...params, extraGas: { amount: "3", paymentMethod: FeePaymentMethod.WITH_STABLECOIN } },
        new Web3()
      );

      const transaction = actual.extraGas?.rawTransaction as RawEvmTransaction;
      expect(transaction).toMatchObject({ from: sender, to: sourceToken.tokenAddress, value: "0" });
      const [to, amount] = Object.values(
        new Web3().eth.abi.decodeParameters(["address", "uint256"], "0x" + String(transaction.data).slice(10))
      );
      expect(to).toEqual(gasDepositAddress);
      expect(amount).toEqual(3000000n);
    });

    test("☀ nearIntents.buildExtraGasTransaction builds the gas transfer of a deposit or an order on its own", async () => {
      const deposit = await nearIntents.createDeposit({ ...params, extraGas: { amount: "0.001" } });
      const order = await lifiIntents.createOrder({ ...params, extraGas: { amount: "0.001" } });

      for (const gasDeposit of [deposit.extraGas, order.extraGas]) {
        const actual = await nearIntents.buildExtraGasTransaction({
          deposit: gasDeposit as IntentsExtraGasDeposit,
          fromAccountAddress: sender,
        });
        expect(actual).toEqual({ rawTransaction: nativeGasTransaction, deposit: mappedGasDeposit });
      }
    });

    test("☁ nearIntents.buildExtraGasTransaction refuses an expired gas deposit", async () => {
      await expect(
        nearIntents.buildExtraGasTransaction({
          deposit: { ...mappedGasDeposit, deadline: new Date(Date.now() - 1000) },
          fromAccountAddress: sender,
        })
      ).rejects.toThrow("Extra gas deposit deadline has passed");
    });

    test("☀ a ready deposit or order brings its own gas deposit", async () => {
      const deposit = await nearIntents.createDeposit({ ...params, extraGas: { amount: "0.001" } });
      const order = await lifiIntents.createOrder({ ...params, extraGas: { amount: "0.001" } });

      const near = await nearIntents.buildSendTransaction({ ...params, nearIntentsDeposit: deposit });
      const lifi = await lifiIntents.buildSendTransaction({ ...params, lifiIntentsOrder: order });

      expect(near.extraGas).toEqual({ rawTransaction: nativeGasTransaction, deposit: mappedGasDeposit });
      expect(lifi.extraGas).toEqual({ rawTransaction: nativeGasTransaction, deposit: mappedGasDeposit });
      expect(api.createNearIntentsDeposit).toHaveBeenCalledTimes(1);
      expect(api.createLifiIntentsOrder).toHaveBeenCalledTimes(1);
    });

    test("☁ extraGas together with a ready deposit or order is an SdkError", async () => {
      const extraGas = { amount: "0.001" };
      const deposit = await nearIntents.createDeposit(params);
      const order = await lifiIntents.createOrder(params);

      await expect(
        nearIntents.buildSendTransaction({ ...params, nearIntentsDeposit: deposit, extraGas })
      ).rejects.toThrow(
        new SdkError("Pass extraGas to nearIntents.createDeposit, not together with nearIntentsDeposit")
      );
      await expect(lifiIntents.buildSendTransaction({ ...params, lifiIntentsOrder: order, extraGas })).rejects.toThrow(
        new SdkError("Pass extraGas to lifiIntents.createOrder, not together with lifiIntentsOrder")
      );
    });

    test("☁ a gas deposit past its deadline is rejected", async () => {
      const expired = { ...gasDeposit, deadline: "2000-01-01T00:00:00.000Z" };
      api.createNearIntentsDeposit.mockResolvedValueOnce({ ...mainDeposit, extraGas: expired });
      api.createLifiIntentsOrder.mockResolvedValueOnce({ ...orderResponse, extraGas: expired });

      await expect(nearIntents.buildSendTransaction({ ...params, extraGas: { amount: "0.001" } })).rejects.toThrow(
        "Extra gas deposit deadline has passed"
      );
      await expect(lifiIntents.buildSendTransaction({ ...params, extraGas: { amount: "0.001" } })).rejects.toThrow(
        "Extra gas deposit deadline has passed"
      );
    });

    test("☀ without extra gas the result has no extraGas", async () => {
      api.createNearIntentsDeposit.mockResolvedValueOnce(mainDeposit);
      api.createLifiIntentsOrder.mockResolvedValueOnce(orderResponse);

      expect(Object.keys(await nearIntents.buildSendTransaction(params))).toEqual(["rawTransaction", "deposit"]);
      expect(Object.keys(await lifiIntents.buildSendTransaction(params))).toEqual(["rawTransaction", "order"]);
    });

    test("☀ Stellar: only the gas transfer is built as the one after a pending transaction", async () => {
      const buildTransfer = jest
        .spyOn(SrbBridgeService.prototype, "buildRawTransactionTransfer")
        .mockResolvedValueOnce("main-xdr")
        .mockResolvedValueOnce("gas-xdr");
      const srbToken = { ...sourceToken, chainSymbol: ChainSymbol.SRB, chainType: ChainType.SRB, decimals: 7 };
      const xlmToken = { ...srbToken, symbol: "XLM", isNative: true };
      tokens = [srbToken, xlmToken, nativeDestinationToken];
      api.createNearIntentsDeposit.mockResolvedValueOnce({
        ...mainDeposit,
        amountIn: "15000000",
        depositMemo: "main-memo",
        extraGas: { ...gasDeposit, amountIn: "20000000" },
      });

      const actual = await nearIntents.buildSendTransaction({
        ...params,
        sourceToken: srbToken,
        extraGas: { amount: "2" },
      });

      expect(actual.rawTransaction).toEqual("main-xdr");
      expect(actual.extraGas?.rawTransaction).toEqual("gas-xdr");
      expect(buildTransfer.mock.calls[0]?.[0]).toMatchObject({
        amount: "15000000",
        memo: "main-memo",
        token: srbToken,
      });
      expect(buildTransfer.mock.calls[0]?.[0].afterPendingTransaction).toBeUndefined();
      expect(buildTransfer.mock.calls[1]?.[0]).toMatchObject({
        amount: "20000000",
        memo: "gas-memo",
        token: xlmToken,
        toAddress: gasDepositAddress,
        afterPendingTransaction: true,
      });
    });

    test("☀ Sui: a transfer after a pending transaction leaves the coin selection to the signing", async () => {
      const service = new SuiBridgeService(
        new NodeRpcUrlsConfig({ [ChainSymbol.SUI]: "https://sui.example" }),
        { suiIsTestnet: true } as never,
        client
      );
      const coinType = "0x" + "ab".repeat(32) + "::usdc::USDC";

      const json = await service.buildRawTransactionTransfer({
        amount: "3000000",
        token: { ...sourceToken, chainSymbol: ChainSymbol.SUI, originTokenAddress: coinType },
        fromAccountAddress: "0x" + "11".repeat(32),
        toAddress: "0x" + "22".repeat(32),
        afterPendingTransaction: true,
      });

      const intent = SuiTransaction.from(json).getData().commands[0]?.$Intent;
      expect(intent?.name).toEqual("CoinWithBalance");
      expect(intent?.data).toMatchObject({ type: coinType, balance: "3000000" });
    });
  });

  describe("getExtraGasQuote", () => {
    test("☀ quotes native -> native in float amounts with the tokens, for a LI.FI route too", async () => {
      const actual = await nearIntents.getExtraGasQuote({
        sourceToken: { ...sourceToken, nearIntents: undefined },
        destinationToken: { ...destinationToken, nearIntents: undefined },
        extraGas: { amount: "0.001" },
      });

      expect(api.getNearIntentsQuote).toHaveBeenCalledWith({
        sourceChainId: 2,
        sourceToken: nativeSentinel,
        destinationChainId: 4,
        destinationToken: nativeDestinationToken.tokenAddress,
        amount: "1000000000000000",
        swapType: "EXACT_INPUT",
      });
      expect(actual).toEqual({
        amountIn: "0.001",
        amountOut: "9.9",
        minAmountOut: "9.8",
        timeEstimate: 15,
        estimated: true,
        amountInUsd: "3",
        amountOutUsd: "2.97",
        sourceToken: nativeSourceToken,
        destinationToken: nativeDestinationToken,
      });
    });

    test("☀ EXACT_OUTPUT paid with the source token", async () => {
      await nearIntents.getExtraGasQuote({
        sourceToken,
        destinationToken,
        extraGas: { amount: "9.9", swapType: "EXACT_OUTPUT", paymentMethod: FeePaymentMethod.WITH_STABLECOIN },
      });

      expect(api.getNearIntentsQuote).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceToken: sourceToken.tokenAddress,
          destinationToken: nativeDestinationToken.tokenAddress,
          amount: "9900000",
          swapType: "EXACT_OUTPUT",
        })
      );
    });

    test("☁ throws IntentsExtraGasNotAvailableError without a request", async () => {
      tokens = [];
      await expect(
        nearIntents.getExtraGasQuote({ sourceToken, destinationToken, extraGas: { amount: "1" } })
      ).rejects.toBeInstanceOf(IntentsExtraGasNotAvailableError);
      expect(api.getNearIntentsQuote).not.toHaveBeenCalled();
    });
  });

  test("☀ the SDK finds the native tokens in /token-info: sdk.nearIntents.getExtraGasQuote", async () => {
    const tokenInfo = JSON.parse(JSON.stringify(tokenInfoResponse)) as Record<string, any>;
    const native = { symbol: "N", name: "Native", nearIntents: { assetId: "id" }, isNative: true };
    tokenInfo.GRL.tokens.push({ ...native, decimals: 18, tokenAddress: "grl-native" });
    tokenInfo.TRX.tokens.push({ ...native, decimals: 6, tokenAddress: "trx-native" });
    nock("http://localhost").get("/token-info?filter=all").reply(200, tokenInfo);
    const quoteScope = nock("http://localhost")
      .post("/near-intents/quote", {
        sourceChainId: tokenInfo.GRL.chainId,
        sourceToken: "grl-native",
        destinationChainId: tokenInfo.TRX.chainId,
        destinationToken: "trx-native",
        amount: "1000000000000000",
        swapType: "EXACT_INPUT",
      })
      .reply(200, quoteResponse);
    const sdk = new AllbridgeCoreSdk({}, options);

    const actual = await sdk.nearIntents.getExtraGasQuote({
      sourceToken,
      destinationToken,
      extraGas: { amount: "0.001" },
    });

    expect(actual).toMatchObject({ amountIn: "0.001", amountOut: "9.9" });
    expect(actual.destinationToken).toMatchObject({ chainSymbol: ChainSymbol.TRX, tokenAddress: "trx-native" });
    quoteScope.done();
    nockCleanAll();
  });

  describe("bridge.rawTxBuilder.send and bridge.send return one transaction", () => {
    const tokenService = {} as TokenService;

    test.each([
      { messenger: Messenger.NEAR_INTENTS as const, hint: "nearIntents.buildSendTransaction with extraGas" },
      { messenger: Messenger.LIFI_INTENTS as const, hint: "lifiIntents.buildSendTransaction with extraGas" },
    ])("☁ $hint is suggested for a positive extraGas and for a ready gas deposit", async ({ messenger, hint }) => {
      const bridge = new DefaultBridgeService(client, nodeRpcUrlsConfig, options, tokenService);
      const nearIntentsDeposit = await nearIntents.createDeposit({ ...params, extraGas: { amount: "0.001" } });
      const lifiIntentsOrder = await lifiIntents.createOrder({ ...params, extraGas: { amount: "0.001" } });
      api.createNearIntentsDeposit.mockClear();
      api.createLifiIntentsOrder.mockClear();

      await expect(bridge.rawTxBuilder.send({ ...params, messenger, extraGas: "1" })).rejects.toThrow(hint);
      await expect(bridge.send(new Web3(), { ...params, messenger, extraGas: "1" })).rejects.toThrow(hint);
      await expect(
        bridge.rawTxBuilder.send({ ...params, messenger, nearIntentsDeposit, lifiIntentsOrder })
      ).rejects.toThrow(hint);
      expect(api.createNearIntentsDeposit).not.toHaveBeenCalled();
      expect(api.createLifiIntentsOrder).not.toHaveBeenCalled();
    });

    test("☀ a zero extraGas is still accepted and not requested", async () => {
      api.createNearIntentsDeposit.mockResolvedValueOnce(mainDeposit);
      api.createLifiIntentsOrder.mockResolvedValueOnce(orderResponse);
      const { rawTxBuilder } = new DefaultBridgeService(client, nodeRpcUrlsConfig, options, tokenService);

      await rawTxBuilder.send({ ...params, messenger: Messenger.NEAR_INTENTS, extraGas: "0" });
      await rawTxBuilder.send({ ...params, messenger: Messenger.LIFI_INTENTS, extraGas: "0" });

      expect(Object.keys(api.createNearIntentsDeposit.mock.calls[0][0])).not.toContain("extraGas");
      expect(Object.keys(api.createLifiIntentsOrder.mock.calls[0][0])).not.toContain("extraGas");
    });
  });

  describe("getExtraGasMaxLimits", () => {
    const zero = { int: "0", float: "0" };
    const swap = { int: "2000000", float: "2" };
    const transfer = { int: "1000000", float: "1" };
    const zeroLimits = {
      extraGasMax: { [FeePaymentMethod.WITH_NATIVE_CURRENCY]: zero },
      destinationChain: { gasAmountMax: zero, swap, transfer },
      exchangeRate: undefined,
      sourceNativeTokenPrice: undefined,
    };

    test.each([Messenger.NEAR_INTENTS, Messenger.LIFI_INTENTS])(
      "☀ messenger %s: 90 %% of the cap in every currency, rounded down",
      async (messenger) => {
        const actual = await getExtraGasMaxLimits(sourceToken, destinationToken, messenger, client);

        expect(actual).toEqual({
          extraGasMax: {
            [FeePaymentMethod.WITH_NATIVE_CURRENCY]: { int: "3000000000000000", float: "0.003" },
            [FeePaymentMethod.WITH_STABLECOIN]: { int: "9009009", float: "9.009009" },
          },
          // txCostAmount.maxAmount is 0 and must not cap it
          destinationChain: { gasAmountMax: { int: "30000000", float: "30" }, swap, transfer },
          exchangeRate: "10000",
          sourceNativeTokenPrice: "3003.003003003003003003",
        });
      }
    );

    test("☀ omits a payment method without a price or a NEAR Intents asset", async () => {
      const noStable = await getExtraGasMaxLimits(
        { ...sourceToken, nearIntents: undefined },
        destinationToken,
        Messenger.LIFI_INTENTS,
        client
      );
      expect(Object.keys(noStable.extraGasMax)).toEqual([FeePaymentMethod.WITH_NATIVE_CURRENCY]);

      tokens = [sourceToken, { ...nativeSourceToken, usdPrice: undefined }, nativeDestinationToken];
      const noNative = await getExtraGasMaxLimits(sourceToken, destinationToken, Messenger.NEAR_INTENTS, client);
      expect(Object.keys(noNative.extraGasMax)).toEqual([FeePaymentMethod.WITH_STABLECOIN]);
      expect(noNative.destinationChain.gasAmountMax).toEqual({ int: "30000000", float: "30" });
      expect(noNative.exchangeRate).toBeUndefined();
      expect(noNative.sourceNativeTokenPrice).toBeUndefined();
    });

    test.each([undefined, "0"])("☁ extraGasMaxUsd %s: zero limits without a token request", async (extraGasMaxUsd) => {
      api.getReceiveTransactionCost.mockResolvedValueOnce({ fee: "0", extraGasMaxUsd });

      expect(await getExtraGasMaxLimits(sourceToken, destinationToken, Messenger.NEAR_INTENTS, client)).toEqual(
        zeroLimits
      );
      expect(api.getChainTokens).not.toHaveBeenCalled();
    });

    test("☁ zero limits without a priced destination native token or without anything to pay with", async () => {
      tokens = [nativeSourceToken, { ...nativeDestinationToken, usdPrice: undefined }];
      expect(await getExtraGasMaxLimits(sourceToken, destinationToken, Messenger.NEAR_INTENTS, client)).toEqual(
        zeroLimits
      );

      tokens = [nativeDestinationToken];
      expect(
        await getExtraGasMaxLimits(
          { ...sourceToken, usdPrice: undefined },
          destinationToken,
          Messenger.NEAR_INTENTS,
          client
        )
      ).toEqual(zeroLimits);
    });

    test("☀ X_RESERVE stays zero; getGasFeeOptions ignores extraGasMaxUsd", async () => {
      expect(await getExtraGasMaxLimits(sourceToken, destinationToken, Messenger.X_RESERVE, client)).toEqual(
        zeroLimits
      );
      expect(await getGasFeeOptions(sourceToken, 4, Messenger.NEAR_INTENTS, client)).toEqual({
        [FeePaymentMethod.WITH_NATIVE_CURRENCY]: zero,
      });
      expect(api.getChainTokens).not.toHaveBeenCalled();
    });
  });
});
