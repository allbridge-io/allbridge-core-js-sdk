import { SuiGrpcClient } from "@mysten/sui/grpc";
import { coinWithBalance, Transaction, TransactionResult } from "@mysten/sui/transactions";
import { SUI_CLOCK_OBJECT_ID } from "@mysten/sui/utils";
import { Big } from "big.js";
import { AllbridgeCoreClient } from "../../../client/core-api/core-client-base";
import { AllbridgeCoreSdkOptions } from "../../../index";
import {
  ChainSymbol,
  ChainType,
  FeePaymentMethod,
  Messenger,
  OFTDoesNotSupportedError,
  RawSuiTransaction,
  SdkError,
  SwapParams,
  TransactionResponse,
} from "../../../models";
import { SuiAddresses } from "../../../tokens-info";
import { assertNever } from "../../../utils/utils";
import { NodeRpcUrlsConfig } from "../../index";
import { lifiIntentsNotABridgeContractError } from "../../lifi-intents/utils";
import { setAddress } from "../../models/sui/bridge";
import { swap, swapAndBridge, swapAndBridgeWormhole } from "../../models/sui/bridge/bridge-interface/functions";
import { setAddress as setCctpAddress } from "../../models/sui/cctp-bridge";
import { bridge } from "../../models/sui/cctp-bridge/cctp-bridge-interface/functions";
import { setAddress as setUtilsAddress } from "../../models/sui/utils";
import { fromHex } from "../../models/sui/utils/bytes32/functions";
import { nearIntentsNotABridgeContractError } from "../../near-intents/utils";
import { createSuiClient, SuiCoin } from "../../utils/sui/client";
import { fetchAllPagesRecursive } from "../../utils/sui/paginated";
import { getCctpSolTokenRecipientAddress } from "../get-cctp-sol-token-recipient-address";
import { ChainBridgeService, SendParams, TxSendParamsSui, TxSwapParamsSui, TxTransferParams } from "../models";
import { getNonceBigInt, normalizeSuiHex, prepareTxSendParams, prepareTxSwapParams } from "../utils";

export class SuiBridgeService extends ChainBridgeService {
  chainType: ChainType.SUI = ChainType.SUI;
  chainSymbol: ChainSymbol.SUI = ChainSymbol.SUI;

  private readonly client: SuiGrpcClient;

  constructor(
    private nodeRpcUrlsConfig: NodeRpcUrlsConfig,
    readonly params: AllbridgeCoreSdkOptions,
    public api: AllbridgeCoreClient
  ) {
    super();
    this.client = createSuiClient(nodeRpcUrlsConfig.getNodeRpcUrl(this.chainSymbol), params.suiIsTestnet);
  }

  send(): Promise<TransactionResponse> {
    throw new SdkError("Method send not implemented.");
  }

  /**
   * Builds a coin transfer of `amount` to `params.toAddress`: SUI split from the gas coin when `token.isNative`,
   * otherwise a coin of the `token.originTokenAddress` type taken from the sender's coins.
   * Used for `Messenger.NEAR_INTENTS` deposits.
   * With `params.afterPendingTransaction` the coins are not picked now (the pending transaction would change them):
   * the JSON keeps the `CoinWithBalance` intent, which `Transaction.from(json)` resolves when it is built to be signed.
   * @returns the transaction JSON
   */
  async buildRawTransactionTransfer(params: TxTransferParams): Promise<RawSuiTransaction> {
    const { amount, token, fromAccountAddress, toAddress, afterPendingTransaction } = params;
    let coinType: string | undefined;
    if (!token.isNative) {
      coinType = token.originTokenAddress;
      if (!coinType) {
        throw new SdkError("SUI token must contain 'originTokenAddress'");
      }
    }
    const tx = new Transaction();
    tx.setSender(fromAccountAddress);
    const coin = coinWithBalance(coinType ? { balance: BigInt(amount), type: coinType } : { balance: BigInt(amount) });
    tx.transferObjects([coin], toAddress);
    return await tx.toJSON({
      client: this.client,
      ...(afterPendingTransaction && { supportedIntents: ["CoinWithBalance"] }),
    });
  }

