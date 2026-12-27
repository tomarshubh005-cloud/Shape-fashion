import { categories, designs } from './catalog.js';
import { openZoom } from './zoom.js';
import { initialContent } from './content.js';
import { mountEditor } from './editor.js';

const $ = s => document.querySelector(s);
let siteContent=initialContent();
try {
  const response=await fetch('/api/content',{cache:'no-store'});
  if(response.ok) {
    const value=await response.json();
    if(value.home && Array.isArray(value.sections) && Array.isArray(value.designs)) {
      siteContent=value;
      designs.splice(0,designs.length,...value.designs);
    }
  }
} catch {}

const main = $('#main'), dialog = $('#dialog'), content = $('#dialog-content');
const icons = {
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  bookmark:'<path d="M6 3.5h12v17l-6-4-6 4z"/>',
  arrow:'<path d="M3 12h17m-6-6 6 6-6 6"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  phone:'<path d="M6.6 2.8 3.8 4.1c-.8.4-1.2 1.3-1 2.2 1.8 7.6 7.3 13.1 14.9 14.9.9.2 1.8-.2 2.2-1l1.3-2.8c.3-.7.1-1.5-.6-1.9l-3.8-2.1c-.6-.3-1.3-.2-1.8.3l-1.6 1.6a16.1 16.1 0 0 1-5.5-5.5l1.6-1.6c.5-.5.6-1.2.3-1.8L8.5 3.4c-.4-.7-1.2-.9-1.9-.6Z" fill="currentColor" stroke="none"/>',
  mail:'<rect x="2" y="4.5" width="20" height="15" rx="3" fill="currentColor" stroke="none"/><path d="m4.5 7 7.5 5.5L19.5 7" stroke="white" stroke-width="1.8"/>',
  instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>';
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const assetUrl = file => file.startsWith('/media/') ? file : '/images/enhanced/'+file.replace(/\.png$/i,'.jpg');
const img = (file, alt, cls='') => '<img '+(cls?'class="'+cls+'" ':'')+
  'src="'+esc(assetUrl(file))+'" alt="'+esc(alt)+'" '+
  (file==='hero.png'?'fetchpriority="high"':'loading="lazy"')+'>';
const catName = id => categories.find(c=>c.id===id)?.name || '';
let saved = [];
try { const v=JSON.parse(localStorage.getItem('shape-saved') || '[]'); if(Array.isArray(v)) saved=v.filter(id=>designs.some(d=>d.id===id)); } catch {}
let adminToken = '', toastTimer, currentRoute = '', editorInstance;
$('#search-button').innerHTML=icon('search');
$('.saved-link').innerHTML=icon('bookmark');
$('#menu-button').innerHTML=icon('menu');
$('.close-dialog').innerHTML=icon('close');
$('#year').textContent=new Date().getFullYear();

function toast(message) {
  const el=$('#toast'); el.textContent=message; el.classList.add('visible');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('visible'),2800);
}
function closeMenu() {
  $('#mobile-nav').hidden=true; $('#menu-button').setAttribute('aria-expanded','false');
  $('#menu-button').setAttribute('aria-label','Open menu');
}
$('#menu-button').addEventListener('click',()=>{
  const open=$('#mobile-nav').hidden; $('#mobile-nav').hidden=!open;
  $('#menu-button').setAttribute('aria-expanded',String(open));
  $('#menu-button').setAttribute('aria-label',open?'Close menu':'Open menu');
});
function modal(html) {
  closeMenu(); content.innerHTML=html;
  if(!dialog.open) dialog.showModal();
  else content.querySelector('input,button,select,textarea')?.focus();
}
$('.close-dialog').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog) dialog.close();});
function feature(c) {
  return '<a class="feature-card" href="#catalogue/'+c.id+'"><div class="feature-image">'+img(c.image,c.name+' collection')+
    '</div><div class="feature-info"><div><h3>'+esc(c.name)+'</h3><p>'+esc(c.description)+'</p></div><span class="round-arrow">'+icon('arrow')+'</span></div></a>';
}
function browseRail(id,label,items) {
  return `<div class="browse-rail" data-rail="${id}">
    <div class="rail-toolbar"><span>Swipe or scroll to explore</span>
      <div class="rail-actions">
        <button class="rail-arrow previous" data-rail-step="-1" aria-label="Previous in ${label}" aria-controls="rail-${id}" disabled>${icon('arrow')}</button>
        <button class="rail-arrow" data-rail-step="1" aria-label="Next in ${label}" aria-controls="rail-${id}">${icon('arrow')}</button>
      </div>
    </div>
    <div class="rail-track" id="rail-${id}" tabindex="0" role="region" aria-label="${label}">${items.join('')}</div>
  </div>`;
}
let railObserver;
function initRails() {
  railObserver?.disconnect();
  const rails=[...main.querySelectorAll('.browse-rail')];
  const update=rail=>{
    const track=rail.querySelector('.rail-track');
    rail.querySelector('[data-rail-step="-1"]').disabled=track.scrollLeft<=2;
    rail.querySelector('[data-rail-step="1"]').disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
  };
  railObserver=new ResizeObserver(entries=>entries.forEach(entry=>update(entry.target.closest('.browse-rail'))));
  rails.forEach(rail=>{
    const track=rail.querySelector('.rail-track');
    track.addEventListener('scroll',()=>update(rail),{passive:true});
    railObserver.observe(track);
    update(rail);
  });
}
function studioArtwork(variant='home') {
  return `<figure class="studio-artwork studio-photo ${variant==='page'?'studio-photo-page':'studio-photo-home'}">
    <img src="/images/enhanced/studio-provided.jpg" alt="Blue patterned outfit on a dress form beside studio tools" loading="${variant==='page'?'eager':'lazy'}">
    <figcaption><span>Shape Fashion Studio</span></figcaption>
  </figure>`;
}
let artworkObserver;
function revealStudioArtwork() {
  artworkObserver?.disconnect();
  const artwork=main.querySelector('.studio-artwork');
  if(!artwork || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  artwork.classList.add('will-reveal');
  artworkObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting) {
      entry.target.classList.add('is-visible');
      artworkObserver.disconnect();
    }
  }),{threshold:0.12});
  artworkObserver.observe(artwork);
}
function home() {
  main.innerHTML=`
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <div class="eyebrow">Women’s fashion studio</div>
        <h1 id="hero-title">${esc(siteContent.home.heroLead)}<br><em>${esc(siteContent.home.heroAccent)}</em></h1>
        <p>${esc(siteContent.home.heroText)}</p>
        <div class="hero-actions">
          <a class="button primary" href="#catalogue">Explore our designs ${icon('arrow')}</a>
          <button class="button secondary" data-book>Book a consultation</button>
        </div>
        <div class="founder"><span class="founder-line" aria-hidden="true"></span><div><small>Founded by</small><strong>${esc(siteContent.home.founder)}</strong></div></div>
      </div>
      <div class="hero-image">${img('hero.png','Royal blue and gold festive ensemble with a pale blue dupatta')}
        <div class="image-caption"><span>01</span> Signature edit</div>
      </div>
    </section>
    <section class="section" aria-labelledby="collection-title">
      <div class="section-heading"><div><div class="eyebrow">The collection</div><h2 id="collection-title">Design catalogue</h2><p>Explore the details that make a look your own.</p></div>
      <a class="text-link" href="#catalogue">View all designs ${icon('arrow')}</a></div>
      ${browseRail('collections','Design collections',categories.map(feature))}
    </section>
    <section class="spotlight-band" aria-labelledby="spotlight-title">
      <div class="section">
        <div class="section-heading"><div><div class="eyebrow">Selected designs</div><h2 id="spotlight-title">The studio edit</h2><p>Open an image to see its details up close.</p></div>
          <a class="text-link" href="#catalogue">Browse the catalogue ${icon('arrow')}</a></div>
        ${browseRail('studio-edit','Studio edit designs',[
          ...['FN-003–004','K-02','SL-01'].map(id=>designs.find(d=>d.id===id)).filter(Boolean),
          ...designs.filter(d=>!['FN-003–004','K-02','SL-01'].includes(d.id))
        ].map(designCard))}
      </div>
    </section>
    <section class="section" aria-labelledby="finishing-title">
      <div class="section-heading"><div><div class="eyebrow">Finishing details</div><h2 id="finishing-title">Complete the look</h2><p>Explore sleeves and bottoms to bring your design together.</p></div>
      <a class="text-link" href="#catalogue">Browse designs ${icon('arrow')}</a></div>
      ${browseRail('finishing','Sleeves and bottom designs',designs.filter(d=>['sleeve','bottom'].includes(d.category)).map(designCard))}
    </section>
    <section class="atelier-band" aria-labelledby="atelier-title">
      <div class="atelier-image">${studioArtwork()}</div>
      <div class="atelier-copy"><div class="eyebrow">Our studio</div><h2 id="atelier-title">${esc(siteContent.home.studioTitle)}</h2>
        <p>${esc(siteContent.home.studioText)}</p>
        <p>${esc(siteContent.home.studioMore)}</p>
        <a class="button secondary" href="#studio">Discover our studio ${icon('arrow')}</a>
      </div>
    </section>
    <section class="section" aria-labelledby="process-title">
      <div class="section-heading"><div><div class="eyebrow">Your experience</div><h2 id="process-title">From idea to consultation</h2></div></div>
      <div class="process-grid">
        <article><span>01</span><h3>Explore</h3><p>Browse the catalogue and zoom in on the details that catch your eye.</p></article>
        <article><span>02</span><h3>Save</h3><p>Bookmark your favorite designs so you can find them again on this device.</p></article>
        <article><span>03</span><h3>Connect</h3><p>Request a quote for a design or message the studio on WhatsApp.</p></article>
      </div>
    </section>
    <section class="studio-band"><div class="section"><div><div class="eyebrow">Studio enquiries</div><h2>Let’s plan your look</h2><p>Share your style preferences with the Shape Fashion Studio.</p></div>
      <div class="hero-actions"><button class="button primary" data-book>Book a consultation ${icon('arrow')}</button>
      <a class="button secondary" href="#contact">Contact the studio</a></div></div></section>
    ${siteContent.sections.filter(s=>s.enabled).map(s=>`<section class="section custom-section ${s.image?'custom-section-with-image':''}">
      <div><div class="eyebrow">Shape Fashion Studio</div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p></div>
      ${s.image?img(s.image,s.title):''}
    </section>`).join('')}
    <section class="home-contact" aria-labelledby="home-contact-title">
      <div class="home-contact-inner">
        <div class="home-contact-heading"><div class="eyebrow">Stay connected</div>
          <h2 id="home-contact-title">Get in touch with the studio</h2>
          <p>Have a design in mind? Call, email or find us on Instagram.</p>
        </div>
        <div class="contact-cards">${contactCards()}</div>
      </div>
    </section>`;
}
function designCard(d) {
  const on=saved.includes(d.id);
  return `<article class="design-card">
    <button class="design-open" data-zoom="${esc(d.id)}" aria-label="Open full image of ${esc(d.name)}">
      <div class="design-image">${img(d.image,d.name)}</div>
    </button>
    <button class="design-open design-info-button" data-design="${esc(d.id)}" aria-label="View details for ${esc(d.name)}">
      <div class="design-info"><div class="design-meta">${esc(catName(d.category))} · ${esc(d.id)}</div>
      <h3>${esc(d.name)}</h3><p>${d.extra===null?'Consult for pricing':(d.category==='kurti'?'₹'+d.extra+' stitching reference':'₹'+d.extra+' extra')}</p></div>
    </button>
    <button class="icon-button save-button" data-save="${esc(d.id)}" aria-label="${on?'Remove from':'Add to'} saved designs" aria-pressed="${on}">${icon('bookmark')}</button>
  </article>`;
}
function catalogue(category='all') {
  if(!categories.some(c=>c.id===category)) category='all';
  const list=category==='all'?designs:designs.filter(d=>d.category===category);
  main.innerHTML=`<section class="section">
    <div class="page-head"><div class="eyebrow">Shape Fashion Studio</div><h1 class="page-title">Design catalogue</h1>
    <p class="page-intro">Browse the studio’s design references. Select a design to see details or request a quote.</p></div>
    <div class="filter-bar" aria-label="Filter designs">
      ${[{id:'all',name:'All designs'},...categories].map(c=>`<a class="chip ${category===c.id?'active':''}" ${category===c.id?'aria-current="page"':''} href="#catalogue/${c.id}">${esc(c.name)}</a>`).join('')}
    </div>
    <div class="design-grid">${list.map(designCard).join('')}</div></section>`;
}
function savedPage() {
  const list=designs.filter(d=>saved.includes(d.id));
  main.innerHTML=`<section class="section"><div class="eyebrow">Your selection</div><h1 class="page-title">Saved designs</h1>
    <p class="page-intro">Your bookmarks are saved on this device.</p>
    ${list.length?'<div class="filter-bar"></div><div class="design-grid">'+list.map(designCard).join('')+'</div>':
    '<div class="empty">You haven’t saved any designs yet.</div><a class="button primary" href="#catalogue">Browse designs '+icon('arrow')+'</a>'}</section>`;
}
function studio() {
  const picks=['FN-003–004','K-02','BL-03'].map(id=>designs.find(d=>d.id===id)).filter(Boolean);
  main.innerHTML=`<div class="studio-story">
    <section class="studio-hero" aria-labelledby="studio-title">
      <div class="studio-hero-copy">
        <div class="eyebrow">Inside Shape Fashion Studio</div>
        <h1 id="studio-title">A studio shaped<br>by <em>style.</em></h1>
        <p>Founded by Arpita, Shape Fashion Studio celebrates modern women’s fashion through expressive necklines, thoughtful silhouettes and personal details.</p>
        <a class="button primary" href="#catalogue">Explore the catalogue ${icon('arrow')}</a>
      </div>
      <div class="studio-hero-image">${studioArtwork('page')}</div>
    </section>
    <section class="section studio-story-intro" aria-labelledby="studio-story-title">
      <div><div class="eyebrow">Our approach</div><h2 id="studio-story-title">Details that make a look yours</h2></div>
      <p>From a classic boat neck to a statement sleeve, explore the elements that can give a garment its own character. Start with a silhouette you love and build your look around it.</p>
    </section>
    <section class="studio-picks-band" aria-labelledby="studio-picks-title">
      <div class="section">
        <div class="section-heading"><div><div class="eyebrow">Studio inspiration</div>
          <h2 id="studio-picks-title">A few design favourites</h2><p>Open a design to see its details up close.</p></div>
          <a class="text-link" href="#catalogue">Browse designs ${icon('arrow')}</a></div>
        <div class="studio-picks-grid">${picks.map(designCard).join('')}</div>
      </div>
    </section>
    <section class="section" aria-labelledby="studio-journey-title">
      <div class="section-heading"><div><div class="eyebrow">Your design journey</div><h2 id="studio-journey-title">From inspiration to a look</h2></div></div>
      <div class="process-grid studio-journey">
        <article><span>01</span><h3>Discover</h3><p>Browse necklines, kurtis and blouse designs for ideas.</p></article>
        <article><span>02</span><h3>Refine</h3><p>Explore sleeves and bottoms to complete the silhouette.</p></article>
        <article><span>03</span><h3>Save</h3><p>Bookmark your favourite references for a future consultation.</p></article>
      </div>
      <div class="studio-journey-actions"><a class="button secondary" href="#saved">View saved designs ${icon('arrow')}</a>
        <button class="button primary" data-book>Book a consultation</button></div>
    </section>
  </div>`;
}
const contactMethods=[
  {name:'Call us',value:'+91 7900402589',href:'tel:+917900402589',icon:'phone'},
  {name:'Email us',value:'arpitasaxena252@gmail.com',href:'mailto:arpitasaxena252@gmail.com',icon:'mail'},
  {name:'Instagram',value:'@shapefashionstudio',href:'https://www.instagram.com/shapefashionstudio/',icon:'instagram',external:true}
];
function contactCards() {
  return contactMethods.map(m=>`<a class="contact-card" href="${m.href}" ${m.external?'target="_blank" rel="noopener noreferrer"':''}>
    <span class="contact-icon ${m.icon}">${icon(m.icon)}</span>
    <span class="contact-card-label"><strong>${m.name}</strong><small>${m.value}</small></span>
    <span class="contact-arrow" aria-hidden="true">${icon('arrow')}</span>
  </a>`).join('');
}
function contact() {
  const actions=['Start a call','Write an email','Visit Instagram'];
  main.innerHTML=`<div class="contact-page contact-experience">
    <section class="contact-feature" aria-labelledby="contact-title">
      <div class="contact-feature-copy">
        <a class="contact-back" href="#home">← Back to homepage</a>
        <div class="eyebrow">Shape Fashion Studio</div>
        <h1 id="contact-title">Let’s create<br><em>your look.</em></h1>
        <p>Have a neckline, silhouette or special occasion in mind? Connect with Arpita to discuss your design and consultation.</p>
        <button class="button contact-cta" data-contact-jump>Choose how to connect ${icon('arrow')}</button>
      </div>
      <div class="contact-feature-art" aria-hidden="true">
        <div class="contact-art-orbit"></div>
        <div class="contact-art-frame">${img('hero.png','')}</div>
        <span class="contact-sparkle sparkle-one">✦</span><span class="contact-sparkle sparkle-two">✧</span>
        <span class="contact-art-caption">The Shape studio</span>
      </div>
    </section>
    <section class="contact-method-section" aria-labelledby="contact-method-title">
      <div class="contact-method-heading"><div class="eyebrow">Get in touch</div>
        <h2 id="contact-method-title" tabindex="-1">Choose how to connect</h2>
        <p>Pick the option that works best for you.</p>
      </div>
      <div class="contact-method-grid">${contactMethods.map((m,i)=>`<a class="contact-method" href="${m.href}" ${m.external?'target="_blank" rel="noopener noreferrer"':''}>
        <span class="contact-method-top"><span class="contact-icon ${m.icon}">${icon(m.icon)}</span><span class="contact-method-number">0${i+1}</span></span>
        <strong>${m.name}</strong><small>${m.value}</small>
        <span class="contact-method-action">${actions[i]} ${icon('arrow')}</span>
      </a>`).join('')}</div>
    </section>
  </div>`;
}
function route() {
  const hash=location.hash.slice(1) || 'home';
  const [page,category]=hash.split('/');
  if(currentRoute==='studio-admin' && page!=='studio-admin') {
    if(editorInstance?.isDirty() && !confirm('Leave the dashboard and discard unsaved changes?')) {
      history.replaceState(null,'','#studio-admin');return;
    }
    editorInstance?.destroy();editorInstance=null;adminToken='';
  }
  if(page==='main') { main.focus(); return; }
  currentRoute=page;
  const titles={home:'Shape Fashion Studio',catalogue:'Design catalogue',studio:'Our studio',contact:'Contact',saved:'Saved designs','studio-admin':'Admin dashboard'};
  document.title=page==='home' ? titles.home : (titles[page] || titles.home)+' | Shape Fashion Studio';
  document.querySelectorAll('[data-nav]').forEach(a=>{
    if(a.dataset.nav===page) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
  closeMenu();
  if($('#zoom-dialog').open) $('#zoom-dialog').close();
  if(dialog.open) dialog.close();
  if(page==='catalogue') catalogue(category);
  else if(page==='saved') savedPage();
  else if(page==='studio') studio();
  else if(page==='contact') contact();
  else if(page==='studio-admin') adminPage();
  else home();
  initRails();
  revealStudioArtwork();
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
function toggleSave(id) {
  if(!designs.some(d=>d.id===id)) return;
  const was=saved.includes(id);
  saved=was?saved.filter(v=>v!==id):[...saved,id];
  try { localStorage.setItem('shape-saved',JSON.stringify(saved)); } catch { toast('Bookmarks could not be stored on this device.'); }
  document.querySelectorAll('[data-save]').forEach(b=>{
    if(b.dataset.save===id) { b.setAttribute('aria-pressed',String(!was)); b.setAttribute('aria-label',(!was?'Remove from':'Add to')+' saved designs'); }
  });
  if(currentRoute==='saved') savedPage();
  toast(was?'Design removed from saved.':'Design saved.');
}
function designDetail(id) {
  const d=designs.find(x=>x.id===id); if(!d) return;
  const on=saved.includes(id);
  modal(`<div class="design-meta">${esc(catName(d.category))} · ${esc(d.id)}</div>
    <h2 id="dialog-title">${esc(d.name)}</h2>
    <button class="detail-zoom" data-zoom="${esc(id)}" aria-label="View full image of ${esc(d.name)}">${img(d.image,d.name,'dialog-image')}</button><p>${esc(d.detail)}</p>
    <p>${d.extra===null?'Pricing confirmed by the studio.':d.category==='kurti'?'Reference stitching price: ₹'+d.extra+'. Confirm the final quote with the studio.':'Reference detail charge: ₹'+d.extra+' extra. Confirm the final quote with the studio.'}</p>
    <div class="form-actions"><button class="button primary" data-quote="${esc(id)}">Request a quote ${icon('arrow')}</button>
    <button class="button secondary" data-save="${esc(id)}" aria-pressed="${on}">${on?'Remove from saved':'Save design'}</button></div>`);
}
function searchModal() {
  modal(`<h2 id="dialog-title">Search designs</h2><label class="field">Design name or collection
    <input class="search-input" id="search-input" type="search" placeholder="Try ‘neck’ or ‘sleeve’" autocomplete="off"></label>
    <div class="search-results" id="search-results"></div>`);
  searchResults(''); $('#search-input').focus();
}
function searchResults(q) {
  const needle=q.trim().toLowerCase();
  const list=designs.filter(d=>[d.name,d.id,d.detail,catName(d.category)].join(' ').toLowerCase().includes(needle));
  $('#search-results').innerHTML=list.length?list.map(d=>`<button class="search-result" data-design="${esc(d.id)}">
    ${img(d.image,'')}<span><strong>${esc(d.name)}</strong><small>${esc(catName(d.category))} · ${esc(d.id)}</small></span></button>`).join(''):'<p>No matching designs.</p>';
}
const localDate = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
async function api(url, options={}) {
  const res=await fetch(url,options);
  let data; try {data=await res.json();} catch {throw new Error('The studio server is unavailable.');}
  if(!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
function consultationPopup(kind='consultation',id='') {
  const quote=kind==='quote', design=designs.find(d=>d.id===id);
  const title=quote?'Request a quote':'Book a consultation';
  const message=quote
    ? `Hello Shape Fashion Studio, I'd like to request a quote for ${design?.name || 'a design'} (${design?.id || id}).`
    : "Hello Shape Fashion Studio, I'd like to book a consultation.";
  const chatUrl='https://wa.me/917900402589?text='+encodeURIComponent(message);
  const whatsappIcon=`<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.8 11.6a8.8 8.8 0 0 1-13 7.7L3 20.6l1.3-4.7a8.8 8.8 0 1 1 16.5-4.3Z"/>
    <path d="M8.2 7.4c.3-.2.8-.2 1 .2l1.1 2c.2.3.1.6-.2.9l-.7.7c.7 1.4 1.8 2.5 3.3 3.2l.7-.8c.2-.3.6-.4.9-.2l2 1c.4.2.5.5.3.9-.3 1-1.1 1.5-2.1 1.4-3.9-.5-7.3-3.8-7.9-7.5-.1-.8.6-1.5 1.6-1.8Z" fill="currentColor" stroke="none"/>
  </svg>`;
  modal(`<div class="whatsapp-popup">
    <div class="whatsapp-popup-icon">${whatsappIcon}</div>
    <div class="eyebrow">Shape Fashion Studio</div>
    <h2 id="dialog-title">${title}</h2>
    <p>${quote?'Message the studio on WhatsApp to discuss this design and request a quote.':'Message the studio on WhatsApp to discuss your design and arrange a consultation.'}</p>
    <div class="whatsapp-number"><small>WhatsApp number</small><strong>+91 7900402589</strong></div>
    <a class="button whatsapp-chat" href="${chatUrl}" target="_blank" rel="noopener noreferrer">
      ${whatsappIcon} Open WhatsApp chat ${icon('arrow')}
    </a>
    <small class="whatsapp-note">Opens WhatsApp in a new tab or the app.</small>
  </div>`);
}
function book(kind='consultation',id='') {
  const quote=kind==='quote', d=designs.find(x=>x.id===id);
  const tomorrow=new Date(); tomorrow.setDate(tomorrow.getDate()+1);
  const max=new Date(); max.setDate(max.getDate()+365);
  modal(`<div class="eyebrow">Studio enquiries</div><h2 id="dialog-title">${quote?'Request a quote':'Book a consultation'}</h2>
    <p>${quote?'Share your details for a quote on '+esc(d?.name || 'your selected design')+'.':'Choose a preferred appointment slot and share your contact details.'}</p>
    <form id="request-form" data-kind="${kind}" data-selected-design="${esc(id)}">
      <div class="form-grid">
        <label class="field">Full name<input name="name" autocomplete="name" maxlength="100" required></label>
        <label class="field">Phone number<input name="phone" type="tel" autocomplete="tel" maxlength="30" required></label>
        <label class="field full">Email address<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
        ${quote?'':`<label class="field">Preferred date<input name="date" id="booking-date" type="date" min="${localDate(tomorrow)}" max="${localDate(max)}" required></label>
        <label class="field">Preferred time (studio time)<select name="time" id="booking-time" required disabled><option value="">Choose a date first</option></select></label>`}
        <label class="field full">Notes (optional)<textarea name="notes" rows="3" maxlength="1500" placeholder="Tell us about your style or requirements"></textarea></label>
      </div>
      <p class="error" id="form-error" role="alert"></p>
      <div class="form-actions"><button class="button primary" type="submit">${quote?'Send quote request':'Request appointment'} ${icon('arrow')}</button></div>
    </form>`);
}
async function loadTimes(date) {
  const select=$('#booking-time'), error=$('#form-error');
  if(!select) return;
  const submit=select.form.querySelector('[type=submit]');
  submit.disabled=true;
  select.disabled=true; select.innerHTML='<option value="">Loading times…</option>'; error.textContent='';
  try {
    const result=await api('/api/availability?date='+encodeURIComponent(date));
    if(!select.isConnected || $('#booking-date')?.value!==date) return;
    select.innerHTML='<option value="">'+(result.times.length?'Choose a time':'No times available')+'</option>'+result.times.map(t=>'<option>'+esc(t)+'</option>').join('');
    select.disabled=!result.times.length;
    submit.disabled=!result.times.length;
  } catch(err) { if(select.isConnected && $('#booking-date')?.value===date){select.innerHTML='<option value="">Unavailable</option>'; error.textContent=err.message;} }
}
function adminPage() {
  if(adminToken) { adminLoad(); return; }
  main.innerHTML=`<section class="section"><div class="eyebrow">Private workspace</div><h1 class="page-title">Admin dashboard</h1>
    <p class="page-intro">Enter the studio admin token to edit the website and manage enquiries.</p>
    <form id="admin-login" class="admin-form"><div class="form-grid"><label class="field full">Admin token<input type="password" name="token" required autocomplete="current-password"></label></div>
    <p class="error" id="admin-error" role="alert"></p><div class="form-actions"><button class="button primary">Sign in</button></div></form></section>`;
}
async function adminLoad() {
  main.innerHTML='<section class="section"><p role="status">Opening studio dashboard…</p></section>';
  try {
    await api('/api/admin/content',{headers:{Authorization:'Bearer '+adminToken}});
    if(currentRoute!=='studio-admin') return;
    editorInstance?.destroy();
    main.innerHTML='<section class="section admin-workspace"><div id="website-panel"></div><div id="requests-panel" hidden></div></section>';
    editorInstance=mountEditor($('#website-panel'),{api,token:adminToken,toast});
  } catch(err) {
    adminToken='';
    if(currentRoute==='studio-admin') {adminPage();$('#admin-error').textContent=err.message;}
  }
}
async function renderRequests() {
  const panel=$('#requests-panel');
  if(!panel) return;
  panel.hidden=false;$('#website-panel').hidden=true;
  const header='<div class="section-heading"><div><div class="eyebrow">Private workspace</div><h1 class="page-title">Studio enquiries</h1></div>'+
    '<div class="editor-actions"><button class="button secondary" data-return-editor>Website editor</button>'+
    '<button class="button secondary" id="admin-logout">Sign out</button></div></div>';
  panel.innerHTML=header+'<p role="status">Loading enquiries…</p>';
  try {
    const data=await api('/api/admin/requests',{headers:{Authorization:'Bearer '+adminToken}});
    if(!panel.isConnected) return;
    panel.innerHTML=header+`<div class="admin-list">${data.requests.length?data.requests.map(r=>`<article class="admin-card">
      <div class="design-meta">#${r.id} · ${esc(r.kind)} · ${esc(r.created_at)} UTC</div><h3>${esc(r.name)}</h3>
      <p>${esc(r.email)} · ${esc(r.phone)}</p>
      <p>${r.kind==='consultation'?esc(r.preferred_date)+' at '+esc(r.preferred_time):esc(r.design)}</p>
      ${r.notes?'<p>'+esc(r.notes)+'</p>':''}
      <label class="field">Status<select data-status="${r.id}">${['New','Confirmed','Completed','Cancelled'].map(s=>`<option ${s===r.status?'selected':''}>${s}</option>`).join('')}</select></label>
    </article>`).join(''):'<p class="empty">No enquiries yet.</p>'}</div>`;
  } catch(err) {panel.innerHTML=header+'<p class="error" role="alert">'+esc(err.message)+'</p>';}
}
document.addEventListener('editor-requests',()=>renderRequests());
document.addEventListener('click',e=>{
  if(e.target.closest('[data-contact-jump]')) {
    const heading=$('#contact-method-title');
    heading?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
    heading?.focus({preventScroll:true});
    return;
  }
  const step=e.target.closest('[data-rail-step]');
  if(step) {
    const track=step.closest('.browse-rail').querySelector('.rail-track');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({left:Number(step.dataset.railStep)*track.clientWidth*.8,behavior:reduced?'instant':'smooth'});
    return;
  }
  const bookBtn=e.target.closest('[data-book]'); if(bookBtn){consultationPopup();return;}
  const zoom=e.target.closest('[data-zoom]'); if(zoom){openZoom(designs.find(d=>d.id===zoom.dataset.zoom));return;}
  const d=e.target.closest('[data-design]'); if(d){designDetail(d.dataset.design);return;}
  const q=e.target.closest('[data-quote]'); if(q){book('quote',q.dataset.quote);return;}
  const s=e.target.closest('[data-save]'); if(s){
    const id=s.dataset.save; toggleSave(id);
    if(dialog.open && s.closest('dialog')) designDetail(id);
    return;
  }
  if(e.target.closest('[data-return-editor]')) {
    $('#requests-panel').hidden=true;$('#website-panel').hidden=false;return;
  }
  if(e.target.closest('#admin-logout')){
    if(editorInstance?.isDirty() && !confirm('Sign out and discard unsaved changes?')) return;
    editorInstance?.destroy();editorInstance=null;adminToken='';adminPage();return;
  }
  const link=e.target.closest('a[href^="#"]');
  if(link) {
    closeMenu();
    if(link.getAttribute('href')===location.hash && location.hash!=='#main') {
      e.preventDefault();
      route();
    }
  }
});
document.addEventListener('input',e=>{if(e.target.id==='search-input') searchResults(e.target.value);});
document.addEventListener('change',async e=>{
  if(e.target.id==='booking-date') {loadTimes(e.target.value);return;}
  if(e.target.matches('[data-status]')) {
    const select=e.target; select.disabled=true;
    try {
      await api('/api/admin/requests/'+select.dataset.status,{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+adminToken},body:JSON.stringify({status:select.value})});
      toast('Status updated.');
    } catch(err) {toast(err.message);await renderRequests();}
    finally {select.disabled=false;}
  }
});
document.addEventListener('submit',async e=>{
  if(e.target.id==='request-form') {
    e.preventDefault(); const form=e.target, data=Object.fromEntries(new FormData(form));
    const btn=form.querySelector('[type=submit]'), error=$('#form-error');
    btn.disabled=true; error.textContent='';
    try {
      const result=await api('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,kind:form.dataset.kind,design:form.dataset.selectedDesign})});
      modal(`<div class="eyebrow">Request received</div><h2 id="dialog-title">Thank you</h2>
        <p>Your ${form.dataset.kind==='quote'?'quote request':'consultation request'} has been sent to the studio. Reference #${result.id}.</p>
        <button class="button primary" id="done-button">Done</button>`);
      $('#done-button').addEventListener('click',()=>dialog.close());
    } catch(err) {error.textContent=err.message;btn.disabled=false;}
  }
  if(e.target.id==='admin-login') {
    e.preventDefault(); adminToken=new FormData(e.target).get('token'); await adminLoad();
  }
});
$('#search-button').addEventListener('click',searchModal);
route();

