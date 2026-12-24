export abstract class SdkRootError extends Error {
  public errorCode: ErrorCode;

  protected constructor(code: ErrorCode, message?: string) {
    super(message);
    this.errorCode = code;
  }
}

export class SdkError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.SDK_ERROR, message);
  }
}

export class InvalidAmountError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.INVALID_AMOUNT_ERROR, message);
  }
}

export class AmountNotEnoughError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.AMOUNT_NOT_ENOUGH_ERROR, message);
  }
}

/**
 * @deprecated Do not use.
 */
export class InsufficientPoolLiquidityError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.INSUFFICIENT_POOL_LIQUIDITY_ERROR, message);
  }
}

export class JupiterError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.JUPITER_ERROR, message);
  }
}

export class InvalidGasFeePaymentOptionError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.INVALID_GAS_FEE_PAYMENT_OPTION_ERROR, message);
  }
}

export class InvalidMessengerOptionError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.INVALID_MESSENGER_OPTION_ERROR, message);
  }
}

export class MethodNotSupportedError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.METHOD_NOT_SUPPORTED_ERROR, message);
  }
}

export class VerifyTxError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.VERIFY_TX_ERROR, message);
  }
}

export class InvalidTxError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.INVALID_TX_ERROR, message);
  }
}

export class ExtraGasMaxLimitExceededError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.EXTRA_GAS_MAX_LIMIT_EXCEEDED_ERROR, message);
  }
}

export class ArgumentInvalidDecimalsError extends SdkRootError {
  constructor(argName: string, decimalsIs: number, decimalsRequired: number) {
    super(
      ErrorCode.ARGUMENT_INVALID_DECIMALS_ERROR,
      `Argument '${argName}' decimals '${decimalsIs}' cannot be greater than '${decimalsRequired}'`
    );
  }
}

export class TimeoutError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.TIMEOUT_ERROR, message);
  }
}

export class NodeRpcUrlNotInitializedError extends SdkRootError {
  constructor(chainSymbol: string) {
    super(ErrorCode.NODE_RPC_URL_NOT_INITIALIZED_ERROR, `For chain '${chainSymbol}' Node RPC URL not initialized`);
  }
}

export class CCTPDoesNotSupportedError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.CCTP_DOES_NOT_SUPPORTED_ERROR, message);
  }
}

export class OFTDoesNotSupportedError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.OFT_DOES_NOT_SUPPORTED_ERROR, message);
  }
}

/**
 * The route is not supported by `Messenger.NEAR_INTENTS`: `nearIntents` is missing on the source or destination token,
 * or the Core API does not know the route.
 */
export class NearIntentsDoesNotSupportedError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.NEAR_INTENTS_DOES_NOT_SUPPORTED_ERROR, message);
  }
}

/**
 * The NEAR Intents amount is below the route minimum.
 */
export class NearIntentsAmountTooLowError extends SdkRootError {
  /**
   * Minimum amount, integer in the source token units. Optional.
   */
  public minAmount?: string;
  /**
   * Minimum amount in USD. Optional.
   */
  public minAmountUsd?: string;

  constructor(message?: string, minAmount?: string, minAmountUsd?: string) {
    super(ErrorCode.NEAR_INTENTS_AMOUNT_TOO_LOW_ERROR, message);
    this.minAmount = minAmount;
    this.minAmountUsd = minAmountUsd;
  }
}

/**
 * NEAR Intents has no liquidity for the route right now.
 */
export class NearIntentsNoLiquidityError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.NEAR_INTENTS_NO_LIQUIDITY_ERROR, message);
  }
}

/**
 * NEAR Intents failed to produce a quote or deposit (`FAILED_TO_GET_QUOTE`, or an upstream error).
 */
export class NearIntentsQuoteError extends SdkRootError {
  /**
   * Core API error code, e.g. `FAILED_TO_GET_QUOTE` or `UPSTREAM_ERROR`. Optional.
   */
  public code?: string;

