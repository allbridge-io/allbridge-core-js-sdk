import { PublicKey } from "@solana/web3.js";
import { ContractIdString, createAddress, parseContractId } from "@stacks/transactions";
import { Address } from "@stellar/stellar-sdk";
import algosdk, { Address as AlgoAddress } from "algosdk";
import { Big, BigSource } from "big.js";
import randomBytes from "randombytes";
import { utils as TronWebUtils } from "tronweb";
import { Web3 } from "web3";
import { Chains } from "../../chains";
import { Messenger } from "../../client/core-api/core-api.model";
import { AllbridgeCoreClient } from "../../client/core-api/core-client-base";
import {
  AmountNotEnoughError,
  CCTPDoesNotSupportedError,
  ExtraGasMaxLimitExceededError,
  InvalidGasFeePaymentOptionError,
  OFTDoesNotSupportedError,
  SdkError,
} from "../../exceptions";
import {
  AmountFormat,
  ChainType,
  ExtraGasMaxLimitResponse,
  ExtraGasMaxLimits,
  FeePaymentMethod,
  GasFeeOptions,
  SwapParams,
} from "../../models";
import { ChainDetailsMap, TokenWithChainDetails } from "../../tokens-info";
import { convertAmountPrecision, convertFloatAmountToInt, convertIntAmountToFloat } from "../../utils/calculation";
import { assertNever } from "../../utils/utils";
import { estimateExtraGasLimits } from "../intents-extra-gas/utils";
import { lifiIntentsNotABridgeContractError } from "../lifi-intents/utils";
import { nearIntentsNotABridgeContractError } from "../near-intents/utils";
import {
  SendParams,
  TxSendParams,
  TxSendParamsAlg,
  TxSendParamsEvm,
  TxSendParamsSol,
  TxSendParamsSrb,
  TxSendParamsStx,
  TxSendParamsSui,
  TxSendParamsTrx,
  TxSwapParams,
  TxSwapParamsEvm,
  TxSwapParamsSol,
  TxSwapParamsSrb,
  TxSwapParamsSui,
  TxSwapParamsTrx,
} from "./models";

// 1. OVERLOADS
export function formatAddress(address: string, from: ChainType, to: ChainType.EVM | ChainType.SUI): string;
export function formatAddress(address: string, from: ChainType, to: ChainType.TRX): Buffer;
export function formatAddress(address: string, from: ChainType, to: ChainType.SOLANA | ChainType.SRB): number[];
export function formatAddress(address: string, from: ChainType, to: ChainType): string | number[] | Buffer;

// 2. COMMON Realization
export function formatAddress(address: string, from: ChainType, to: ChainType): string | number[] | Buffer {
  let buffer: Buffer;
  switch (from) {
    case ChainType.EVM: {
      buffer = evmAddressToBuffer32(address);
      break;
    }
    case ChainType.SOLANA: {
      buffer = new PublicKey(address).toBuffer();
      break;
    }
    case ChainType.TRX: {
      buffer = tronAddressToBuffer32(address);
      break;
    }
    case ChainType.SRB: {
      buffer = Buffer.from(new Address(address).toBuffer());
      break;
    }
    case ChainType.SUI: {
      buffer = evmAddressToBuffer32(address);
      break;
    }
    case ChainType.ALG: {
      buffer = algAddressToBuffer32(address);
      break;
    }
    case ChainType.STX: {
      buffer = stxAddressToBuffer32(address);
      break;
    }
  }

  switch (to) {
    case ChainType.EVM: {
      return "0x" + buffer.toString("hex");
    }
    case ChainType.SOLANA: {
      return Array.from(buffer);
    }
    case ChainType.TRX: {
      return buffer;
    }
    case ChainType.SRB: {
      return buffer.toJSON().data;
    }
    case ChainType.SUI: {
      return "0x" + buffer.toString("hex");
    }
    case ChainType.ALG: {
      return buffer;
    }
    case ChainType.STX: {
      return buffer;
    }
  }
}

export function normalizeSuiHex(hex: string): string {
  return hex.replace(/^0x/i, "");
}

export function hexToBuffer(hex: string): Buffer {
  return Buffer.from(hex.replace(/^0x/i, ""), "hex");
}

export function evmAddressToBuffer32(address: string): Buffer {
  const length = 32;
  const buff = hexToBuffer(address);
  return Buffer.concat([Buffer.alloc(length - buff.length, 0), buff], length);
}

