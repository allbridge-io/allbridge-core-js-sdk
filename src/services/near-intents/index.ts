import { Big } from "big.js";
import { NearIntentsQuoteRequest, NearIntentsSwapType } from "../../client/core-api/core-api.model";
import { AllbridgeCoreClient } from "../../client/core-api/core-client-base";
import { SdkError } from "../../exceptions";
import { AllbridgeCoreSdkOptions } from "../../index";
import { convertFloatAmountToInt, convertIntAmountToFloat } from "../../utils/calculation";
import { validateAmountDecimals, validateAmountGtZero } from "../../utils/utils";
import { getChainBridgeService } from "../bridge";
import { NodeRpcUrlsConfig } from "../index";
import {
  IntentsExtraGasQuote,
  IntentsExtraGasQuoteParams,
  IntentsExtraGasTransaction,
  IntentsExtraGasTransactionParams,
} from "../intents-extra-gas/models";
import {
  assertExtraGasDepositActive,
  buildExtraGasTransaction,
  mapDepositDetails,
  mapExtraGasDeposit,
  resolveExtraGas,
  toExtraGasRequest,
} from "../intents-extra-gas/utils";
import { Provider } from "../models";
import {
  NearIntentsCreateDepositParams,
  NearIntentsDeposit,
  NearIntentsQuote,
  NearIntentsQuoteParams,
  NearIntentsSendParams,
  NearIntentsSendTransaction,
  NearIntentsSubmitDepositParams,
} from "./models";
import { assertNearIntentsRoute } from "./utils";

/**
 * NEAR Intents (`Messenger.NEAR_INTENTS`) quotes and deposits.
 *
 * Send flow:
 * 1. {@link getQuote} (or `getAmountToBeReceived` / `getAmountToSend` with `Messenger.NEAR_INTENTS`)
 *    to show the expected amounts, `minAmountOut` and the ETA.
 * 2. {@link buildSendTransaction} (or `bridge.rawTxBuilder.send` with `Messenger.NEAR_INTENTS`):
 *    creates a deposit and builds a plain transfer of the source tokens to its deposit address.
 * 3. Sign and send the transaction before `deposit.deadline`.
 * 4. Optionally {@link submitDeposit} with the transaction hash to speed up the processing.
 *
 * Extra gas (`extraGas` of {@link createDeposit} or {@link buildSendTransaction}) is a second deposit, funded with a second
 * transaction that is sent after the main one, see {@link IntentsExtraGasTransaction}.
 *
 * No approval is needed. Source chains: EVM, SOL, TRX, SRB and SUI (ALG and STX are not supported).
 */
export interface NearIntentsService {
  /**
   * Fetches a NEAR Intents quote.
   * @param params See {@link NearIntentsQuoteParams}
   * @returns {@link NearIntentsQuote} with float amounts
   * @throws NearIntentsDoesNotSupportedError if the route is not supported,
   * NearIntentsAmountTooLowError, NearIntentsNoLiquidityError or NearIntentsQuoteError if no quote is available
   */
  getQuote(params: NearIntentsQuoteParams): Promise<NearIntentsQuote>;

  /**
   * Fetches a quote of extra gas for display: what is paid, how much of the destination chain's native currency is received.
   * Serves {@link Messenger.LIFI_INTENTS} routes as well: their extra gas is a NEAR Intents deposit too.
   * The binding amounts are those of the gas deposit created with the transfer.
   * @param params See {@link IntentsExtraGasQuoteParams}
   * @returns {@link IntentsExtraGasQuote} with float amounts and the two tokens they are in
   * @throws IntentsExtraGasNotAvailableError if extra gas cannot be delivered on the destination chain or paid with the
   * chosen currency, otherwise the same errors as {@link getQuote}
   */
  getExtraGasQuote(params: IntentsExtraGasQuoteParams): Promise<IntentsExtraGasQuote>;

