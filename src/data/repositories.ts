import { db, type Business, type Product, type Sale, type SaleItem, type StockMovement, type OutboxOperation, type Supplier, type Purchase, type PurchaseItem, type CashierShift, type CashMovement, type SaleReturn, type SaleReturnItem } from './database'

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

  const productId = existingId ?? id()
  let saved!: Product
  await db.transaction('rw', db.products, db.stockMovements, async () => {
    // Read the latest stock and validate unique fields inside the same write
    // transaction so an old edit form cannot overwrite a concurrent sale.
    const all = await db.products.where('tenantId').equals(tenantId).toArray()
    if (all.some(p => p.id !== existingId && p.sku.toLowerCase() === sku.toLowerCase())) throw new Error('That SKU is already used by another product.')
    if (barcode && all.some(p => p.id !== existingId && p.barcode === barcode)) throw new Error('That barcode is already used by another product.')
    const old = existingId ? all.find(p => p.id === existingId) : undefined
    if (existingId && !old) throw new Error('Product not found in this business.')

    saved = {
      id: productId, tenantId, name, sku, barcode, category: input.category.trim(),
      priceMinor: input.priceMinor, costMinor: input.costMinor, stockQuantity: old?.stockQuantity ?? input.stockQuantity,
      reorderLevel: input.reorderLevel, isActive: input.isActive, createdAt: old?.createdAt ?? now(), updatedAt: now(),
    }
    await db.products.put(saved)
    if (!old && input.stockQuantity !== 0) {
      const movement: StockMovement = { id: id(), tenantId, productId: saved.id, quantityDelta: input.stockQuantity, reason: 'opening', referenceId: saved.id, createdAt: now() }
      await db.stockMovements.add(movement)
    }
  })
  return saved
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
  const receiptDateParts = new Intl.DateTimeFormat('en-CA', { timeZone: business.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(createdAt))
  const receiptDate = ['year', 'month', 'day'].map(type => receiptDateParts.find(part => part.type === type)?.value ?? '').join('')
  const receiptNumber = `POS-${receiptDate}-${saleId.slice(0, 8).toUpperCase()}`
  let completed: CompletedSale | undefined

  await db.transaction('rw', [db.sales, db.saleItems, db.products, db.stockMovements, db.outbox, db.cashierShifts], async () => {
    // Idempotent retries must return the original committed sale, even if its shift
    // has since closed. Never require a new shift or deduct stock a second time.
    const duplicate = await db.sales.where('[tenantId+idempotencyKey]').equals([business.id, idempotencyKey]).first()
    if (duplicate) {
      const previousItems = await db.saleItems.where('saleId').equals(duplicate.id).toArray()
      completed = { sale: duplicate, items: previousItems }
      return
    }

    const shift = await db.cashierShifts.where('tenantId').equals(business.id).filter(s => s.status === 'open').first()
    if (!shift) throw new Error('Open a cashier shift before completing a cash sale.')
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
      paymentMethod: 'cash', cashReceivedMinor, changeMinor, paymentStatus: 'paid', createdAt, syncStatus: 'pending', cashierShiftId: shift.id,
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
    const productIds = new Set<string>()
    for (const line of lines) {
      if (productIds.has(line.productId)) throw new Error('Add each product only once per purchase.')
      productIds.add(line.productId)
    }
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

export async function getOpenShift(tenantId:string) {
  return db.cashierShifts.where('tenantId').equals(tenantId).filter(s=>s.status==='open').first()
}
export async function listShifts(tenantId:string) {
  return db.cashierShifts.where('tenantId').equals(tenantId).reverse().sortBy('openedAt')
}
export async function listCashMovements(tenantId:string) {
  return db.cashMovements.where('tenantId').equals(tenantId).reverse().sortBy('createdAt')
}
export function calculateExpectedCashFromRecords(
  openingCashMinor: number,
  shiftId: string,
  sales: Pick<Sale, 'cashierShiftId' | 'totalMinor'>[],
  movements: Pick<CashMovement, 'shiftId' | 'type' | 'amountMinor'>[],
) {
  const cashSales = sales
    .filter(sale => sale.cashierShiftId === shiftId)
    .reduce((total, sale) => total + sale.totalMinor, 0)
  const shiftMovements = movements.filter(movement => movement.shiftId === shiftId)
  const cashIn = shiftMovements.filter(movement => movement.type === 'cash_in').reduce((total, movement) => total + movement.amountMinor, 0)
  const cashOutAndRefunds = shiftMovements
    .filter(movement => movement.type === 'cash_out' || movement.type === 'refund')
    .reduce((total, movement) => total + movement.amountMinor, 0)

  return openingCashMinor + cashSales + cashIn - cashOutAndRefunds
}

export async function calculateExpectedCash(tenantId:string, shift:CashierShift) {
  const [sales,moves] = await Promise.all([
    db.sales.where('tenantId').equals(tenantId).toArray(),
    db.cashMovements.where('shiftId').equals(shift.id).toArray(),
  ])
  return calculateExpectedCashFromRecords(shift.openingCashMinor, shift.id, sales, moves)
}
export async function openCashierShift(tenantId:string,cashierName:string,openingCashMinor:number) {
  const name=cashierName.trim()
  if(!name) throw new Error('Enter the cashier name.')
  if(!Number.isSafeInteger(openingCashMinor)||openingCashMinor<0) throw new Error('Enter a valid opening cash amount.')
  const shift:CashierShift={id:id(),tenantId,cashierName:name,openingCashMinor,openedAt:now(),status:'open'}
  await db.transaction('rw',db.cashierShifts,async()=>{
    const open=await db.cashierShifts.where('tenantId').equals(tenantId).filter(s=>s.status==='open').first()
    if(open) throw new Error('A cashier shift is already open for this business on this device.')
    await db.cashierShifts.add(shift)
  })
  return shift
}
export async function recordCashMovement(tenantId:string,type:'cash_in'|'cash_out',amountMinor:number,reason:string) {
  const note=reason.trim()
  if(!Number.isSafeInteger(amountMinor)||amountMinor<=0||!note) throw new Error('Enter a valid amount and reason.')
  let movement:CashMovement|undefined
  await db.transaction('rw',db.cashierShifts,db.cashMovements,db.sales,async()=>{
    const shift=await db.cashierShifts.where('tenantId').equals(tenantId).filter(s=>s.status==='open').first()
    if(!shift) throw new Error('There is no open cashier shift.')
    const expected=await calculateExpectedCash(tenantId,shift)
    if(type==='cash_out'&&amountMinor>expected) throw new Error('Cash out exceeds the expected drawer balance.')
    movement={id:id(),tenantId,shiftId:shift.id,type,amountMinor,reason:note,createdAt:now()}
    await db.cashMovements.add(movement)
  })
  return movement!
}
export async function closeCashierShift(tenantId:string,countedCashMinor:number) {
  if(!Number.isSafeInteger(countedCashMinor)||countedCashMinor<0) throw new Error('Enter a valid counted cash amount.')
  let closed:CashierShift|undefined
  await db.transaction('rw',[db.cashierShifts,db.cashMovements,db.sales],async()=>{
    const shift=await db.cashierShifts.where('tenantId').equals(tenantId).filter(s=>s.status==='open').first()
    if(!shift) throw new Error('There is no open cashier shift.')
    const expectedCashMinor=await calculateExpectedCash(tenantId,shift)
    closed={...shift,closedAt:now(),closingCashMinor:countedCashMinor,expectedCashMinor,varianceMinor:countedCashMinor-expectedCashMinor,status:'closed'}
    await db.cashierShifts.put(closed)
  })
  return closed!
}
export async function createSaleReturn(business:Business,saleId:string,lines:{saleItemId:string;quantity:number;restock:boolean}[],reason:string,idempotencyKey:string) {
  const note=reason.trim()
  if(!note||!lines.length||!idempotencyKey) throw new Error('Return reason, items and reference are required.')
  const returnId=id(),createdAt=now()
  let result:{record:SaleReturn;items:SaleReturnItem[]}|undefined
  await db.transaction('rw',[db.sales,db.saleItems,db.saleReturns,db.saleReturnItems,db.products,db.stockMovements,db.cashierShifts,db.cashMovements,db.outbox],async()=>{
    const duplicate=await db.saleReturns.where('[tenantId+idempotencyKey]').equals([business.id,idempotencyKey]).first()
    if(duplicate) throw new Error('This return has already been recorded.')
    const sale=await db.sales.get(saleId)
    if(!sale||sale.tenantId!==business.id||!['paid','partially_refunded'].includes(sale.paymentStatus)) throw new Error('Only a paid or partially refunded sale can be returned.')
    const sold=await db.saleItems.where('saleId').equals(saleId).toArray()
    const previous=await db.saleReturnItems.where('saleId').equals(saleId).toArray()
    const requestedByItem=new Map<string,number>()
    for(const line of lines){
      if(!Number.isSafeInteger(line.quantity)||line.quantity<1) throw new Error('Return quantities must be whole numbers greater than zero.')
      requestedByItem.set(line.saleItemId,(requestedByItem.get(line.saleItemId)??0)+line.quantity)
    }
    for(const [saleItemId,quantity] of requestedByItem){
      const source=sold.find(x=>x.id===saleItemId)
      if(!source||source.tenantId!==business.id) throw new Error('A selected sale item is invalid.')
      const returned=previous.filter(x=>x.saleItemId===saleItemId).reduce((n,x)=>n+x.quantity,0)
      if(returned+quantity>source.quantity) throw new Error('Return quantity exceeds the remaining sold quantity.')
    }
    const items:SaleReturnItem[]=[]
    let totalRefundMinor=0
    for(const line of lines){
      const source=sold.find(x=>x.id===line.saleItemId)!
      const lineTotalMinor=source.unitPriceMinor*line.quantity
      if(!Number.isSafeInteger(lineTotalMinor)) throw new Error('Refund amount is too large.')
      totalRefundMinor+=lineTotalMinor
      items.push({id:id(),tenantId:business.id,returnId,saleId,saleItemId:source.id,productId:source.productId,productNameSnapshot:source.productNameSnapshot,skuSnapshot:source.skuSnapshot,quantity:line.quantity,unitPriceMinor:source.unitPriceMinor,lineTotalMinor,restock:line.restock})
    }
    if(!Number.isSafeInteger(totalRefundMinor)||totalRefundMinor<=0) throw new Error('Refund total must be greater than zero.')
    const shift=await db.cashierShifts.where('tenantId').equals(business.id).filter(s=>s.status==='open').first()
    if(!shift) throw new Error('Open a cashier shift before issuing a cash refund.')
    const record:SaleReturn={id:returnId,tenantId:business.id,saleId,receiptNumberSnapshot:sale.receiptNumber,idempotencyKey,refundMethod:'cash',totalRefundMinor,reason:note,createdAt}
    await db.saleReturns.add(record)
    await db.saleReturnItems.bulkAdd(items)
    for(const item of items) if(item.restock){
      const product=await db.products.get(item.productId)
      if(!product||product.tenantId!==business.id) throw new Error('A returned product is no longer available in this business.')
      const nextStock=product.stockQuantity+item.quantity
      if(!Number.isSafeInteger(nextStock)) throw new Error('Resulting stock quantity is too large.')
      await db.products.update(product.id,{stockQuantity:nextStock,updatedAt:createdAt})
      await db.stockMovements.add({id:id(),tenantId:business.id,productId:product.id,quantityDelta:item.quantity,reason:'return',referenceId:returnId,note,createdAt})
    }
    await db.cashMovements.add({id:id(),tenantId:business.id,shiftId:shift.id,type:'refund',amountMinor:totalRefundMinor,reason:note,referenceId:returnId,createdAt})
    await db.outbox.add({id:id(),tenantId:business.id,operationType:'sale.returned',idempotencyKey,payload:{record,items},status:'pending',createdAt,attempts:0})
    const allReturned=sold.every(source=>previous.filter(x=>x.saleItemId===source.id).reduce((n,x)=>n+x.quantity,0)+(requestedByItem.get(source.id)??0)>=source.quantity)
    const anyReturned=previous.length>0||items.length>0
    await db.sales.update(sale.id,{paymentStatus:allReturned?'refunded':anyReturned?'partially_refunded':'paid'})
    result={record,items}
  })
  return result!
}
export async function listSaleReturns(tenantId:string) { return db.saleReturns.where('tenantId').equals(tenantId).reverse().sortBy('createdAt') }
export async function listSaleReturnItems(tenantId:string) { return db.saleReturnItems.where('tenantId').equals(tenantId).toArray() }
