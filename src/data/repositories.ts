import { db, type Business, type Product, type Sale, type SaleItem, type StockMovement, type OutboxOperation, type Supplier, type Purchase, type PurchaseItem, type CashShift, type CashMovement } from './database'

const now = () => new Date().toISOString()
const id = () => crypto.randomUUID()

export async function getActiveBusiness() {
  const setting = await db.settings.get('activeBusinessId')
  if (!setting) return undefined
  return db.businesses.get(String(setting.value))
}

export async function saveBusiness(input: Pick<Business, 'name' | 'countryCode' | 'currencyCode' | 'timeZone' | 'address' | 'phone'>, existingId?: string) {
  const name = input.name.trim()
  const countryCode = input.countryCode.trim().toUpperCase()
  const currencyCode = input.currencyCode.trim().toUpperCase()
  const timeZone = input.timeZone.trim()
  if (!name) throw new Error('Business name is required.')
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new Error('Enter a valid 2-letter country code.')
  if (!/^[A-Z]{3}$/.test(currencyCode)) throw new Error('Enter a valid 3-letter currency code.')
  try { new Intl.DateTimeFormat('en', { timeZone }) } catch { throw new Error('Enter a valid IANA time zone, e.g. Asia/Colombo.') }
  const existing = existingId ? await db.businesses.get(existingId) : undefined
  if (existingId && existing && existing.currencyCode !== currencyCode) {
    const [productCount, saleCount] = await Promise.all([
      db.products.where('tenantId').equals(existingId).count(),
      db.sales.where('tenantId').equals(existingId).count(),
    ])
    if (productCount || saleCount) throw new Error('Currency cannot be changed after products or sales have been recorded. Create a separate business to use another currency.')
  }
  const business: Business = {
    id: existingId ?? id(), name, countryCode, currencyCode, timeZone,
    address: input.address?.trim() || undefined, phone: input.phone?.trim() || undefined,
    createdAt: existing?.createdAt ?? now(), updatedAt: now(),
  }
  await db.transaction('rw', db.businesses, db.settings, async () => {
    await db.businesses.put(business)
    await db.settings.put({ key: 'activeBusinessId', value: business.id })
  })
  return business
}

export async function listProducts(tenantId: string) {
  return db.products.where('tenantId').equals(tenantId).sortBy('name')
}

export async function saveProduct(tenantId: string, input: Pick<Product, 'name' | 'sku' | 'barcode' | 'category' | 'priceMinor' | 'costMinor' | 'stockQuantity' | 'reorderLevel' | 'isActive'>, existingId?: string) {
  const name = input.name.trim(), sku = input.sku.trim(), barcode = input.barcode?.trim() || undefined
  if (!name) throw new Error('Product name is required.')
  if (!sku) throw new Error('SKU is required.')
  if (!Number.isSafeInteger(input.priceMinor) || input.priceMinor < 0 || !Number.isSafeInteger(input.costMinor) || input.costMinor < 0) throw new Error('Price and cost must be valid amounts.')
  if (!Number.isSafeInteger(input.stockQuantity) || input.stockQuantity < 0 || !Number.isSafeInteger(input.reorderLevel) || input.reorderLevel < 0) throw new Error('Stock and reorder level must be whole numbers (0 or more).')
  const all = await db.products.where('tenantId').equals(tenantId).toArray()
  if (all.some(p => p.id !== existingId && p.sku.toLowerCase() === sku.toLowerCase())) throw new Error('That SKU is already used by another product.')
  if (barcode && all.some(p => p.id !== existingId && p.barcode === barcode)) throw new Error('That barcode is already used by another product.')
  const old = existingId ? await db.products.get(existingId) : undefined
  if (existingId && (!old || old.tenantId !== tenantId)) throw new Error('Product not found in this business.')
  const product: Product = {
    id: existingId ?? id(), tenantId, name, sku, barcode, category: input.category.trim(),
    priceMinor: input.priceMinor, costMinor: input.costMinor, stockQuantity: input.stockQuantity,
    reorderLevel: input.reorderLevel, isActive: input.isActive, createdAt: old?.createdAt ?? now(), updatedAt: now(),
  }
  await db.transaction('rw', db.products, db.stockMovements, async () => {
    await db.products.put(product)
    const delta = input.stockQuantity - (old?.stockQuantity ?? 0)
    if (delta !== 0) {
      const movement: StockMovement = { id: id(), tenantId, productId: product.id, quantityDelta: delta, reason: old ? 'adjustment' : 'opening', referenceId: product.id, createdAt: now() }
      await db.stockMovements.add(movement)
    }
  })
  return product
}

