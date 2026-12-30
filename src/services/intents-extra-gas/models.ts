import { NearIntentsSwapType } from "../../client/core-api/core-api.model";
import { FeePaymentMethod } from "../../models";
import { TokenWithChainDetails } from "../../tokens-info";
import { RawTransaction } from "../models";
import { NearIntentsDeposit, NearIntentsQuote } from "../near-intents/models";

/**
 * Extra gas of a {@link Messenger.NEAR_INTENTS} or {@link Messenger.LIFI_INTENTS} transfer: the native currency
 * of the destination chain, delivered to the same recipient by a second NEAR Intents deposit
 * that the sender funds with a second transaction.
 */
export interface IntentsExtraGasParams {
  /**
   * The float amount, see {@link swapType}
   */
  amount: string;
  /**
   * Optional. `EXACT_INPUT` by default.
   * - `EXACT_INPUT`: {@link amount} is the amount of the paying currency to spend.
   * - `EXACT_OUTPUT`: {@link amount} is the amount of the destination chain's native currency to receive.
   */
  swapType?: NearIntentsSwapType;
  /**
   * Optional. {@link FeePaymentMethod.WITH_NATIVE_CURRENCY} by default.
   * - {@link FeePaymentMethod.WITH_NATIVE_CURRENCY}: paid with the source chain's native currency.
   * - {@link FeePaymentMethod.WITH_STABLECOIN}: paid with the source token.
   *
   * Either way it is paid on top of the transfer amount: unlike in the transfers of the bridge messengers,
   * nothing is deducted from the amount. {@link FeePaymentMethod.WITH_ABR} is rejected.
   */
  paymentMethod?: FeePaymentMethod;
}

/**
 * The gas deposit: a NEAR Intents deposit of its own that delivers the destination chain's native currency.
 * Amounts are float strings: `amountIn` in {@link sourceToken} units, `amountOut` and `minAmountOut` in
 * {@link destinationToken} units.
 */
export interface IntentsExtraGasDeposit extends Omit<NearIntentsDeposit, "extraGas"> {
  /**
   * The paying token: the source chain's native token or the source token of the transfer
   */
  sourceToken: TokenWithChainDetails;
  /**
   * The destination chain's native token
   */
  destinationToken: TokenWithChainDetails;
}

/**
 * The second transaction of an intent transfer with extra gas: the transfer that funds the gas deposit.
 *
 * Sign and send it after the main transaction and before `deposit.deadline`, then optionally pass its hash to
 * `nearIntents.submitDeposit`. A transaction of Solana, Tron or Stellar is short-lived: when the main transaction
 * takes long to sign or to confirm, build the gas transfer again with `nearIntents.buildExtraGasTransaction`. The two transactions are not atomic: a failed or skipped gas transfer does not
 * affect the main transfer. The explorer shows the gas transfer as a separate NEAR Intents transfer.
 */
export interface IntentsExtraGasTransaction {
  /**
   * The transfer of `deposit.amountIn` of `deposit.sourceToken` to `deposit.depositAddress`.
   * On Stellar it takes the sequence number after the main transaction's, so it is valid only once that one is sent.
   */
  rawTransaction: RawTransaction;
  /**
   * The gas deposit the transaction pays into
   */
  deposit: IntentsExtraGasDeposit;
}

/**
 * Params of `nearIntents.buildExtraGasTransaction`
 */
export interface IntentsExtraGasTransactionParams {
  /**
   * The gas deposit of a NEAR Intents deposit or of a LI.FI Intents order (their `extraGas`)
   */
  deposit: IntentsExtraGasDeposit;
  /**
   * The account address the transfer is sent from: the sender of the main transaction
   */
  fromAccountAddress: string;
  /**
   * Optional, `false` by default: the main transaction is already on chain.
   * Pass `true` to build the gas transfer while the main transaction of the same sender is not on chain yet:
   * on Stellar it then takes the sequence number after the main transaction's.
   */
  afterPendingTransaction?: boolean;
}

/**
 * Params of `nearIntents.getExtraGasQuote`
 */
export interface IntentsExtraGasQuoteParams {
  /**
   * {@link TokenWithChainDetails |The token info object} of the transfer on the source chain: identifies the chain and,
   * for {@link FeePaymentMethod.WITH_STABLECOIN}, the paying token.
   */
  sourceToken: TokenWithChainDetails;
  /**
   * {@link TokenWithChainDetails |The token info object} of the transfer on the destination chain:
   * only identifies the chain.
   */
  destinationToken: TokenWithChainDetails;
  /**
   * See {@link IntentsExtraGasParams}
   */
  extraGas: IntentsExtraGasParams;
}

/**
 * A quote of extra gas for display. Amounts are float strings: `amountIn` in {@link sourceToken} units,
 * `amountOut` and `minAmountOut` in {@link destinationToken} units.
 */
export interface IntentsExtraGasQuote extends NearIntentsQuote {
  /**
   * The paying token: the source chain's native token or the source token of the transfer
   */
  sourceToken: TokenWithChainDetails;
  /**
   * The destination chain's native token
   */
  destinationToken: TokenWithChainDetails;
}
