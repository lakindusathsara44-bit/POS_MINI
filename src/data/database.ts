import Dexie, { type Table } from 'dexie'

export interface Business {
  id: string
  name: string
  countryCode: string
  currencyCode: string
  timeZone: string
  createdAt: string
  updatedAt?: string
  address?: string
  phone?: string
}

export interface Product {
  id: string
  tenantId: string
  name: string
  sku: string
  barcode?: string
  category: string
  priceMinor: number
  costMinor: number
  stockQuantity: number
  reorderLevel: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface Sale {
  id: string
  tenantId: string
  branchId: string
  receiptNumber: string
  idempotencyKey: string
  businessNameSnapshot: string
  businessAddressSnapshot?: string
  businessPhoneSnapshot?: string
  currencyCode: string
  subtotalMinor: number
  discountMinor: number
  totalMinor: number
  cashierShiftId?: string
  paymentMethod: 'cash'
  cashReceivedMinor: number
  changeMinor: number
  paymentStatus: 'paid' | 'partially_refunded' | 'partially_paid' | 'unpaid' | 'refunded'
  createdAt: string
  syncStatus: 'pending' | 'synced' | 'conflict'
}

export interface SaleItem {
  id: string
  tenantId: string
  saleId: string
  productId: string
  productNameSnapshot: string
  skuSnapshot: string
  quantity: number
  unitPriceMinor: number
  lineTotalMinor: number
}

export interface StockMovement {
  id: string
  tenantId: string
  productId: string
  quantityDelta: number
  reason: 'opening' | 'sale' | 'purchase' | 'return' | 'adjustment'
  referenceId: string
  note?: string
  createdAt: string
}

export interface Supplier {
  id: string
  tenantId: string
  name: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  createdAt: string
  updatedAt: string
}

export interface Purchase {
  id: string
  tenantId: string
  supplierId: string
  supplierNameSnapshot: string
  referenceNumber: string
  idempotencyKey: string
  totalCostMinor: number
  createdAt: string
}

export interface PurchaseItem {
  id: string
  tenantId: string
  purchaseId: string
  productId: string
  productNameSnapshot: string
  skuSnapshot: string
  quantity: number
  unitCostMinor: number
  lineTotalMinor: number
}

export interface CashierShift { id:string; tenantId:string; cashierName:string; openingCashMinor:number; openedAt:string; closedAt?:string; closingCashMinor?:number; expectedCashMinor?:number; varianceMinor?:number; status:'open'|'closed' }
export interface CashMovement { id:string; tenantId:string; shiftId:string; type:'cash_in'|'cash_out'|'refund'; amountMinor:number; reason:string; referenceId?:string; createdAt:string }
export interface SaleReturn { id:string; tenantId:string; saleId:string; receiptNumberSnapshot:string; idempotencyKey:string; refundMethod:'cash'; totalRefundMinor:number; reason:string; createdAt:string }
export interface SaleReturnItem { id:string; tenantId:string; returnId:string; saleId:string; saleItemId:string; productId:string; productNameSnapshot:string; skuSnapshot:string; quantity:number; unitPriceMinor:number; lineTotalMinor:number; restock:boolean }
export interface OutboxOperation {
  id: string
  tenantId: string
  operationType: string
  idempotencyKey: string
  payload: unknown
  status: 'pending' | 'processing' | 'failed'
  createdAt: string
  attempts: number
}

export interface LocalSetting {
  key: string
  value: unknown
}

class PosDatabase extends Dexie {
  businesses!: Table<Business, string>
  products!: Table<Product, string>
  sales!: Table<Sale, string>
  saleItems!: Table<SaleItem, string>
  stockMovements!: Table<StockMovement, string>
  suppliers!: Table<Supplier, string>
  purchases!: Table<Purchase, string>
  purchaseItems!: Table<PurchaseItem, string>
  cashierShifts!: Table<CashierShift, string>
  cashMovements!: Table<CashMovement, string>
  saleReturns!: Table<SaleReturn, string>
  saleReturnItems!: Table<SaleReturnItem, string>
  outbox!: Table<OutboxOperation, string>
  settings!: Table<LocalSetting, string>