export async function deleteProduct(tenantId: string, productId: string) {
  const product = await db.products.get(productId)
  if (!product || product.tenantId !== tenantId) throw new Error('Product not found in this business.')
  const [hasSales, hasMovements] = await Promise.all([
    db.saleItems.where('productId').equals(productId).count(),
    db.stockMovements.where('productId').equals(productId).count(),
  ])
  if (hasSales || hasMovements) {
    await db.products.update(productId, { isActive: false, updatedAt: now() })
    return 'archived' as const
  }
  await db.products.delete(productId)
  return 'deleted' as const
}

export function currencyDigits(currency: string) {
  return ['JPY', 'KRW', 'CLP', 'VND'].includes(currency.toUpperCase()) ? 0 : ['KWD', 'BHD', 'OMR', 'JOD', 'TND'].includes(currency.toUpperCase()) ? 3 : 2
}

export function amountToMinor(value: string, currency: string) {
  const digits = currencyDigits(currency), n = Number(value)
  if (!Number.isFinite(n) || n < 0) throw new Error('Enter a valid non-negative amount.')
  const factor = 10 ** digits, minor = Math.round((n + Number.EPSILON) * factor)
  if (!Number.isSafeInteger(minor)) throw new Error('Amount is too large.')
  return minor
}

export function formatMoney(minor: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency', currency: currency.toUpperCase(),
    minimumFractionDigits: currencyDigits(currency), maximumFractionDigits: currencyDigits(currency),
  }).format(minor / 10 ** currencyDigits(currency))
}

export interface CheckoutLine { productId: string; quantity: number }
export interface CompletedSale { sale: Sale; items: SaleItem[] }

export async function completeCashSale(business: Business, lines: CheckoutLine[], cashReceivedMinor: number, idempotencyKey: string): Promise<CompletedSale> {
  if (!lines.length) throw new Error('Add at least one product to the cart.')
  if (!Number.isSafeInteger(cashReceivedMinor) || cashReceivedMinor < 0) throw new Error('Enter a valid cash amount.')
  if (!idempotencyKey) throw new Error('Sale reference is missing. Please try again.')
  const saleId = id()
  const createdAt = now()
  const receiptNumber = `POS-${createdAt.slice(0, 10).replaceAll('-', '')}-${saleId.slice(0, 8).toUpperCase()}`
  let completed: CompletedSale | undefined

  await db.transaction('rw', [db.sales, db.saleItems, db.products, db.stockMovements, db.outbox, db.cashShifts], async () => {
    const duplicate = await db.sales.where('[tenantId+idempotencyKey]').equals([business.id, idempotencyKey]).first()
    if (duplicate) throw new Error('This sale has already been recorded.')
    const cashierShift = await db.cashShifts.where('[tenantId+status]').equals([business.id, 'open']).first()
    if (!cashierShift) throw new Error('Open a cashier shift before completing a cash sale.')
    const items: SaleItem[] = []
    let subtotalMinor = 0

    for (const line of lines) {
      if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new Error('Product quantities must be whole numbers greater than zero.')
      const product = await db.products.get(line.productId)
      if (!product || product.tenantId !== business.id || !product.isActive) throw new Error('A product in the cart is no longer available. Refresh the product list.')
      if (product.stockQuantity < line.quantity) throw new Error(`Not enough stock for ${product.name}. Available: ${product.stockQuantity}.`)
      const lineTotalMinor = product.priceMinor * line.quantity
      if (!Number.isSafeInteger(lineTotalMinor)) throw new Error('Sale amount is too large.')
      subtotalMinor += lineTotalMinor
      if (!Number.isSafeInteger(subtotalMinor)) throw new Error('Sale total is too large.')
      items.push({
        id: id(), tenantId: business.id, saleId, productId: product.id,
        productNameSnapshot: product.name, skuSnapshot: product.sku, quantity: line.quantity,
        unitPriceMinor: product.priceMinor, lineTotalMinor,
      })
    }

    if (cashReceivedMinor < subtotalMinor) throw new Error('Cash received is less than the amount due.')
    const changeMinor = cashReceivedMinor - subtotalMinor
    const sale: Sale = {
      id: saleId, tenantId: business.id, branchId: 'local-default', receiptNumber, idempotencyKey,
      businessNameSnapshot: business.name, businessAddressSnapshot: business.address, businessPhoneSnapshot: business.phone,
      currencyCode: business.currencyCode, subtotalMinor, discountMinor: 0, totalMinor: subtotalMinor,
      paymentMethod: 'cash', cashReceivedMinor, changeMinor, paymentStatus: 'paid', cashierShiftId: cashierShift.id, createdAt, syncStatus: 'pending',
    }

    await db.sales.add(sale)
    await db.saleItems.bulkAdd(items)
    for (const line of lines) {
      const product = await db.products.get(line.productId)
      if (!product || product.tenantId !== business.id || product.stockQuantity < line.quantity) throw new Error('Stock changed while completing the sale. No sale was saved.')
      await db.products.update(product.id, { stockQuantity: product.stockQuantity - line.quantity, updatedAt: createdAt })
      const movement: StockMovement = {
        id: id(), tenantId: business.id, productId: product.id, quantityDelta: -line.quantity,
        reason: 'sale', referenceId: saleId, createdAt,
      }
      await db.stockMovements.add(movement)
    }
    const outbox: OutboxOperation = {
      id: id(), tenantId: business.id, operationType: 'sale.created', idempotencyKey,
      payload: { sale, items }, status: 'pending', createdAt, attempts: 0,
    }
    await db.outbox.add(outbox)
    completed = { sale, items }
  })
  if (!completed) throw new Error('The sale could not be completed.')
  return completed
}