export function algAddressToBuffer32(address: string): Buffer {
  if (algosdk.isValidAddress(address)) {
    return Buffer.from(AlgoAddress.fromString(address).publicKey);
  }

  if (/^\d+$/.test(address)) {
    let hex = BigInt(address).toString(16);
    hex = hex.padStart(64, "0");
    return Buffer.from(hex, "hex");
  }
  throw new SdkError(`Unexpected Alg address: ${address}`);
}

export function stxAddressToBuffer32(address: string): Buffer {
  if (address.includes(".")) {
    const [addr, name] = parseContractId(address as ContractIdString);
    if (!addr || !name) {
      throw new SdkError(`Unexpected Alg address: ${address}`);
    }
    const hashBytes = Buffer.from(createAddress(addr).hash160, "hex");
    const hash = Web3.utils.keccak256(Buffer.concat([hashBytes, Buffer.from(name)]));
    return hexToBuffer(hash);
  }

  const hashBytes = Buffer.from(createAddress(address).hash160, "hex");
  return bufferToSize(hashBytes, 32);
}

export function tronAddressToBuffer32(address: string): Buffer {
  const ethAddress = tronAddressToEthAddress(address);
  const buffer = hexToBuffer(ethAddress);
  return bufferToSize(buffer, 32);
}

export function tronAddressToEthAddress(address: string): string {
  const bytes = TronWebUtils.crypto.decodeBase58Address(address);
  if (!bytes) return "";
  return TronWebUtils.bytes.byteArray2hexStr(bytes).replace(/^41/, "0x");
}

export function bufferToSize(buffer: Buffer, size: number): Buffer {
  if (buffer.length >= size) {
    return buffer;
  }
  const result = Buffer.alloc(size, 0);
  buffer.copy(result, size - buffer.length);
  return result;
}

export function getTokenByTokenAddress(
  chainDetailsMap: ChainDetailsMap,
  chainSymbol: string,
  tokenAddress: string
): TokenWithChainDetails {
  const chainDetail = chainDetailsMap[chainSymbol];
  if (!chainDetail) {
    throw new SdkError("Cannot find chain detail for " + chainSymbol);
  }
  const token = chainDetail.tokens.find((value) => value.tokenAddress.toUpperCase() === tokenAddress.toUpperCase());
  if (!token) {
    throw new SdkError("Cannot find token info about token " + tokenAddress + " on chain " + chainSymbol);
  }
  return token;
}

export function getNonce(): Buffer {
  return randomBytes(32);
}

export function getNonceBigInt(): bigint {
  const bigint = randomBytes(32).readBigInt64BE();
  if (bigint < 0) {
    return bigint * -1n;
  }
  return bigint;
}

// 1. OVERLOADS
/** @deprecated Do not use. */
export function prepareTxSwapParams(
  bridgeChainType: ChainType.EVM | ChainType.SUI,
  params: SwapParams
): TxSwapParamsEvm | TxSwapParamsSui;
/** @deprecated Do not use. */
export function prepareTxSwapParams(bridgeChainType: ChainType.TRX, params: SwapParams): TxSwapParamsTrx;
/** @deprecated Do not use. */
export function prepareTxSwapParams(
  bridgeChainType: ChainType.SOLANA | ChainType.SRB,
  params: SwapParams
): TxSwapParamsSol | TxSwapParamsSrb;
/** @deprecated Do not use. */
export function prepareTxSwapParams(bridgeChainType: ChainType, params: SwapParams): TxSwapParams;

