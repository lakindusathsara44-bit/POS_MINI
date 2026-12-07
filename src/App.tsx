import { useCallback, useEffect, useState } from 'react'
import { Activity, BarChart3, Boxes, Building2, ChevronDown, CloudOff, Globe2, LayoutDashboard, Menu, Package, Settings, ShoppingCart, Users, Wifi, X, ClipboardList, CircleDollarSign, ShoppingBag, RotateCcw } from 'lucide-react'
import { db, type Business } from './data/database'
import { formatMoney, getActiveBusiness, listSaleReturns } from './data/repositories'
import BusinessSetup from './features/business/BusinessSetup'
import ProductManager from './features/products/ProductManager'
import SalesCenter from './features/sales/SalesCenter'
import BusinessReports from './features/reports/BusinessReports'
import InventoryCenter from './features/inventory/InventoryCenter'
import CashManagement from './features/cash/CashManagement'
import ReturnsCenter from './features/returns/ReturnsCenter'

type Page = 'overview' | 'sales' | 'products' | 'inventory' | 'returns' | 'reports' | 'customers' | 'cash' | 'settings'
type Language = 'si' | 'en' | 'ta'
type Theme = 'light' | 'dark'
type ActivityItem = { id: string; kind: 'sale' | 'refund'; reference: string; amountMinor: number; currencyCode: string; createdAt: string }
const words = {
  si: { overview: 'දළ විශ්ලේෂණය', sales: 'විකුණුම්', products: 'නිෂ්පාදන', inventory: 'තොග කළමනාකරණය', reports: 'වාර්තා', customers: 'පාරිභෝගිකයින්', cash: 'මුදල් / වැඩ මුර', returns: 'ආපසු ගැනීම්', settings: 'ව්‍යාපාර සැකසුම්', workspace: 'ව්‍යාපාරය', welcome: 'ඔබේ ව්‍යාපාරය පාලනය කරන්න', subtitle: 'ඔබේ POS වැඩකටයුතු මෙතැනින් ආරම්භ කරන්න.', newSale: 'නව විකුණුමක්', addProduct: 'නිෂ්පාදනයක් එක් කරන්න', totalSales: 'මුළු විකුණුම්', transactions: 'ගනුදෙනු', productsCount: 'නිෂ්පාදන', lowStock: 'අඩු තොග', quickActions: 'ඉක්මන් ක්‍රියා', recent: 'මෑත ක්‍රියාකාරකම්', empty: 'තවම ක්‍රියාකාරකම් නැත', hint: 'පළමු නිෂ්පාදනය එක් කිරීමෙන් ආරම්භ කරන්න.', online: 'සම්බන්ධයි', offline: 'අන්තර්ජාල සම්බන්ධතාව නැත', search: 'සොයන්න...', today: 'අද' },
  en: { overview: 'Overview', sales: 'Sales', products: 'Products', inventory: 'Inventory', reports: 'Reports', customers: 'Customers', cash: 'Cash & shifts', returns: 'Returns & refunds', settings: 'Business settings', workspace: 'Workspace', welcome: 'Run your business', subtitle: 'Your point of sale workspace, ready when you are.', newSale: 'New sale', addProduct: 'Add product', totalSales: 'Total sales', transactions: 'Transactions', productsCount: 'Products', lowStock: 'Low stock', quickActions: 'Quick actions', recent: 'Recent activity', empty: 'Nothing here yet', hint: 'Add your first product to get started.', online: 'Online', offline: 'You are offline', search: 'Search...', today: 'Today' },
  ta: { overview: 'கண்ணோட்டம்', sales: 'விற்பனை', products: 'பொருட்கள்', inventory: 'சரக்கு', reports: 'அறிக்கைகள்', customers: 'வாடிக்கையாளர்கள்', cash: 'பணம் / பணி நேரம்', returns: 'திருப்பல்கள்', settings: 'வணிக அமைப்புகள்', workspace: 'பணியிடம்', welcome: 'உங்கள் வணிகத்தை நிர்வகிக்கவும்', subtitle: 'உங்கள் விற்பனைப் பணிகளை இங்கிருந்து தொடங்குங்கள்.', newSale: 'புதிய விற்பனை', addProduct: 'பொருளைச் சேர்க்கவும்', totalSales: 'மொத்த விற்பனை', transactions: 'பரிவர்த்தனைகள்', productsCount: 'பொருட்கள்', lowStock: 'குறைந்த இருப்பு', quickActions: 'விரைவு செயல்கள்', recent: 'சமீபத்திய செயல்பாடு', empty: 'இன்னும் செயல்பாடுகள் இல்லை', hint: 'தொடங்க முதல் பொருளைச் சேர்க்கவும்.', online: 'இணையத்தில்', offline: 'இணைய இணைப்பு இல்லை', search: 'தேடுங்கள்...', today: 'இன்று' },
}
const items: { id: Page; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', icon: LayoutDashboard }, { id: 'sales', icon: ShoppingCart }, { id: 'products', icon: Package },
  { id: 'inventory', icon: Boxes }, { id: 'cash', icon: CircleDollarSign }, { id: 'returns', icon: RotateCcw }, { id: 'reports', icon: BarChart3 }, { id: 'customers', icon: Users },
]

