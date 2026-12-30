import { LazadaConnector } from './lazada.connector';
import { ShopeeConnector } from './shopee.connector';
import { TikiConnector } from './tiki.connector';
import { TiktokConnector } from './tiktok.connector';
import { MarketplaceConnector } from './types';

export * from './types';
export const CONNECTORS: Record<string, MarketplaceConnector> = {
  shopee: new ShopeeConnector(),
  lazada: new LazadaConnector(),
  tiktok: new TiktokConnector(),
  tiki: new TikiConnector(),
};