  /** @deprecated Do not use. */
  async buildRawTransactionSwap(params: SwapParams): Promise<RawSuiTransaction> {
    const suiAddresses = params.sourceToken.suiAddresses;
    if (!suiAddresses) {
      throw new SdkError("SUI token must contain 'suiAddresses'");
    }
    setAddress(suiAddresses.bridgeAddress, suiAddresses.bridgeAddressOrigin);

    const txSwapParams = prepareTxSwapParams(this.chainType, params);
    return await this.buildRawTransactionSwapFromParams(txSwapParams, suiAddresses);
  }

  private async buildRawTransactionSwapFromParams(
    params: TxSwapParamsSui,
    suiAddresses: SuiAddresses
  ): Promise<RawSuiTransaction> {
    const { amount, fromAccountAddress, fromTokenAddress, toTokenAddress, minimumReceiveAmount } = params;

    const tx = new Transaction();
    tx.setSender(fromAccountAddress);

    const args = {
      bridge: suiAddresses.bridgeObjectAddress,
      coin: coinWithBalance({ balance: BigInt(amount), type: fromTokenAddress }),
      receiveAmountMin: BigInt(minimumReceiveAmount),
    };
    const swapResult = swap(tx, [fromTokenAddress, toTokenAddress], args);

    const coins: SuiCoin[] = await fetchAllPagesRecursive((cursor: string | null | undefined) =>
      this.client.core.listCoins({
        owner: params.toAccountAddress,
        coinType: toTokenAddress,
        cursor,
      })
    );
    if (coins.length === 0 || !coins[0]) {
      tx.transferObjects([swapResult], params.toAccountAddress);
    } else {
      tx.mergeCoins(coins[0].objectId, [swapResult]);
    }
    return await tx.toJSON({ client: this.client });
  }

  async buildRawTransactionSendFromCustomTx(
    baseTx: string | Uint8Array | Transaction,
    inputCoin: TransactionResult,
    params: SendParams
  ): Promise<RawSuiTransaction> {
    const transaction = Transaction.from(baseTx);
    return this.buildRawTransactionSendFromTx(params, transaction, inputCoin);
  }

  async buildRawTransactionSend(params: SendParams): Promise<RawSuiTransaction> {
    return this.buildRawTransactionSendFromTx(params, new Transaction());
  }

  private async buildRawTransactionSendFromTx(
    params: SendParams,
    tx: Transaction,
    inputCoin?: TransactionResult
  ): Promise<RawSuiTransaction> {
    const txSendParams = await prepareTxSendParams(this.chainType, params, this.api);
    const { messenger } = txSendParams;

    const suiAddresses = params.sourceToken.suiAddresses;
    if (!suiAddresses) {
      throw new SdkError("SUI token must contain 'suiAddresses'");
    }
    setAddress(suiAddresses.bridgeAddress, suiAddresses.bridgeAddressOrigin);
    setUtilsAddress(suiAddresses.utilsAddress);

    switch (messenger) {
      case Messenger.ALLBRIDGE:
        return this.buildRawTransactionAllbridgeSend(txSendParams, suiAddresses, tx, inputCoin);
      case Messenger.WORMHOLE:
        return this.buildRawTransactionWormholeSend(txSendParams, suiAddresses, tx, inputCoin);
      case Messenger.CCTP:
      case Messenger.CCTP_V2:
        return this.buildRawTransactionCctpSend(params, txSendParams, suiAddresses, tx, inputCoin);
      case Messenger.X_RESERVE:
        throw new SdkError("Messenger xReserve is not supported for SUI bridge");
      case Messenger.OFT:
        throw new OFTDoesNotSupportedError("Messenger OFT is not supported yet.");
      case Messenger.NEAR_INTENTS:
        throw nearIntentsNotABridgeContractError();
      case Messenger.LIFI_INTENTS:
        throw lifiIntentsNotABridgeContractError();
    }
  }