export async function listSales(tenantId: string) {
  return db.sales.where('tenantId').equals(tenantId).reverse().sortBy('createdAt')
}


export async function listSaleItems(tenantId: string, saleId?: string) {
  const items = await db.saleItems.where('tenantId').equals(tenantId).toArray()
  return saleId ? items.filter(item => item.saleId === saleId) : items
}


export interface PurchaseLineInput { productId: string; quantity: number; unitCostMinor: number }

export async function listSuppliers(tenantId: string) {
  return db.suppliers.where('tenantId').equals(tenantId).sortBy('name')
}

export async function saveSupplier(tenantId: string, input: Pick<Supplier, 'name' | 'contactName' | 'phone' | 'email' | 'address'>, existingId?: string) {
  const name = input.name.trim()
  if (!name) throw new Error('Supplier name is required.')
  if (input.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) throw new Error('Enter a valid supplier email address.')
  const existing = existingId ? await db.suppliers.get(existingId) : undefined
  if (existingId && (!existing || existing.tenantId !== tenantId)) throw new Error('Supplier not found in this business.')
  const supplier: Supplier = {
    id: existingId ?? id(), tenantId, name, contactName: input.contactName?.trim() || undefined,
    phone: input.phone?.trim() || undefined, email: input.email?.trim() || undefined,
    address: input.address?.trim() || undefined, createdAt: existing?.createdAt ?? now(), updatedAt: now(),
  }
  await db.suppliers.put(supplier)
  return supplier
}

export async function deleteSupplier(tenantId: string, supplierId: string) {
  const supplier = await db.suppliers.get(supplierId)
  if (!supplier || supplier.tenantId !== tenantId) throw new Error('Supplier not found in this business.')
  const used = await db.purchases.where('supplierId').equals(supplierId).count()
  if (used) throw new Error('This supplier has purchase history and cannot be deleted.')
  await db.suppliers.delete(supplierId)
}

export async function listPurchases(tenantId: string) {
  return db.purchases.where('tenantId').equals(tenantId).reverse().sortBy('createdAt')
}

export async function listPurchaseItems(tenantId: string) {
  return db.purchaseItems.where('tenantId').equals(tenantId).toArray()
}

export async function listStockMovements(tenantId: string) {
  return db.stockMovements.where('tenantId').equals(tenantId).reverse().sortBy('createdAt')
}