// 2. COMMON Realization
/** @deprecated Do not use. */
export function prepareTxSwapParams(bridgeChainType: ChainType, params: SwapParams): TxSwapParams {
  const txSwapParams = {} as TxSwapParams;
  const sourceToken = params.sourceToken;
  txSwapParams.amount = convertFloatAmountToInt(params.amount, sourceToken.decimals).toFixed();
  txSwapParams.contractAddress = sourceToken.bridgeAddress;
  txSwapParams.fromAccountAddress = params.fromAccountAddress;
  switch (bridgeChainType) {
    case ChainType.SUI: {
      if (!sourceToken.originTokenAddress) {
        throw new SdkError("SUI sourceToken must contain 'originTokenAddress'");
      }
      txSwapParams.fromTokenAddress = sourceToken.originTokenAddress;
      break;
    }
    case ChainType.ALG: {
      txSwapParams.fromTokenAddress = sourceToken.tokenAddress;
      break;
    }
    default: {
      txSwapParams.fromTokenAddress = formatAddress(sourceToken.tokenAddress, bridgeChainType, bridgeChainType);
    }
  }
  txSwapParams.toAccountAddress = params.toAccountAddress;
  switch (bridgeChainType) {
    case ChainType.SUI: {
      if (!params.destinationToken.originTokenAddress) {
        throw new SdkError("SUI destinationToken must contain 'originTokenAddress'");
      }
      txSwapParams.toTokenAddress = params.destinationToken.originTokenAddress;
      break;
    }
    case ChainType.ALG: {
      txSwapParams.toTokenAddress = params.destinationToken.tokenAddress;
      break;
    }
    default: {
      txSwapParams.toTokenAddress = formatAddress(
        params.destinationToken.tokenAddress,
        bridgeChainType,
        bridgeChainType
      );
    }
  }
  txSwapParams.minimumReceiveAmount = params.minimumReceiveAmount
    ? convertFloatAmountToInt(params.minimumReceiveAmount, params.destinationToken.decimals).toFixed()
    : "0";
  return txSwapParams;
}

// 1. OVERLOADS
export function prepareTxSendParams(
  bridgeChainType: ChainType.EVM | ChainType.SUI,
  params: SendParams,
  api: AllbridgeCoreClient
): Promise<TxSendParamsEvm | TxSendParamsSui>;
export function prepareTxSendParams(
  bridgeChainType: ChainType.TRX,
  params: SendParams,
  api: AllbridgeCoreClient
): Promise<TxSendParamsTrx>;
export function prepareTxSendParams(
  bridgeChainType: ChainType.ALG,
  params: SendParams,
  api: AllbridgeCoreClient
): Promise<TxSendParamsAlg>;
export function prepareTxSendParams(
  bridgeChainType: ChainType.STX,
  params: SendParams,
  api: AllbridgeCoreClient
): Promise<TxSendParamsStx>;
export function prepareTxSendParams(
  bridgeChainType: ChainType.SOLANA | ChainType.SRB,
  params: SendParams,
  api: AllbridgeCoreClient
): Promise<TxSendParamsSol | TxSendParamsSrb>;
export function prepareTxSendParams(
  bridgeChainType: ChainType,
  params: SendParams,
  api: AllbridgeCoreClient
): Promise<TxSendParams>;