  private async buildRawTransactionAllbridgeSend(
    txSendParams: TxSendParamsSui,
    suiAddresses: SuiAddresses,
    tx: Transaction,
    inputCoin?: TransactionResult
  ): Promise<RawSuiTransaction> {
    const {
      amount,
      fromAccountAddress,
      fromTokenAddress,
      toChainId,
      toAccountAddress,
      toTokenAddress,
      fee,
      gasFeePaymentMethod,
      extraGas,
    } = txSendParams;
    let totalFee = fee;
    if (extraGas) {
      totalFee = Big(totalFee).plus(extraGas).toFixed();
    }

    tx.setSender(fromAccountAddress);

    switch (gasFeePaymentMethod) {
      case FeePaymentMethod.WITH_NATIVE_CURRENCY: {
        const totalFeeCoin =
          totalFee === "0"
            ? coinWithBalance({ balance: BigInt(totalFee), useGasCoin: false })
            : coinWithBalance({ balance: BigInt(totalFee) });
        const args = {
          bridge: suiAddresses.bridgeObjectAddress,
          messenger: suiAddresses.allbridgeMessengerObjectAddress,
          amount: inputCoin ?? coinWithBalance({ balance: BigInt(amount), type: fromTokenAddress }),
          destinationChainId: toChainId,
          nonce: getNonceBigInt(),
          recipient: fromHex(tx, normalizeSuiHex(toAccountAddress)),
          receiveToken: fromHex(tx, normalizeSuiHex(toTokenAddress)),
          gasOracle: suiAddresses.gasOracleObjectAddress,
          feeTokenCoin: coinWithBalance({ balance: BigInt(0), type: fromTokenAddress }),
          feeSuiCoin: totalFeeCoin,
        };
        swapAndBridge(tx, fromTokenAddress, args);
        break;
      }
      case FeePaymentMethod.WITH_STABLECOIN: {
        const amountWithoutFee = BigInt(amount) - BigInt(totalFee);

        let amountCoin, feeTokenCoin;
        if (inputCoin) {
          const [feeTokenCoinS] = tx.splitCoins(inputCoin, [totalFee]);
          amountCoin = inputCoin;
          feeTokenCoin = feeTokenCoinS;
        } else {
          amountCoin = coinWithBalance({ balance: amountWithoutFee, type: fromTokenAddress });
          feeTokenCoin = coinWithBalance({ balance: BigInt(totalFee), type: fromTokenAddress });
        }

        const args = {
          bridge: suiAddresses.bridgeObjectAddress,
          messenger: suiAddresses.allbridgeMessengerObjectAddress,
          amount: amountCoin,
          destinationChainId: toChainId,
          nonce: getNonceBigInt(),
          recipient: fromHex(tx, normalizeSuiHex(toAccountAddress)),
          receiveToken: fromHex(tx, normalizeSuiHex(toTokenAddress)),
          gasOracle: suiAddresses.gasOracleObjectAddress,
          feeTokenCoin: feeTokenCoin,
          feeSuiCoin: coinWithBalance({ balance: BigInt(0), useGasCoin: false }),
        };
        swapAndBridge(tx, fromTokenAddress, args);
        break;
      }
      case FeePaymentMethod.WITH_ABR:
        throw new SdkError("SUI bridge does not support ABR payment method");
      default: {
        return assertNever(gasFeePaymentMethod, "Unhandled FeePaymentMethod");
      }
    }

    return await tx.toJSON({ client: this.client });
  }