export async function createPurchase(business: Business, supplierId: string, lines: PurchaseLineInput[], referenceInput: string, idempotencyKey: string) {
  if (!lines.length) throw new Error('Add at least one product to this purchase.')
  if (!idempotencyKey) throw new Error('Purchase reference is missing. Please try again.')
  const createdAt = now()
  const purchaseId = id()
  const referenceNumber = referenceInput.trim() || `PUR-${createdAt.slice(0,10).replaceAll('-','')}-${purchaseId.slice(0,8).toUpperCase()}`
  let result: { purchase: Purchase; items: PurchaseItem[] } | undefined
  await db.transaction('rw', [db.suppliers, db.purchases, db.purchaseItems, db.products, db.stockMovements, db.outbox], async () => {
    const supplier = await db.suppliers.get(supplierId)
    if (!supplier || supplier.tenantId !== business.id) throw new Error('Select a valid supplier.')
    const duplicateKey = await db.purchases.where('[tenantId+idempotencyKey]').equals([business.id, idempotencyKey]).first()
    if (duplicateKey) throw new Error('This purchase has already been recorded.')
    const duplicateRef = await db.purchases.where('[tenantId+referenceNumber]').equals([business.id, referenceNumber]).first()
    if (duplicateRef) throw new Error('That invoice/reference number is already used.')
    const quantities = new Map<string, number>()
    for (const line of lines) {
      if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new Error('Purchase quantities must be whole numbers greater than zero.')
      if (!Number.isSafeInteger(line.unitCostMinor) || line.unitCostMinor < 0) throw new Error('Enter a valid non-negative unit cost.')
      quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.quantity)
    }
    const items: PurchaseItem[] = []
    let totalCostMinor = 0
    for (const [productId, quantity] of quantities) {
      const sourceLine = lines.find(line => line.productId === productId)!
      const product = await db.products.get(productId)
      if (!product || product.tenantId !== business.id || !product.isActive) throw new Error('A selected product is unavailable in this business.')
      const unitCostMinor = sourceLine.unitCostMinor
      const lineTotalMinor = unitCostMinor * quantity
      if (!Number.isSafeInteger(lineTotalMinor)) throw new Error('Purchase line amount is too large.')
      totalCostMinor += lineTotalMinor
      if (!Number.isSafeInteger(totalCostMinor)) throw new Error('Purchase total is too large.')
      items.push({ id: id(), tenantId: business.id, purchaseId, productId, productNameSnapshot: product.name, skuSnapshot: product.sku, quantity, unitCostMinor, lineTotalMinor })
    }
    const purchase: Purchase = { id: purchaseId, tenantId: business.id, supplierId, supplierNameSnapshot: supplier.name, referenceNumber, idempotencyKey, totalCostMinor, createdAt }
    await db.purchases.add(purchase)
    await db.purchaseItems.bulkAdd(items)
    for (const item of items) {
      const product = await db.products.get(item.productId)
      if (!product || product.tenantId !== business.id) throw new Error('A product changed during purchase recording.')
      const nextStock = product.stockQuantity + item.quantity
      if (!Number.isSafeInteger(nextStock)) throw new Error('Resulting stock quantity is too large.')
      const weightedCostNumerator = product.stockQuantity * product.costMinor + item.quantity * item.unitCostMinor
      const nextCost = nextStock > 0 ? Math.round(weightedCostNumerator / nextStock) : item.unitCostMinor
      if (!Number.isSafeInteger(weightedCostNumerator) || !Number.isSafeInteger(nextCost)) throw new Error('Weighted average cost is too large.')
      await db.products.update(product.id, { stockQuantity: nextStock, costMinor: nextCost, updatedAt: createdAt })
      await db.stockMovements.add({ id: id(), tenantId: business.id, productId: product.id, quantityDelta: item.quantity, reason: 'purchase', referenceId: purchaseId, note: referenceNumber, createdAt })
    }
    await db.outbox.add({ id: id(), tenantId: business.id, operationType: 'purchase.created', idempotencyKey, payload: { purchase, items }, status: 'pending', createdAt, attempts: 0 })
    result = { purchase, items }
  })
  if (!result) throw new Error('Purchase could not be completed.')
  return result
}

export async function adjustStock(business: Business, productId: string, quantityDelta: number, note: string, idempotencyKey: string) {
  const cleanNote = note.trim()
  if (!Number.isSafeInteger(quantityDelta) || quantityDelta === 0) throw new Error('Enter a non-zero whole-number stock change.')
  if (!cleanNote) throw new Error('A reason is required for every stock adjustment.')
  if (!idempotencyKey) throw new Error('Adjustment reference is missing. Please try again.')
  const createdAt = now()
  const movementId = id()
  await db.transaction('rw', db.products, db.stockMovements, db.outbox, async () => {
    const duplicate = await db.outbox.where('idempotencyKey').equals(idempotencyKey).first()
    if (duplicate) throw new Error('This stock adjustment has already been recorded.')
    const product = await db.products.get(productId)
    if (!product || product.tenantId !== business.id) throw new Error('Product not found in this business.')
    const nextStock = product.stockQuantity + quantityDelta
    if (!Number.isSafeInteger(nextStock) || nextStock < 0) throw new Error('Stock cannot become negative.')
    const movement: StockMovement = { id: movementId, tenantId: business.id, productId, quantityDelta, reason: 'adjustment', referenceId: movementId, note: cleanNote, createdAt }
    await db.products.update(productId, { stockQuantity: nextStock, updatedAt: createdAt })
    await db.stockMovements.add(movement)
    await db.outbox.add({ id: id(), tenantId: business.id, operationType: 'stock.adjusted', idempotencyKey, payload: movement, status: 'pending', createdAt, attempts: 0 })
  })
}

