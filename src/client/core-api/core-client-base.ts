import {
  ChainDetailsMapWithFlags,
  PoolInfoMap,
  PoolKeyObject,
  TokenWithChainDetails,
  TokenWithChainDetailsWithFlags,
} from "../../tokens-info";
import { ApiClient } from "./api-client";
import {
  GasBalanceResponse,
  LifiIntentsOrderRequest,
  LifiIntentsOrderResponse,
  LifiIntentsQuoteRequest,
  LifiIntentsQuoteResponse,
  NearIntentsDepositRequest,
  NearIntentsDepositResponse,
  NearIntentsQuoteRequest,
  NearIntentsQuoteResponse,
  NearIntentsSubmitDepositRequest,
  PendingInfoResponse,
  ReceiveTransactionCostRequest,
  ReceiveTransactionCostResponse,
  TransferStatusResponse,
} from "./core-api.model";

export interface AllbridgeCoreClientParams {
  coreApiUrl: string;
  coreApiHeaders?: Record<string, string>;
  coreApiHeadersProvider?: () => Promise<Record<string, string> | undefined>;
  coreApiQueryParams?: Record<string, string>;
}

export interface AllbridgeCoreClient {
  /**
   * Tokens of the chain, from the cached token info; empty for an unknown chain.
   */
  getChainTokens(chainSymbol: string): Promise<TokenWithChainDetails[]>;

  /** @deprecated Do not use. */
  getPendingInfo(): Promise<PendingInfoResponse>;

  getTransferStatus(chainSymbol: string, txId: string): Promise<TransferStatusResponse>;

  getReceiveTransactionCost(args: ReceiveTransactionCostRequest): Promise<ReceiveTransactionCostResponse>;

  getGasBalance(chainSymbol: string, address: string): Promise<GasBalanceResponse>;

  getNearIntentsQuote(args: NearIntentsQuoteRequest): Promise<NearIntentsQuoteResponse>;

  createNearIntentsDeposit(args: NearIntentsDepositRequest): Promise<NearIntentsDepositResponse>;

  submitNearIntentsDeposit(args: NearIntentsSubmitDepositRequest): Promise<void>;

  getLifiIntentsQuote(args: LifiIntentsQuoteRequest): Promise<LifiIntentsQuoteResponse>;

  createLifiIntentsOrder(args: LifiIntentsOrderRequest): Promise<LifiIntentsOrderResponse>;
}

export interface AllbridgeCoreClientWithTokens extends AllbridgeCoreClient {
  getChainDetailsMap(): Promise<ChainDetailsMapWithFlags>;

  tokens(): Promise<TokenWithChainDetailsWithFlags[]>;
}

/**
 * @deprecated Do not use.
 */
export interface AllbridgeCoreClientWithPoolInfo extends AllbridgeCoreClientWithTokens {
  /** @deprecated Do not use. */
  getChainDetailsMapAndPoolInfoMap(): Promise<{
    chainDetailsMap: ChainDetailsMapWithFlags;
    poolInfoMap: PoolInfoMap;
  }>;

  /** @deprecated Do not use. */
  getPoolInfoMap(pools: PoolKeyObject[] | PoolKeyObject): Promise<PoolInfoMap>;
}

export class AllbridgeCoreClientImpl implements AllbridgeCoreClientWithPoolInfo {
  constructor(private apiClient: ApiClient) {}

  async getChainDetailsMap(): Promise<ChainDetailsMapWithFlags> {
    return (await this.apiClient.getTokenInfo()).chainDetailsMap;
  }

  async tokens(): Promise<TokenWithChainDetailsWithFlags[]> {
    const map = await this.getChainDetailsMap();
    return Object.values(map).flatMap((chainDetails) => chainDetails.tokens);
  }

  async getChainTokens(chainSymbol: string): Promise<TokenWithChainDetails[]> {
    return (await this.getChainDetailsMap())[chainSymbol]?.tokens ?? [];
  }

  /** @deprecated Do not use. */
  async getPendingInfo(): Promise<PendingInfoResponse> {
    return this.apiClient.getPendingInfo();
  }

  async getGasBalance(chainSymbol: string, address: string): Promise<GasBalanceResponse> {
    return this.apiClient.getGasBalance(chainSymbol, address);
  }

  /** @deprecated Do not use. */
  async getChainDetailsMapAndPoolInfoMap(): Promise<{
    chainDetailsMap: ChainDetailsMapWithFlags;
    poolInfoMap: PoolInfoMap;
  }> {
    return await this.apiClient.getTokenInfo();
  }

  async getTransferStatus(chainSymbol: string, txId: string): Promise<TransferStatusResponse> {
    return await this.apiClient.getTransferStatus(chainSymbol, txId);
  }

  async getReceiveTransactionCost(args: ReceiveTransactionCostRequest): Promise<ReceiveTransactionCostResponse> {
    return await this.apiClient.getReceiveTransactionCost(args);
  }

  /** @deprecated Do not use. */
  async getPoolInfoMap(pools: PoolKeyObject[] | PoolKeyObject): Promise<PoolInfoMap> {
    return await this.apiClient.getPoolInfoMap(pools);
  }

  async getNearIntentsQuote(args: NearIntentsQuoteRequest): Promise<NearIntentsQuoteResponse> {
    return await this.apiClient.getNearIntentsQuote(args);
  }

  async createNearIntentsDeposit(args: NearIntentsDepositRequest): Promise<NearIntentsDepositResponse> {
    return await this.apiClient.createNearIntentsDeposit(args);
  }

  async submitNearIntentsDeposit(args: NearIntentsSubmitDepositRequest): Promise<void> {
    return await this.apiClient.submitNearIntentsDeposit(args);
  }

  async getLifiIntentsQuote(args: LifiIntentsQuoteRequest): Promise<LifiIntentsQuoteResponse> {
    return await this.apiClient.getLifiIntentsQuote(args);
  }

  async createLifiIntentsOrder(args: LifiIntentsOrderRequest): Promise<LifiIntentsOrderResponse> {
    return await this.apiClient.createLifiIntentsOrder(args);
  }
}