  constructor() {
    super('pos-mini')
    this.version(1).stores({
      businesses: 'id,name,countryCode',
      products: 'id,tenantId,[tenantId+sku],barcode,updatedAt',
      sales: 'id,tenantId,branchId,[tenantId+createdAt],receiptNumber,syncStatus',
      saleItems: 'id,tenantId,saleId,[tenantId+saleId],productId',
      stockMovements: 'id,tenantId,productId,[tenantId+createdAt],referenceId',
      outbox: 'id,tenantId,status,idempotencyKey,createdAt',
      settings: 'key',
    })
    this.version(2).stores({
      businesses: 'id,name,countryCode',
      products: 'id,tenantId,[tenantId+sku],[tenantId+barcode],category,isActive,updatedAt',
      sales: 'id,tenantId,branchId,[tenantId+createdAt],receiptNumber,syncStatus',
      saleItems: 'id,tenantId,saleId,[tenantId+saleId],productId',
      stockMovements: 'id,tenantId,productId,[tenantId+createdAt],referenceId',
      outbox: 'id,tenantId,status,idempotencyKey,createdAt',
      settings: 'key',
    })
    this.version(3).stores({
      businesses: 'id,name,countryCode',
      products: 'id,tenantId,[tenantId+sku],[tenantId+barcode],category,isActive,updatedAt',
      sales: 'id,tenantId,branchId,[tenantId+createdAt],&[tenantId+receiptNumber],&[tenantId+idempotencyKey],syncStatus',
      saleItems: 'id,tenantId,saleId,[tenantId+saleId],productId',
      stockMovements: 'id,tenantId,productId,[tenantId+createdAt],referenceId',
      outbox: 'id,tenantId,status,idempotencyKey,createdAt',
      settings: 'key',
    })
    this.version(4).stores({
      businesses: 'id,name,countryCode',
      products: 'id,tenantId,[tenantId+sku],[tenantId+barcode],category,isActive,updatedAt',
      sales: 'id,tenantId,branchId,[tenantId+createdAt],&[tenantId+receiptNumber],&[tenantId+idempotencyKey],syncStatus',
      saleItems: 'id,tenantId,saleId,[tenantId+saleId],productId',
      stockMovements: 'id,tenantId,productId,[tenantId+createdAt],referenceId',
      suppliers: 'id,tenantId,[tenantId+name]',
      purchases: 'id,tenantId,supplierId,[tenantId+createdAt],&[tenantId+referenceNumber],&[tenantId+idempotencyKey]',
      purchaseItems: 'id,tenantId,purchaseId,[tenantId+purchaseId],productId',
      outbox: 'id,tenantId,status,idempotencyKey,createdAt',
      settings: 'key',
    })
    this.version(5).stores({
      businesses: 'id,name,countryCode',
      products: 'id,tenantId,[tenantId+sku],[tenantId+barcode],category,isActive,updatedAt',
      sales: 'id,tenantId,branchId,[tenantId+createdAt],&[tenantId+receiptNumber],&[tenantId+idempotencyKey],syncStatus',
      saleItems: 'id,tenantId,saleId,[tenantId+saleId],productId',
      stockMovements: 'id,tenantId,productId,[tenantId+createdAt],referenceId',
      suppliers: 'id,tenantId,[tenantId+name]',
      purchases: 'id,tenantId,supplierId,[tenantId+createdAt],&[tenantId+referenceNumber],&[tenantId+idempotencyKey]',
      purchaseItems: 'id,tenantId,purchaseId,[tenantId+purchaseId],productId',
      cashierShifts: 'id,tenantId,[tenantId+status],[tenantId+openedAt]',
      cashMovements: 'id,tenantId,shiftId,[tenantId+createdAt]',
      saleReturns: 'id,tenantId,saleId,[tenantId+createdAt],&[tenantId+idempotencyKey]',
      saleReturnItems: 'id,tenantId,returnId,saleId,[tenantId+saleId]',
      outbox: 'id,tenantId,status,idempotencyKey,createdAt',
      settings: 'key',
    })
  }
}

export const db = new PosDatabase()
