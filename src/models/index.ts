export {
  ApproveParams as BridgeApproveParams,
  BaseSendParams,
  CheckAllowanceParams,
  GetAllowanceParams,
  GetTokenBalanceParams,
  SendParams,
  SwapParams,
  GetNativeTokenBalanceParams,
} from "../services/bridge/models/bridge.model";
export { BridgeService } from "../services/bridge/index";
export { CctpParams, CctpDomains } from "../services/bridge/sol";
export { LiquidityPoolService } from "../services/liquidity-pool/index";
export {
  ActiveMessenger,
  LegacyMessenger,
  Messenger,
  NearIntentsSwapType,
  LifiIntentsSwapType,
  LifiIntentsApp,
  TransferStatusResponse,
  BridgeTransaction,
  GasBalanceResponse,
  CheckAddressResponse,
  AddressStatus,
} from "../client/core-api/core-api.model";
export { RawBridgeTransactionBuilder } from "../services/bridge/raw-bridge-transaction-builder";
export { NearIntentsService } from "../services/near-intents/index";
export {
  NearIntentsQuoteParams,
  NearIntentsQuote,
  NearIntentsCreateDepositParams,
  NearIntentsDeposit,
  NearIntentsSubmitDepositParams,
  NearIntentsSendParams,
  NearIntentsSendTransaction,
} from "../services/near-intents/models";
export {
  IntentsExtraGasParams,
  IntentsExtraGasDeposit,
  IntentsExtraGasTransaction,
  IntentsExtraGasTransactionParams,
  IntentsExtraGasQuoteParams,
  IntentsExtraGasQuote,
} from "../services/intents-extra-gas/models";
export { LifiIntentsService } from "../services/lifi-intents/index";
export { isLifiIntentsRouteSupported } from "../services/lifi-intents/utils";
export { isValidCctpStellarRecipient } from "../services/bridge/cctp-utils";
export {
  LifiIntentsQuoteParams,
  LifiIntentsQuote,
  LifiIntentsCreateOrderParams,
  LifiIntentsApproval,
  LifiIntentsOrderTransaction,
  LifiIntentsOrder,
  LifiIntentsSendParams,
  LifiIntentsSendTransaction,
} from "../services/lifi-intents/models";
export { RawPoolTransactionBuilder } from "../services/liquidity-pool/raw-pool-transaction-builder";
export {
  UserBalanceInfo,
  UserBalanceInfoDTO,
  LiquidityPoolsParams,
  LiquidityPoolsParamsWithAmount,
  ApproveParams as LiquidityPoolsApproveParams,
  CheckAllowanceParams as LiquidityPoolsCheckAllowanceParams,
  GetAllowanceParams as LiquidityPoolsGetAllowanceParams,
} from "../services/liquidity-pool/models/pool.model";
export * from "../services/models/index";
export { YieldService } from "../services/yield/index";
export { assertYieldIsSupported, isYieldSupported } from "../services/yield/validations";
export {
  TokenWithChainDetailsYield,
  CYDToken,
  YieldGetAllowanceParams,
  YieldCheckAllowanceParams,
  YieldBalanceParams,
  YieldGetEstimatedAmountOnDepositParams,
  YieldGetWithdrawProportionAmountParams,
  YieldWithdrawAmount,
  YieldApproveParams,
  YieldDepositParams,
  YieldWithdrawParams,
} from "../services/yield/models/yield.model";
export { RawYieldTransactionBuilder } from "../services/yield/raw-yield-transaction-builder";
export {
  SwapAndBridgeCalculationData,
  SwapFromVUsdCalcResult,
  SwapToVUsdCalcResult,
} from "../utils/calculation/swap-and-bridge-fee-calc";
export { SendAmountDetails, AmountImpact } from "../utils/calculation/swap-and-bridge-details";
export {
  AbrPayerAvailability,
  AbrPayerChainInfo,
  PoolInfo,
  TokenCoreFields,
  XReserveTokenInfo,
  NearIntentsTokenInfo,
  LifiIntentsTokenInfo,
  TokenWithChainDetails,
  TransferTime,
  TxCostAmount,
  SuiAddresses,
  MessengerTransferTime,
  ChainDetailsMap,
  ChainDetailsWithTokens,
} from "../tokens-info";
export { Utils } from "../utils";
export { SrbUtils, TrustLineParams } from "../utils/srb";
export { SolUtils } from "../utils/sol";
export * from "../exceptions";
export { ChainSymbol, ChainType } from "../chains/chain.enums";
export { AdditionalBasicChainProperties, BasicChainProperties } from "../chains/models";