  constructor(message?: string, code?: string) {
    super(ErrorCode.NEAR_INTENTS_QUOTE_ERROR, message);
    this.code = code;
  }
}

/**
 * The route is not supported by `Messenger.LIFI_INTENTS`: the source token has no `lifiIntents.bridgeAddress`,
 * does not list the destination token in `lifiIntents.destinations`, the source chain is neither EVM nor Solana,
 * or the Core API answered 404 (`PAIR_NOT_AVAILABLE`, or LI.FI Intents disabled).
 */
export class LifiIntentsDoesNotSupportedError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.LIFI_INTENTS_DOES_NOT_SUPPORTED_ERROR, message);
  }
}

/**
 * The LI.FI Intents amount is below the route minimum.
 */
export class LifiIntentsAmountTooLowError extends SdkRootError {
  /**
   * The least accepted amount, integer in the source token units, the Allbridge fee included. Optional.
   */
  public minAmount?: string;

  constructor(message?: string, minAmount?: string) {
    super(ErrorCode.LIFI_INTENTS_AMOUNT_TOO_LOW_ERROR, message);
    this.minAmount = minAmount;
  }
}

/**
 * The LI.FI Intents amount is above the route maximum.
 */
export class LifiIntentsAmountTooHighError extends SdkRootError {
  /**
   * The greatest accepted amount, integer in the source token units, the Allbridge fee included. Optional.
   */
  public maxAmount?: string;

  constructor(message?: string, maxAmount?: string) {
    super(ErrorCode.LIFI_INTENTS_AMOUNT_TOO_HIGH_ERROR, message);
    this.maxAmount = maxAmount;
  }
}

/**
 * The LI.FI Intents route exists but no solver quotes this amount right now (`NO_QUOTE`).
 */
export class LifiIntentsNoQuoteError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.LIFI_INTENTS_NO_QUOTE_ERROR, message);
  }
}

/**
 * LI.FI Intents failed to produce a quote or an order (`INVALID_REQUEST`, or an upstream error).
 */
export class LifiIntentsQuoteError extends SdkRootError {
  /**
   * Core API error code, e.g. `INVALID_REQUEST` or `UPSTREAM_ERROR`. Optional.
   */
  public code?: string;

  constructor(message?: string, code?: string) {
    super(ErrorCode.LIFI_INTENTS_QUOTE_ERROR, message);
    this.code = code;
  }
}

/**
 * Extra gas is not available for this `Messenger.NEAR_INTENTS` or `Messenger.LIFI_INTENTS` transfer: it cannot be
 * delivered on the destination chain or paid with the chosen currency, it is switched off, or NEAR Intents has no quote
 * for it. Nothing was created: retry without extra gas.
 */
export class IntentsExtraGasNotAvailableError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.INTENTS_EXTRA_GAS_NOT_AVAILABLE_ERROR, message);
  }
}

/**
 * The extra gas amount of a `Messenger.NEAR_INTENTS` or `Messenger.LIFI_INTENTS` transfer is below the minimum.
 */
export class IntentsExtraGasAmountTooLowError extends SdkRootError {
  /**
   * Minimum amount, integer in the units of the token that pays for the gas. Optional.
   */
  public minAmount?: string;
  /**
   * Minimum amount in USD. Optional.
   */
  public minAmountUsd?: string;

  constructor(message?: string, minAmount?: string, minAmountUsd?: string) {
    super(ErrorCode.INTENTS_EXTRA_GAS_AMOUNT_TOO_LOW_ERROR, message);
    this.minAmount = minAmount;
    this.minAmountUsd = minAmountUsd;
  }
}

/**
 * The extra gas of a `Messenger.NEAR_INTENTS` or `Messenger.LIFI_INTENTS` transfer costs more than allowed.
 */
export class IntentsExtraGasAmountTooHighError extends SdkRootError {
  /**
   * The most extra gas may cost, in USD. Optional.
   */
  public maxAmountUsd?: string;

