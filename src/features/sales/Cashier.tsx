import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Barcode, CheckCircle2, Minus, Plus, Printer, Search, ShoppingCart, Trash2, X } from 'lucide-react'
import type { Business, Product } from '../../data/database'
import { amountToMinor, completeCashSale, currencyDigits, formatMoney, getOpenShift, listProducts, type CompletedSale } from '../../data/repositories'

type CartLine = { product: Product; quantity: number }
type Copy = {
  eyebrow: string; title: string; subtitle: string; search: string; available: string; cart: string
  emptyCart: string; subtotal: string; amountDue: string; cashReceived: string; change: string
  complete: string; processing: string; insufficient: string; receipt: string; print: string
  done: string; newSale: string; stock: string; remove: string; close: string; noProducts: string
}
const copy: Record<'si' | 'en' | 'ta', Copy> = {
  si: {
    eyebrow: 'විකුණුම්', title: 'Cashier', subtitle: 'භාණ්ඩ තෝරා මුදල් ගෙවීම සම්පූර්ණ කරන්න.',
    search: 'නම, SKU හෝ barcode සොයන්න / scan කරන්න', available: 'විකිණීමට ඇති භාණ්ඩ', cart: 'Cart',
    emptyCart: 'Cart එක හිස්ය', subtotal: 'එකතුව', amountDue: 'ගෙවිය යුතු මුදල',
    cashReceived: 'ලැබුණු මුදල්', change: 'ඉතිරි මුදල', complete: 'විකිණීම සම්පූර්ණ කරන්න',
    processing: 'සුරකිමින්...', insufficient: 'ලැබුණු මුදල ප්‍රමාණවත් නැත.',
    receipt: 'විකුණුම් රිසිට්පත', print: 'Print receipt', done: 'සාර්ථකයි',
    newSale: 'නව විකිණීමක්', stock: 'තොග', remove: 'ඉවත් කරන්න', close: 'වසන්න', noProducts: 'විකිණීමට භාණ්ඩ නැත',
  },
  en: {
    eyebrow: 'SALES', title: 'Cashier', subtitle: 'Add products, take cash and issue a receipt.',
    search: 'Search name, SKU or scan barcode', available: 'Available products', cart: 'Cart',
    emptyCart: 'Your cart is empty', subtotal: 'Subtotal', amountDue: 'Amount due',
    cashReceived: 'Cash received', change: 'Change', complete: 'Complete cash sale',
    processing: 'Saving sale...', insufficient: 'Cash received is not enough.',
    receipt: 'Sales receipt', print: 'Print receipt', done: 'Sale complete',
    newSale: 'New sale', stock: 'Stock', remove: 'Remove', close: 'Close', noProducts: 'No products available for sale',
  },
  ta: {
    eyebrow: 'விற்பனை', title: 'பணப்பெட்டி', subtitle: 'பொருட்களைச் சேர்த்து பணம் பெற்று ரசீது வழங்குங்கள்.',
    search: 'பெயர், SKU அல்லது barcode தேடுங்கள்', available: 'விற்பனைக்கான பொருட்கள்', cart: 'கூடை',
    emptyCart: 'கூடை காலியாக உள்ளது', subtotal: 'கூட்டுத்தொகை', amountDue: 'செலுத்த வேண்டியது',
    cashReceived: 'பெற்ற பணம்', change: 'மீதம்', complete: 'பண விற்பனையை முடிக்கவும்',
    processing: 'சேமிக்கிறது...', insufficient: 'பெற்ற பணம் போதவில்லை.',
    receipt: 'விற்பனை ரசீது', print: 'ரசீதை அச்சிடு', done: 'விற்பனை முடிந்தது',
    newSale: 'புதிய விற்பனை', stock: 'இருப்பு', remove: 'அகற்று', close: 'மூடு', noProducts: 'விற்பனைக்கான பொருட்கள் இல்லை',
  },
}