export enum FeePaymentMethod {
  /**
   * The fee is paid in the native currency of the source chain.
   */
  WITH_NATIVE_CURRENCY = "native",

  /**
   * The fee is paid with the stablecoin token.
   */
  WITH_STABLECOIN = "stablecoin",

  /**
   * The fee is paid with the ABR token.
   */
  WITH_ABR = "abr",
}

/**
 * @deprecated Do not use.
 */
export interface AmountsAndGasFeeOptions {
  /**
   * The floating point amount of tokens to be sent (not including gas fee).
   */
  amountToSendFloat: string;

  /**
   * The floating point amount of tokens to be received.
   */
  amountToBeReceivedFloat: string;

  /**
   * Available ways to pay the transfer gas fee and gas fee amount.
   */
  gasFeeOptions: GasFeeOptions;
}

type GasFeeOptionsType = {
  [key in FeePaymentMethod]?: AmountFormatted;
};

/**
 * Describes available options of paying the gas fee and the amount to pay when using the corresponding method.
 *
 * For {@link FeePaymentMethod.WITH_NATIVE_CURRENCY} value contains the amount in the smallest denomination of the source chain currency
 *
 * For {@link FeePaymentMethod.WITH_STABLECOIN} value contains the amount in the smallest denomination of the source token
 */
export interface GasFeeOptions extends GasFeeOptionsType {
  [FeePaymentMethod.WITH_NATIVE_CURRENCY]: AmountFormatted;
  [FeePaymentMethod.WITH_STABLECOIN]?: AmountFormatted;
  [FeePaymentMethod.WITH_ABR]?: AmountFormatted;
  adminFeeShareWithExtras?: string;
}

/**
 * Define the type of amount data<p/>
 * Example:<p/>
 *  "1500000" USDC {@link AmountFormat.INT} = "1.5" USDC {@link AmountFormat.FLOAT}, if USDC.decimals = 6
 */
export enum AmountFormat {
  /**
   * denominated in the smallest unit of the source token
   */
  INT = "int",
  /**
   * denominated in the unit of the source token
   */
  FLOAT = "float",
}

/**
 * Describes the same amount in two variation formats.
 *
 * For {@link AmountFormat.INT} value contains the amount in the smallest denomination
 *
 * For {@link AmountFormat.FLOAT} value contains the amount in tokens denomination
 */
export type AmountFormatted = {
  [key in AmountFormat]: string;
};

/**
 * Describes MAX extra gas value can to be passed when using the corresponding method.
 *
 * For {@link FeePaymentMethod.WITH_NATIVE_CURRENCY} value contains {@link ExtraGasMaxLimit} the amount of the source chain currency
 *
 * For {@link FeePaymentMethod.WITH_STABLECOIN} value contains {@link ExtraGasMaxLimit} the amount of the source token
 */
export type ExtraGasMaxLimits = {
  [key in FeePaymentMethod]?: ExtraGasMaxLimit;
};

/**
 * Describes the same MAX extra gas amount.
 */
export type ExtraGasMaxLimit = AmountFormatted;

/**
 * Provide extra gas information.
 *
 * For {@link Messenger.NEAR_INTENTS} and {@link Messenger.LIFI_INTENTS} all limits and rates are estimates from the USD
 * prices of the token info; the binding amounts are those of the gas deposit, see {@link IntentsExtraGasDeposit}.
 */
export interface ExtraGasMaxLimitResponse {
  /**
   * See {@link ExtraGasMaxLimits}
   */
  extraGasMax: ExtraGasMaxLimits;
  /**
   * Information due to destination chain
   */
  destinationChain: {
    /**
     *  gasAmountMax maximum amount you can receive as extra gas on dest chain
     */
    gasAmountMax: ExtraGasMaxLimit;
    /**
     * cost of swap tx on chain
     */
    swap: AmountFormatted;
    /**
     * cost of send tx on chain
     */
    transfer: AmountFormatted;
  };
  /**
   * Exchange rate
   */
  exchangeRate: string;
  /**
   * Exchange rate
   */
  abrExchangeRate?: string;
  /**
   * Source native token price
   */
  sourceNativeTokenPrice: string;
}

/**
 * Provide pending status information
 * @deprecated Do not use.
 */
export interface PendingStatusInfoResponse {
  /**
   * Number of pending transactions
   */
  pendingTxs: number;
  /**
   * Total amount of pending transactions
   */
  pendingAmount: AmountFormatted;
  /**
   * The amount of tokens can be received as a result of transfer considering pending transactions
   */
  estimatedAmount: { min: AmountFormatted; max: AmountFormatted };
}