  private async buildRawTransactionWormholeSend(
    txSendParams: TxSendParamsSui,
    suiAddresses: SuiAddresses,
    tx: Transaction,
    inputCoin?: TransactionResult
  ): Promise<RawSuiTransaction> {
    const {
      amount,
      fromAccountAddress,
      fromTokenAddress,
      toChainId,
      toAccountAddress,
      toTokenAddress,
      fee,
      gasFeePaymentMethod,
      extraGas,
    } = txSendParams;
    let totalFee = fee;
    if (extraGas) {
      totalFee = Big(totalFee).plus(extraGas).toFixed();
    }

    tx.setSender(fromAccountAddress);

    switch (gasFeePaymentMethod) {
      case FeePaymentMethod.WITH_NATIVE_CURRENCY: {
        const totalFeeCoin =
          totalFee === "0"
            ? coinWithBalance({ balance: BigInt(totalFee), useGasCoin: false })
            : coinWithBalance({ balance: BigInt(totalFee) });
        const args = {
          bridge: suiAddresses.bridgeObjectAddress,
          messenger: suiAddresses.wormholeMessengerObjectAddress,
          wormholeState: suiAddresses.wormholeStateObjectAddress,
          theClock: SUI_CLOCK_OBJECT_ID,
          amount: inputCoin ?? coinWithBalance({ balance: BigInt(amount), type: fromTokenAddress }),
          destinationChainId: toChainId,
          nonce: getNonceBigInt(),
          recipient: fromHex(tx, normalizeSuiHex(toAccountAddress)),
          receiveToken: fromHex(tx, normalizeSuiHex(toTokenAddress)),
          gasOracle: suiAddresses.gasOracleObjectAddress,
          feeTokenCoin: coinWithBalance({ balance: BigInt(0), type: fromTokenAddress }),
          feeSuiCoin: totalFeeCoin,
        };
        swapAndBridgeWormhole(tx, fromTokenAddress, args);
        break;
      }
      case FeePaymentMethod.WITH_STABLECOIN: {
        const amountWithoutFee = BigInt(amount) - BigInt(totalFee);

        let amountCoin, feeTokenCoin;
        if (inputCoin) {
          const [feeTokenCoinS] = tx.splitCoins(inputCoin, [totalFee]);
          amountCoin = inputCoin;
          feeTokenCoin = feeTokenCoinS;
        } else {
          amountCoin = coinWithBalance({ balance: amountWithoutFee, type: fromTokenAddress });
          feeTokenCoin = coinWithBalance({ balance: BigInt(totalFee), type: fromTokenAddress });
        }

        const args = {
          bridge: suiAddresses.bridgeObjectAddress,
          messenger: suiAddresses.wormholeMessengerObjectAddress,
          wormholeState: suiAddresses.wormholeStateObjectAddress,
          theClock: SUI_CLOCK_OBJECT_ID,
          amount: amountCoin,
          destinationChainId: toChainId,
          nonce: getNonceBigInt(),
          recipient: fromHex(tx, normalizeSuiHex(toAccountAddress)),
          receiveToken: fromHex(tx, normalizeSuiHex(toTokenAddress)),
          gasOracle: suiAddresses.gasOracleObjectAddress,
          feeTokenCoin: feeTokenCoin,
          feeSuiCoin: coinWithBalance({ balance: BigInt(0), useGasCoin: false }),
        };
        swapAndBridgeWormhole(tx, fromTokenAddress, args);
        break;
      }
      case FeePaymentMethod.WITH_ABR:
        throw new SdkError("SUI bridge does not support ABR payment method");
      default: {
        return assertNever(gasFeePaymentMethod, "Unhandled FeePaymentMethod");
      }
    }
    return await tx.toJSON({ client: this.client });
  }