// 2. COMMON Realization
export async function prepareTxSendParams(
  bridgeChainType: ChainType,
  params: SendParams,
  api: AllbridgeCoreClient
): Promise<TxSendParams> {
  const txSendParams = {} as TxSendParams;

  txSendParams.fromChainId = params.sourceToken.allbridgeChainId;
  txSendParams.fromChainSymbol = params.sourceToken.chainSymbol;
  const toChainType = Chains.getChainProperty(params.destinationToken.chainSymbol).chainType;
  if (bridgeChainType === ChainType.SUI) {
    if (!params.sourceToken.originTokenAddress) {
      throw new SdkError("SUI token must contain 'originTokenAddress'");
    }
    txSendParams.fromTokenAddress = params.sourceToken.originTokenAddress;
  } else {
    txSendParams.fromTokenAddress = params.sourceToken.tokenAddress;
  }

  txSendParams.toChainId = params.destinationToken.allbridgeChainId;
  txSendParams.toTokenAddress = params.destinationToken.tokenAddress;

  txSendParams.gasFeePaymentMethod = params.gasFeePaymentMethod ?? FeePaymentMethod.WITH_NATIVE_CURRENCY;
  if (txSendParams.gasFeePaymentMethod === FeePaymentMethod.WITH_ABR) {
    if (!params.sourceToken.abrPayer) {
      throw new SdkError("Source token must contain 'abrPayer' for ABR payment method");
    }
  }

  const sourceToken = params.sourceToken;

  switch (params.messenger) {
    case Messenger.CCTP:
      if (!sourceToken.cctpAddress || !params.destinationToken.cctpAddress) {
        throw new CCTPDoesNotSupportedError("Such route does not support CCTP protocol");
      }
      txSendParams.contractAddress = sourceToken.cctpAddress;
      break;
    case Messenger.CCTP_V2:
      if (!sourceToken.cctpV2Address || !params.destinationToken.cctpV2Address) {
        throw new CCTPDoesNotSupportedError("Such route does not support CCTP V2 protocol");
      }
      txSendParams.contractAddress = sourceToken.cctpV2Address;

      break;
    case Messenger.OFT:
      if (
        !sourceToken.oftBridgeAddress ||
        !params.destinationToken.oftBridgeAddress ||
        sourceToken.oftId !== params.destinationToken.oftId
      ) {
        throw new OFTDoesNotSupportedError("Such route does not support OFT protocol");
      }
      txSendParams.contractAddress = sourceToken.oftBridgeAddress;
      break;
    case Messenger.X_RESERVE:
      if (!sourceToken.xReserve?.bridgeAddress || !params.destinationToken.xReserve) {
        throw new SdkError("Such route does not support xReserve protocol");
      }
      txSendParams.contractAddress = sourceToken.xReserve.bridgeAddress;
      break;
    case Messenger.NEAR_INTENTS:
      throw nearIntentsNotABridgeContractError();
    case Messenger.LIFI_INTENTS:
      throw lifiIntentsNotABridgeContractError();
    case Messenger.ALLBRIDGE:
    case Messenger.WORMHOLE:
      txSendParams.contractAddress = sourceToken.bridgeAddress;
      break;
  }

  txSendParams.messenger = params.messenger;
  txSendParams.fromAccountAddress = params.fromAccountAddress;
  txSendParams.amount = convertFloatAmountToInt(params.amount, sourceToken.decimals).toFixed();

  //Fee
  let { fee, feeFormat } = params;
  if (!fee) {
    const gasFeeOptions = await getGasFeeOptions(
      params.sourceToken,
      txSendParams.toChainId,
      txSendParams.messenger,
      api
    );

    const gasFeeOption = gasFeeOptions[txSendParams.gasFeePaymentMethod];
    if (!gasFeeOption) {
      throw new InvalidGasFeePaymentOptionError();
    }
    fee = gasFeeOption[AmountFormat.INT];
    feeFormat = AmountFormat.INT;
  }
  if (feeFormat == AmountFormat.FLOAT) {
    switch (txSendParams.gasFeePaymentMethod) {
      case FeePaymentMethod.WITH_NATIVE_CURRENCY:
        txSendParams.fee = convertFloatAmountToInt(fee, Chains.getChainDecimalsByType(sourceToken.chainType)).toFixed(
          0
        );
        break;
      case FeePaymentMethod.WITH_STABLECOIN:
        txSendParams.fee = convertFloatAmountToInt(fee, sourceToken.decimals).toFixed(0);
        break;
      case FeePaymentMethod.WITH_ABR:
        if (!sourceToken.abrPayer) {
          throw new SdkError("Source token must contain 'abrPayer' for ABR payment method");
        }
        txSendParams.fee = convertFloatAmountToInt(fee, sourceToken.abrPayer.abrToken.decimals).toFixed(0);
        break;
      default: {
        return assertNever(txSendParams.gasFeePaymentMethod, "Unhandled FeePaymentMethod");
      }
    }
  } else {
    txSendParams.fee = fee;
  }

  //ExtraGas
  const { extraGas, extraGasFormat } = params;
  if (extraGas && +extraGas > 0) {
    const extraGasLimits = await getExtraGasMaxLimits(
      sourceToken,
      params.destinationToken,
      txSendParams.messenger,
      api
    );

    let extraGasDecimals: number;
    let extraGasDestRate: Big;
    switch (txSendParams.gasFeePaymentMethod) {
      case FeePaymentMethod.WITH_NATIVE_CURRENCY:
        extraGasDecimals = Chains.getChainDecimalsByType(sourceToken.chainType);
        extraGasDestRate = Big(extraGasLimits.exchangeRate);
        break;
      case FeePaymentMethod.WITH_STABLECOIN:
        extraGasDecimals = sourceToken.decimals;
        extraGasDestRate = Big(extraGasLimits.exchangeRate).div(extraGasLimits.sourceNativeTokenPrice);
        break;
      case FeePaymentMethod.WITH_ABR:
        if (!sourceToken.abrPayer) {
          throw new SdkError("Source token must contain 'abrPayer' for ABR payment method");
        }
        if (!extraGasLimits.abrExchangeRate) {
          throw new SdkError("Cannot transfer WITH_ABR option");
        }
        extraGasDecimals = sourceToken.abrPayer.abrToken.decimals;
        extraGasDestRate = Big(extraGasLimits.exchangeRate).div(extraGasLimits.abrExchangeRate);
        break;
      default: {
        return assertNever(txSendParams.gasFeePaymentMethod, "Unhandled FeePaymentMethod");
      }
    }

    switch (extraGasFormat ?? AmountFormat.INT) {
      case AmountFormat.FLOAT: {
        txSendParams.extraGas = convertFloatAmountToInt(extraGas, extraGasDecimals).toFixed(0);

        const extraGasDestFloat = extraGasDestRate.mul(extraGas);
        txSendParams.extraGasDest = convertFloatAmountToInt(
          extraGasDestFloat,
          Chains.getChainDecimalsByType(params.destinationToken.chainType)
        ).toFixed(0, Big.roundDown);
        break;
      }
      case AmountFormat.INT: {
        txSendParams.extraGas = extraGas;

        const extraGasFloat = convertIntAmountToFloat(
          txSendParams.extraGas,
          Chains.getChainDecimalsByType(sourceToken.chainType)
        );
        const extraGasDestFloat = extraGasDestRate.mul(extraGasFloat);
        txSendParams.extraGasDest = convertFloatAmountToInt(
          extraGasDestFloat,
          Chains.getChainDecimalsByType(params.destinationToken.chainType)
        ).toFixed(0, Big.roundDown);
        break;
      }
    }
    validateExtraGasNotExceeded(txSendParams.extraGas, txSendParams.gasFeePaymentMethod, extraGasLimits);
  }

  if (![ChainType.SUI, ChainType.ALG].includes(bridgeChainType)) {
    txSendParams.fromTokenAddress = formatAddress(txSendParams.fromTokenAddress, bridgeChainType, bridgeChainType);
  }
  txSendParams.toAccountAddress = formatAddress(params.toAccountAddress, toChainType, bridgeChainType);
  txSendParams.toTokenAddress = formatAddress(txSendParams.toTokenAddress, toChainType, bridgeChainType);

  switch (txSendParams.gasFeePaymentMethod) {
    case FeePaymentMethod.WITH_NATIVE_CURRENCY:
      break;
    case FeePaymentMethod.WITH_STABLECOIN:
      validateAmountEnough(
        txSendParams.amount,
        sourceToken.decimals,
        sourceToken.symbol,
        txSendParams.fee,
        txSendParams.extraGas
      );
      break;
    case FeePaymentMethod.WITH_ABR: {
      const { abrExchangeRate } = await api.getReceiveTransactionCost({
        sourceChainId: txSendParams.fromChainId,
        destinationChainId: txSendParams.toChainId,
        messenger: txSendParams.messenger,
        sourceToken: params.sourceToken.tokenAddress,
      });
      txSendParams.abrExchangeRate = abrExchangeRate;
      break;
    }
    default:
      return assertNever(txSendParams.gasFeePaymentMethod, "Unhandled FeePaymentMethod");
  }
  return txSendParams;
}

