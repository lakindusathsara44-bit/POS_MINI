import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Plus, Search, Truck, X } from 'lucide-react'
import type { Business, Product, Purchase, PurchaseItem, StockMovement, Supplier } from '../../data/database'
import { adjustStock, amountToMinor, createPurchase, currencyDigits, deleteSupplier, formatMoney, listProducts, listPurchaseItems, listPurchases, listStockMovements, listSuppliers, saveSupplier } from '../../data/repositories'
import './InventoryCenter.css'

type Language = 'si' | 'en' | 'ta'
const words = {
  en: { stock: 'Stock overview', purchases: 'Purchases', suppliers: 'Suppliers', movements: 'Stock history', low: 'Low stock', search: 'Search products or SKU', adjust: 'Adjust stock', receive: 'Receive purchase', addSupplier: 'Add supplier', product: 'Product', qty: 'Quantity', cost: 'Unit cost', total: 'Purchase total', supplier: 'Supplier', invoice: 'Invoice / reference (optional)', save: 'Save purchase', reason: 'Reason for adjustment', increase: 'Increase', decrease: 'Decrease', saveAdjustment: 'Save adjustment', name: 'Supplier name', contact: 'Contact person', phone: 'Phone', email: 'Email', address: 'Address', saveSupplier: 'Save supplier', cancel: 'Cancel', noProducts: 'No products found', noPurchases: 'No purchases recorded yet', noSuppliers: 'No suppliers added yet', noMovements: 'No stock movements yet', available: 'Available', status: 'Status', actions: 'Actions', edit: 'Edit', delete: 'Delete', addLine: 'Add line', remove: 'Remove', purchaseSaved: 'Purchase received successfully.', supplierSaved: 'Supplier saved.', adjustmentSaved: 'Stock adjusted successfully.', all: 'All products', lowOnly: 'Low stock only', loading: 'Loading inventory…' },
  si: { stock: 'තොග සාරාංශය', purchases: 'මිලදී ගැනීම්', suppliers: 'සැපයුම්කරුවන්', movements: 'තොග ඉතිහාසය', low: 'අඩු තොග', search: 'නිෂ්පාදන නම හෝ SKU සොයන්න', adjust: 'තොගය වෙනස් කරන්න', receive: 'මිලදී ගැනීම භාරගන්න', addSupplier: 'සැපයුම්කරුවෙකු එක් කරන්න', product: 'නිෂ්පාදනය', qty: 'ප්‍රමාණය', cost: 'ඒකක පිරිවැය', total: 'මුළු පිරිවැය', supplier: 'සැපයුම්කරු', invoice: 'ඉන්වොයිස් / යොමු අංකය (අත්‍යවශ්‍ය නැත)', save: 'මිලදී ගැනීම සුරකින්න', reason: 'තොග වෙනස් කිරීමට හේතුව', increase: 'වැඩි කරන්න', decrease: 'අඩු කරන්න', saveAdjustment: 'වෙනස්කම සුරකින්න', name: 'සැපයුම්කරුගේ නම', contact: 'සම්බන්ධතා පුද්ගලයා', phone: 'දුරකථනය', email: 'විද්‍යුත් තැපෑල', address: 'ලිපිනය', saveSupplier: 'සැපයුම්කරු සුරකින්න', cancel: 'අවලංගු කරන්න', noProducts: 'නිෂ්පාදන හමු නොවීය', noPurchases: 'තවම මිලදී ගැනීම් නැත', noSuppliers: 'සැපයුම්කරුවන් එක් කර නැත', noMovements: 'තොග වෙනස්කම් නැත', available: 'දැනට ඇති', status: 'තත්ත්වය', actions: 'ක්‍රියා', edit: 'සංස්කරණය', delete: 'මකන්න', addLine: 'පේළිය එක් කරන්න', remove: 'ඉවත් කරන්න', purchaseSaved: 'මිලදී ගැනීම සාර්ථකව භාරගත්තා.', supplierSaved: 'සැපයුම්කරු සුරැකුණා.', adjustmentSaved: 'තොගය වෙනස් කළා.', all: 'සියලු නිෂ්පාදන', lowOnly: 'අඩු තොග පමණක්', loading: 'තොග දත්ත ලබාගනිමින්…' },
  ta: { stock: 'சரக்கு சுருக்கம்', purchases: 'கொள்முதல்கள்', suppliers: 'வழங்குநர்கள்', movements: 'சரக்கு வரலாறு', low: 'குறைந்த இருப்பு', search: 'பொருள் அல்லது SKU தேடுங்கள்', adjust: 'இருப்பை மாற்று', receive: 'கொள்முதலைப் பெறு', addSupplier: 'வழங்குநரைச் சேர்', product: 'பொருள்', qty: 'அளவு', cost: 'அலகு செலவு', total: 'மொத்த கொள்முதல்', supplier: 'வழங்குநர்', invoice: 'விலைப்பட்டியல் / குறிப்பு (விருப்பம்)', save: 'கொள்முதலைச் சேமி', reason: 'மாற்றத்திற்கான காரணம்', increase: 'அதிகரி', decrease: 'குறை', saveAdjustment: 'மாற்றத்தைச் சேமி', name: 'வழங்குநர் பெயர்', contact: 'தொடர்பு நபர்', phone: 'தொலைபேசி', email: 'மின்னஞ்சல்', address: 'முகவரி', saveSupplier: 'வழங்குநரைச் சேமி', cancel: 'ரத்து', noProducts: 'பொருட்கள் இல்லை', noPurchases: 'கொள்முதல் பதிவுகள் இல்லை', noSuppliers: 'வழங்குநர்கள் இல்லை', noMovements: 'சரக்கு மாற்றங்கள் இல்லை', available: 'இருப்பு', status: 'நிலை', actions: 'செயல்கள்', edit: 'திருத்து', delete: 'நீக்கு', addLine: 'வரிசையைச் சேர்', remove: 'நீக்கு', purchaseSaved: 'கொள்முதல் பெறப்பட்டது.', supplierSaved: 'வழங்குநர் சேமிக்கப்பட்டார்.', adjustmentSaved: 'சரக்கு மாற்றப்பட்டது.', all: 'அனைத்து பொருட்கள்', lowOnly: 'குறைந்த இருப்பு மட்டும்', loading: 'சரக்கு ஏற்றப்படுகிறது…' },
}
type PurchaseDraftLine = { productId: string; quantity: string; unitCost: string }
const blankLine: PurchaseDraftLine = { productId: '', quantity: '1', unitCost: '0' }
type SupplierDraft = { name: string; contactName: string; phone: string; email: string; address: string }
const blankSupplier: SupplierDraft = { name: '', contactName: '', phone: '', email: '', address: '' }

