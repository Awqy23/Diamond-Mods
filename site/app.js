(() => {
  'use strict';
  const RAW = 'https://raw.githubusercontent.com/Awqy23/Diamond-Mods/main/site/';
  const LOCAL = new URL('./', document.baseURI).href;
  const HERE = location.hostname.toLowerCase();
  const preferLocal = HERE.endsWith('.github.io') || HERE === 'localhost' || HERE === '127.0.0.1' || location.protocol === 'file:';
  const $ = id => document.getElementById(id);
  const grid = $('catalog-grid'), status = $('catalog-status'), search = $('search-input');
  const modal = $('detail-modal'), detail = $('detail-content'), close = $('detail-close');
  const filters = [...document.querySelectorAll('[data-filter]')];
  let mods = [], filter = 'all', manifestBase = LOCAL, lastFocus = null, isLoaded = false;
  const intro = $('loading-screen');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (intro) setTimeout(() => { intro.classList.add('is-hidden'); intro.setAttribute('aria-hidden','true'); document.body.classList.add('assembled'); setTimeout(() => { intro.hidden = true; }, reduced?0:250); }, reduced?0:1000);
  const el = (tag, cls, value) => { const node = document.createElement(tag); if (cls) node.className = cls; if (value !== undefined) node.textContent = value; return node; };
  const btn = (cls, value, action) => { const n = el('button',cls,value); n.type='button'; n.addEventListener('click',action); return n; };
  function resource(path) {
    if (typeof path !== 'string' || !/^(?:assets|downloads)\/[A-Za-z0-9._/-]+$/.test(path) || path.split('/').includes('..')) throw new Error('Invalid catalogue path');
    const url = new URL(path,manifestBase);
    if (url.protocol !== 'https:' && url.protocol !== 'http:' && url.protocol !== 'file:') throw new Error('Invalid catalogue URL');
    return url.href;
  }
  function image(path, alt, cls='') {const img=el('img',cls); img.alt=alt; img.src=resource(path); img.loading='lazy'; img.decoding='async'; return img;}
  function readableSize(n) { return n >= 1048576 ? `${(n/1048576).toFixed(2)} MB` : `${Math.round(n/1024)} KB`; }
  function validate(data) {
    if (!data || data.schemaVersion !== 1 || !Array.isArray(data.mods)) throw Error('Unsupported catalogue');
    const ids=new Set();
    for (const m of data.mods) {
      if (!m || typeof m.id!=='string' || ids.has(m.id) || typeof m.name!=='string' || typeof m.description!=='string' || typeof m.version!=='string' || !['free','paid'].includes(m.tier) || typeof m.cover!=='string' || !Array.isArray(m.features) || !Array.isArray(m.gallery)) throw Error('Invalid mod listing');
      ids.add(m.id); resource(m.cover);
      if (m.tier==='free') { if (typeof m.download!=='string' || !m.download.endsWith('.jar') || !Number.isSafeInteger(m.size) || m.size<1 || !/^[a-f0-9]{64}$/.test(m.sha256)) throw Error('Invalid release information'); resource(m.download); }
      for (const photo of m.gallery) { if (!photo || typeof photo.src!=='string' || typeof photo.caption!=='string') throw Error('Invalid gallery'); resource(photo.src); }
    }
    return data.mods;
  }
  async function load() {
    const sources = [...new Set(preferLocal ? [LOCAL,RAW] : [RAW,LOCAL])];
    let last;
    for (const source of sources) {
      try {
        const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),6000);
        let response, data;
        try { response=await fetch(new URL('catalog.json',source),{cache:'no-store',signal:controller.signal}); if(!response.ok) throw Error(`HTTP ${response.status}`); data=await response.json(); } finally {clearTimeout(timer);}
        manifestBase=new URL('./',response.url || source).href; mods=validate(data); isLoaded=true;
        const total=$('catalog-total'); if(total) total.textContent=mods.length;
        const p=document.querySelector('[data-filter="paid"] .soon-label');if(p)p.hidden=mods.some(m=>m.tier==='paid');
        render(); return;
      } catch (e) { last=e; }
    }
    console.warn('Catalogue unavailable',last); status.textContent='The mod collection could not be loaded. Please try again.'; grid.replaceChildren(btn('mod-details','Try again',()=>{status.textContent='Loading collection…';load();}));
  }
  function downloadLink(m) {
    if(m.tier!=='free') { const n=el('span','mod-download','Not available'); n.setAttribute('aria-disabled','true');return n; }
    const link=el('a','mod-download',`Download v${m.version}`); link.href=resource(m.download); link.download=m.download.split('/').pop(); link.setAttribute('aria-label',`Download ${m.name}, version ${m.version}, ${readableSize(m.size)}`);
    if(new URL(link.href).origin!==location.origin){
      link.addEventListener('click',async e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();const url=link.href, original=link.textContent;link.textContent='Preparing download…';
        try{
          const res=await fetch(url);if(!res.ok)throw Error('download unavailable');
          const blob=await res.blob();if(blob.size!==m.size){status.textContent='Download failed integrity check. Try again.';return;}
          if(globalThis.crypto?.subtle){const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));const hex=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');if(hex!==m.sha256){status.textContent='Download failed integrity check. Try again.';return;}}
          const o=URL.createObjectURL(blob), a=document.createElement('a');a.href=o;a.download=link.download;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(o),10000);
        }catch(error){location.href=url;}finally{link.textContent=original;}
      });
    }
    return link;
  }
  function card(m) {
    const article=el('article','mod-card');
    const cover=btn('mod-image mod-card-cover',undefined,()=>openDetails(m)); cover.setAttribute('aria-label',`View ${m.name} details`);
    cover.append(image(m.cover,`${m.name} in-game preview`),el('span','mod-badge',m.tier==='free'?'FREE':'PAID'));
    const body=el('div','mod-body mod-card-body');
    const kicker=el('div','mod-meta mod-card-kicker'); kicker.append(el('span','tag',`Minecraft ${m.minecraft}`),el('span','tag',m.loader || 'Fabric'),el('span','price',m.tier==='free'?'Free':(m.price || 'Paid')));
    const title=el('h3','mod-title mod-card-title',m.name); const description=el('p','mod-description mod-card-description',m.description);
    const tags=el('div','mod-tags'); for(const tag of (m.tags || [])) tags.append(el('span','tag',tag));
    const actions=el('div','mod-actions card-actions'); actions.append(downloadLink(m),btn('mod-details','Details',()=>openDetails(m)));
    body.append(kicker,title,description,tags,actions); article.append(cover,body); return article;
  }
  function render() {
    if(!isLoaded) return;
    const term=search.value.trim().toLowerCase();
    const matches=mods.filter(m=>(filter==='all'||m.tier===filter) && (!term||[m.name,m.description,m.version,m.minecraft,m.loader,m.tier,...(m.tags||[]),...m.features].join(' ').toLowerCase().includes(term)));
    grid.replaceChildren(...matches.map(card));
    if(!matches.length) {
      const empty=el('div','empty-state'); empty.append(el('h3','',filter==='paid'&&!term?'No paid mods yet':'No mods found'),el('p','',filter==='paid'&&!term?'Everything currently available is free. Check back for future releases.':'Try a different search or category.'));
      if(term || filter!=='all') empty.append(btn('mod-details','Show all mods',()=>{search.value='';chooseFilter('all');}));
      grid.append(empty);
    }
    status.textContent=`${matches.length} ${matches.length===1?'mod':'mods'}${term?' found':''}`;
  }
  function chooseFilter(value) { filter=['all','free','paid'].includes(value)?value:'all'; for(const f of filters){const active=f.dataset.filter===filter;f.classList.toggle('active',active);f.classList.toggle('is-active',active);f.setAttribute('aria-pressed',String(active));} render(); }
  for(const f of filters) f.addEventListener('click',()=>chooseFilter(f.dataset.filter));
  search.addEventListener('input',render);
  function openDetails(m) {
    lastFocus=document.activeElement;
    const hero=el('div','detail-hero'); const gallery=el('div','detail-gallery');
    const photos=[{src:m.cover,caption:'In-game preview'},...m.gallery];
    const main=image(photos[0].src,photos[0].caption,'detail-main-image'); main.loading='eager';
    const caption=el('p','detail-caption',photos[0].caption); const thumbs=el('div','detail-thumbs');
    const controls=[];
    function select(i){main.src=resource(photos[i].src);main.alt=photos[i].caption;caption.textContent=photos[i].caption; controls.forEach((b,j)=>{b.setAttribute('aria-pressed',String(i===j));b.classList.toggle('active',i===j);});}
    photos.forEach((p,i)=>{const b=btn('detail-thumb',undefined,()=>select(i)); b.setAttribute('aria-label',`Show image: ${p.caption}`); b.setAttribute('aria-pressed',String(i===0));if(i===0)b.classList.add('active');b.append(image(p.src,p.caption));controls.push(b);thumbs.append(b);});
    gallery.append(main,caption,thumbs);
    const copy=el('div','detail-copy detail-body'); copy.append(el('span','mod-badge',m.tier==='free'?'FREE':'PAID'),el('h2','detail-title',m.name),el('p','mod-description',m.description));
    const specs=el('dl','detail-specs');
    for(const pair of [['Latest version',m.version],['Minecraft',m.minecraft],['Loader',m.loader || 'Fabric'],['Java',m.java || '21'],['File size',m.size?readableSize(m.size):'—']]) {const item=el('div','detail-spec');item.append(el('dt','',pair[0]),el('dd','',pair[1]));specs.append(item);} copy.append(specs);
    const features=el('ul','detail-features'); for(const text of m.features)features.append(el('li','',text)); copy.append(el('h3','','Features'),features);
    const actions=el('div','detail-actions');actions.append(downloadLink(m));copy.append(actions);
    if(m.install) copy.append(el('p','detail-install',m.install));
    if(m.sha256){const checksum=el('details','detail-hash');checksum.append(el('summary','','SHA-256 checksum'),el('code','',m.sha256));copy.append(checksum);}
    hero.append(gallery,copy);detail.replaceChildren(hero);modal.setAttribute('aria-label',m.name+' details');
    if(typeof modal.showModal==='function')modal.showModal();else modal.setAttribute('open',''); close.focus();
  }
  const closeDetails=()=>{ if(typeof modal.close==='function')modal.close();else modal.removeAttribute('open'); if(lastFocus?.isConnected)lastFocus.focus(); };
  close.addEventListener('click',closeDetails);
  modal.addEventListener('click',event=>{if(event.target===modal)closeDetails();});
  modal.addEventListener('close',()=>{if(lastFocus?.isConnected)lastFocus.focus();});
  load();
})();
