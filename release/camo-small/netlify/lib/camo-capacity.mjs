export const SIZES = ['M','L','XL'];
const LIMIT = 3;
const FORM = 'hoodie-reservation';
const ATTEMPT = 'X-ORDS-Reservation-Attempt';
const UUID_V4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const AVAILABLE = '/hoodie-reservation-availability';
function reply(status, payload) {
  return new Response(JSON.stringify(payload), {status,headers:{'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'}});
}
const keys = size => Array.from({length:LIMIT},(_,i)=> `${size}/${i+1}`);
export function makeGuard(openStore) {
  return async function(request) {
    if(request.method === 'GET' && new URL(request.url).pathname === AVAILABLE) {
      try {
        const store = openStore();
        const remaining = await Promise.all(SIZES.map(async size => {
          const rows = await Promise.all(keys(size).map(key=>store.get(key,{consistency:'strong'})));
          return [size,rows.filter(row=>row===null).length];
        }));
        return reply(200,{remaining:Object.fromEntries(remaining), smallPreorderOpen:true});
      } catch { return reply(503,{error:'Reservation availability is temporarily unavailable.'}); }
    }
    if(request.method !== 'POST') return;
    const type = request.headers.get('content-type') || '';
    if(!/application\/x-www-form-urlencoded|multipart\/form-data/i.test(type)) return;
    let data;
    try { data = await request.clone().formData(); } catch { return; }
    const formNames = data.getAll('form-name');
    if(formNames.includes('hoodie-reservation-preview')) return reply(410,{error:'This preview is closed.'});
    if(!formNames.includes(FORM)) return;
    const attempt = request.headers.get(ATTEMPT) || '';
    if(!UUID_V4.test(attempt)) return reply(400,{error:'Refresh the form before submitting.'});
    const size = data.get('size');
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    if (['form-name','name','email','color','size','quantity','contact-consent','bot-field','product'].some(field=>data.getAll(field).length > 1)
      || data.get('bot-field') || !name || name.length>100 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || data.get('color')!=='Camo' || (size!=='S' && !SIZES.includes(size)) || data.get('quantity')!=='1' || data.get('contact-consent')!=='yes') {
      return reply(400,{error:'Choose Small (preorder), Medium, Large or XL. One hoodie per request.'});
    }
    try {
      const store = openStore();
      if(size === 'S') {
        // Supplier preorder requests do not consume or reset existing in-stock slots.
        const result = await store.set(`preorder/S/${attempt.toLowerCase()}`,true,{onlyIfNew:true});
        if(result.modified === true) return; // Existing Netlify Forms handoff
        if(result.modified === false) return reply(409,{code:'already-attempted',error:'ORDS already received an attempt for this request. Contact ORDS to check its status.'});
        return reply(503,{error:'Could not confirm your preorder request. Please contact ORDS.'});
      }
      // Each slot is an independent, immutable claim; no shared counter or overwrite.
      // A claimed slot is never automatically released after an ambiguous upstream result.
      for (const key of keys(size)) {
        const result = await store.set(key,attempt,{onlyIfNew:true});
        if(result.modified === true) return; // Existing Netlify Forms handoff
        if(result.modified !== false) return reply(503,{error:'Could not verify availability. Please contact ORDS.'});
        const held = await store.get(key,{consistency:'strong'});
        if(held === attempt) return reply(409,{code:'already-attempted',error:'ORDS already received an attempt for this request. Contact ORDS to check its status.'});
        if(held === null) return reply(503,{error:'Could not verify availability. Please contact ORDS.'});
      }
      return reply(409,{code:'sold-out',error:'This size is no longer available.'});
    } catch { return reply(503,{error:'Could not verify availability. Please contact ORDS.'}); }
  };
}
