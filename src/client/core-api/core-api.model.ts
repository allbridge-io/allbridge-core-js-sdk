import { ChainSymbol } from "../../chains/chain.enums";
import { PoolInfo, SuiAddresses } from "../../tokens-info";

export type ChainDetailsResponse = Record<string, ChainDetailsDTO>;

export interface AbrPayerChainInfoDTO {
  payerAddress: string;
  tokenAddress: string;
  tokenDecimals: number;
  payerAvailability: AbrPayerAvailabilityTypeDTO;
}

export interface ChainDetailsDTO {
  tokens: TokenDTO[];
  chainId: number;
  bridgeId?: string;
  paddingUtilId?: string;
  /** @deprecated Do not use. Not served by the current Core API. */
  bridgeAddress?: string;
  oftBridgeAddress?: string;
  abrPayer?: AbrPayerChainInfoDTO;
  /** @deprecated Do not use. Not served by the current Core API. */
  swapAddress?: string;
  /**
   * @deprecated Do not use.
   */
  yieldAddress?: string;
  transferTime: TransferTimeDTO;
  txCostAmount: TxCostAmountDTO;
  confirmations: number;
  suiAddresses?: SuiAddresses;
}

export enum AddressStatus {
  OK = "OK",
  INVALID = "INVALID",
  FORBIDDEN = "FORBIDDEN",
  UNINITIALIZED = "UNINITIALIZED",
  CONTRACT_ADDRESS = "CONTRACT_ADDRESS",
  WRONG_ASSOCIATED_ACCOUNT_OWNER = "WRONG_ASSOCIATED_ACCOUNT_OWNER",
}

export interface TokenDTO {
  symbol: string;
  name: string;
  decimals: number;
  /** @deprecated Do not use. Not served by the current Core API. */
  poolAddress?: string;
  tokenAddress: string;
  originTokenAddress?: string;
  /** @deprecated Do not use. Not served by the current Core API. */
  poolInfo?: PoolInfoDTO;
  oftId?: string;
  /** @deprecated Do not use. Not served by the current Core API. */
  feeShare?: string;
  /** @deprecated Do not use. Not served by the current Core API. */
  apr?: string;
  /** @deprecated Do not use. Not served by the current Core API. */
  apr7d?: string;
  /** @deprecated Do not use. Not served by the current Core API. */
  apr30d?: string;
  /** @deprecated Do not use. Not served by the current Core API. */
  lpRate?: string;
  cctpAddress?: string;
  cctpV2Address?: string;
  cctpFeeShare?: string;
  cctpV2FeeShare?: string;
  /**
   * @deprecated Do not use.
   */
  yieldId?: number;
  xReserve?: XReserveDTO;
  /**
   * NEAR Intents (1Click) asset of the token. Defined when the token is listed by NEAR Intents.
   */
  nearIntents?: NearIntentsDTO;
  /**
   * LI.FI Intents route info of the token. Defined when the token is on a LI.FI Intents route
   * (as a source or a destination).
   */
  lifiIntents?: LifiIntentsDTO;
  /**
   * True when the token is the native gas token of the chain (listed under a sentinel address).
   */
  isNative?: boolean;
  /**
   * USD price of one whole token (decimal string). Only on NEAR Intents tokens with a known price.
   */
  usdPrice?: string;
  /**
   * Optional: the current Core API always returns all tokens and omits the flags,
   * in which case every token is treated as `swap: true, pool: false`.
   */
  flags?: {
    swap: boolean;
    /** @deprecated Do not use. */
    pool: boolean;
  };
}

export interface XReserveDTO {
  bridgeAddress: string;
  feeConst: string;
  feeShare: string;
  protocolAddress?: string;
}

export interface NearIntentsDTO {
  assetId: string;
}

export interface LifiIntentsDTO {
  /**
   * The LifiIntentsBridge contract on the token's chain (the spender to approve and the contract the order
   * transaction calls; on Solana the `lifi-intents-bridge` program id, nothing to approve).
   * Absent on a chain that is only a LI.FI Intents destination.
   */
  bridgeAddress?: string;
  /**
   * Destination chain symbol -> token addresses (as listed by `/token-info` on that chain) the token can be sent to.
   * Only on tokens of a chain with a `bridgeAddress` that have at least one route.
   */
  destinations?: Record<string, string[]>;
}

