import Dexie, { type Table } from 'dexie'
export interface Business { id:string; name:string; countryCode:string; currencyCode:string; timeZone:string; createdAt:string }
export interface Product { id:string; tenantId:string; name:string; sku:string; barcode?:string; priceMinor:number; costMinor:number; stockQuantity:number; updatedAt:string }
export interface Sale { id:string; tenantId:string; branchId:string; receiptNumber:string; currencyCode:string; subtotalMinor:number; discountMinor:number; totalMinor:number; paymentStatus:'paid'|'partially_paid'|'unpaid'|'refunded'; createdAt:string; syncStatus:'pending'|'synced'|'conflict' }
export interface SaleItem { id:string; tenantId:string; saleId:string; productId:string; productNameSnapshot:string; quantity:number; unitPriceMinor:number; lineTotalMinor:number }
export interface StockMovement { id:string; tenantId:string; productId:string; quantityDelta:number; reason:'sale'|'purchase'|'return'|'adjustment'; referenceId:string; createdAt:string }
export interface OutboxOperation { id:string; tenantId:string; operationType:string; idempotencyKey:string; payload:unknown; status:'pending'|'processing'|'failed'; createdAt:string; attempts:number }
export interface LocalSetting { key:string; value:unknown }
class PosDatabase extends Dexie {
 businesses!:Table<Business,string>; products!:Table<Product,string>; sales!:Table<Sale,string>; saleItems!:Table<SaleItem,string>; stockMovements!:Table<StockMovement,string>; outbox!:Table<OutboxOperation,string>; settings!:Table<LocalSetting,string>
 constructor(){super('pos-mini');this.version(1).stores({businesses:'id,name,countryCode',products:'id,tenantId,[tenantId+sku],barcode,updatedAt',sales:'id,tenantId,branchId,[tenantId+createdAt],receiptNumber,syncStatus',saleItems:'id,tenantId,saleId,[tenantId+saleId],productId',stockMovements:'id,tenantId,productId,[tenantId+createdAt],referenceId',outbox:'id,tenantId,status,idempotencyKey,createdAt',settings:'key'})}
}
export const db=new PosDatabase()
