/* eslint-disable @typescript-eslint/unified-signatures -- overloads intentionally expose route-specific deprecation metadata */
import { AlgorandClient } from "@algorandfoundation/algokit-utils";
import { Algodv2 } from "algosdk";
import { TronWeb } from "tronweb";
import { Web3 } from "web3";
import { NodeRpcUrlsConfig } from "..";
import { Chains } from "../../chains";
import { ActiveMessenger, LegacyMessenger, Messenger } from "../../client/core-api/core-api.model";
import { AllbridgeCoreClient } from "../../client/core-api/core-client-base";
import { AllbridgeCoreSdkOptions, ChainSymbol, ChainType, EssentialWeb3, FeePaymentMethod } from "../../index";
import { TokenWithChainDetails } from "../../tokens-info";
import { validateAmountDecimals, validateAmountGtZero } from "../../utils/utils";
import { DefaultLifiIntentsService, LifiIntentsService } from "../lifi-intents";
import { assertLifiIntentsSendParams, lifiIntentsSendNotSupportedError } from "../lifi-intents/utils";
import { Provider, TransactionResponse } from "../models";
import { DefaultNearIntentsService, NearIntentsService } from "../near-intents";
import { assertNearIntentsSendParams, nearIntentsSendNotSupportedError } from "../near-intents/utils";
import { TokenService } from "../token";
import { AlgBridgeService } from "./alg";
import { EvmBridgeService } from "./evm";
import { ApproveParams, ChainBridgeService, CheckAllowanceParams, GetAllowanceParams, SendParams } from "./models";
import { canSendRawTransaction } from "./models/bridge";
import { DefaultRawBridgeTransactionBuilder, RawBridgeTransactionBuilder } from "./raw-bridge-transaction-builder";
import { SolanaBridgeService } from "./sol";
import { resolveSpender } from "./spender";
import { SrbBridgeService } from "./srb";
import { StxBridgeService } from "./stx";
import { SuiBridgeService } from "./sui";
import { TronBridgeService } from "./trx";

export interface BridgeService {
  rawTxBuilder: RawBridgeTransactionBuilder;

  /**
   * Get amount of tokens approved to be sent by the bridge
   * @param provider - will be used to access the network
   * @param params See {@link GetAllowanceParams}
   * @returns the amount of approved tokens
   */
  getAllowance(provider: Provider, params: GetAllowanceParams): Promise<string>;

  /**
   * Get amount of tokens approved to be sent by the bridge
   * @param params See {@link GetAllowanceParams}
   * @returns the amount of approved tokens
   */
  getAllowance(params: GetAllowanceParams): Promise<string>;

  /**
   * Check if the amount of approved tokens is enough to make a transfer
   * @param provider - will be used to access the network
   * @param params See {@link CheckAllowanceParams}
   * @returns true if the amount of approved tokens is enough to make a transfer;
   * always true for {@link Messenger.NEAR_INTENTS}, which needs no approval,
   * and for a native or Solana source token with {@link Messenger.LIFI_INTENTS}
   */
  checkAllowance(provider: Provider, params: CheckAllowanceParams): Promise<boolean>;

  /**
   * Check if the amount of approved tokens is enough to make a transfer
   * @param params See {@link CheckAllowanceParams}
   * @returns true if the amount of approved tokens is enough to make a transfer;
   * always true for {@link Messenger.NEAR_INTENTS}, which needs no approval,
   * and for a native or Solana source token with {@link Messenger.LIFI_INTENTS}
   */
  checkAllowance(params: CheckAllowanceParams): Promise<boolean>;

  /**
   * @deprecated Use {@link rawTxBuilder}.{@link RawBridgeTransactionBuilder.approve}<p>
   * Approve tokens usage by another address on chains
   * <p>
   * For ETH/USDT: due to specificity of the USDT contract:<br/>
   * If the current allowance is not 0, this function will perform an additional transaction to set allowance to 0 before setting the new allowance value.
   * @param provider - will be used to access the network
   * @param approveData
   */
  approve(provider: Provider, approveData: ApproveParams): Promise<TransactionResponse>;

