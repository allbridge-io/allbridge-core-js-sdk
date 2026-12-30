import Cache from "timed-cache";
import { SdkError } from "../../exceptions";
import {
  ChainDetailsMapWithFlags,
  PoolInfo,
  PoolInfoMap,
  PoolKeyObject,
  TokenWithChainDetails,
  TokenWithChainDetailsWithFlags,
} from "../../tokens-info";
import { mapChainDetailsMapToPoolKeyObjects, mapPoolKeyObjectToPoolKey } from "./core-api-mapper";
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
import { AllbridgeCoreClientWithPoolInfo, AllbridgeCoreClientWithTokens } from "./core-client-base";

const _55_SECONDS_TTL = 55 * 1000;

/**
 * @deprecated Do not use.
 */
export interface AllbridgeCoreClientPoolsExt {
  /** @deprecated Do not use. */
  getPoolInfoByKey(poolKeyObject: PoolKeyObject): Promise<PoolInfo>;
  /** @deprecated Do not use. */
  refreshPoolInfo(poolKeyObjects?: PoolKeyObject | PoolKeyObject[]): Promise<void>;
  /** @deprecated Do not use. */
  cachePut(poolKeyObject: PoolKeyObject, poolInfo: PoolInfo): void;
}

/**
 * @deprecated Do not use.
 */
export class AllbridgeCoreClientPoolInfoCaching implements AllbridgeCoreClientWithTokens, AllbridgeCoreClientPoolsExt {
  private readonly poolInfoCache;

  constructor(private readonly client: AllbridgeCoreClientWithPoolInfo) {
    this.poolInfoCache = new PoolInfoCache();
  }

  async getChainDetailsMap(): Promise<ChainDetailsMapWithFlags> {
    const result = await this.client.getChainDetailsMapAndPoolInfoMap();
    return result.chainDetailsMap;
  }

  async tokens(): Promise<TokenWithChainDetailsWithFlags[]> {
    return await this.client.tokens();
  }

  getChainTokens(chainSymbol: string): Promise<TokenWithChainDetails[]> {
    return this.client.getChainTokens(chainSymbol);
  }

  getTransferStatus(chainSymbol: string, txId: string): Promise<TransferStatusResponse> {
    return this.client.getTransferStatus(chainSymbol, txId);
  }

  getReceiveTransactionCost(args: ReceiveTransactionCostRequest): Promise<ReceiveTransactionCostResponse> {
    return this.client.getReceiveTransactionCost(args);
  }

  /** @deprecated Do not use. */
  getPendingInfo(): Promise<PendingInfoResponse> {
    return this.client.getPendingInfo();
  }

  getGasBalance(chainSymbol: string, address: string): Promise<GasBalanceResponse> {
    return this.client.getGasBalance(chainSymbol, address);
  }

  getNearIntentsQuote(args: NearIntentsQuoteRequest): Promise<NearIntentsQuoteResponse> {
    return this.client.getNearIntentsQuote(args);
  }

  createNearIntentsDeposit(args: NearIntentsDepositRequest): Promise<NearIntentsDepositResponse> {
    return this.client.createNearIntentsDeposit(args);
  }

  submitNearIntentsDeposit(args: NearIntentsSubmitDepositRequest): Promise<void> {
    return this.client.submitNearIntentsDeposit(args);
  }

  getLifiIntentsQuote(args: LifiIntentsQuoteRequest): Promise<LifiIntentsQuoteResponse> {
    return this.client.getLifiIntentsQuote(args);
  }

  createLifiIntentsOrder(args: LifiIntentsOrderRequest): Promise<LifiIntentsOrderResponse> {
    return this.client.createLifiIntentsOrder(args);
  }

  /** @deprecated Do not use. */
  async getPoolInfoByKey(poolKeyObject: PoolKeyObject): Promise<PoolInfo> {
    this.poolInfoCache.putAllIfNotExists((await this.client.getChainDetailsMapAndPoolInfoMap()).poolInfoMap);
    const poolInfo = this.poolInfoCache.get(poolKeyObject);

    if (poolInfo) {
      return poolInfo;
    } else {
      const poolInfoMap = await this.client.getPoolInfoMap(poolKeyObject);
      this.poolInfoCache.putAll(poolInfoMap);
      const result = poolInfoMap[mapPoolKeyObjectToPoolKey(poolKeyObject)];
      if (result) {
        return result;
      }
      throw new SdkError(
        "Cannot find pool info for " + poolKeyObject.poolAddress + " on chain " + poolKeyObject.chainSymbol
      );
    }
  }

  /** @deprecated Do not use. */
  async refreshPoolInfo(poolKeyObjects?: PoolKeyObject | PoolKeyObject[]): Promise<void> {
    let poolInfoMap;
    if (poolKeyObjects) {
      this.poolInfoCache.putAllIfNotExists((await this.client.getChainDetailsMapAndPoolInfoMap()).poolInfoMap);
      poolInfoMap = await this.client.getPoolInfoMap(poolKeyObjects);
    } else {
      const result = await this.client.getChainDetailsMapAndPoolInfoMap();
      poolInfoMap = await this.client.getPoolInfoMap(mapChainDetailsMapToPoolKeyObjects(result.chainDetailsMap));
    }
    this.poolInfoCache.putAll(poolInfoMap);
  }

  /** @deprecated Do not use. */
  cachePut(poolKeyObject: PoolKeyObject, poolInfo: PoolInfo): void {
    this.poolInfoCache.put(mapPoolKeyObjectToPoolKey(poolKeyObject), poolInfo);
  }
}

class PoolInfoCache {
  private cache;

  constructor() {
    this.cache = new Cache<PoolInfo>({ defaultTtl: _55_SECONDS_TTL });
  }

  putAll(poolInfoMap: PoolInfoMap) {
    for (const [key, value] of Object.entries(poolInfoMap)) {
      this.cache.put(key, value);
    }
  }

  putAllIfNotExists(poolInfoMap: PoolInfoMap) {
    for (const [key, value] of Object.entries(poolInfoMap)) {
      if (!this.cache.get(key)) {
        this.cache.put(key, value);
      }
    }
  }

  put(key: string, poolInfo: PoolInfo) {
    this.cache.put(key, poolInfo);
  }

  get(poolKeyObject: PoolKeyObject): PoolInfo | undefined {
    const key = mapPoolKeyObjectToPoolKey(poolKeyObject);
    return this.cache.get(key);
  }
}
