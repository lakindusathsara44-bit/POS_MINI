import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, BarChart3, CircleDollarSign, ReceiptText, TrendingUp } from 'lucide-react'
import type { Business, Sale, SaleItem, SaleReturn, SaleReturnItem } from '../../data/database'
import { formatMoney, listSales, listSaleItems, listSaleReturns, listSaleReturnItems } from '../../data/repositories'

type Language = 'si' | 'en' | 'ta'
const words = {
  si: { title: 'විකුණුම් වාර්තා', subtitle: 'තෝරාගත් කාල සීමාවේ විකුණුම් කාර්යසාධනය.', today: 'අද', week: 'දින 7', month: 'දින 30', custom: 'අභිරුචි', from: 'සිට', to: 'දක්වා', revenue: 'මුළු ආදායම', transactions: 'ගනුදෙනු', average: 'සාමාන්‍ය බිල්පත', units: 'විකුණූ ඒකක', trend: 'දෛනික විකුණුම්', top: 'වැඩිම විකුණුම් ඇති භාණ්ඩ', noSales: 'මෙම කාලය තුළ විකුණුම් දත්ත නැත', product: 'භාණ්ඩය', qty: 'ප්‍රමාණය', amount: 'වටිනාකම', day: 'දිනය' },
  en: { title: 'Sales reports', subtitle: 'Understand sales performance for a selected period.', today: 'Today', week: '7 days', month: '30 days', custom: 'Custom', from: 'From', to: 'To', revenue: 'Total revenue', transactions: 'Transactions', average: 'Average sale', units: 'Units sold', trend: 'Daily sales', top: 'Top-selling products', noSales: 'No sales data in this period', product: 'Product', qty: 'Quantity', amount: 'Revenue', day: 'Date' },
  ta: { title: 'விற்பனை அறிக்கைகள்', subtitle: 'தேர்ந்தெடுத்த காலத்திற்கான விற்பனை நிலை.', today: 'இன்று', week: '7 நாட்கள்', month: '30 நாட்கள்', custom: 'தனிப்பயன்', from: 'தொடக்கம்', to: 'முடிவு', revenue: 'மொத்த வருவாய்', transactions: 'பரிவர்த்தனைகள்', average: 'சராசரி விற்பனை', units: 'விற்ற அலகுகள்', trend: 'தினசரி விற்பனை', top: 'அதிகம் விற்ற பொருட்கள்', noSales: 'இந்த காலத்தில் விற்பனை இல்லை', product: 'பொருள்', qty: 'அளவு', amount: 'வருவாய்', day: 'தேதி' },
}
function dateKey(value: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value))
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}
function shiftDateKey(key: string, amount: number) { const date = new Date(key + 'T12:00:00Z'); date.setUTCDate(date.getUTCDate() + amount); return date.toISOString().slice(0, 10) }
function dateInput(date: Date, timeZone: string) { return dateKey(date.toISOString(), timeZone) }
export default function BusinessReports({ business, language }: { business: Business; language: Language }) {
  const t = words[language]
  const [sales, setSales] = useState<Sale[]>([])
  const [items, setItems] = useState<SaleItem[]>([])
  const [returns, setReturns] = useState<SaleReturn[]>([])
  const [returnItems, setReturnItems] = useState<SaleReturnItem[]>([])
  const [period, setPeriod] = useState<'today' | 'week' | 'month' | 'custom'>('week')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    Promise.all([listSales(business.id), listSaleItems(business.id), listSaleReturns(business.id), listSaleReturnItems(business.id)]).then(([s, i, r, ri]) => {
      if (active) { setSales(s); setItems(i); setReturns(r); setReturnItems(ri); setLoading(false) }
    }).catch(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [business.id])
  const today = dateInput(new Date(), business.timeZone)
  const range = useMemo(() => {
    if (period === 'custom') return { from: customFrom || today, to: customTo || today }
    const days = period === 'today' ? 0 : period === 'week' ? 6 : 29
    return { from: shiftDateKey(today, -days), to: today }
  }, [period, customFrom, customTo, today, business.timeZone])
  const reportSales = useMemo(() => sales.filter(s => {
    const key = dateKey(s.createdAt, business.timeZone)
    return key >= range.from && key <= range.to && ['paid', 'partially_refunded', 'refunded'].includes(s.paymentStatus)
  }), [sales, range, business.timeZone])
  const reportSaleIds = useMemo(() => new Set(reportSales.map(s => s.id)), [reportSales])
  // Attribute refunds to the date the refund was actually issued, not the
  // original sale date. This keeps historical period reports accurate.
  const reportReturns = useMemo(() => returns.filter(record => {
    const key = dateKey(record.createdAt, business.timeZone)
    return key >= range.from && key <= range.to
  }), [returns, range, business.timeZone])
  const refundTotal = reportReturns.reduce((sum, record) => sum + record.totalRefundMinor, 0)
  const grossSales = reportSales.reduce((sum, sale) => sum + sale.totalMinor, 0)
  const total = grossSales - refundTotal
  const average = reportSales.length ? Math.round(total / reportSales.length) : 0
  const reportReturnIds = useMemo(() => new Set(reportReturns.map(record => record.id)), [reportReturns])
  const returnedQuantityByItem = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of returnItems) if (reportReturnIds.has(item.returnId) && reportSaleIds.has(item.saleId)) map.set(item.saleItemId, (map.get(item.saleItemId) ?? 0) + item.quantity)
    return map
  }, [returnItems, reportReturnIds, reportSaleIds])
  const itemMap = useMemo(() => items.filter(i => reportSaleIds.has(i.saleId)), [items, reportSaleIds])
  const units = itemMap.reduce((sum, item) => sum + Math.max(0, item.quantity - (returnedQuantityByItem.get(item.id) ?? 0)), 0)
  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; quantity: number; revenue: number }>()
    for (const item of itemMap) {
      const returned = returnedQuantityByItem.get(item.id) ?? 0
      const quantity = Math.max(0, item.quantity - returned)
      const current = map.get(item.productId) ?? { name: item.productNameSnapshot, quantity: 0, revenue: 0 }
      current.quantity += quantity
      current.revenue += quantity * item.unitPriceMinor
      map.set(item.productId, current)
    }
    return [...map.values()].filter(item => item.quantity > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 8)
  }, [itemMap, returnedQuantityByItem])
  const daily = useMemo(() => {
    const map = new Map<string, number>()
    for (const sale of reportSales) {
      const key = dateKey(sale.createdAt, business.timeZone)
      map.set(key, (map.get(key) ?? 0) + sale.totalMinor)
    }
    for (const record of reportReturns) {
      const key = dateKey(record.createdAt, business.timeZone)
      map.set(key, (map.get(key) ?? 0) - record.totalRefundMinor)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-14)
  }, [reportSales, reportReturns, business.timeZone])
  const maxDaily = Math.max(1, ...daily.map(([, value]) => value))
  return <section className="reports-page">
    <div className="module-heading"><div><small>ANALYTICS</small><h1>{t.title}</h1><p>{t.subtitle}</p></div></div>
    <div className="report-controls">
      <div className="period-switch">{(['today', 'week', 'month', 'custom'] as const).map(p => <button key={p} className={period === p ? 'active' : ''} onClick={() => setPeriod(p)}>{t[p]}</button>)}</div>
      {period === 'custom' && <div className="report-date-range"><label>{t.from}<input type="date" value={customFrom} max={customTo || undefined} onChange={e => setCustomFrom(e.target.value)}/></label><label>{t.to}<input type="date" value={customTo} min={customFrom || undefined} onChange={e => setCustomTo(e.target.value)}/></label></div>}
    </div>
    <div className="report-stats">
      <article><span className="report-stat-icon green"><CircleDollarSign/></span><small>{t.revenue}</small><b>{formatMoney(total, business.currencyCode)}</b><em>{range.from} – {range.to}</em></article>
      <article><span className="report-stat-icon blue"><ReceiptText/></span><small>{t.transactions}</small><b>{reportSales.length}</b><em>Paid sales</em></article>
      <article><span className="report-stat-icon purple"><TrendingUp/></span><small>{t.average}</small><b>{formatMoney(average, business.currencyCode)}</b><em>Per transaction</em></article>
      <article><span className="report-stat-icon orange"><BarChart3/></span><small>{t.units}</small><b>{units}</b><em>Items sold</em></article>
    </div>
    {loading ? <div className="history-empty">Loading report…</div> : reportSales.length ? <div className="report-grid">
      <section className="panel report-panel"><div className="panel-head"><div><b>{t.trend}</b><small>{range.from} – {range.to}</small></div></div>
        <div className="daily-chart">{daily.map(([day, value]) => <div className="daily-bar-col" key={day}><span className="daily-value">{formatMoney(value, business.currencyCode)}</span><div className="daily-bar-track"><i style={{ height: `${Math.max(4, value / maxDaily * 100)}%` }}/></div><small>{day.slice(5)}</small></div>)}</div>
      </section>
      <section className="panel report-panel"><div className="panel-head"><div><b>{t.top}</b><small>{topProducts.length} products</small></div></div>
        {topProducts.length ? <div className="top-products">{topProducts.map((item, index) => <div className="top-product" key={item.name + index}><span>{index + 1}</span><div><b>{item.name}</b><small>{item.quantity} {t.qty.toLowerCase()}</small></div><strong>{formatMoney(item.revenue, business.currencyCode)}</strong></div>)}</div> : <div className="history-empty">{t.noSales}</div>}
      </section>
    </div> : <div className="history-empty report-no-data"><CalendarDays size={25}/><b>{t.noSales}</b></div>}
  </section>
}