  /**
   * Builds the transfer that funds a gas deposit on its own: the second transaction of a NEAR Intents or
   * LI.FI Intents transfer with extra gas. {@link buildSendTransaction} and `lifiIntents.buildSendTransaction` return
   * it together with the main transaction; use this method to build it once the main transaction is on chain
   * (a fresh Solana blockhash, Tron expiration, Stellar sequence number and Sui coins), or to build it again.
   * @param params See {@link IntentsExtraGasTransactionParams}
   * @param provider - will be used to access the network. Optional
   * @returns {@link IntentsExtraGasTransaction}
   */
  buildExtraGasTransaction(
    params: IntentsExtraGasTransactionParams,
    provider?: Provider
  ): Promise<IntentsExtraGasTransaction>;

  /**
   * Creates a NEAR Intents deposit: a quote with a one-shot deposit address.
   * The deposit must be funded before its `deadline`.
   * @param params See {@link NearIntentsCreateDepositParams}
   * @returns {@link NearIntentsDeposit} with float amounts
   * @throws the same errors as {@link getQuote}; with `extraGas` also IntentsExtraGasNotAvailableError,
   * IntentsExtraGasAmountTooLowError or IntentsExtraGasAmountTooHighError
   */
  createDeposit(params: NearIntentsCreateDepositParams): Promise<NearIntentsDeposit>;

  /**
   * Notifies NEAR Intents about the deposit transaction to speed up its detection.
   * Optional: errors are logged and never thrown.
   * @param params See {@link NearIntentsSubmitDepositParams}
   */
  submitDeposit(params: NearIntentsSubmitDepositParams): Promise<void>;

  /**
   * Builds the deposit transaction of a NEAR Intents transfer:
   * uses `params.nearIntentsDeposit` or creates a new deposit (`EXACT_INPUT`),
   * then a plain transfer of its `amountIn` to its deposit address
   * (a native currency transfer when the source token {@link TokenWithChainDetails.isNative | isNative}).
   * With extra gas it also returns the transaction of the gas deposit, to be sent after the main one.
   * @param params See {@link NearIntentsSendParams}
   * @param provider - will be used to access the network. Optional
   * @returns {@link NearIntentsSendTransaction}
   */
  buildSendTransaction(params: NearIntentsSendParams, provider?: Provider): Promise<NearIntentsSendTransaction>;
}

export class DefaultNearIntentsService implements NearIntentsService {
  constructor(
    private api: AllbridgeCoreClient,
    private nodeRpcUrlsConfig: NodeRpcUrlsConfig,
    private params: AllbridgeCoreSdkOptions
  ) {}

  async getQuote(params: NearIntentsQuoteParams): Promise<NearIntentsQuote> {
    const request = prepareQuoteRequest(params);
    const quote = await this.api.getNearIntentsQuote(request);
    return {
      amountIn: convertIntAmountToFloat(quote.amountIn, params.sourceToken.decimals).toFixed(),
      amountOut: convertIntAmountToFloat(quote.amountOut, params.destinationToken.decimals).toFixed(),
      minAmountOut: convertIntAmountToFloat(quote.minAmountOut, params.destinationToken.decimals).toFixed(),
      timeEstimate: quote.timeEstimate,
      // older servers do not send `estimated`: their quotes are always live
      estimated: quote.estimated ?? false,
      amountInUsd: quote.amountInUsd,
      amountOutUsd: quote.amountOutUsd,
    };
  }

  async getExtraGasQuote(params: IntentsExtraGasQuoteParams): Promise<IntentsExtraGasQuote> {
    const extraGas = await resolveExtraGas(params, this.api);
    const quote = await this.getQuote(extraGas);
    return { ...quote, sourceToken: extraGas.sourceToken, destinationToken: extraGas.destinationToken };
  }

  async buildExtraGasTransaction(
    params: IntentsExtraGasTransactionParams,
    provider?: Provider
  ): Promise<IntentsExtraGasTransaction> {
    const { deposit, fromAccountAddress, afterPendingTransaction = false } = params;
    assertExtraGasDepositActive(deposit);
    const chainBridgeService = getChainBridgeService(
      deposit.sourceToken.chainSymbol,
      this.api,
      this.nodeRpcUrlsConfig,
      this.params,
      provider
    );
    return await buildExtraGasTransaction(deposit, fromAccountAddress, chainBridgeService, afterPendingTransaction);
  }

