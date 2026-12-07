import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import type { Business, Sale, SaleItem, SaleReturnItem } from '../../data/database'
import { createSaleReturn, formatMoney, listSaleItems, listSaleReturnItems, listSales } from '../../data/repositories'

type Language = 'si' | 'en' | 'ta'
const words = {
  en: { title: 'Returns & refunds', subtitle: 'Return items against an original receipt and issue a cash refund.', choose: 'Select original sale', noSales: 'No paid sales are currently eligible for return.', reason: 'Reason for return', reasonHint: 'Describe why the customer returned these items.', restock: 'Restock returned items', quantity: 'Return quantity', remaining: 'Remaining returnable', preview: 'Refund preview', submit: 'Confirm cash refund', saving: 'Recording return…', success: 'Return and cash refund recorded.', error: 'Could not record this return.', noItems: 'All items on this receipt have already been returned.', receipt: 'Receipt', date: 'Date', total: 'Original total', returned: 'Returned', selectItems: 'Choose the items and quantities to return.', shift: 'An open cashier shift is required to issue a cash refund.' },
  si: { title: 'භාණ්ඩ ආපසු ගැනීම් සහ මුදල් ආපසු ගෙවීම්', subtitle: 'මුල් රිසිට්පත තෝරා භාණ්ඩ ආපසු ගෙන මුදල් ආපසු ගෙවන්න.', choose: 'මුල් විකුණුම තෝරන්න', noSales: 'ආපසු භාරගත හැකි ගෙවූ විකුණුම් නැත.', reason: 'ආපසු භාරදීමට හේතුව', reasonHint: 'භාණ්ඩ ආපසු දීමට හේතුව සඳහන් කරන්න.', restock: 'නැවත තොගයට එක් කරන්න', quantity: 'ආපසු දෙන ප්‍රමාණය', remaining: 'තවදුරටත් ආපසු දිය හැකි', preview: 'ආපසු ගෙවීමේ මුදල', submit: 'මුදල් ආපසු ගෙවීම තහවුරු කරන්න', saving: 'ආපසු ගෙවීම සටහන් කරමින්…', success: 'ආපසු ගැනීම සහ මුදල් ආපසු ගෙවීම සටහන් විය.', error: 'ආපසු ගැනීම සටහන් කළ නොහැකි විය.', noItems: 'මෙම රිසිට්පතේ සියලු භාණ්ඩ දැනටමත් ආපසු දී ඇත.', receipt: 'රිසිට්පත', date: 'දිනය', total: 'මුල් මුදල', returned: 'ආපසු දුන් මුදල', selectItems: 'ආපසු දෙන භාණ්ඩ සහ ප්‍රමාණ තෝරන්න.', shift: 'මුදල් ආපසු ගෙවීමට විවෘත වැඩ මුරයක් අවශ්‍යයි.' },
  ta: { title: 'திருப்பல்கள் மற்றும் பணத் திருப்பிச் செலுத்தல்', subtitle: 'அசல் ரசீதைத் தேர்ந்தெடுத்து பொருட்களைத் திருப்பி பணத்தை வழங்கவும்.', choose: 'அசல் விற்பனையைத் தேர்ந்தெடுக்கவும்', noSales: 'திருப்புவதற்கு தகுதியான கட்டண விற்பனைகள் இல்லை.', reason: 'திருப்புவதற்கான காரணம்', reasonHint: 'வாடிக்கையாளர் திருப்பிய காரணத்தை எழுதவும்.', restock: 'திரும்பிய பொருளை இருப்பில் சேர்க்கவும்', quantity: 'திருப்பும் அளவு', remaining: 'இன்னும் திருப்பக்கூடியது', preview: 'திருப்பித் தரும் தொகை', submit: 'பணத் திருப்பத்தை உறுதிப்படுத்தவும்', saving: 'திருப்பம் பதிவு செய்யப்படுகிறது…', success: 'திருப்பமும் பணத் திருப்பமும் பதிவு செய்யப்பட்டது.', error: 'திருப்பத்தை பதிவு செய்ய முடியவில்லை.', noItems: 'இந்த ரசீதின் அனைத்து பொருட்களும் ஏற்கனவே திருப்பப்பட்டன.', receipt: 'ரசீது', date: 'தேதி', total: 'அசல் மொத்தம்', returned: 'திருப்பிய தொகை', selectItems: 'திருப்ப வேண்டிய பொருட்களையும் அளவுகளையும் தேர்ந்தெடுக்கவும்.', shift: 'பணத்தைத் திருப்ப திறந்த பணிப்பணி தேவை.' },
} satisfies Record<Language, Record<string, string>>