  /**
   * @deprecated Use {@link rawTxBuilder}.{@link RawBridgeTransactionBuilder.send}<p>
   * Send tokens through the ChainBridgeService
   *
   * For {@link Messenger.NEAR_INTENTS}: only chains whose provider signs the transaction (EVM, TRX);
   * for the other chains use {@link rawTxBuilder}.{@link RawBridgeTransactionBuilder.send}.
   * For {@link Messenger.LIFI_INTENTS}: creates the order and sends its transaction with the EVM provider;
   * from SOL use {@link rawTxBuilder}.{@link RawBridgeTransactionBuilder.send} and sign the transaction.
   * @param provider - will be used to access the network
   * @param params
   */
  send(provider: Provider, params: SendParams): Promise<TransactionResponse>;
}

export class DefaultBridgeService implements BridgeService {
  public rawTxBuilder: RawBridgeTransactionBuilder;

  constructor(
    private api: AllbridgeCoreClient,
    private nodeRpcUrlsConfig: NodeRpcUrlsConfig,
    private params: AllbridgeCoreSdkOptions,
    private tokenService: TokenService,
    private nearIntentsService: NearIntentsService = new DefaultNearIntentsService(api, nodeRpcUrlsConfig, params),
    private lifiIntentsService: LifiIntentsService = new DefaultLifiIntentsService(api, nodeRpcUrlsConfig, params)
  ) {
    this.rawTxBuilder = new DefaultRawBridgeTransactionBuilder(
      api,
      nodeRpcUrlsConfig,
      params,
      tokenService,
      nearIntentsService,
      lifiIntentsService
    );
  }

  async getAllowance(a: Provider | GetAllowanceParams, b?: GetAllowanceParams): Promise<string> {
    let provider: Provider | undefined;
    let params: GetAllowanceParams;
    if (b) {
      provider = a as Provider;
      params = b;
    } else {
      params = a as GetAllowanceParams;
    }
    const spender = resolveSpender(params.token, params.messenger, params.gasFeePaymentMethod);
    return await this.tokenService.getAllowance({ ...params, spender }, provider);
  }

  async checkAllowance(a: Provider | CheckAllowanceParams, b?: CheckAllowanceParams): Promise<boolean> {
    let provider: Provider | undefined;
    let params: CheckAllowanceParams;
    if (b) {
      provider = a as Provider;
      params = b;
    } else {
      params = a as CheckAllowanceParams;
    }
    if (params.messenger === Messenger.NEAR_INTENTS) {
      return true;
    }
    if (
      params.messenger === Messenger.LIFI_INTENTS &&
      (params.token.isNative || params.token.chainType === ChainType.SOLANA)
    ) {
      return true;
    }
    const spender = resolveSpender(params.token, params.messenger, params.gasFeePaymentMethod);
    return this.tokenService.checkAllowance({ ...params, spender }, provider);
  }

  async approve(provider: Provider, approveData: ApproveParams): Promise<TransactionResponse> {
    const spender = resolveSpender(approveData.token, approveData.messenger, approveData.gasFeePaymentMethod);
    return this.tokenService.approve(provider, { ...approveData, spender });
  }

  async send(provider: Provider, params: SendParams): Promise<TransactionResponse> {
    validateAmountGtZero(params.amount);
    validateAmountDecimals("amount", params.amount, params.sourceToken.decimals);
    const chainBridgeService = getChainBridgeService(
      params.sourceToken.chainSymbol,
      this.api,
      this.nodeRpcUrlsConfig,
      this.params,
      provider
    );
    if (params.messenger === Messenger.NEAR_INTENTS) {
      if (!canSendRawTransaction(chainBridgeService)) {
        throw nearIntentsSendNotSupportedError(params.sourceToken.chainSymbol);
      }
      assertNearIntentsSendParams(params);
      const { rawTransaction, deposit } = await this.nearIntentsService.buildSendTransaction(
        { ...params, extraGas: undefined },
        provider
      );
      const response = await chainBridgeService.sendRawTransaction(rawTransaction);
      await this.nearIntentsService.submitDeposit({
        depositAddress: deposit.depositAddress,
        depositMemo: deposit.depositMemo,
        txId: response.txId,
      });
      return response;
    }
    if (params.messenger === Messenger.LIFI_INTENTS) {
      if (!canSendRawTransaction(chainBridgeService)) {
        throw lifiIntentsSendNotSupportedError(params.sourceToken.chainSymbol);
      }
      assertLifiIntentsSendParams(params);
      const { rawTransaction } = await this.lifiIntentsService.buildSendTransaction({ ...params, extraGas: undefined });
      return chainBridgeService.sendRawTransaction(rawTransaction);
    }
    return chainBridgeService.send(params);
  }
}