/**
 * @deprecated Do not use.
 */
export interface PoolInfoDTO {
  aValue: string;
  dValue: string;
  tokenBalance: string;
  vUsdBalance: string;
  totalLpAmount: string;
  accRewardPerShareP: string;
  p: number;
}

export enum MessengerKeyDTO {
  /** @deprecated Do not use. */
  ALLBRIDGE = "allbridge",
  /** @deprecated Do not use. */
  WORMHOLE = "wormhole",
  CCTP = "cctp",
  CCTP_V2 = "cctpV2",
  OFT = "oft",
  X_RESERVE = "xReserve",
  NEAR_INTENTS = "nearIntents",
  LIFI_INTENTS = "lifiIntents",
}

export type AbrPayerAvailabilityKeyDTO = (typeof MessengerKeyDTO)[keyof typeof MessengerKeyDTO];

export type AbrPayerAvailabilityTypeDTO = Partial<Record<AbrPayerAvailabilityKeyDTO, boolean>>;

export type TransferTimeDTO = Record<string, MessengerTransferTimeDTO>;

export interface TxCostAmountDTO {
  maxAmount: string;
  swap: string;
  transfer: string;
}

export type MessengerTransferTimeDTO = {
  [messenger in MessengerKeyDTO]: number | null;
};

/**
 * Bridging protocol used for a transfer.
 * Only {@link ActiveMessenger} values are supported.
 */
export enum Messenger {
  /** @deprecated Do not use. */
  ALLBRIDGE = 1,
  /** @deprecated Do not use. */
  WORMHOLE = 2,
  /**
   * Circle CCTP.
   * Route is supported when `cctpAddress` is defined on both source and destination tokens.
   */
  CCTP = 3,
  /**
   * Circle CCTP V2.
   * Route is supported when `cctpV2Address` is defined on both source and destination tokens.
   */
  CCTP_V2 = 4,
  /**
   * LayerZero OFT.
   * Route is supported when source and destination tokens have the same `oftId`
   * and `oftBridgeAddress` is defined on both chains.
   */
  OFT = 5,
  /**
   * xReserve.
   * Route is supported when `xReserve` is defined on both source and destination tokens.
   */
  X_RESERVE = 6,
  /**
   * NEAR Intents (1Click).
   * Route is supported when `nearIntents` is defined on both source and destination tokens.
   * The transfer is a plain token (or native currency) transfer to a one-shot deposit address,
   * so no approval is needed. Amounts are market-priced quotes from the Core API, not a deterministic fee:
   * see `AllbridgeCoreSdk.nearIntents`.
   */
  NEAR_INTENTS = 7,
  /**
   * LI.FI Intents (solver marketplace on the Open Intents Framework).
   * Route is supported when the source token has `lifiIntents.bridgeAddress` and lists the destination token in
   * `lifiIntents.destinations`; EVM and Solana source chains.
   * The transfer is a call of the Allbridge `LifiIntentsBridge` contract (the `lifi-intents-bridge` program on Solana)
   * built by the Core API: on EVM the source token is approved to `lifiIntents.bridgeAddress` (no approval for a native
   * token or on Solana), then the order transaction is signed.
   * Amounts are market-priced quotes from the Core API, see `AllbridgeCoreSdk.lifiIntents`.
   */
  LIFI_INTENTS = 8,
}

/**
 * @deprecated Do not use.
 */
export type LegacyMessenger = Messenger.ALLBRIDGE | Messenger.WORMHOLE;
/**
 * Messengers supported for transfers: {@link Messenger.CCTP}, {@link Messenger.CCTP_V2}, {@link Messenger.OFT}, {@link Messenger.X_RESERVE}, {@link Messenger.NEAR_INTENTS}, {@link Messenger.LIFI_INTENTS}
 */
export type ActiveMessenger = Exclude<Messenger, LegacyMessenger>;

export interface ReceiveTransactionCostRequest {
  sourceChainId: number;
  destinationChainId: number;
  messenger: Messenger;
  sourceToken?: string;
}