function validateAmountEnough(
  amountInt: BigSource,
  decimals: number,
  symbol: string,
  feeInt: BigSource,
  extraGasInt: BigSource | undefined
) {
  const amountTotal = Big(amountInt)
    .minus(feeInt)
    .minus(extraGasInt ?? 0);
  if (amountTotal.lte(0)) {
    throw new AmountNotEnoughError(
      `Amount not enough to pay fee, ${convertIntAmountToFloat(
        Big(amountTotal).minus(1).neg(),
        decimals
      ).toFixed()} ${symbol} is missing`
    );
  }
}

export async function getGasFeeOptions(
  sourceChainToken: TokenWithChainDetails,
  destinationAllbridgeChainId: number,
  messenger: Messenger,
  api: AllbridgeCoreClient
): Promise<GasFeeOptions> {
  const transactionCostResponse = await api.getReceiveTransactionCost({
    sourceChainId: sourceChainToken.allbridgeChainId,
    destinationChainId: destinationAllbridgeChainId,
    messenger,
    sourceToken: sourceChainToken.tokenAddress,
  });

  const gasFeeOptions: GasFeeOptions = {
    [FeePaymentMethod.WITH_NATIVE_CURRENCY]: {
      [AmountFormat.INT]: transactionCostResponse.fee,
      [AmountFormat.FLOAT]: convertIntAmountToFloat(
        transactionCostResponse.fee,
        Chains.getChainDecimalsByType(sourceChainToken.chainType)
      ).toFixed(),
    },
    adminFeeShareWithExtras: transactionCostResponse.adminFeeShareWithExtras,
  };

  if (transactionCostResponse.sourceNativeTokenPrice) {
    const gasFeeIntWithStables = convertAmountPrecision(
      new Big(transactionCostResponse.fee).mul(transactionCostResponse.sourceNativeTokenPrice),
      Chains.getChainDecimalsByType(sourceChainToken.chainType),
      sourceChainToken.decimals
    ).toFixed(0, Big.roundUp);
    gasFeeOptions[FeePaymentMethod.WITH_STABLECOIN] = {
      [AmountFormat.INT]: gasFeeIntWithStables,
      [AmountFormat.FLOAT]: convertIntAmountToFloat(gasFeeIntWithStables, sourceChainToken.decimals).toFixed(),
    };
  }

  if (
    transactionCostResponse.abrExchangeRate &&
    sourceChainToken.abrPayer &&
    sourceChainToken.abrPayer.payerAvailability[messenger]
  ) {
    const gasFeeIntWithStables = convertAmountPrecision(
      new Big(transactionCostResponse.fee).mul(transactionCostResponse.abrExchangeRate),
      Chains.getChainDecimalsByType(sourceChainToken.chainType),
      sourceChainToken.abrPayer.abrToken.decimals
    ).toFixed(0, Big.roundUp);
    gasFeeOptions[FeePaymentMethod.WITH_ABR] = {
      [AmountFormat.INT]: gasFeeIntWithStables,
      [AmountFormat.FLOAT]: convertIntAmountToFloat(
        gasFeeIntWithStables,
        sourceChainToken.abrPayer.abrToken.decimals
      ).toFixed(),
    };
  }

  return gasFeeOptions;
}

