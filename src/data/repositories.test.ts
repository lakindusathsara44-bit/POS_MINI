import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from './database'
import {
  calculateExpectedCashFromRecords,
  closeCashierShift,
  completeCashSale,
  createSaleReturn,
  openCashierShift,
  saveBusiness,
  saveProduct,
} from './repositories'

describe('cash reconciliation', () => {
  it('subtracts refunds once, including fully refunded sales', () => {
    const expected = calculateExpectedCashFromRecords(
      5000,
      'shift-1',
      [
        { cashierShiftId: 'shift-1', totalMinor: 2400 },
        { cashierShiftId: 'shift-1', totalMinor: 1600 },
        { cashierShiftId: 'shift-2', totalMinor: 9000 },
      ],
      [
        { shiftId: 'shift-1', type: 'refund', amountMinor: 2400 },
        { shiftId: 'shift-1', type: 'cash_in', amountMinor: 500 },
        { shiftId: 'shift-1', type: 'cash_out', amountMinor: 300 },
      ],
    )

    // Opening 5,000 + sales 4,000 + cash-in 500 - refund 2,400 - cash-out 300.
    expect(expected).toBe(6800)
  })


})

describe('cash sale idempotency', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    db.close()
    await db.delete()
  })

  it('returns the original sale on retry after the cashier shift is closed', async () => {
    const business = await saveBusiness({
      name: 'Test Shop',
      countryCode: 'LK',
      currencyCode: 'LKR',
      timeZone: 'Asia/Colombo',
    })
    const product = await saveProduct(business.id, {
      name: 'Test item',
      sku: 'TEST-001',
      category: 'General',
      priceMinor: 12500,
      costMinor: 7000,
      stockQuantity: 10,
      reorderLevel: 2,
      isActive: true,
    })
    await openCashierShift(business.id, 'Test cashier', 50000)

    const first = await completeCashSale(business, [{ productId: product.id, quantity: 1 }], 12500, 'retry-key-1')
    await closeCashierShift(business.id, 50000 + 12500)

    const retried = await completeCashSale(business, [{ productId: product.id, quantity: 1 }], 12500, 'retry-key-1')
    const savedProduct = await db.products.get(product.id)

    expect(retried.sale.id).toBe(first.sale.id)
    expect(retried.items).toHaveLength(1)
    expect(await db.sales.where('tenantId').equals(business.id).count()).toBe(1)
    expect(savedProduct?.stockQuantity).toBe(9)
    expect(await db.stockMovements.where('referenceId').equals(first.sale.id).count()).toBe(1)
  })
  it('tracks partial then full refunds without exceeding sold quantities', async () => {
    const business = await saveBusiness({
      name: 'Return Test Shop',
      countryCode: 'LK',
      currencyCode: 'LKR',
      timeZone: 'Asia/Colombo',
    })
    const product = await saveProduct(business.id, {
      name: 'Returnable item',
      sku: 'RETURN-001',
      category: 'General',
      priceMinor: 12500,
      costMinor: 7000,
      stockQuantity: 10,
      reorderLevel: 2,
      isActive: true,
    })
    await openCashierShift(business.id, 'Test cashier', 0)
    const sale = await completeCashSale(business, [{ productId: product.id, quantity: 3 }], 37500, 'return-sale-key')

    const firstReturn = await createSaleReturn(business, sale.sale.id, [
      { saleItemId: sale.items[0].id, quantity: 1, restock: true },
    ], 'Customer changed mind', 'return-key-1')
    expect(firstReturn.record.totalRefundMinor).toBe(12500)
    expect((await db.sales.get(sale.sale.id))?.paymentStatus).toBe('partially_refunded')
    expect((await db.products.get(product.id))?.stockQuantity).toBe(8)

    await createSaleReturn(business, sale.sale.id, [
      { saleItemId: sale.items[0].id, quantity: 2, restock: false },
    ], 'Remaining items returned', 'return-key-2')
    expect((await db.sales.get(sale.sale.id))?.paymentStatus).toBe('refunded')
    expect(await db.cashMovements.where('shiftId').equals((await db.cashierShifts.where('tenantId').equals(business.id).first())!.id).toArray()).toHaveLength(2)
    expect((await db.products.get(product.id))?.stockQuantity).toBe(8)
  })
})
