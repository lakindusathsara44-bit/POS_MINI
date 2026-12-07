import {db,type Business,type Product,type StockMovement} from './database'
const now=()=>new Date().toISOString()
const id=()=>crypto.randomUUID()
export async function getActiveBusiness(){const setting=await db.settings.get('activeBusinessId');if(!setting)return undefined;return db.businesses.get(String(setting.value))}
export async function saveBusiness(input:Pick<Business,'name'|'countryCode'|'currencyCode'|'timeZone'|'address'|'phone'>,existingId?:string){
 const name=input.name.trim(),countryCode=input.countryCode.trim().toUpperCase(),currencyCode=input.currencyCode.trim().toUpperCase(),timeZone=input.timeZone.trim()
 if(!name)throw new Error('Business name is required.')
 if(!/^[A-Z]{2}$/.test(countryCode))throw new Error('Enter a valid 2-letter country code.')
 if(!/^[A-Z]{3}$/.test(currencyCode))throw new Error('Enter a valid 3-letter currency code.')
 try{new Intl.DateTimeFormat('en',{timeZone})}catch{throw new Error('Enter a valid IANA time zone, e.g. Asia/Colombo.')}
 const existing=existingId?await db.businesses.get(existingId):undefined
 if(existingId&&existing&&existing.currencyCode!==currencyCode){const [productCount,saleCount]=await Promise.all([db.products.where('tenantId').equals(existingId).count(),db.sales.where('tenantId').equals(existingId).count()]);if(productCount||saleCount)throw new Error('Currency cannot be changed after products or sales have been recorded. Create a separate business to use another currency.')}
 const business:Business={id:existingId??id(),name,countryCode,currencyCode,timeZone,address:input.address?.trim()||undefined,phone:input.phone?.trim()||undefined,createdAt:existing?.createdAt??now(),updatedAt:now()}
 await db.transaction('rw',db.businesses,db.settings,async()=>{await db.businesses.put(business);await db.settings.put({key:'activeBusinessId',value:business.id})})
 return business
}
export async function listProducts(tenantId:string){return db.products.where('tenantId').equals(tenantId).sortBy('name')}
export async function saveProduct(tenantId:string,input:Pick<Product,'name'|'sku'|'barcode'|'category'|'priceMinor'|'costMinor'|'stockQuantity'|'reorderLevel'|'isActive'>,existingId?:string){
 const name=input.name.trim(),sku=input.sku.trim(),barcode=input.barcode?.trim()||undefined
 if(!name)throw new Error('Product name is required.')
 if(!sku)throw new Error('SKU is required.')
 if(!Number.isSafeInteger(input.priceMinor)||input.priceMinor<0||!Number.isSafeInteger(input.costMinor)||input.costMinor<0)throw new Error('Price and cost must be valid amounts.')
 if(!Number.isSafeInteger(input.stockQuantity)||input.stockQuantity<0||!Number.isSafeInteger(input.reorderLevel)||input.reorderLevel<0)throw new Error('Stock and reorder level must be whole numbers (0 or more).')
 const all=await db.products.where('tenantId').equals(tenantId).toArray()
 if(all.some(p=>p.id!==existingId&&p.sku.toLowerCase()===sku.toLowerCase()))throw new Error('That SKU is already used by another product.')
 if(barcode&&all.some(p=>p.id!==existingId&&p.barcode===barcode))throw new Error('That barcode is already used by another product.')
 const old=existingId?await db.products.get(existingId):undefined
 if(existingId&&(!old||old.tenantId!==tenantId))throw new Error('Product not found in this business.')
 const product:Product={id:existingId??id(),tenantId,name,sku,barcode,category:input.category.trim(),priceMinor:input.priceMinor,costMinor:input.costMinor,stockQuantity:input.stockQuantity,reorderLevel:input.reorderLevel,isActive:input.isActive,createdAt:old?.createdAt??now(),updatedAt:now()}
 await db.transaction('rw',db.products,db.stockMovements,async()=>{
  await db.products.put(product)
  const delta=input.stockQuantity-(old?.stockQuantity??0)
  if(delta!==0){const movement:StockMovement={id:id(),tenantId,productId:product.id,quantityDelta:delta,reason:old?'adjustment':'opening',referenceId:product.id,createdAt:now()};await db.stockMovements.add(movement)}
 })
 return product
}
export async function deleteProduct(tenantId:string,productId:string){
 const product=await db.products.get(productId)
 if(!product||product.tenantId!==tenantId)throw new Error('Product not found in this business.')
 const [hasSales,hasMovements]=await Promise.all([db.saleItems.where('productId').equals(productId).count(),db.stockMovements.where('productId').equals(productId).count()])
 if(hasSales||hasMovements){await db.products.update(productId,{isActive:false,updatedAt:now()});return 'archived' as const}
 await db.products.delete(productId);return 'deleted' as const
}
export function currencyDigits(currency:string){return ['JPY','KRW','CLP','VND'].includes(currency.toUpperCase())?0:['KWD','BHD','OMR','JOD','TND'].includes(currency.toUpperCase())?3:2}
export function amountToMinor(value:string,currency:string){const digits=currencyDigits(currency),n=Number(value);if(!Number.isFinite(n)||n<0)throw new Error('Enter a valid non-negative amount.');const factor=10**digits,minor=Math.round((n+Number.EPSILON)*factor);if(!Number.isSafeInteger(minor))throw new Error('Amount is too large.');return minor}
export function formatMoney(minor:number,currency:string){return new Intl.NumberFormat(undefined,{style:'currency',currency:currency.toUpperCase(),minimumFractionDigits:currencyDigits(currency),maximumFractionDigits:currencyDigits(currency)}).format(minor/10**currencyDigits(currency))}