export default function InventoryCenter({ business, language, onChanged }: { business: Business; language: Language; onChanged: () => void }) {
  const t = words[language]
  const [tab, setTab] = useState<'stock' | 'purchases' | 'suppliers' | 'movements'>('stock')
  const [products, setProducts] = useState<Product[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [query, setQuery] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showPurchase, setShowPurchase] = useState(false)
  const [showSupplier, setShowSupplier] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier>()
  const [supplierDraft, setSupplierDraft] = useState<SupplierDraft>(blankSupplier)
  const [purchaseSupplier, setPurchaseSupplier] = useState('')
  const [reference, setReference] = useState('')
  const [lines, setLines] = useState<PurchaseDraftLine[]>([{ ...blankLine }])
  const [adjusting, setAdjusting] = useState<Product>()
  const [adjustDirection, setAdjustDirection] = useState<'increase' | 'decrease'>('increase')
  const [adjustQuantity, setAdjustQuantity] = useState('1')
  const [adjustNote, setAdjustNote] = useState('')

  async function refresh() {
    const [p, s, po, pi, m] = await Promise.all([listProducts(business.id), listSuppliers(business.id), listPurchases(business.id), listPurchaseItems(business.id), listStockMovements(business.id)])
    setProducts(p); setSuppliers(s); setPurchases(po); setPurchaseItems(pi); setMovements(m)
  }
  useEffect(() => { void refresh() }, [business.id])
  const digits = currencyDigits(business.currencyCode)
  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products.filter(p => p.isActive && (!lowOnly || p.stockQuantity <= p.reorderLevel) && (!q || [p.name, p.sku, p.barcode ?? '', p.category].some(v => v.toLowerCase().includes(q))))
  }, [products, query, lowOnly])
  const lowCount = products.filter(p => p.isActive && p.stockQuantity <= p.reorderLevel).length
  const itemCountByPurchase = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of purchaseItems) map.set(item.purchaseId, (map.get(item.purchaseId) ?? 0) + item.quantity)
    return map
  }, [purchaseItems])
  function openSupplier(supplier?: Supplier) {
    setEditingSupplier(supplier)
    setSupplierDraft(supplier ? { name: supplier.name, contactName: supplier.contactName ?? '', phone: supplier.phone ?? '', email: supplier.email ?? '', address: supplier.address ?? '' } : blankSupplier)
    setError(''); setShowSupplier(true)
  }
  async function submitSupplier(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      await saveSupplier(business.id, supplierDraft, editingSupplier?.id)
      await refresh(); setShowSupplier(false); setNotice(t.supplierSaved)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save supplier.') }
    finally { setBusy(false) }
  }
  async function removeSupplier(supplier: Supplier) {
    if (!window.confirm(`Delete supplier “${supplier.name}”?`)) return
    try { await deleteSupplier(business.id, supplier.id); await refresh() }
    catch (err) { window.alert(err instanceof Error ? err.message : 'Could not delete supplier.') }
  }
  function updateLine(index: number, patch: Partial<PurchaseDraftLine>) {
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line))
  }
  const purchaseTotal = lines.reduce((sum, line) => {
    const quantity = Number(line.quantity), cost = Number(line.unitCost)
    if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isFinite(cost) || cost < 0) return sum
    try { return sum + amountToMinor(line.unitCost, business.currencyCode) * quantity } catch { return sum }
  }, 0)
  async function submitPurchase(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      if (new Set(lines.map(line => line.productId)).size !== lines.length) throw new Error('Add each product only once per purchase. Adjust the quantity on its line instead.')
      const input = lines.map(line => ({ productId: line.productId, quantity: Number(line.quantity), unitCostMinor: amountToMinor(line.unitCost, business.currencyCode) }))
      await createPurchase(business, purchaseSupplier, input, reference, crypto.randomUUID())
      await refresh(); onChanged(); setShowPurchase(false); setLines([{ ...blankLine }]); setReference(''); setPurchaseSupplier(''); setNotice(t.purchaseSaved)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not receive purchase.') }
    finally { setBusy(false) }
  }
  async function submitAdjustment(e: FormEvent) {
    e.preventDefault(); if (!adjusting) return
    setBusy(true); setError('')
    try {
      const qty = Number(adjustQuantity)
      if (!Number.isSafeInteger(qty) || qty < 1) throw new Error('Enter a whole-number quantity greater than zero.')
      await adjustStock(business, adjusting.id, adjustDirection === 'increase' ? qty : -qty, adjustNote, crypto.randomUUID())
      await refresh(); onChanged(); setAdjusting(undefined); setAdjustQuantity('1'); setAdjustNote(''); setNotice(t.adjustmentSaved)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not adjust stock.') }
    finally { setBusy(false) }
  }
  const reasonLabel = (reason: StockMovement['reason']) => ({ opening: 'Opening stock', sale: 'Sale', purchase: 'Purchase', return: 'Return', adjustment: 'Adjustment' })[reason]
  return <section className="inventory-center">
    <div className="module-heading"><div><small>INVENTORY</small><h1>{t.stock}</h1><p>Manage on-hand quantities, supplier purchases and stock history.</p></div><div className="inventory-head-actions"><button className="outline" onClick={() => openSupplier()}><Truck size={15}/>{t.addSupplier}</button><button className="primary" onClick={() => { setError(''); setShowPurchase(true) }} disabled={!suppliers.length || !products.some(p => p.isActive)}><Plus size={15}/>{t.receive}</button></div></div>
    {notice && <div className="inventory-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}
    <div className="inventory-tabs">{(['stock','purchases','suppliers','movements'] as const).map(key => <button key={key} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); setError('') }}>{t[key]}</button>)}</div>
    {tab === 'stock' && <>
      <div className="inventory-stats"><article><small>{t.all}</small><b>{products.filter(p => p.isActive).length}</b></article><article><small>{t.low}</small><b>{lowCount}</b></article><article><small>{t.suppliers}</small><b>{suppliers.length}</b></article><article><small>{t.purchases}</small><b>{purchases.length}</b></article></div>
      <div className="inventory-toolbar"><label className="inventory-search"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search}/></label><label className="inventory-check"><input type="checkbox" checked={lowOnly} onChange={e => setLowOnly(e.target.checked)}/>{t.lowOnly}</label></div>
      <div className="panel inventory-table-wrap"><table className="inventory-table"><thead><tr><th>{t.product}</th><th>SKU</th><th>{t.available}</th><th>Reorder at</th><th>{t.status}</th><th>{t.actions}</th></tr></thead><tbody>{filteredProducts.map(product => <tr key={product.id}><td><b>{product.name}</b><small>{product.category || '—'}</small></td><td>{product.sku}</td><td><strong>{product.stockQuantity}</strong></td><td>{product.reorderLevel}</td><td><span className={product.stockQuantity <= product.reorderLevel ? 'inventory-low' : 'inventory-ok'}>{product.stockQuantity <= product.reorderLevel ? t.low : 'In stock'}</span></td><td><button className="inventory-action" onClick={() => { setAdjusting(product); setError(''); setAdjustNote(''); setAdjustQuantity('1') }}>{t.adjust}</button></td></tr>)}</tbody></table>{!filteredProducts.length && <div className="inventory-empty">{t.noProducts}</div>}</div>
    </>}
    {tab === 'purchases' && <section className="panel inventory-table-wrap"><div className="inventory-panel-head"><b>{t.purchases}</b><button className="primary" onClick={() => { setError(''); setShowPurchase(true) }} disabled={!suppliers.length || !products.some(p => p.isActive)}><Plus size={14}/>{t.receive}</button></div><table className="inventory-table"><thead><tr><th>Reference</th><th>{t.supplier}</th><th>Date</th><th>Units</th><th>{t.total}</th></tr></thead><tbody>{purchases.map(p => <tr key={p.id}><td><b>{p.referenceNumber}</b></td><td>{p.supplierNameSnapshot}</td><td>{new Date(p.createdAt).toLocaleString()}</td><td>{itemCountByPurchase.get(p.id) ?? 0}</td><td><strong>{formatMoney(p.totalCostMinor, business.currencyCode)}</strong></td></tr>)}</tbody></table>{!purchases.length && <div className="inventory-empty">{t.noPurchases}</div>}</section>}
    {tab === 'suppliers' && <section className="panel inventory-table-wrap"><div className="inventory-panel-head"><b>{t.suppliers}</b><button className="primary" onClick={() => openSupplier()}><Plus size={14}/>{t.addSupplier}</button></div><table className="inventory-table"><thead><tr><th>{t.name}</th><th>{t.contact}</th><th>{t.phone}</th><th>{t.email}</th><th>{t.actions}</th></tr></thead><tbody>{suppliers.map(s => <tr key={s.id}><td><b>{s.name}</b><small>{s.address ?? ''}</small></td><td>{s.contactName ?? '—'}</td><td>{s.phone ?? '—'}</td><td>{s.email ?? '—'}</td><td><button className="inventory-action" onClick={() => openSupplier(s)}>{t.edit}</button><button className="inventory-action danger" onClick={() => void removeSupplier(s)}>{t.delete}</button></td></tr>)}</tbody></table>{!suppliers.length && <div className="inventory-empty">{t.noSuppliers}</div>}</section>}
    {tab === 'movements' && <section className="panel inventory-table-wrap"><div className="inventory-panel-head"><b>{t.movements}</b><span>{movements.length} records</span></div><table className="inventory-table"><thead><tr><th>Date</th><th>{t.product}</th><th>Type</th><th>Quantity change</th><th>Reference / reason</th></tr></thead><tbody>{movements.map(m => { const p = products.find(item => item.id === m.productId); return <tr key={m.id}><td>{new Date(m.createdAt).toLocaleString()}</td><td><b>{p?.name ?? 'Archived product'}</b></td><td>{reasonLabel(m.reason)}</td><td><strong className={m.quantityDelta > 0 ? 'movement-positive' : 'movement-negative'}>{m.quantityDelta > 0 ? '+' : ''}{m.quantityDelta}</strong></td><td>{m.note || m.referenceId}</td></tr> })}</tbody></table>{!movements.length && <div className="inventory-empty">{t.noMovements}</div>}</section>}
    {showSupplier && <div className="form-overlay inventory-overlay"><section className="inventory-dialog"><div className="panel-head"><div><b>{editingSupplier ? t.edit : t.addSupplier}</b><small>{t.suppliers}</small></div><button className="icon" onClick={() => setShowSupplier(false)} aria-label="Close"><X/></button></div><form className="data-form" onSubmit={submitSupplier}><label>{t.name}<input required maxLength={120} value={supplierDraft.name} onChange={e => setSupplierDraft({ ...supplierDraft, name: e.target.value })}/></label><label>{t.contact}<input maxLength={100} value={supplierDraft.contactName} onChange={e => setSupplierDraft({ ...supplierDraft, contactName: e.target.value })}/></label><div className="form-grid"><label>{t.phone}<input maxLength={40} value={supplierDraft.phone} onChange={e => setSupplierDraft({ ...supplierDraft, phone: e.target.value })}/></label><label>{t.email}<input type="email" maxLength={160} value={supplierDraft.email} onChange={e => setSupplierDraft({ ...supplierDraft, email: e.target.value })}/></label></div><label>{t.address}<textarea rows={2} maxLength={300} value={supplierDraft.address} onChange={e => setSupplierDraft({ ...supplierDraft, address: e.target.value })}/></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="outline" onClick={() => setShowSupplier(false)}>{t.cancel}</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : t.saveSupplier}</button></div></form></section></div>}
    {showPurchase && <div className="form-overlay inventory-overlay"><section className="inventory-dialog inventory-purchase-dialog"><div className="panel-head"><div><b>{t.receive}</b><small>{t.purchases}</small></div><button className="icon" onClick={() => setShowPurchase(false)} aria-label="Close"><X/></button></div><form className="data-form" onSubmit={submitPurchase}><label>{t.supplier}<select required value={purchaseSupplier} onChange={e => setPurchaseSupplier(e.target.value)}><option value="">Select supplier</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>{t.invoice}<input maxLength={80} value={reference} onChange={e => setReference(e.target.value)}/></label><div className="inventory-line-head"><b>{t.product}</b><b>{t.qty}</b><b>{t.cost}</b><span/></div>{lines.map((line, index) => <div className="inventory-purchase-line" key={index}><select required value={line.productId} onChange={e => updateLine(index, { productId: e.target.value })}><option value="">Select product</option>{products.filter(p => p.isActive).map(p => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select><input required type="number" min="1" step="1" value={line.quantity} onChange={e => updateLine(index, { quantity: e.target.value })} aria-label={t.qty}/><input required type="number" min="0" step={digits === 0 ? '1' : digits === 3 ? '0.001' : '0.01'} value={line.unitCost} onChange={e => updateLine(index, { unitCost: e.target.value })} aria-label={t.cost}/><button type="button" className="inventory-remove" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, i) => i !== index))} aria-label={t.remove}>×</button></div>)}<button type="button" className="inventory-add-line" onClick={() => setLines(current => [...current, { ...blankLine }])}><Plus size={14}/>{t.addLine}</button><div className="inventory-total"><span>{t.total}</span><b>{formatMoney(purchaseTotal, business.currencyCode)}</b></div>{error && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="outline" onClick={() => setShowPurchase(false)}>{t.cancel}</button><button className="primary" disabled={busy || !purchaseSupplier || lines.some(line => !line.productId)}>{busy ? 'Saving…' : t.save}</button></div></form></section></div>}
    {adjusting && <div className="form-overlay inventory-overlay"><section className="inventory-dialog"><div className="panel-head"><div><b>{t.adjust}</b><small>{adjusting.name} · {t.available}: {adjusting.stockQuantity}</small></div><button className="icon" onClick={() => setAdjusting(undefined)} aria-label="Close"><X/></button></div><form className="data-form" onSubmit={submitAdjustment}><div className="inventory-direction"><button type="button" className={adjustDirection === 'increase' ? 'active' : ''} onClick={() => setAdjustDirection('increase')}><ArrowUp size={15}/>{t.increase}</button><button type="button" className={adjustDirection === 'decrease' ? 'active' : ''} onClick={() => setAdjustDirection('decrease')}><ArrowDown size={15}/>{t.decrease}</button></div><label>{t.qty}<input required type="number" min="1" step="1" value={adjustQuantity} onChange={e => setAdjustQuantity(e.target.value)}/></label><label>{t.reason}<textarea required rows={3} maxLength={240} value={adjustNote} onChange={e => setAdjustNote(e.target.value)} placeholder="e.g. Physical stock count correction"/></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="outline" onClick={() => setAdjusting(undefined)}>{t.cancel}</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : t.saveAdjustment}</button></div></form></section></div>}
  </section>
}