const preferenceWords = {
  en: { appearance: 'Appearance & language', appearanceHint: 'Choose how POS Mini looks and which language it uses.', language: 'Application language', theme: 'Color theme', light: 'Light', dark: 'Dark', saved: 'Your preferences are saved on this device.' },
  si: { appearance: 'පෙනුම සහ භාෂාව', appearanceHint: 'POS Mini හි පෙනුම සහ භාවිත කරන භාෂාව තෝරන්න.', language: 'යෙදුමේ භාෂාව', theme: 'වර්ණ තේමාව', light: 'Light', dark: 'Dark', saved: 'ඔබගේ තේරීම් මෙම උපාංගයේ සුරැකේ.' },
  ta: { appearance: 'தோற்றம் மற்றும் மொழி', appearanceHint: 'POS Mini தோற்றத்தையும் மொழியையும் தேர்ந்தெடுக்கவும்.', language: 'பயன்பாட்டு மொழி', theme: 'நிறத் தோற்றம்', light: 'Light', dark: 'Dark', saved: 'உங்கள் விருப்பங்கள் இந்தச் சாதனத்தில் சேமிக்கப்படும்.' },
}

function readLanguagePreference(): Language {
  try { const value = localStorage.getItem('pos-mini-language'); return value === 'si' || value === 'ta' ? value : 'en' } catch { return 'en' }
}
function readThemePreference(): Theme {
  try { return localStorage.getItem('pos-mini-theme') === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}

export default function App() {
  const [page, setPage] = useState<Page>('overview')
  const [lang, setLang] = useState<Language>(readLanguagePreference)
  const [theme, setTheme] = useState<Theme>(readThemePreference)
  const [online, setOnline] = useState(navigator.onLine)
  const [ready, setReady] = useState(false)
  const [dbError, setDbError] = useState('')
  const [menu, setMenu] = useState(false)
  const [business, setBusiness] = useState<Business>()
  const [productCount, setProductCount] = useState(0)
  const [lowStock, setLowStock] = useState(0)
  const [salesTotal, setSalesTotal] = useState(0)
  const [saleCount, setSaleCount] = useState(0)
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([])
  const t = words[lang]
  const preferences = preferenceWords[lang]

  useEffect(() => {
    try { localStorage.setItem('pos-mini-language', lang) } catch (error) { console.warn('Could not save language preference', error) }
  }, [lang])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('pos-mini-theme', theme) } catch (error) { console.warn('Could not save theme preference', error) }
  }, [theme])

  const refresh = useCallback(async (b = business) => {
    if (!b) return
    const [products, sales, returns] = await Promise.all([
      db.products.where('tenantId').equals(b.id).toArray(),
      db.sales.where('tenantId').equals(b.id).toArray(),
      listSaleReturns(b.id),
    ])
    setProductCount(products.length)
    setLowStock(products.filter(p => p.isActive && p.stockQuantity <= p.reorderLevel).length)
    setSaleCount(sales.length)
    setRecentActivity([
      ...sales.map(sale => ({ id: sale.id, kind: 'sale' as const, reference: sale.receiptNumber, amountMinor: sale.totalMinor, currencyCode: sale.currencyCode, createdAt: sale.createdAt })),
      ...returns.map(record => ({ id: record.id, kind: 'refund' as const, reference: record.receiptNumberSnapshot, amountMinor: record.totalRefundMinor, currencyCode: b.currencyCode, createdAt: record.createdAt })),
    ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 6))
    const refunded = returns.reduce((sum, record) => sum + record.totalRefundMinor, 0)
    setSalesTotal(Math.max(0, sales.filter(s => ['paid', 'partially_refunded', 'refunded'].includes(s.paymentStatus)).reduce((sum, s) => sum + s.totalMinor, 0) - refunded))
  }, [business])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    db.open().then(async () => {
      const b = await getActiveBusiness()
      if (b) { setBusiness(b); await refresh(b) }
      setReady(true)
    }).catch(e => { console.error('IndexedDB open failed', e); setDbError(e instanceof Error ? e.message : 'Local database could not be opened.') })
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])

  const title = page === 'overview' ? t.overview : t[page]
  function businessSaved(b: Business) { setBusiness(b); setPage('overview'); void refresh(b) }

  return <div className="shell" data-theme={theme}>
    <aside className={`sidebar ${menu ? 'open' : ''}`}>
      <div className="brand"><span className="brand-icon"><ShoppingBag size={21}/></span><span><b>POS Mini</b><small>Point of Sale</small></span><button className="icon mobile-close" onClick={() => setMenu(false)} aria-label="Close menu"><X/></button></div>
      <div className="caption">{t.workspace}</div>
      <button className="business" onClick={() => setPage('settings')}><Building2 size={18}/><span><b>{business?.name ?? 'Set up business'}</b><small>{business ? business.countryCode + ' · ' + business.currencyCode : 'Business profile'}</small></span><ChevronDown size={15}/></button>
      <nav><span className="caption">MENU</span>{items.map(({ id, icon: Icon }) => <button key={id} className={page === id ? 'nav active' : 'nav'} onClick={() => { setPage(id); setMenu(false) }}><Icon size={18}/>{t[id]}</button>)}<span className="caption pref">PREFERENCES</span><button className={page === 'settings' ? 'nav active' : 'nav'} onClick={() => { setPage('settings'); setMenu(false) }}><Settings size={18}/>{t.settings}</button></nav>
      <div className="side-bottom"><div className="local-state"><i className={ready ? 'good' : ''}/><span><b>{ready ? 'Local database ready' : 'Preparing local storage'}</b><small>{online ? 'Connection available' : 'Working offline'}</small></span></div><div className="owner"><span>LS</span><b>Business owner</b></div></div>
    </aside>
    {menu && <button className="backdrop" onClick={() => setMenu(false)} aria-label="Close navigation"/>}
    <main>
      <header><div className="head-left"><button className="icon mobile-menu" onClick={() => setMenu(true)} aria-label="Open menu"><Menu/></button><span>POS Mini / <b>{title}</b></span></div>
        <div className="head-right"><span className={online ? 'online' : 'offline'}>{online ? <Wifi size={15}/> : <CloudOff size={15}/>}<span>{online ? t.online : t.offline}</span></span><label className="language"><Globe2 size={15}/><select value={lang} onChange={e => setLang(e.target.value as Language)} aria-label="Language"><option value="si">සිංහල</option><option value="en">English</option><option value="ta">தமிழ்</option></select></label></div>
      </header>
      <div className="content">
        {dbError ? <section className="module" role="alert"><small>LOCAL STORAGE ERROR</small><h1>POS Mini could not open its local database</h1><p>{dbError}</p><p>Your existing business data has not been replaced. Check browser storage permissions and available space, then reload this page.</p><button className="outline" onClick={() => window.location.reload()}>Reload application</button></section>
          : !ready ? <section className="module" aria-live="polite"><h1>Opening your local workspace…</h1><p>Checking this device's POS database.</p></section>
          : !business ? <><div className="heading"><div><small>POS MINI</small><h1>Welcome to POS Mini</h1><p>Set up your business to start adding products.</p></div></div><BusinessSetup onSaved={businessSaved}/></>
          : page === 'products' ? <ProductManager business={business} onChanged={() => void refresh()}/>
          : page === 'sales' ? <SalesCenter business={business} language={lang} onSaleComplete={() => void refresh()}/>
          : page === 'reports' ? <BusinessReports business={business} language={lang}/>
           : page === 'inventory' ? <InventoryCenter business={business} language={lang} onChanged={() => void refresh()}/>
           : page === 'cash' ? <CashManagement business={business} language={lang}/>
          : page === 'returns' ? <ReturnsCenter business={business} language={lang} onChanged={() => void refresh()}/>
          : page === 'settings' ? <><div className="heading"><div><small>WORKSPACE</small><h1>{t.settings}</h1><p>Manage your business details, currency and local preferences.</p></div></div><section className="panel preferences-panel"><div className="panel-head"><div><b>{preferences.appearance}</b><small>{preferences.appearanceHint}</small></div></div><div className="preferences-grid"><label>{preferences.language}<select value={lang} onChange={event => setLang(event.target.value as Language)}><option value="en">English</option><option value="si">සිංහල</option><option value="ta">தமிழ்</option></select></label><label>{preferences.theme}<select value={theme} onChange={event => setTheme(event.target.value as Theme)}><option value="light">{preferences.light}</option><option value="dark">{preferences.dark}</option></select></label></div><p className="preferences-note">{preferences.saved}</p></section><BusinessSetup business={business} onSaved={businessSaved}/></>
          : page === 'overview' ? <>
            <div className="heading"><div><small>POS MINI</small><h1>{t.welcome}</h1><p>{t.subtitle}</p></div><span className="today"><Activity size={15}/>{t.today}</span></div>
            <section className="hero"><div><small>POS MINI WORKSPACE</small><h2>Everything your store needs,<br/>in one simple place.</h2><p>Manage products, serve customers and keep your business moving.</p><button className="primary" onClick={() => setPage('sales')}><ShoppingCart size={16}/>{t.newSale}</button></div><div className="hero-art"><div className="receipt"><b>POS MINI</b><hr/><i/><i/><i/><hr/><strong>✓</strong></div></div></section>
            <section className="stats"><article><span className="stat-icon green"><CircleDollarSign/></span><small>{t.totalSales}</small><b>{formatMoney(salesTotal, business.currencyCode)}</b><em>{saleCount} transactions</em></article><article><span className="stat-icon blue"><ClipboardList/></span><small>{t.transactions}</small><b>{saleCount}</b><em>Recorded sales</em></article><article><span className="stat-icon purple"><Package/></span><small>{t.productsCount}</small><b>{productCount}</b><em>In your catalogue</em></article><article><span className="stat-icon orange"><Boxes/></span><small>{t.lowStock}</small><b>{lowStock}</b><em>Products to check</em></article></section>
            <div className="lower"><section className="panel"><div className="panel-head"><div><b>{t.recent}</b><small>{lang === 'si' ? 'ඔබගේ නවතම ව්‍යාපාරික යාවත්කාලීන' : lang === 'ta' ? 'உங்கள் சமீபத்திய வணிகச் செயல்பாடுகள்' : 'Your latest business updates'}</small></div><button onClick={() => setPage('reports')}>{lang === 'si' ? 'වාර්තා බලන්න →' : lang === 'ta' ? 'அறிக்கைகள் →' : 'View reports →'}</button></div>{recentActivity.length ? <div className="recent-activity-list">{recentActivity.map(item => <div className="recent-activity-item" key={item.kind + item.id}><span className={item.kind === 'refund' ? 'activity-icon refund' : 'activity-icon'}>{item.kind === 'refund' ? <RotateCcw size={16}/> : <ShoppingCart size={16}/>}</span><div><b>{item.kind === 'refund' ? (lang === 'si' ? 'මුදල් ආපසු ගෙවීම' : lang === 'ta' ? 'பணத் திருப்பம்' : 'Cash refund') : (lang === 'si' ? 'විකුණුම' : lang === 'ta' ? 'விற்பனை' : 'Sale completed')}</b><small>{item.reference} · {new Intl.DateTimeFormat(lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-LK', { dateStyle: 'medium', timeStyle: 'short', timeZone: business.timeZone }).format(new Date(item.createdAt))}</small></div><strong>{item.kind === 'refund' ? '−' : ''}{formatMoney(item.amountMinor, item.currencyCode)}</strong></div>)}</div> : <div className="empty"><span><ClipboardList size={24}/></span><b>{t.empty}</b><p>{t.hint}</p><button className="outline" onClick={() => setPage('products')}><Package size={15}/>{t.addProduct}</button></div>}</section>
              <section className="panel"><div className="panel-head"><div><b>{t.quickActions}</b><small>Jump straight into your work</small></div></div>{[{ id: 'sales' as Page, icon: ShoppingCart, label: t.newSale, desc: 'Create a customer bill' }, { id: 'products' as Page, icon: Package, label: t.addProduct, desc: 'Build your product catalogue' }, { id: 'inventory' as Page, icon: Boxes, label: 'Manage inventory', desc: 'Keep stock up to date' }, { id: 'reports' as Page, icon: BarChart3, label: 'View reports', desc: 'Understand your business' }].map(({ id, icon: Icon, label, desc }) => <button className="action" key={id} onClick={() => setPage(id)}><Icon size={18}/><span><b>{label}</b><small>{desc}</small></span><i>→</i></button>)}</section>
            </div><div className="storage"><i className={ready ? 'good' : ''}/>{ready ? 'This device is ready for offline data' : 'Preparing local database...'} · Offline-ready workspace</div>
          </> : <section className="module"><small>POS MINI</small><h1>{title}</h1><p>{'Customer records will be added in a later module.'}</p><div className="module-status"><i/>This module is not available yet.</div><button className="outline" onClick={() => setPage('overview')}>Back to overview</button></section>}
      </div>
    </main>
  </div>
}