function displayDate(value: string, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function ReturnsCenter({ business, language, onChanged }: { business: Business; language: Language; onChanged: () => void }) {
  const t = words[language]
  const [sales, setSales] = useState<Sale[]>([])
  const [items, setItems] = useState<SaleItem[]>([])
  const [returnItems, setReturnItems] = useState<SaleReturnItem[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [restock, setRestock] = useState<Record<string, boolean>>({})
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const requestKey = useRef(crypto.randomUUID())

  async function refresh() {
    const [nextSales, nextItems, nextReturns] = await Promise.all([
      listSales(business.id), listSaleItems(business.id), listSaleReturnItems(business.id),
    ])
    setSales(nextSales)
    setItems(nextItems)
    setReturnItems(nextReturns)
  }
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : t.error)) }, [business.id])

  const eligibleSales = useMemo(() => sales.filter(sale => sale.paymentStatus === 'paid' || sale.paymentStatus === 'partially_refunded'), [sales])
  const selected = eligibleSales.find(sale => sale.id === selectedId)
  const selectedItems = useMemo(() => selected ? items.filter(item => item.saleId === selected.id).map(item => {
    const returned = returnItems.filter(returnedItem => returnedItem.saleItemId === item.id).reduce((sum, returnedItem) => sum + returnedItem.quantity, 0)
    return { ...item, remaining: Math.max(0, item.quantity - returned) }
  }).filter(item => item.remaining > 0) : [], [selected, items, returnItems])
  const refundTotal = selectedItems.reduce((sum, item) => sum + item.unitPriceMinor * Math.min(item.remaining, quantities[item.id] ?? 0), 0)
  const alreadyReturned = selected ? returnItems.filter(item => item.saleId === selected.id).reduce((sum, item) => sum + item.lineTotalMinor, 0) : 0

  function chooseSale(id: string) {
    setSelectedId(id)
    setQuantities({})
    setRestock({})
    setReason('')
    setError('')
    setNotice('')
    requestKey.current = crypto.randomUUID()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    const lines = selectedItems.filter(item => (quantities[item.id] ?? 0) > 0).map(item => ({
      saleItemId: item.id,
      quantity: quantities[item.id],
      restock: restock[item.id] ?? true,
    }))
    if (!lines.length) { setError(t.selectItems); return }
    if (!reason.trim()) { setError(t.reasonHint); return }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await createSaleReturn(business, selected.id, lines, reason, requestKey.current)
      setNotice(t.success)
      requestKey.current = crypto.randomUUID()
      setQuantities({})
      setRestock({})
      setReason('')
      await refresh()
      onChanged()
      if (selectedItems.every(item => item.remaining - (lines.find(line => line.saleItemId === item.id)?.quantity ?? 0) === 0)) setSelectedId('')
    } catch (e) {
      setError(e instanceof Error ? e.message : t.error)
    } finally {
      setSaving(false)
    }
  }

  return <section className="returns-page">
    <div className="module-heading"><div><small>SALES</small><h1>{t.title}</h1><p>{t.subtitle}</p></div></div>
    {notice && <p className="inventory-notice" role="status">{notice}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="panel returns-panel">
      <label className="returns-sale-select">{t.choose}
        <select value={selectedId} onChange={event => chooseSale(event.target.value)}>
          <option value="">—</option>
          {eligibleSales.map(sale => <option key={sale.id} value={sale.id}>{sale.receiptNumber} · {displayDate(sale.createdAt, business.timeZone)} · {formatMoney(sale.totalMinor, sale.currencyCode)}</option>)}
        </select>
      </label>
      {!eligibleSales.length ? <p className="history-empty">{t.noSales}</p> : selected ? <>
        <div className="returns-receipt-summary">
          <span><small>{t.receipt}</small><b>{selected.receiptNumber}</b></span>
          <span><small>{t.date}</small><b>{displayDate(selected.createdAt, business.timeZone)}</b></span>
          <span><small>{t.total}</small><b>{formatMoney(selected.totalMinor, selected.currencyCode)}</b></span>
          <span><small>{t.returned}</small><b>{formatMoney(alreadyReturned, selected.currencyCode)}</b></span>
        </div>
        {selectedItems.length ? <form onSubmit={submit}>
          <p>{t.selectItems}</p>
          <div className="returns-items">
            {selectedItems.map(item => <div className="returns-item" key={item.id}>
              <div className="returns-item-name"><b>{item.productNameSnapshot}</b><small>{t.remaining}: {item.remaining} · {formatMoney(item.unitPriceMinor, selected.currencyCode)}</small></div>
              <label>{t.quantity}<input type="number" min="0" max={item.remaining} step="1" value={quantities[item.id] ?? 0} onChange={event => setQuantities(current => ({ ...current, [item.id]: Math.min(item.remaining, Math.max(0, Number(event.target.value) || 0)) }))}/></label>
              <label className="returns-restock"><input type="checkbox" checked={restock[item.id] ?? true} onChange={event => setRestock(current => ({ ...current, [item.id]: event.target.checked }))}/>{t.restock}</label>
            </div>)}
          </div>
          <label className="returns-reason">{t.reason}<textarea required maxLength={300} value={reason} onChange={event => setReason(event.target.value)} placeholder={t.reasonHint}/></label>
          <div className="returns-refund-total"><span>{t.preview}</span><b>{formatMoney(refundTotal, selected.currencyCode)}</b></div>
          <button className="primary" disabled={saving || refundTotal <= 0}><RotateCcw size={16}/>{saving ? t.saving : t.submit}</button>
        </form> : <p className="history-empty">{t.noItems}</p>}
      </> : null}
    </section>
  </section>
}