export default function Cashier({ business, language, onSaleComplete }: { business: Business; language: 'si' | 'en' | 'ta'; onSaleComplete: () => void }) {
  const t = copy[language]
  const [products, setProducts] = useState<Product[]>([])
  const [shiftOpen, setShiftOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [cash, setCash] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [completed, setCompleted] = useState<CompletedSale>()
  const digits = currencyDigits(business.currencyCode)

  async function refreshProducts() { setProducts((await listProducts(business.id)).filter(p => p.isActive)) }
  useEffect(() => { void refreshProducts(); void getOpenShift(business.id).then(s => setShiftOpen(Boolean(s))) }, [business.id])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return products
    return products.filter(p => [p.name, p.sku, p.barcode ?? '', p.category].some(v => v.toLowerCase().includes(q)))
  }, [products, query])
  const total = cart.reduce((sum, line) => sum + line.product.priceMinor * line.quantity, 0)
  const cashMinor = cash.trim() ? (() => { try { return amountToMinor(cash, business.currencyCode) } catch { return -1 } })() : -1
  const change = cashMinor >= total && total > 0 ? cashMinor - total : 0

  function addProduct(product: Product) {
    if (!product.isActive || product.stockQuantity < 1) return
    setError('')
    setCart(current => {
      const found = current.find(line => line.product.id === product.id)
      if (found) return current.map(line => line.product.id === product.id
        ? { ...line, quantity: Math.min(line.quantity + 1, product.stockQuantity) } : line)
      return [...current, { product, quantity: 1 }]
    })
    setCash('')
  }

  function scanOrSearch(e: FormEvent) {
    e.preventDefault()
    const q = query.trim().toLowerCase()
    if (!q) return
    const exact = products.find(p => p.barcode?.toLowerCase() === q || p.sku.toLowerCase() === q)
    if (exact) { addProduct(exact); setQuery('') }
  }

  function setQuantity(productId: string, next: number) {
    setCart(current => current.flatMap(line => {
      if (line.product.id !== productId) return [line]
      if (next < 1) return []
      return [{ ...line, quantity: Math.min(next, line.product.stockQuantity) }]
    }))
    setCash('')
  }

  async function checkout(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!shiftOpen) { setError('Open a cashier shift in Cash & shifts before taking payment.'); return }
    if (!cart.length) { setError('Add at least one product to the cart.'); return }
    if (cashMinor < total) { setError(t.insufficient); return }
    setSaving(true)
    try {
      const result = await completeCashSale(
        business,
        cart.map(line => ({ productId: line.product.id, quantity: line.quantity })),
        cashMinor,
        crypto.randomUUID(),
      )
      setCompleted(result)
      setCart([])
      setCash('')
      await refreshProducts()
      onSaleComplete()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete the sale.')
      await refreshProducts()
    } finally {
      setSaving(false)
    }
  }

  function startNewSale() { setCompleted(undefined); setError(''); setQuery('') }

  return <section className="cashier-page">
    <div className="module-heading"><div><small>{t.eyebrow}</small><h1>{t.title}</h1><p>{t.subtitle}</p></div></div>
    {!shiftOpen && <p className="form-error" role="alert">Open a cashier shift in Cash & shifts before completing a sale.</p>}
    <div className="cashier-layout">
      <section className="cashier-products">
        <div className="cashier-section-head"><b>{t.available}</b><span>{filtered.length}</span></div>
        <form className="cashier-search" onSubmit={scanOrSearch}>
          <Search size={17}/><input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search}/>
          <button type="submit" aria-label="Add scanned product"><Barcode size={18}/></button>
        </form>
        {filtered.length ? <div className="cashier-product-grid">{filtered.map(product =>
          <button className="cashier-product" key={product.id} onClick={() => addProduct(product)} disabled={product.stockQuantity < 1}>
            <span className="cashier-product-icon"><ShoppingCart size={18}/></span>
            <b>{product.name}</b><small>{product.sku}</small>
            <strong>{formatMoney(product.priceMinor, business.currencyCode)}</strong>
            <em className={product.stockQuantity <= product.reorderLevel ? 'stock-warning' : ''}>{t.stock}: {product.stockQuantity}</em>
          </button>
        )}</div> : <div className="cashier-empty">{t.noProducts}</div>}
      </section>
      <section className="cashier-cart">
        <div className="cashier-section-head"><b>{t.cart}</b><span>{cart.reduce((sum, line) => sum + line.quantity, 0)}</span></div>
        {cart.length ? <div className="cart-lines">{cart.map(line =>
          <div className="cart-line" key={line.product.id}>
            <div className="cart-line-info"><b>{line.product.name}</b><small>{formatMoney(line.product.priceMinor, business.currencyCode)} · {line.product.sku}</small></div>
            <div className="quantity-control">
              <button onClick={() => setQuantity(line.product.id, line.quantity - 1)} aria-label="Decrease quantity"><Minus size={13}/></button>
              <span>{line.quantity}</span>
              <button onClick={() => setQuantity(line.product.id, line.quantity + 1)} disabled={line.quantity >= line.product.stockQuantity} aria-label="Increase quantity"><Plus size={13}/></button>
            </div>
            <b className="line-total">{formatMoney(line.product.priceMinor * line.quantity, business.currencyCode)}</b>
            <button className="icon danger-icon cart-remove" onClick={() => setQuantity(line.product.id, 0)} aria-label={t.remove}><Trash2 size={15}/></button>
          </div>
        )}</div> : <div className="cart-empty"><ShoppingCart size={25}/><b>{t.emptyCart}</b></div>}
        <div className="cart-summary">
          <div><span>{t.subtotal}</span><b>{formatMoney(total, business.currencyCode)}</b></div>
          <div className="amount-due"><span>{t.amountDue}</span><b>{formatMoney(total, business.currencyCode)}</b></div>
          <form className="cash-payment" onSubmit={checkout}>
            <label>{t.cashReceived}<span>{business.currencyCode}</span></label>
            <input type="number" min="0" step={digits === 0 ? '1' : digits === 3 ? '0.001' : '0.01'} value={cash} onChange={e => setCash(e.target.value)} placeholder="0.00" disabled={!cart.length}/>
            <div className="change-row"><span>{t.change}</span><b>{formatMoney(change, business.currencyCode)}</b></div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary checkout-button" disabled={saving || !cart.length || cashMinor < total}>{saving ? t.processing : t.complete}</button>
          </form>
        </div>
      </section>
    </div>
    {completed && <div className="form-overlay receipt-overlay">
      <section className="receipt-dialog">
        <div className="receipt-dialog-head"><span><CheckCircle2 size={20}/>{t.done}</span><button className="icon" onClick={startNewSale} aria-label={t.close}><X/></button></div>
        <div className="print-receipt" id="print-receipt">
          <h2>{completed.sale.businessNameSnapshot}</h2>
          {completed.sale.businessAddressSnapshot && <p>{completed.sale.businessAddressSnapshot}</p>}
          {completed.sale.businessPhoneSnapshot && <p>{completed.sale.businessPhoneSnapshot}</p>}
          <h3>{t.receipt}</h3>
          <div className="receipt-meta"><span>{completed.sale.receiptNumber}</span><span>{new Date(completed.sale.createdAt).toLocaleString()}</span></div>
          <hr/>
          {completed.items.map(item => <div className="receipt-item" key={item.id}>
            <span>{item.productNameSnapshot} × {item.quantity}</span><b>{formatMoney(item.lineTotalMinor, business.currencyCode)}</b>
          </div>)}
          <hr/>
          <div className="receipt-item"><span>{t.subtotal}</span><b>{formatMoney(completed.sale.subtotalMinor, business.currencyCode)}</b></div>
          <div className="receipt-item"><span>{t.amountDue}</span><b>{formatMoney(completed.sale.totalMinor, business.currencyCode)}</b></div>
          <div className="receipt-item"><span>{t.cashReceived}</span><b>{formatMoney(completed.sale.cashReceivedMinor, business.currencyCode)}</b></div>
          <div className="receipt-item"><span>{t.change}</span><b>{formatMoney(completed.sale.changeMinor, business.currencyCode)}</b></div>
          <p className="receipt-thanks">Thank you</p>
        </div>
        <div className="receipt-actions"><button className="outline" onClick={startNewSale}>{t.newSale}</button><button className="primary" onClick={() => window.print()}><Printer size={15}/>{t.print}</button></div>
      </section>
    </div>}
  </section>
}
