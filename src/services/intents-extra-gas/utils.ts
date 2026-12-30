import { Big } from "big.js";
import {
  IntentsExtraGasRequest,
  NearIntentsDepositDetailsDTO,
  NearIntentsSwapType,
} from "../../client/core-api/core-api.model";
import { AllbridgeCoreClient } from "../../client/core-api/core-client-base";
import { IntentsExtraGasNotAvailableError, InvalidGasFeePaymentOptionError, SdkError } from "../../exceptions";
import { AmountFormat, AmountFormatted, ExtraGasMaxLimits, FeePaymentMethod } from "../../models";
import { TokenWithChainDetails } from "../../tokens-info";
import { convertFloatAmountToInt, convertIntAmountToFloat } from "../../utils/calculation";
import { validateAmountDecimals, validateAmountGtZero } from "../../utils/utils";
import { ChainBridgeService } from "../bridge/models";
import { IntentsExtraGasDeposit, IntentsExtraGasQuoteParams, IntentsExtraGasTransaction } from "./models";

/**
 * Share of `extraGasMaxUsd` offered as the extra gas limit: the Core API checks the cap against the USD cost of the
 * gas deposit, so the rest leaves room for the cost of the swap itself and for a price change.
 */
const EXTRA_GAS_MAX_USD_SHARE = "0.9";

/**
 * Extra gas with its tokens found: what is paid with, what is delivered.
 * @internal
 */
export interface ResolvedExtraGas {
  /** Float amount: in {@link sourceToken} units for `EXACT_INPUT`, in {@link destinationToken} units for `EXACT_OUTPUT` */
  amount: string;
  swapType: NearIntentsSwapType;
  sourceToken: TokenWithChainDetails;
  destinationToken: TokenWithChainDetails;
}

/**
 * The native token of the chain that NEAR Intents can swap from and to, if there is one.
 */
async function findNativeToken(
  chainSymbol: string,
  api: AllbridgeCoreClient
): Promise<TokenWithChainDetails | undefined> {
  const tokens = await api.getChainTokens(chainSymbol);
  return tokens.find((token) => token.isNative && token.nearIntents);
}

async function findPayingToken(
  sourceToken: TokenWithChainDetails,
  paymentMethod: FeePaymentMethod,
  api: AllbridgeCoreClient
): Promise<TokenWithChainDetails> {
  if (paymentMethod === FeePaymentMethod.WITH_STABLECOIN) {
    if (!sourceToken.nearIntents) {
      throw new IntentsExtraGasNotAvailableError(
        `Extra gas cannot be paid with ${sourceToken.symbol} on ${sourceToken.chainSymbol}`
      );
    }
    return sourceToken;
  }
  const nativeToken = await findNativeToken(sourceToken.chainSymbol, api);
  if (!nativeToken) {
    throw new IntentsExtraGasNotAvailableError(
      `Extra gas cannot be paid with the native currency on ${sourceToken.chainSymbol}`
    );
  }
  return nativeToken;
}

/**
 * Validates the extra gas params and finds the paying token and the destination chain's native token.
 * @throws IntentsExtraGasNotAvailableError if either token is not available,
 * InvalidGasFeePaymentOptionError for {@link FeePaymentMethod.WITH_ABR}
 * @internal
 */
export async function resolveExtraGas(
  params: IntentsExtraGasQuoteParams,
  api: AllbridgeCoreClient
): Promise<ResolvedExtraGas> {
  const { amount, swapType = "EXACT_INPUT", paymentMethod = FeePaymentMethod.WITH_NATIVE_CURRENCY } = params.extraGas;
  if (paymentMethod === FeePaymentMethod.WITH_ABR) {
    throw new InvalidGasFeePaymentOptionError("Extra gas of intent transfers cannot be paid with ABR");
  }
  validateAmountGtZero(amount);
  const sourceToken = await findPayingToken(params.sourceToken, paymentMethod, api);
  const destinationToken = await findNativeToken(params.destinationToken.chainSymbol, api);
  if (!destinationToken) {
    throw new IntentsExtraGasNotAvailableError(
      `Extra gas cannot be delivered on ${params.destinationToken.chainSymbol}`
    );
  }
  validateAmountDecimals("extraGas.amount", amount, getAmountToken(swapType, sourceToken, destinationToken).decimals);
  return { amount, swapType, sourceToken, destinationToken };
}

function getAmountToken(
  swapType: NearIntentsSwapType,
  sourceToken: TokenWithChainDetails,
  destinationToken: TokenWithChainDetails
): TokenWithChainDetails {
  return swapType === "EXACT_INPUT" ? sourceToken : destinationToken;
}

/**
 * The `extraGas` field of a deposit or order request.
 * @internal
 */
export function toExtraGasRequest(extraGas: ResolvedExtraGas): IntentsExtraGasRequest {
  const { amount, swapType, sourceToken, destinationToken } = extraGas;
  return {
    amount: convertFloatAmountToInt(amount, getAmountToken(swapType, sourceToken, destinationToken).decimals).toFixed(
      0
    ),
    sourceToken: sourceToken.tokenAddress,
    swapType,
  };
}

/**
 * Maps the gas deposit of a deposit or order response.
 * @throws IntentsExtraGasNotAvailableError if the Core API ignored the requested extra gas (an older version)
 * @internal
 */
export function mapExtraGasDeposit(
  deposit: NearIntentsDepositDetailsDTO | undefined,
  extraGas: ResolvedExtraGas
): IntentsExtraGasDeposit {
  if (!deposit) {
    throw new IntentsExtraGasNotAvailableError("The Core API did not create the requested extra gas deposit");
  }
  const { sourceToken, destinationToken } = extraGas;
  return { ...mapDepositDetails(deposit, sourceToken, destinationToken), sourceToken, destinationToken };
}