  async createDeposit(params: NearIntentsCreateDepositParams): Promise<NearIntentsDeposit> {
    const request = prepareQuoteRequest(params);
    const { sourceToken, destinationToken } = params;
    const extraGas =
      params.extraGas &&
      (await resolveExtraGas({ sourceToken, destinationToken, extraGas: params.extraGas }, this.api));
    const deposit = await this.api.createNearIntentsDeposit({
      ...request,
      recipient: params.toAccountAddress,
      refundTo: params.fromAccountAddress,
      ...(extraGas && { extraGas: toExtraGasRequest(extraGas) }),
    });
    return {
      ...mapDepositDetails(deposit, sourceToken, destinationToken),
      ...(extraGas && { extraGas: mapExtraGasDeposit(deposit.extraGas, extraGas) }),
    };
  }

  async submitDeposit(params: NearIntentsSubmitDepositParams): Promise<void> {
    try {
      await this.api.submitNearIntentsDeposit({
        depositAddress: params.depositAddress,
        depositMemo: params.depositMemo,
        txId: params.txId,
      });
    } catch (e) {
      console.warn(`NEAR Intents deposit submit failed for ${params.depositAddress}`, e);
    }
  }

  async buildSendTransaction(params: NearIntentsSendParams, provider?: Provider): Promise<NearIntentsSendTransaction> {
    const { sourceToken, destinationToken } = params;
    assertNearIntentsRoute(sourceToken, destinationToken);
    validateAmountGtZero(params.amount);
    validateAmountDecimals("amount", params.amount, sourceToken.decimals);
    const amountInt = convertFloatAmountToInt(params.amount, sourceToken.decimals);

    let deposit: NearIntentsDeposit;
    if (params.nearIntentsDeposit) {
      if (params.extraGas) {
        throw new SdkError("Pass extraGas to nearIntents.createDeposit, not together with nearIntentsDeposit");
      }
      deposit = params.nearIntentsDeposit;
      if (!convertFloatAmountToInt(deposit.amountIn, sourceToken.decimals).eq(amountInt)) {
        throw new SdkError(
          `NEAR Intents deposit amountIn ${deposit.amountIn} does not match the amount to send ${Big(params.amount).toFixed()}`
        );
      }
    } else {
      deposit = await this.createDeposit({
        amount: params.amount,
        sourceToken,
        destinationToken,
        fromAccountAddress: params.fromAccountAddress,
        toAccountAddress: params.toAccountAddress,
        swapType: "EXACT_INPUT",
        extraGas: params.extraGas,
      });
    }
    if (deposit.deadline.getTime() <= Date.now()) {
      throw new SdkError("NEAR Intents deposit deadline has passed, create a new deposit");
    }
    assertExtraGasDepositActive(deposit.extraGas);

    const chainBridgeService = getChainBridgeService(
      sourceToken.chainSymbol,
      this.api,
      this.nodeRpcUrlsConfig,
      this.params,
      provider
    );
    const rawTransaction = await chainBridgeService.buildRawTransactionTransfer({
      amount: convertFloatAmountToInt(deposit.amountIn, sourceToken.decimals).toFixed(0),
      token: sourceToken,
      fromAccountAddress: params.fromAccountAddress,
      toAddress: deposit.depositAddress,
      memo: deposit.depositMemo,
    });
    if (!deposit.extraGas) {
      return { rawTransaction, deposit };
    }
    const extraGas = await buildExtraGasTransaction(deposit.extraGas, params.fromAccountAddress, chainBridgeService);
    return { rawTransaction, deposit, extraGas };
  }
}

function prepareQuoteRequest(params: NearIntentsQuoteParams): NearIntentsQuoteRequest {
  const { sourceToken, destinationToken } = params;
  const swapType: NearIntentsSwapType = params.swapType ?? "EXACT_INPUT";
  assertNearIntentsRoute(sourceToken, destinationToken);
  validateAmountGtZero(params.amount);
  const amountDecimals = swapType === "EXACT_INPUT" ? sourceToken.decimals : destinationToken.decimals;
  validateAmountDecimals("amount", params.amount, amountDecimals);
  return {
    sourceChainId: sourceToken.allbridgeChainId,
    sourceToken: sourceToken.tokenAddress,
    destinationChainId: destinationToken.allbridgeChainId,
    destinationToken: destinationToken.tokenAddress,
    amount: convertFloatAmountToInt(params.amount, amountDecimals).toFixed(0),
    swapType,
  };
}
