import { Big } from "big.js";
import { Messenger } from "../../../client/core-api/core-api.model";
import { AmountFormat, FeePaymentMethod, TokenCoreFields, TxFeeParams } from "../../../models";
import { TokenWithChainDetails } from "../../../tokens-info";
import { LifiIntentsOrder } from "../../lifi-intents/models";
import { NearIntentsDeposit } from "../../near-intents/models";

export interface ApproveParams {
  /**
   * The token info
   */
  token: TokenWithChainDetails;

  /**
   *  The address of the token owner who is granting permission to use tokens
   */
  owner: string;

  /**
   * The integer amount of tokens to approve.
   * Optional.
   * The maximum amount by default.
   */
  amount?: string | number | Big;

  /**
   * The Messengers for different routes to approve.
   */
  messenger: Messenger;

  gasFeePaymentMethod?: FeePaymentMethod;
}

export interface GetTokenBalanceParams {
  /**
   *  The address for which we will find out the token balance
   */
  account: string;
  token: TokenCoreFields;
}

export interface GetNativeTokenBalanceParams {
  /**
   *  The address for which we will find out the token balance
   */
  account: string;
  /**
   * The symbol of the chain representing one of the supported blockchain networks (e.g., "ETH" for Ethereum). For more details, see: {@link ChainSymbol}.
   */
  chainSymbol: string;
}

export interface BaseSendParams {
  /**
   * The float amount of Total tokens to transfer.
   *
   * In Send case
   * If {@link SendParams#gasFeePaymentMethod} is {@link FeePaymentMethod#WITH_STABLECOIN}:<br/>
   * Includes gas fee<br/>
   * Includes extra gas
   */
  amount: string;
  /**
   * The account address to transfer tokens from.
   */
  fromAccountAddress: string;
  /**
   * The account address to transfer tokens to.
   */
  toAccountAddress: string;
  /**
   * {@link TokenWithChainDetails |The token info object} on the source chain.
   */
  sourceToken: TokenWithChainDetails;
  /**
   * {@link TokenWithChainDetails |The token info object} on the destination chain.
   */
  destinationToken: TokenWithChainDetails;

  txFeeParams?: TxFeeParams;
}

/**
 * Required params to handle swap transfer (different tokens on the same chain)
 * @deprecated Do not use.
 */
export interface SwapParams extends BaseSendParams {
  /**
   * minimum amount to receive including possible slippage, see {@link AllbridgeCoreSdk#getAmountToBeReceived}
   */
  minimumReceiveAmount?: string;
}

/**
 * Required params to handle bridge transfer (transfer between chains)
 */
export interface SendParams extends BaseSendParams {
  /**
   * The Messenger to use.
   */
  messenger: Messenger;
  /**
   * The amount of gas fee to pay for the transfer.
   *
   * If {@link gasFeePaymentMethod} is {@link FeePaymentMethod#WITH_NATIVE_CURRENCY} then
   * it is amount of the source chain currency.<p/>
   * If {@link gasFeePaymentMethod} is {@link FeePaymentMethod#WITH_STABLECOIN} then
   * it is amount of the source token.
   * If {@link gasFeePaymentMethod} is {@link FeePaymentMethod#WITH_ABR} then
   * it is amount of the ABR token.
   *
   * Optional.
   * If not defined, the default fee amount will be applied according to gasFeePaymentMethod.
   * See method {@link AllbridgeCoreSdk#getGasFeeOptions} to get required gas fee amount.
   */
  fee?: string;
  /**
   * Format of fee value.<p/>
   * Optional.
   * {@link AmountFormat.INT} by default.
   */
  feeFormat?: AmountFormat;
  /**
   * The amount of extra gas to transfer to gas on destination chain with the transfer.<br/>
   * To get maximum supported value, look {@link AllbridgeCoreSdk#getExtraGasMaxLimits}
   *
   * If gasFeePaymentMethod is {@link FeePaymentMethod#WITH_NATIVE_CURRENCY} then
   * it is amount of the source chain currency.<p/>
   * if gasFeePaymentMethod is {@link FeePaymentMethod#WITH_STABLECOIN} then
   * it is amount of the source token.
   * If {@link gasFeePaymentMethod} is {@link FeePaymentMethod#WITH_ABR} then
   * it is amount of the ABR token.
   *
   * Rejected with {@link Messenger.NEAR_INTENTS} and {@link Messenger.LIFI_INTENTS}, whose extra gas takes a second
   * transaction: use `nearIntents.buildSendTransaction` or `lifiIntents.buildSendTransaction` with `extraGas`.
   *
   * Optional.
   */
  extraGas?: string;
  /**
   * Format of extra gas value.<p/>
   * Optional.
   * {@link AmountFormat.INT} by default.
   */
  extraGasFormat?: AmountFormat;
  /**
   * Payment method for the gas fee and extra gas payment.
   *
   * WITH_NATIVE_CURRENCY - gas fee and extra gas will be added to transaction as native tokens value</br>
   * WITH_STABLECOIN - gas fee and extra gas will be deducted from the transaction amount</br>
   * WITH_ABR - gas fee and extra gas will be added to transaction as ABR tokens value</br>
   *
   * Optional.
   * WITH_NATIVE_CURRENCY by default.
   */
  gasFeePaymentMethod?: FeePaymentMethod;
  /**
   * A NEAR Intents deposit created with `nearIntents.createDeposit`.<br/>
   * Optional. Used only with {@link Messenger.NEAR_INTENTS}: when defined, the transfer goes to its deposit address
   * (its `amountIn` must equal {@link amount}); otherwise a new deposit is created for {@link amount}
   * with `recipient` = {@link toAccountAddress} and `refundTo` = {@link fromAccountAddress}.
   */
  nearIntentsDeposit?: NearIntentsDeposit;
  /**
   * A LI.FI Intents order created with `lifiIntents.createOrder`.<br/>
   * Optional. Used only with {@link Messenger.LIFI_INTENTS}: when defined, its transaction is returned
   * (its `amountIn`, `sender` and `recipient` must match {@link amount}, {@link fromAccountAddress} and
   * {@link toAccountAddress}); otherwise a new order is created for {@link amount}.
   */
  lifiIntentsOrder?: LifiIntentsOrder;
}