  constructor(message?: string, maxAmountUsd?: string) {
    super(ErrorCode.INTENTS_EXTRA_GAS_AMOUNT_TOO_HIGH_ERROR, message);
    this.maxAmountUsd = maxAmountUsd;
  }
}

/**
 * @deprecated Do not use.
 */
export class YieldDoesNotSupportedError extends SdkRootError {
  constructor(message?: string) {
    super(ErrorCode.YIELD_DOES_NOT_SUPPORTED_ERROR, message);
  }
}

export class TxTooLargeError extends SdkRootError {
  constructor() {
    super(
      ErrorCode.TX_TOO_LARGE,
      "Transaction too large: try again later or switch to another messenger or pay relayer fee in native gas currency"
    );
  }
}

export enum ErrorCode {
  SDK_ERROR = "SdkError",
  INVALID_AMOUNT_ERROR = "InvalidAmountError",
  AMOUNT_NOT_ENOUGH_ERROR = "AmountNotEnoughError",
  /** @deprecated Do not use. */
  INSUFFICIENT_POOL_LIQUIDITY_ERROR = "InsufficientPoolLiquidityError",
  JUPITER_ERROR = "JupiterError",
  INVALID_GAS_FEE_PAYMENT_OPTION_ERROR = "InvalidGasFeePaymentOptionError",
  INVALID_MESSENGER_OPTION_ERROR = "InvalidMessengerOptionError",
  METHOD_NOT_SUPPORTED_ERROR = "MethodNotSupportedError",
  VERIFY_TX_ERROR = "VerifyTxError",
  INVALID_TX_ERROR = "InvalidTxError",
  EXTRA_GAS_MAX_LIMIT_EXCEEDED_ERROR = "ExtraGasMaxLimitExceededError",
  ARGUMENT_INVALID_DECIMALS_ERROR = "ArgumentInvalidDecimalsError",
  TIMEOUT_ERROR = "TimeoutError",
  NODE_RPC_URL_NOT_INITIALIZED_ERROR = "NodeRpcUrlNotInitializedError",
  CCTP_DOES_NOT_SUPPORTED_ERROR = "CCTPDoesNotSupportedError",
  OFT_DOES_NOT_SUPPORTED_ERROR = "OFTDoesNotSupportedError",
  NEAR_INTENTS_DOES_NOT_SUPPORTED_ERROR = "NearIntentsDoesNotSupportedError",
  NEAR_INTENTS_AMOUNT_TOO_LOW_ERROR = "NearIntentsAmountTooLowError",
  NEAR_INTENTS_NO_LIQUIDITY_ERROR = "NearIntentsNoLiquidityError",
  NEAR_INTENTS_QUOTE_ERROR = "NearIntentsQuoteError",
  LIFI_INTENTS_DOES_NOT_SUPPORTED_ERROR = "LifiIntentsDoesNotSupportedError",
  LIFI_INTENTS_AMOUNT_TOO_LOW_ERROR = "LifiIntentsAmountTooLowError",
  LIFI_INTENTS_AMOUNT_TOO_HIGH_ERROR = "LifiIntentsAmountTooHighError",
  LIFI_INTENTS_NO_QUOTE_ERROR = "LifiIntentsNoQuoteError",
  LIFI_INTENTS_QUOTE_ERROR = "LifiIntentsQuoteError",
  INTENTS_EXTRA_GAS_NOT_AVAILABLE_ERROR = "IntentsExtraGasNotAvailableError",
  INTENTS_EXTRA_GAS_AMOUNT_TOO_LOW_ERROR = "IntentsExtraGasAmountTooLowError",
  INTENTS_EXTRA_GAS_AMOUNT_TOO_HIGH_ERROR = "IntentsExtraGasAmountTooHighError",
  /**
   * @deprecated Do not use.
   */
  YIELD_DOES_NOT_SUPPORTED_ERROR = "YieldDoesNotSupportedError",
  TX_TOO_LARGE = "TxTooLargeError",
}