/**
 * Maps the fields the main and the gas deposit have in common.
 * @internal
 */
export function mapDepositDetails(
  deposit: NearIntentsDepositDetailsDTO,
  sourceToken: TokenWithChainDetails,
  destinationToken: TokenWithChainDetails
): Omit<IntentsExtraGasDeposit, "sourceToken" | "destinationToken"> {
  return {
    depositAddress: deposit.depositAddress,
    depositMemo: deposit.depositMemo,
    amountIn: convertIntAmountToFloat(deposit.amountIn, sourceToken.decimals).toFixed(),
    amountOut: convertIntAmountToFloat(deposit.amountOut, destinationToken.decimals).toFixed(),
    minAmountOut: convertIntAmountToFloat(deposit.minAmountOut, destinationToken.decimals).toFixed(),
    deadline: new Date(deposit.deadline),
    timeWhenInactive: deposit.timeWhenInactive ? new Date(deposit.timeWhenInactive) : undefined,
    timeEstimate: deposit.timeEstimate,
  };
}

/**
 * @internal
 */
export function assertExtraGasDepositActive(deposit: IntentsExtraGasDeposit | undefined) {
  if (deposit && deposit.deadline.getTime() <= Date.now()) {
    throw new SdkError("Extra gas deposit deadline has passed, create a new deposit or order");
  }
}

/**
 * Builds the transfer that funds the gas deposit, to be sent after the main transaction.
 * `afterPendingTransaction`: the main transaction is not on chain yet (built together with it).
 * @internal
 */
export async function buildExtraGasTransaction(
  deposit: IntentsExtraGasDeposit,
  fromAccountAddress: string,
  chainBridgeService: ChainBridgeService,
  afterPendingTransaction = true
): Promise<IntentsExtraGasTransaction> {
  const rawTransaction = await chainBridgeService.buildRawTransactionTransfer({
    amount: convertFloatAmountToInt(deposit.amountIn, deposit.sourceToken.decimals).toFixed(0),
    token: deposit.sourceToken,
    fromAccountAddress,
    toAddress: deposit.depositAddress,
    memo: deposit.depositMemo,
    afterPendingTransaction,
  });
  return { rawTransaction, deposit };
}

/**
 * Extra gas limits of an intent transfer.
 * @internal
 */
export interface IntentsExtraGasLimits {
  extraGasMax: ExtraGasMaxLimits;
  gasAmountMax: AmountFormatted;
  /** Destination native currency per one source native currency */
  exchangeRate?: string;
  /** Source token per one source native currency */
  sourceNativeTokenPrice?: string;
}

/**
 * Estimates the extra gas limits from the USD cap of the Core API and the `/token-info` USD prices.
 * @returns undefined when extra gas is not available on the route: no cap, no priced native token on the destination
 * chain, or nothing to pay with
 * @internal
 */
export async function estimateExtraGasLimits(
  sourceToken: TokenWithChainDetails,
  destinationToken: TokenWithChainDetails,
  extraGasMaxUsd: string | undefined,
  api: AllbridgeCoreClient
): Promise<IntentsExtraGasLimits | undefined> {
  const capUsd = toPositiveBig(extraGasMaxUsd);
  if (!capUsd) {
    return undefined;
  }
  const destinationNative = await findNativeToken(destinationToken.chainSymbol, api);
  const destinationNativePrice = toPositiveBig(destinationNative?.usdPrice);
  if (!destinationNative || !destinationNativePrice) {
    return undefined;
  }
  const sourceNative = await findNativeToken(sourceToken.chainSymbol, api);
  const sourceNativePrice = toPositiveBig(sourceNative?.usdPrice);
  const sourceTokenPrice = toPositiveBig(sourceToken.usdPrice);

  const maxUsd = capUsd.times(EXTRA_GAS_MAX_USD_SHARE);
  const extraGasMax: ExtraGasMaxLimits = {};
  if (sourceNative && sourceNativePrice) {
    extraGasMax[FeePaymentMethod.WITH_NATIVE_CURRENCY] = usdToTokenAmount(
      maxUsd,
      sourceNativePrice,
      sourceNative.decimals
    );
  }
  if (sourceToken.nearIntents && sourceTokenPrice) {
    extraGasMax[FeePaymentMethod.WITH_STABLECOIN] = usdToTokenAmount(maxUsd, sourceTokenPrice, sourceToken.decimals);
  }
  if (Object.keys(extraGasMax).length === 0) {
    return undefined;
  }

  return {
    extraGasMax,
    gasAmountMax: usdToTokenAmount(maxUsd, destinationNativePrice, destinationNative.decimals),
    exchangeRate: sourceNativePrice?.div(destinationNativePrice).toFixed(),
    sourceNativeTokenPrice: sourceTokenPrice && sourceNativePrice?.div(sourceTokenPrice).toFixed(),
  };
}

function toPositiveBig(value: string | undefined): Big | undefined {
  return value && Number(value) > 0 ? Big(value) : undefined;
}

function usdToTokenAmount(usd: Big, price: Big, decimals: number): AmountFormatted {
  const int = convertFloatAmountToInt(usd, decimals).div(price).toFixed(0, Big.roundDown);
  return {
    [AmountFormat.INT]: int,
    [AmountFormat.FLOAT]: convertIntAmountToFloat(int, decimals).toFixed(),
  };
}