export interface ReceiveTransactionCostResponse {
  exchangeRate: string;
  fee: string;
  sourceNativeTokenPrice: string;
  abrExchangeRate?: string;
  adminFeeShareWithExtras?: string;
  /**
   * {@link Messenger.NEAR_INTENTS} and {@link Messenger.LIFI_INTENTS} only: the most extra gas may cost, USD
   * (decimal string). Absent when the route cannot carry extra gas.
   */
  extraGasMaxUsd?: string;
}

/**
 * NEAR Intents quote direction.
 * - `EXACT_INPUT`: `amount` is what the user sends.
 * - `EXACT_OUTPUT`: `amount` is what the user wants to receive.
 */
export type NearIntentsSwapType = "EXACT_INPUT" | "EXACT_OUTPUT";

export interface NearIntentsQuoteRequest {
  sourceChainId: number;
  sourceToken: string;
  destinationChainId: number;
  destinationToken: string;
  /**
   * Integer amount: in source token units for `EXACT_INPUT`, in destination token units for `EXACT_OUTPUT`.
   */
  amount: string;
  swapType: NearIntentsSwapType;
}

export interface NearIntentsQuoteResponse {
  /** Integer amount in source token units */
  amountIn: string;
  /** Integer amount in destination token units */
  amountOut: string;
  /** Integer amount in destination token units, the slippage floor */
  minAmountOut: string;
  /** Estimated transfer time, seconds */
  timeEstimate: number;
  /**
   * True when the server answered from its per-route quote model instead of a live 1Click quote.
   * Deposits are never estimated. Older servers omit it.
   */
  estimated: boolean;
  /** Absent on an estimated answer for a token without a catalog price */
  amountInUsd?: string;
  /** Absent on an estimated answer for a token without a catalog price */
  amountOutUsd?: string;
}

/**
 * Extra gas of a NEAR Intents deposit or a LI.FI Intents order: a second NEAR Intents deposit that delivers
 * the destination chain's native token to the same recipient.
 */
export interface IntentsExtraGasRequest {
  /**
   * Integer amount: in {@link sourceToken} units for `EXACT_INPUT` (paid on top of the main amount),
   * in destination native token units for `EXACT_OUTPUT`.
   */
  amount: string;
  /** Source chain token that pays for the gas; the main source token by default */
  sourceToken?: string;
  /** `EXACT_INPUT` by default */
  swapType?: NearIntentsSwapType;
}

export interface NearIntentsDepositRequest extends NearIntentsQuoteRequest {
  recipient: string;
  refundTo: string;
  /** All or nothing: the request fails with an `EXTRA_GAS_*` code when the gas deposit cannot be created */
  extraGas?: IntentsExtraGasRequest;
}

/**
 * One NEAR Intents deposit: the main one or the gas deposit.
 */
export interface NearIntentsDepositDetailsDTO {
  depositAddress: string;
  depositMemo?: string;
  /** Integer amount in source token units */
  amountIn: string;
  /** Integer amount in destination token units */
  amountOut: string;
  /** Integer amount in destination token units, the slippage floor */
  minAmountOut: string;
  /** ISO 8601 */
  deadline: string;
  /** ISO 8601 */
  timeWhenInactive?: string;
  /** Estimated transfer time, seconds */
  timeEstimate: number;
}

export interface NearIntentsDepositResponse extends NearIntentsDepositDetailsDTO {
  /** The gas deposit, only when requested; amounts out are in destination native token units */
  extraGas?: NearIntentsDepositDetailsDTO;
}

export interface NearIntentsSubmitDepositRequest {
  depositAddress: string;
  depositMemo?: string;
  txId: string;
}

/**
 * Error codes of the `extraGas` part of a NEAR Intents deposit or a LI.FI Intents order request (HTTP 400 bodies).
 */
export type IntentsExtraGasErrorCode =
  | "EXTRA_GAS_NOT_AVAILABLE"
  | "EXTRA_GAS_AMOUNT_TOO_LOW"
  | "EXTRA_GAS_AMOUNT_TOO_HIGH";

/**
 * Error codes of the Core API NEAR Intents endpoints (HTTP 400 and 502 bodies).
 */
export type NearIntentsErrorCode =
  | "AMOUNT_TOO_LOW"
  | "NO_LIQUIDITY"
  | "FAILED_TO_GET_QUOTE"
  | "UPSTREAM_ERROR"
  | IntentsExtraGasErrorCode;