function validateExtraGasNotExceeded(
  extraGasInt: string,
  gasFeePaymentMethod: FeePaymentMethod,
  extraGasLimits: ExtraGasMaxLimitResponse
) {
  const extraGasMaxLimit = extraGasLimits.extraGasMax[gasFeePaymentMethod];
  if (!extraGasMaxLimit) {
    throw new InvalidGasFeePaymentOptionError(`Impossible to pay extra gas by '${gasFeePaymentMethod}' payment method`);
  }
  const extraGasMaxIntLimit = extraGasMaxLimit[AmountFormat.INT];
  if (Big(extraGasInt).gt(extraGasMaxIntLimit)) {
    throw new ExtraGasMaxLimitExceededError(
      `Extra gas ${extraGasInt} in int format, exceeded limit ${extraGasMaxIntLimit} for '${gasFeePaymentMethod}' payment method`
    );
  }
}

export async function getExtraGasMaxLimits(
  sourceChainToken: TokenWithChainDetails,
  destinationChainToken: TokenWithChainDetails,
  messenger: Messenger,
  api: AllbridgeCoreClient
): Promise<ExtraGasMaxLimitResponse> {
  const extraGasMaxLimits: ExtraGasMaxLimits = {};
  const transactionCostResponse = await api.getReceiveTransactionCost({
    sourceChainId: sourceChainToken.allbridgeChainId,
    destinationChainId: destinationChainToken.allbridgeChainId,
    messenger,
    sourceToken: sourceChainToken.tokenAddress,
  });

  const transfer = {
    [AmountFormat.INT]: destinationChainToken.txCostAmount.transfer,
    [AmountFormat.FLOAT]: convertIntAmountToFloat(
      destinationChainToken.txCostAmount.transfer,
      Chains.getChainDecimalsByType(destinationChainToken.chainType)
    ).toFixed(),
  };
  const swap = {
    [AmountFormat.INT]: destinationChainToken.txCostAmount.swap,
    [AmountFormat.FLOAT]: convertIntAmountToFloat(
      destinationChainToken.txCostAmount.swap,
      Chains.getChainDecimalsByType(destinationChainToken.chainType)
    ).toFixed(),
  };

  if (
    messenger === Messenger.X_RESERVE ||
    messenger === Messenger.NEAR_INTENTS ||
    messenger === Messenger.LIFI_INTENTS
  ) {
    const getZeroAmountFormatted = () => ({
      [AmountFormat.INT]: "0",
      [AmountFormat.FLOAT]: "0",
    });

    const intentsLimits =
      messenger === Messenger.X_RESERVE
        ? undefined
        : await estimateExtraGasLimits(
            sourceChainToken,
            destinationChainToken,
            transactionCostResponse.extraGasMaxUsd,
            api
          );

    return {
      extraGasMax: intentsLimits?.extraGasMax ?? {
        [FeePaymentMethod.WITH_NATIVE_CURRENCY]: getZeroAmountFormatted(),
      },
      destinationChain: {
        // not capped by txCostAmount.maxAmount: that is the relayer's limit of the bridge messengers
        gasAmountMax: intentsLimits?.gasAmountMax ?? getZeroAmountFormatted(),
        swap: swap,
        transfer: transfer,
      },
      exchangeRate: intentsLimits?.exchangeRate ?? transactionCostResponse.exchangeRate,
      sourceNativeTokenPrice: intentsLimits?.sourceNativeTokenPrice ?? transactionCostResponse.sourceNativeTokenPrice,
    };
  }

  const maxAmount = destinationChainToken.txCostAmount.maxAmount;
  const maxAmountFloat = convertIntAmountToFloat(
    maxAmount,
    Chains.getChainDecimalsByType(destinationChainToken.chainType)
  ).toFixed();
  const maxAmountFloatInSourceNative = Big(maxAmountFloat)
    .div(transactionCostResponse.exchangeRate)
    .toFixed(Chains.getChainDecimalsByType(sourceChainToken.chainType), Big.roundDown);
  const maxAmountInSourceNative = convertFloatAmountToInt(
    maxAmountFloatInSourceNative,
    Chains.getChainDecimalsByType(sourceChainToken.chainType)
  ).toFixed(0);
  extraGasMaxLimits[FeePaymentMethod.WITH_NATIVE_CURRENCY] = {
    [AmountFormat.INT]: maxAmountInSourceNative,
    [AmountFormat.FLOAT]: maxAmountFloatInSourceNative,
  };

  if (transactionCostResponse.sourceNativeTokenPrice) {
    const maxAmountFloatInStable = Big(maxAmountFloatInSourceNative)
      .mul(transactionCostResponse.sourceNativeTokenPrice)
      .toFixed(sourceChainToken.decimals, Big.roundDown);
    extraGasMaxLimits[FeePaymentMethod.WITH_STABLECOIN] = {
      [AmountFormat.INT]: convertFloatAmountToInt(maxAmountFloatInStable, sourceChainToken.decimals).toFixed(0),
      [AmountFormat.FLOAT]: maxAmountFloatInStable,
    };
  }

  let abrAvailable;
  if (
    transactionCostResponse.abrExchangeRate &&
    sourceChainToken.abrPayer &&
    sourceChainToken.abrPayer.payerAvailability[messenger]
  ) {
    abrAvailable = true;
    const maxAmountFloatInStable = Big(maxAmountFloatInSourceNative)
      .mul(transactionCostResponse.abrExchangeRate)
      .toFixed(sourceChainToken.abrPayer.abrToken.decimals, Big.roundDown);
    extraGasMaxLimits[FeePaymentMethod.WITH_ABR] = {
      [AmountFormat.INT]: convertFloatAmountToInt(
        maxAmountFloatInStable,
        sourceChainToken.abrPayer.abrToken.decimals
      ).toFixed(0),
      [AmountFormat.FLOAT]: maxAmountFloatInStable,
    };
  }

  return {
    extraGasMax: extraGasMaxLimits,
    destinationChain: {
      gasAmountMax: {
        [AmountFormat.INT]: maxAmount,
        [AmountFormat.FLOAT]: maxAmountFloat,
      },
      swap: swap,
      transfer: transfer,
    },
    exchangeRate: transactionCostResponse.exchangeRate,
    abrExchangeRate: abrAvailable ? transactionCostResponse.abrExchangeRate : undefined,
    sourceNativeTokenPrice: transactionCostResponse.sourceNativeTokenPrice,
  };
}

export function isSendParams(params: SwapParams | SendParams): params is SendParams {
  return params.sourceToken.chainSymbol !== params.destinationToken.chainSymbol;
}
