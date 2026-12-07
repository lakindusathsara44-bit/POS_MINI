import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Eye, Printer, Search, ShoppingCart } from 'lucide-react'
import type { Business, Sale, SaleItem } from '../../data/database'
import { formatMoney, listSales, listSaleItems } from '../../data/repositories'
import Cashier from './Cashier'

type Language = 'si' | 'en' | 'ta'
const labels = {
  si: { checkout: 'නව විකුණුම', history: 'විකුණුම් ඉතිහාසය', search: 'Receipt අංකය හෝ භාණ්ඩය සොයන්න', from: 'සිට', to: 'දක්වා', all: 'සියලුම විකුණුම්', empty: 'මෙම කාලය තුළ විකුණුම් නැත', receipt: 'රිසිට්පත', view: 'බලන්න', date: 'දිනය', total: 'මුළු මුදල', payment: 'ගෙවීම', status: 'තත්ත්වය', paid: 'ගෙවා ඇත', partiallyRefunded: 'අර්ධ වශයෙන් ආපසු ගෙවා ඇත', refunded: 'ආපසු ගෙවා ඇත', close: 'වසන්න', print: 'නැවත Print කරන්න', cash: 'මුදල්', noMatch: 'ගැළපෙන විකුණුම් හමු නොවීය' },
  en: { checkout: 'New sale', history: 'Sales history', search: 'Search receipt number or product', from: 'From', to: 'To', all: 'All sales', empty: 'No sales in this period', receipt: 'Receipt', view: 'View', date: 'Date', total: 'Total', payment: 'Payment', status: 'Status', paid: 'Paid', partiallyRefunded: 'Partially refunded', refunded: 'Refunded', close: 'Close', print: 'Print receipt', cash: 'Cash', noMatch: 'No matching sales found' },
  ta: { checkout: 'புதிய விற்பனை', history: 'விற்பனை வரலாறு', search: 'ரசீது எண் அல்லது பொருளைத் தேடுங்கள்', from: 'தொடக்கம்', to: 'முடிவு', all: 'அனைத்து விற்பனைகள்', empty: 'இந்த காலத்தில் விற்பனை இல்லை', receipt: 'ரசீது', view: 'பார்', date: 'தேதி', total: 'மொத்தம்', payment: 'கட்டணம்', status: 'நிலை', paid: 'செலுத்தப்பட்டது', partiallyRefunded: 'பகுதி பணம் திரும்பியது', refunded: 'பணம் திரும்பியது', close: 'மூடு', print: 'ரசீதை அச்சிடு', cash: 'பணம்', noMatch: 'பொருந்தும் விற்பனை இல்லை' },
}
function dateKey(value: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value))
}
function displayDate(value: string, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}
export default function SalesCenter({ business, language, onSaleComplete }: { business: Business; language: Language; onSaleComplete: () => void }) {
  const t = labels[language]
  const [tab, setTab] = useState<'checkout' | 'history'>('checkout')
  const [sales, setSales] = useState<Sale[]>([])
  const [items, setItems] = useState<SaleItem[]>([])
  const [query, setQuery] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [selected, setSelected] = useState<Sale>()
  const [loading, setLoading] = useState(true)
  async function refresh() {
    setLoading(true)
    try {
      const [nextSales, nextItems] = await Promise.all([listSales(business.id), listSaleItems(business.id)])
      setSales(nextSales)
      setItems(nextItems)
    } finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [business.id])
  const itemBySale = useMemo(() => {
    const map = new Map<string, SaleItem[]>()
    for (const item of items) map.set(item.saleId, [...(map.get(item.saleId) ?? []), item])
    return map
  }, [items])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return sales.filter(sale => {
      const day = dateKey(sale.createdAt, business.timeZone)
      if (from && day < from) return false
      if (to && day > to) return false
      if (!q) return true
      const saleItems = itemBySale.get(sale.id) ?? []
      return sale.receiptNumber.toLowerCase().includes(q) || saleItems.some(item => item.productNameSnapshot.toLowerCase().includes(q) || item.skuSnapshot.toLowerCase().includes(q))
    })
  }, [sales, query, from, to, business.timeZone, itemBySale])
  const selectedItems = selected ? itemBySale.get(selected.id) ?? [] : []
  return <section className="sales-center">
    <div className="module-heading"><div><small>SALES</small><h1>{tab === 'checkout' ? t.checkout : t.history}</h1><p>{tab === 'checkout' ? 'Create a bill and complete a cash payment.' : 'Find completed transactions and reprint receipts.'}</p></div></div>
    <div className="sales-tabs"><button className={tab === 'checkout' ? 'active' : ''} onClick={() => setTab('checkout')}><ShoppingCart size={15}/>{t.checkout}</button><button className={tab === 'history' ? 'active' : ''} onClick={() => { setTab('history'); void refresh() }}><CalendarDays size={15}/>{t.history}<span>{sales.length}</span></button></div>
    {tab === 'checkout' ? <Cashier business={business} language={language} onSaleComplete={() => { onSaleComplete(); void refresh() }}/> :
      <section className="sales-history panel">
        <div className="history-toolbar">
          <label className="history-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search}/></label>
          <label className="date-filter"><span>{t.from}</span><input type="date" value={from} onChange={e => setFrom(e.target.value)}/></label>
          <label className="date-filter"><span>{t.to}</span><input type="date" value={to} onChange={e => setTo(e.target.value)}/></label>
          {(from || to || query) && <button className="clear-filters" onClick={() => { setFrom(''); setTo(''); setQuery('') }}>Clear</button>}
        </div>
        <div className="history-summary"><b>{t.all}</b><span>{filtered.length} {filtered.length === 1 ? 'sale' : 'sales'}</span></div>
        {loading ? <div className="history-empty">Loading sales…</div> : filtered.length ? <div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>{t.receipt}</th><th>{t.date}</th><th>{t.payment}</th><th>{t.status}</th><th>{t.total}</th><th></th></tr></thead><tbody>{filtered.map(sale => <tr key={sale.id}><td><b>{sale.receiptNumber}</b></td><td>{displayDate(sale.createdAt, business.timeZone)}</td><td>{t.cash}</td><td><span className={sale.paymentStatus==='paid'?'paid-pill':'payment-status-pill'}>{sale.paymentStatus==='refunded'?t.refunded:sale.paymentStatus==='partially_refunded'?t.partiallyRefunded:t.paid}</span></td><td className="sales-total">{formatMoney(sale.totalMinor, sale.currencyCode)}</td><td><button className="view-sale" onClick={() => setSelected(sale)}><Eye size={14}/>{t.view}</button></td></tr>)}</tbody></table></div> : <div className="history-empty">{sales.length ? t.noMatch : t.empty}</div>}
      </section>}
    {selected && <div className="form-overlay receipt-overlay"><section className="receipt-dialog">
      <div className="receipt-dialog-head"><span>{t.receipt}</span><button className="icon" onClick={() => setSelected(undefined)} aria-label={t.close}>×</button></div>
      <div className="print-receipt" id="print-receipt">
        <h2>{selected.businessNameSnapshot}</h2>
        {selected.businessAddressSnapshot && <p>{selected.businessAddressSnapshot}</p>}
        {selected.businessPhoneSnapshot && <p>{selected.businessPhoneSnapshot}</p>}
        <h3>{t.receipt}</h3><div className="receipt-meta"><span>{selected.receiptNumber}</span><span>{displayDate(selected.createdAt, business.timeZone)}</span></div><hr/>
        {selectedItems.map(item => <div className="receipt-item" key={item.id}><span>{item.productNameSnapshot} × {item.quantity}</span><b>{formatMoney(item.lineTotalMinor, selected.currencyCode)}</b></div>)}
        <hr/><div className="receipt-item"><span>Subtotal</span><b>{formatMoney(selected.subtotalMinor, selected.currencyCode)}</b></div>
        <div className="receipt-item"><span>Total</span><b>{formatMoney(selected.totalMinor, selected.currencyCode)}</b></div>
        <div className="receipt-item"><span>Cash received</span><b>{formatMoney(selected.cashReceivedMinor, selected.currencyCode)}</b></div>
        <div className="receipt-item"><span>Change</span><b>{formatMoney(selected.changeMinor, selected.currencyCode)}</b></div>
        <p className="receipt-thanks">Thank you</p>
      </div>
      <div className="receipt-actions"><button className="outline" onClick={() => setSelected(undefined)}>{t.close}</button><button className="primary" onClick={() => window.print()}><Printer size={15}/>{t.print}</button></div>
    </section></div>}
  </section>
}