export interface NearIntentsErrorResponse {
  code: NearIntentsErrorCode;
  message: string;
  minAmount?: string;
  minAmountUsd?: string;
  /** `EXTRA_GAS_AMOUNT_TOO_HIGH`: the most a gas deposit may cost, USD */
  maxAmountUsd?: string;
}

/**
 * LI.FI Intents quote direction.
 * - `EXACT_INPUT`: `amount` is what the user sends (the Allbridge fee included).
 * - `EXACT_OUTPUT`: `amount` is what the recipient receives.
 */
export type LifiIntentsSwapType = NearIntentsSwapType;

/**
 * The Allbridge app a LI.FI Intents transfer belongs to; sent as the `appId` of the `LifiIntentsBridge` call.
 */
export type LifiIntentsApp = "core" | "next";

export interface LifiIntentsQuoteRequest {
  sourceChainId: number;
  sourceToken: string;
  destinationChainId: number;
  destinationToken: string;
  /**
   * Integer amount: in source token units for `EXACT_INPUT`, in destination token units for `EXACT_OUTPUT`.
   */
  amount: string;
  swapType: LifiIntentsSwapType;
}

export interface LifiIntentsQuoteResponse {
  /** Integer amount in source token units the user pays, the Allbridge fee included */
  amountIn: string;
  /** Integer amount in destination token units the recipient receives */
  amountOut: string;
  /** Integer amount in source token units: the Allbridge fee, part of `amountIn` */
  fee: string;
  /** Estimated transfer time, seconds */
  timeEstimate: number;
}

export interface LifiIntentsOrderRequest extends LifiIntentsQuoteRequest {
  /** The address that signs and pays; refunds of an unfilled order go back to it */
  sender: string;
  /** The recipient on the destination chain */
  recipient: string;
  /** `core` by default */
  app?: LifiIntentsApp;
  /** All or nothing: the request fails with an `EXTRA_GAS_*` code when the gas deposit cannot be created */
  extraGas?: IntentsExtraGasRequest;
}

export interface LifiIntentsApprovalDTO {
  /** The source token to approve */
  token: string;
  /** The LifiIntentsBridge contract */
  spender: string;
  /** Integer allowance needed: `amountIn` */
  amount: string;
}

export interface LifiIntentsTransferTxDTO {
  /** The LifiIntentsBridge contract to call (the `lifi-intents-bridge` program id on Solana) */
  contractAddress: string;
  /** Integer native value to attach: `amountIn` for a native token, `"0"` otherwise (always `"0"` on Solana) */
  value: string;
  /**
   * EVM: 0x-prefixed calldata of the `bridge` / `bridgeNative` call.
   * Solana: base64 unsigned v0 transaction (fee payer = sender, a fresh blockhash)
   */
  tx: string;
}

export interface LifiIntentsOrderResponse extends LifiIntentsQuoteResponse {
  /** The escrow order id (bytes32 hex): the transfer id the explorer shows */
  orderId: string;
  /** Unix seconds: the LI.FI quote validity */
  validUntil: number;
  /** Unix seconds: the order transaction reverts after this */
  fillDeadline: number;
  /** The allowance the sender must have given before sending `tx`; absent for a native token and on a Solana source */
  approval?: LifiIntentsApprovalDTO;
  tx: LifiIntentsTransferTxDTO;
  /** The gas deposit (NEAR Intents), only when requested; amounts out are in destination native token units */
  extraGas?: NearIntentsDepositDetailsDTO;
}

/**
 * Error codes of the Core API LI.FI Intents endpoints (HTTP 400, 404 and 502 bodies).
 */
export type LifiIntentsErrorCode =
  | "PAIR_NOT_AVAILABLE"
  | "AMOUNT_TOO_LOW"
  | "AMOUNT_TOO_HIGH"
  | "NO_QUOTE"
  | "INVALID_REQUEST"
  | "UPSTREAM_ERROR"
  | IntentsExtraGasErrorCode;