  private async buildRawTransactionCctpSend(
    params: SendParams,
    txSendParams: TxSendParamsSui,
    suiAddresses: SuiAddresses,
    tx: Transaction,
    inputCoin?: TransactionResult
  ): Promise<RawSuiTransaction> {
    const {
      amount,
      fromAccountAddress,
      fromTokenAddress,
      toChainId,
      toAccountAddress,
      fee,
      gasFeePaymentMethod,
      extraGas,
    } = txSendParams;

    setCctpAddress(suiAddresses.cctpAddress, suiAddresses.cctpAddressOrigin);

    let totalFee = fee;
    if (extraGas) {
      totalFee = Big(totalFee).plus(extraGas).toFixed();
    }

    tx.setSender(fromAccountAddress);

    const recipientWalletAddress = fromHex(tx, normalizeSuiHex(toAccountAddress));
    let recipient: TransactionResult;
    if (params.destinationToken.chainType === ChainType.SOLANA) {
      const recipientStr = await getCctpSolTokenRecipientAddress(
        this.chainType,
        params.toAccountAddress,
        params.destinationToken.tokenAddress,
        this.nodeRpcUrlsConfig.getNodeRpcUrl(ChainSymbol.SOL)
      );
      recipient = fromHex(tx, normalizeSuiHex(recipientStr));
    } else {
      recipient = recipientWalletAddress;
    }

    switch (gasFeePaymentMethod) {
      case FeePaymentMethod.WITH_NATIVE_CURRENCY: {
        const totalFeeCoin =
          totalFee === "0"
            ? coinWithBalance({ balance: BigInt(totalFee), useGasCoin: false })
            : coinWithBalance({ balance: BigInt(totalFee) });
        const args = {
          cctpBridge: suiAddresses.cctpObjectAddress,
          tokenMessengerMinterState: suiAddresses.cctpTokenMessengerMinterStateObjectAddress,
          messageTransmitterState: suiAddresses.cctpMessageTransmitterStateObjectAddress,
          treasury: suiAddresses.cctpTreasuryObjectAddress,
          denyList: suiAddresses.cctpDenyListObjectAddress,
          amount: inputCoin ?? coinWithBalance({ balance: BigInt(amount), type: fromTokenAddress }),
          destinationChainId: toChainId,
          recipient: recipient,
          recipientWalletAddress: recipientWalletAddress,
          gasOracle: suiAddresses.gasOracleObjectAddress,
          feeTokenCoin: coinWithBalance({ balance: BigInt(0), type: fromTokenAddress }),
          feeSuiCoin: totalFeeCoin,
        };
        bridge(tx, fromTokenAddress, args);
        break;
      }
      case FeePaymentMethod.WITH_STABLECOIN: {
        const amountWithoutFee = BigInt(amount) - BigInt(totalFee);

        let amountCoin, feeTokenCoin;
        if (inputCoin) {
          const [feeTokenCoinS] = tx.splitCoins(inputCoin, [totalFee]);
          amountCoin = inputCoin;
          feeTokenCoin = feeTokenCoinS;
        } else {
          amountCoin = coinWithBalance({ balance: amountWithoutFee, type: fromTokenAddress });
          feeTokenCoin = coinWithBalance({ balance: BigInt(totalFee), type: fromTokenAddress });
        }

        const args = {
          cctpBridge: suiAddresses.cctpObjectAddress,
          tokenMessengerMinterState: suiAddresses.cctpTokenMessengerMinterStateObjectAddress,
          messageTransmitterState: suiAddresses.cctpMessageTransmitterStateObjectAddress,
          treasury: suiAddresses.cctpTreasuryObjectAddress,
          denyList: suiAddresses.cctpDenyListObjectAddress,
          amount: amountCoin,
          destinationChainId: toChainId,
          recipient: recipient,
          recipientWalletAddress: recipientWalletAddress,
          gasOracle: suiAddresses.gasOracleObjectAddress,
          feeTokenCoin: feeTokenCoin,
          feeSuiCoin: coinWithBalance({ balance: BigInt(0), useGasCoin: false }),
        };
        bridge(tx, fromTokenAddress, args);
        break;
      }
      case FeePaymentMethod.WITH_ABR:
        throw new SdkError("SUI bridge does not support ABR payment method");
      default: {
        return assertNever(gasFeePaymentMethod, "Unhandled FeePaymentMethod");
      }
    }

    return await tx.toJSON({ client: this.client });
  }
}