export async function getOpenCashShift(tenantId: string) {
  return db.cashShifts.where('[tenantId+status]').equals([tenantId, 'open']).first()
}
export async function listCashShifts(tenantId: string) {
  return db.cashShifts.where('tenantId').equals(tenantId).reverse().sortBy('openedAt')
}
export async function listCashMovements(tenantId: string) {
  return db.cashMovements.where('tenantId').equals(tenantId).reverse().sortBy('createdAt')
}
export async function openCashShift(business: Business, cashierName: string, openingCashMinor: number) {
  const name = cashierName.trim()
  if (!name) throw new Error('Enter the cashier name.')
  if (!Number.isSafeInteger(openingCashMinor) || openingCashMinor < 0) throw new Error('Opening cash must be a valid non-negative amount.')
  const shift: CashShift = { id: id(), tenantId: business.id, cashierName: name, openingCashMinor, openedAt: now(), status: 'open' }
  await db.transaction('rw', db.cashShifts, async () => {
    const open = await db.cashShifts.where('[tenantId+status]').equals([business.id, 'open']).first()
    if (open) throw new Error('A cash shift is already open. Close it before opening another.')
    await db.cashShifts.add(shift)
  })
  return shift
}
export async function recordCashMovement(business: Business, direction: 'in' | 'out', amountMinor: number, reason: string, idempotencyKey: string) {
  const cleanReason = reason.trim()
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('Enter an amount greater than zero.')
  if (!cleanReason) throw new Error('A reason is required.')
  if (!idempotencyKey) throw new Error('Transaction reference is missing.')
  let saved: CashMovement | undefined
  await db.transaction('rw', [db.cashShifts, db.cashMovements, db.sales], async () => {
    const duplicate = await db.cashMovements.where('[tenantId+idempotencyKey]').equals([business.id, idempotencyKey]).first()
    if (duplicate) throw new Error('This cash movement has already been recorded.')
    const shift = await getOpenCashShift(business.id)
    if (!shift) throw new Error('Open a cashier shift first.')
    if (direction === 'out') {
      const expected = await calculateExpectedCash(shift)
      if (expected < amountMinor) throw new Error('Cash out exceeds the expected drawer balance.')
    }
    saved = { id: id(), tenantId: business.id, shiftId: shift.id, direction, amountMinor, reason: cleanReason, createdAt: now(), idempotencyKey }
    await db.cashMovements.add(saved)
  })
  return saved!
}
export async function calculateExpectedCash(shift: CashShift) {
  const [sales, movements] = await Promise.all([
    db.sales.where('tenantId').equals(shift.tenantId).toArray(),
    db.cashMovements.where('shiftId').equals(shift.id).toArray(),
  ])
  const cashSales = sales.filter(s => s.cashierShiftId === shift.id && s.paymentMethod === 'cash' && s.paymentStatus === 'paid').reduce((sum, s) => sum + s.totalMinor, 0)
  return shift.openingCashMinor + cashSales + movements.filter(m => m.direction === 'in').reduce((sum,m) => sum + m.amountMinor,0) - movements.filter(m => m.direction === 'out').reduce((sum,m) => sum + m.amountMinor,0)
}
export async function closeCashShift(tenantId: string, countedCashMinor: number) {
  if (!Number.isSafeInteger(countedCashMinor) || countedCashMinor < 0) throw new Error('Enter a valid counted cash amount.')
  let closed: CashShift | undefined
  await db.transaction('rw', db.cashShifts, db.cashMovements, db.sales, async () => {
    const shift = await getOpenCashShift(tenantId)
    if (!shift) throw new Error('There is no open cashier shift.')
    const closedAt = now()
    const expectedCashMinor = await calculateExpectedCash({ ...shift, closedAt })
    closed = { ...shift, closedAt, countedCashMinor, expectedCashMinor, varianceMinor: countedCashMinor - expectedCashMinor, status: 'closed' }
    await db.cashShifts.put(closed)
  })
  return closed!
}