export interface LifiIntentsErrorResponse {
  code: LifiIntentsErrorCode;
  message: string;
  /**
   * `AMOUNT_TOO_LOW`: the least accepted integer amount in source token units, fee included.
   * `EXTRA_GAS_AMOUNT_TOO_LOW`: the minimum of the gas deposit, integer in the paying token units
   */
  minAmount?: string;
  /** `EXTRA_GAS_AMOUNT_TOO_LOW`: the minimum of the gas deposit in USD */
  minAmountUsd?: string;
  /** `AMOUNT_TOO_HIGH`: the greatest accepted integer amount in source token units, fee included */
  maxAmount?: string;
  /** `EXTRA_GAS_AMOUNT_TOO_HIGH`: the most a gas deposit may cost, USD */
  maxAmountUsd?: string;
}

export interface GasBalanceResponse {
  gasBalance: string | null;
  status: AddressStatus;
}

export interface CheckAddressResponse {
  gasBalance: string | null;
  status: AddressStatus;
}

export interface TransferStatusResponse {
  txId: string;

  sourceChainSymbol: ChainSymbol;
  destinationChainSymbol: ChainSymbol;

  sendAmount: string;
  sendAmountFormatted: number;

  stableFee: string;
  stableFeeFormatted: number;

  sourceTokenAddress: string;
  destinationTokenAddress: string;

  originSourceTokenAddress?: string;
  originDestinationTokenAddress?: string;

  senderAddress: string;
  recipientAddress: string;

  signaturesCount: number;
  signaturesNeeded: number;

  send: BridgeTransaction;
  receive?: BridgeTransaction;

  /**
   * True when the transfer was refunded to the sender on the source chain instead of being delivered
   * (e.g. a {@link Messenger.NEAR_INTENTS} deposit refunded by NEAR Intents, or a {@link Messenger.LIFI_INTENTS}
   * order refunded by the escrow); `receive` stays absent.
   * Optional: older Core API versions may omit it.
   */
  refunded?: boolean;

  /**
   * Hash of the refund transaction on the source chain, when {@link refunded} and the refund tx is known
   * ({@link Messenger.NEAR_INTENTS} and {@link Messenger.LIFI_INTENTS} only). `null` until the Core API has indexed it, which can be a poll
   * later than `refunded`. Optional: older Core API versions omit it.
   */
  refundTxId?: string | null;

  /**
   * Amount returned to the sender, in the smallest units of the source token (like {@link sendAmount}),
   * when {@link refunded} ({@link Messenger.NEAR_INTENTS} and {@link Messenger.LIFI_INTENTS} only).
   * NEAR Intents: the deposited amount minus the refund fee, so it can differ from the quoted amount after an
   * incomplete deposit. LI.FI Intents: the order input (`amountIn` minus the Allbridge fee, which is not refunded).
   * `null` until known.
   * Optional: older Core API versions omit it.
   */
  refundedAmount?: string | null;

  /**
   * {@link refundedAmount} in source token units (like {@link sendAmountFormatted}). `null` until known.
   * Optional: older Core API versions omit it.
   */
  refundedAmountFormatted?: number | null;

  responseTime?: number;
}

export interface BridgeTransaction {
  txId: string;

  sourceChainId: number;
  destinationChainId: number;

  fee: string;
  feeFormatted: number;

  stableFee: string;
  stableFeeFormatted: number;

  amount: string;
  amountFormatted: number;
  virtualAmount: string;

  bridgeContract: string;
  sender: string;
  recipient: string;

  sourceTokenAddress: string;
  destinationTokenAddress: string;

  originSourceTokenAddress?: string;
  originDestinationTokenAddress?: string;

  hash: string;

  messenger: Messenger;

  blockTime: number;
  blockId: string;

  confirmations: number;
  confirmationsNeeded: number;

  isClaimable?: boolean;
}

/**
 * @deprecated Do not use.
 */
export type PoolInfoResponse = Record<string, PoolInfo>;
/**
 * @deprecated Do not use.
 */
export type PendingInfoResponse = Partial<Record<string, TokenPendingInfoDTO>>;
/**
 * @deprecated Do not use.
 */
export type TokenPendingInfoDTO = Record<string, PendingInfoDTO>;

/**
 * @deprecated Do not use.
 */
export interface PendingInfoDTO {
  pendingTxs: number;
  totalSentAmount: string;
}