/** @deprecated Do not use. */
export function getSpender(
  token: TokenWithChainDetails,
  messenger: LegacyMessenger,
  gasFeePaymentMethod?: FeePaymentMethod
): string;
export function getSpender(
  token: TokenWithChainDetails,
  messenger: ActiveMessenger,
  gasFeePaymentMethod?: FeePaymentMethod
): string;
export function getSpender(
  token: TokenWithChainDetails,
  messenger: Messenger,
  gasFeePaymentMethod: FeePaymentMethod = FeePaymentMethod.WITH_NATIVE_CURRENCY
): string {
  return resolveSpender(token, messenger, gasFeePaymentMethod);
}

export function getChainBridgeService(
  chainSymbol: string,
  api: AllbridgeCoreClient,
  nodeRpcUrlsConfig: NodeRpcUrlsConfig,
  params: AllbridgeCoreSdkOptions,
  provider?: Provider
): ChainBridgeService {
  switch (Chains.getChainProperty(chainSymbol).chainType) {
    case ChainType.EVM: {
      if (provider) {
        return new EvmBridgeService(provider as EssentialWeb3, api, nodeRpcUrlsConfig);
      } else {
        const nodeRpcUrl = nodeRpcUrlsConfig.getNodeRpcUrl(chainSymbol);
        return new EvmBridgeService(new Web3(nodeRpcUrl), api, nodeRpcUrlsConfig);
      }
    }
    case ChainType.TRX: {
      if (provider) {
        return new TronBridgeService(provider as TronWeb, api);
      } else {
        const nodeRpcUrl = nodeRpcUrlsConfig.getNodeRpcUrl(chainSymbol);
        return new TronBridgeService(
          new TronWeb({
            fullHost: nodeRpcUrl,
            solidityNode: nodeRpcUrl,
            eventServer: nodeRpcUrl,
          }),
          api
        );
      }
    }
    case ChainType.SOLANA: {
      return new SolanaBridgeService(
        nodeRpcUrlsConfig.getNodeRpcUrl(ChainSymbol.SOL),
        {
          wormholeMessengerProgramId: params.wormholeMessengerProgramId,
          solanaLookUpTable: params.solanaLookUpTable,
          cctpParams: params.cctpParams,
          jupiterParams: {
            jupiterUrl: params.jupiterUrl,
            jupiterApiKeyHeader: params.jupiterApiKeyHeader,
            jupiterMaxAccounts: params.jupiterMaxAccounts,
          },
        },
        api
      );
    }
    case ChainType.SRB: {
      return new SrbBridgeService(nodeRpcUrlsConfig, params, api);
    }
    case ChainType.SUI: {
      return new SuiBridgeService(nodeRpcUrlsConfig, params, api);
    }
    case ChainType.ALG: {
      if (provider) {
        const algod = provider as Algodv2;
        const algorand = AlgorandClient.fromClients({ algod });
        return new AlgBridgeService(algorand, api);
      } else {
        const nodeRpcUrl = nodeRpcUrlsConfig.getNodeRpcUrl(chainSymbol);
        const algorand = AlgorandClient.fromConfig({
          algodConfig: { server: nodeRpcUrl },
        });
        return new AlgBridgeService(algorand, api);
      }
    }
    case ChainType.STX: {
      const nodeRpcUrl = nodeRpcUrlsConfig.getNodeRpcUrl(chainSymbol);
      return new StxBridgeService(nodeRpcUrl, params, api);
    }
  }
}