export interface GetAllowanceParams {
  token: TokenWithChainDetails;
  owner: string;
  gasFeePaymentMethod?: FeePaymentMethod;
  /**
   * The Messengers for different routes.
   */
  messenger: Messenger;
}

export type GetAllowanceParamsDto = GetAllowanceParams;

export interface CheckAllowanceParams extends GetAllowanceParams {
  /**
   * The float amount of tokens to check the allowance.
   */
  amount: string | number | Big;
}

/**
 * @internal
 */
/** @deprecated Do not use. */
export type TxSwapParamsEvm = TxSwapParamsTyped<string>;
/** @deprecated Do not use. */
export type TxSwapParamsSui = TxSwapParamsTyped<string>;
/** @deprecated Do not use. */
export type TxSwapParamsTrx = TxSwapParamsTyped<Buffer>;
/** @deprecated Do not use. */
export type TxSwapParamsSol = TxSwapParamsTyped<number[]>;
/** @deprecated Do not use. */
export type TxSwapParamsSrb = TxSwapParamsTyped<number[]>;

/**
 * @deprecated Do not use.
 */
export interface TxSwapParamsTyped<T> {
  amount: string;
  contractAddress: string;
  fromAccountAddress: string;
  fromTokenAddress: T;
  toAccountAddress: string;
  toTokenAddress: T;
  minimumReceiveAmount: string;
}

/**
 * @deprecated Do not use.
 */
export type TxSwapParams = TxSwapParamsEvm | TxSwapParamsTrx | TxSwapParamsSol | TxSwapParamsSrb | TxSwapParamsSui;

/**
 * Params of a plain token (or native currency, when `token.isNative`) transfer, used for {@link Messenger.NEAR_INTENTS} deposits.
 * @internal
 */
export interface TxTransferParams {
  /**
   * Integer amount in the token units
   */
  amount: string;
  token: TokenWithChainDetails;
  fromAccountAddress: string;
  toAddress: string;
  /**
   * Transfer memo, required by some chains (e.g. the Stellar deposit memo)
   */
  memo?: string;
  /**
   * True for a transfer to be sent right after another transaction of the same sender that is not on chain yet
   * (the gas transfer of an intent transfer). Matters where a transaction depends on the sender's state:
   * - Stellar: takes the sequence number after the next one;
   * - Sui: leaves the coin selection to the build of the transaction, since the first one changes the coins.
   */
  afterPendingTransaction?: boolean;
}

/**
 * @internal
 */
export type TxSendParamsEvm = TxSendParamsTyped<string>;
export type TxSendParamsSui = TxSendParamsTyped<string>;
export type TxSendParamsTrx = TxSendParamsTyped<Buffer>;
export type TxSendParamsAlg = TxSendParamsTyped<Buffer>;
export type TxSendParamsStx = TxSendParamsTyped<Buffer>;
export type TxSendParamsSol = TxSendParamsTyped<number[]>;
export type TxSendParamsSrb = TxSendParamsTyped<number[]>;

export interface TxSendParamsTyped<T> {
  amount: string;
  contractAddress: string;
  fromChainId: number;
  fromChainSymbol: string;
  fromAccountAddress: string;
  fromTokenAddress: T;
  toChainId: number;
  toAccountAddress: T;
  toTokenAddress: T;
  messenger: Messenger;
  /**
   * int format
   */
  fee: string;
  /**
   * int format
   */
  extraGas?: string;
  /**
   * int format
   */
  extraGasDest?: string;
  gasFeePaymentMethod: FeePaymentMethod;
  abrExchangeRate?: string;
}

export type TxSendParams = TxSendParamsEvm | TxSendParamsTrx | TxSendParamsSol | TxSendParamsSrb | TxSendParamsSui;
