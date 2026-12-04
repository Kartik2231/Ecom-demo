
(function(){
 const baseProducts=window.ECOM_PRODUCTS||[];
 // Expand each existing catalogue item into 25 price variants without adding image assets or dependencies.
 const products=baseProducts.flatMap(base=>[
   base,
   ...Array.from({length:24},(_,i)=>{
     const original=Number(String(base.price||'0').replace(/[^0-9.]/g,''))||0;
     const factor=0.72+(i*0.035);
     const price=original*factor;
     const money='$'+price.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
     return {...base,id:base.id+'-offer-'+String(i+2).padStart(2,'0'),price:money,
       oldPrice:base.oldPrice||base.price, offerNumber:i+2,
       description:(base.description||base.title)+' — offer '+(i+2)+' with a different price.'};
   })
 ]);
 const KEY='ecom-demo-wishlist-v1';
 const getIds=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){return []}};
 const setIds=ids=>{localStorage.setItem(KEY,JSON.stringify([...new Set(ids)]));updateBadge()};
 const byId=id=>products.find(p=>p.id===id);
 const escapeHtml=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const asset=name=>'/assets/'+String(name||'').replace(/^.*\//,'');
 function toast(message){let old=document.querySelector('.ecom-toast');if(old)old.remove();let el=document.createElement('div');el.className='ecom-toast';el.textContent=message;document.body.appendChild(el);setTimeout(()=>el.remove(),2600)}
 function updateBadge(){let count=getIds().length;document.querySelectorAll('[data-ecom-wishlist-count]').forEach(el=>el.textContent=count)}
 window.addEventListener('storage', updateBadge);
 function productUrl(p){return '/product?id='+encodeURIComponent(p.id)}
 function decorateCards(){
   document.querySelectorAll('article.best-product-card, article[data-name]').forEach(card=>{
     let raw=card.getAttribute('data-name')||'';
     let p=products.find(x=>x.name.toLowerCase()===raw.toLowerCase());
     if(!p){let text=card.innerText.toLowerCase();p=products.find(x=>text.includes(x.name.toLowerCase()))}
     if(!p)return;
     card.dataset.ecomProductId=p.id;
     if(!card.querySelector('.ecom-heart-btn')){
       let b=document.createElement('button');b.type='button';b.className='ecom-heart-btn';b.setAttribute('aria-label','Add to wishlist');b.innerHTML='♡';
       b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();toggle(p.id)});card.appendChild(b);
     }
     card.style.cursor='pointer';
     card.addEventListener('click',e=>{if(e.target.closest('button,a,input,label'))return;location.href=productUrl(p)});
   });
   refreshHearts();
 }
 function refreshHearts(){let ids=getIds();document.querySelectorAll('.ecom-heart-btn').forEach(b=>{let id=b.closest('[data-ecom-product-id]')?.dataset.ecomProductId;b.classList.toggle('is-saved',ids.includes(id));b.innerHTML=ids.includes(id)?'♥':'♡';b.setAttribute('aria-label',ids.includes(id)?'Remove from wishlist':'Add to wishlist')})}
 function toggle(id){let ids=getIds();if(ids.includes(id)){setIds(ids.filter(x=>x!==id));toast('Removed from wishlist')}else{setIds([...ids,id]);toast('Added to wishlist')}refreshHearts();renderWishlist()}
 function detailPage(){
   if(!document.querySelector('.single-product-page'))return;
   const id=new URLSearchParams(location.search).get('id');const p=byId(id)||products[0];if(!p)return;
   const title=document.querySelector('.single-product-page h1');
   if(title)title.textContent=p.title;
   const img=document.querySelector('.sp-main-image img');if(img){img.src=asset(p.image);img.alt=p.title}
   const price=document.querySelector('.sp-price-line strong');if(price)price.textContent=p.price;
   const old=document.querySelector('.sp-price-line del');if(old)old.textContent=p.oldPrice||'';
   const desc=document.querySelector('.single-product-page p');if(desc&&p.description)desc.textContent=p.description;
   let btn=document.querySelector('[data-ecom-detail-wishlist]');
   if(!btn){btn=document.createElement('button');btn.type='button';btn.className='ecom-wishlist-action';btn.dataset.ecomDetailWishlist='';btn.style.margin='0 0 16px';const controls=document.querySelector('.sp-purchase-controls')||document.querySelector('.sp-price-line');if(controls)controls.parentNode.insertBefore(btn,controls)}
   function update(){let saved=getIds().includes(p.id);btn.textContent=saved?'♥ Added to Wishlist':'♡ Add to Wishlist';btn.classList.toggle('is-saved',saved)}
   btn.onclick=()=>{toggle(p.id);update()};update();
   let crumb=document.querySelector('.sp-continue');if(crumb)crumb.href='/shop-grid';
   document.title=p.title+' | Ecom Demo';
 }
 function renderWishlist(){
   const grid=document.getElementById('ecom-wishlist-grid');if(!grid)return;
   const ids=getIds();const selected=new Set([...document.querySelectorAll('.ecom-wish-select:checked')].map(x=>x.value));
   const selectRow=document.getElementById('ecom-select-all-row');if(selectRow)selectRow.style.display=ids.length?'flex':'none';
   const remove=document.getElementById('ecom-remove-selected');if(remove)remove.disabled=selected.size===0;
   const all=document.getElementById('ecom-select-all');if(all){all.checked=ids.length>0&&ids.every(id=>selected.has(id));all.indeterminate=selected.size>0&&!all.checked}
   if(!ids.length){grid.innerHTML='<div class="ecom-wishlist-empty"><h2>Your wishlist is empty</h2><p>Save products you love and find them here anytime.</p><a class="ecom-wishlist-action" href="/shop-grid" style="display:inline-block;text-decoration:none">Explore products</a></div>';return}
   grid.innerHTML=ids.map(id=>byId(id)).filter(Boolean).map(p=>`<article class="ecom-wishlist-card"><input class="ecom-wish-select" type="checkbox" value="${escapeHtml(p.id)}" aria-label="Select ${escapeHtml(p.name)}" ${selected.has(p.id)?'checked':''}><a class="ecom-wish-link" href="${productUrl(p)}"><img src="${asset(p.image)}" alt="${escapeHtml(p.title)}"><h3>${escapeHtml(p.title)}</h3></a><p class="ecom-wish-price">${escapeHtml(p.price)}</p><button class="ecom-wish-remove" data-remove-id="${escapeHtml(p.id)}">Remove from Wishlist</button></article>`).join('');
   grid.querySelectorAll('.ecom-wish-select').forEach(cb=>cb.addEventListener('change',renderWishlist));
   grid.querySelectorAll('[data-remove-id]').forEach(btn=>btn.addEventListener('click',()=>{setIds(getIds().filter(id=>id!==btn.dataset.removeId));toast('Successfully removed from wishlist');renderWishlist()}));
 }

 function initProductSearch(){
   const input=document.querySelector('input[placeholder="Search for items"]');
   if(!input)return;
   const parent=input.parentElement;
   if(!parent)return;
   let searchButton=parent.querySelector('[data-ecom-search-submit]');
   if(!searchButton){
     searchButton=document.createElement('button');
     searchButton.type='button';
     searchButton.className='ecom-product-search-submit';
     searchButton.dataset.ecomSearchSubmit='';
     searchButton.textContent='Search';
     searchButton.setAttribute('aria-label','Search products');
     input.insertAdjacentElement('afterend',searchButton);
   }
   let panel=document.getElementById('ecom-live-search-results');
   if(!panel){
     panel=document.createElement('div');panel.id='ecom-live-search-results';
     panel.style.cssText='display:none;position:absolute;z-index:10020;top:calc(100% + 8px);left:0;width:min(760px,92vw);max-height:70vh;overflow:auto;background:#fff;border:1px solid #dbe3f0;border-radius:9px;box-shadow:0 14px 38px #15294b25;padding:14px';
     parent.style.position='relative';parent.appendChild(panel);
   }
   panel.setAttribute('role','region');
   panel.setAttribute('aria-label','Product search results');
   panel.setAttribute('aria-live','polite');
   function render(showEmptyQuery=false){
     const q=input.value.trim().toLowerCase();
     if(!q){
       panel.innerHTML=showEmptyQuery?'<p style="padding:18px;color:#64748b">Type a product name to search.</p>':'';
       panel.style.display=showEmptyQuery?'block':'none';
       return;
     }
     const matches=baseProducts.filter(p=>(p.name+' '+p.title+' '+p.description).toLowerCase().includes(q));
     if(!matches.length){panel.innerHTML='<p style="padding:18px;color:#64748b">No matching products found.</p>';panel.style.display='block';return}
     panel.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 4px 12px"><strong>'+matches.length+' matching products</strong><button type="button" data-search-close style="border:0;background:none;font-size:20px;cursor:pointer">×</button></div>'+
       matches.map(p=>'<article style="display:grid;grid-template-columns:58px minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 4px;border-top:1px solid #edf1f6">'+
       '<img src="'+asset(p.image)+'" alt="" style="width:58px;height:58px;object-fit:contain;background:#f8fafc;border-radius:5px">'+
       '<div style="min-width:0"><a href="'+productUrl(p)+'" style="font-weight:700;color:#243b65;text-decoration:none">'+escapeHtml(p.name)+'</a><div style="font-size:12px;color:#71809a;white-space:normal">'+escapeHtml(p.title)+'</div><strong>'+escapeHtml(p.price)+'</strong></div>'+
       '<div style="display:flex;gap:6px;align-items:center"><button type="button" class="ecom-search-heart" data-wish="'+escapeHtml(p.id)+'" aria-label="Add to wishlist" style="border:1px solid #dbe3f0;border-radius:50%;width:34px;height:34px;color:#e34c65;background:#fff;font-size:18px">♡</button><button type="button" class="ecom-search-add" data-add="'+escapeHtml(p.id)+'" style="background:#425a8b;color:#fff;border:0;border-radius:4px;padding:8px 10px;white-space:nowrap">Add to Cart</button></div></article>').join('');
     panel.style.display='block';
     panel.querySelectorAll('[data-wish]').forEach(b=>{const saved=getIds().includes(b.dataset.wish);b.textContent=saved?'♥':'♡';if(saved)b.style.background='#fff0f2'});
   }
   input.addEventListener('input',render);
   input.addEventListener('focus',render);
   input.addEventListener('keydown',e=>{
     if(e.key==='Enter'){e.preventDefault();render(true)}
     if(e.key==='Escape')panel.style.display='none';
   });
   searchButton.addEventListener('click',()=>render(true));
   panel.addEventListener('click',e=>{
     if(e.target.closest('[data-search-close]')){panel.style.display='none';return}
     const wish=e.target.closest('[data-wish]');
     if(wish){toggle(wish.dataset.wish);wish.textContent=getIds().includes(wish.dataset.wish)?'♥':'♡';return}
     const add=e.target.closest('[data-add]');
     if(add){addSearchProductToCart(add.dataset.add);add.textContent='Added!';setTimeout(()=>add.textContent='Add to Cart',1100)}
   });
   document.addEventListener('click',e=>{if(!panel.contains(e.target)&&e.target!==input&&!searchButton.contains(e.target))panel.style.display='none'});
 }
 function addSearchProductToCart(id){
   const p=byId(id);if(!p)return;
   let cart=[];try{cart=JSON.parse(localStorage.getItem('ecom-demo-cart')||'[]');if(!Array.isArray(cart))cart=[]}catch(e){cart=[]}
   const price=Number(String(p.price).replace(/[^0-9.]/g,''))||0;
   const existing=cart.find(item=>item.id===p.id);
   if(existing)existing.quantity=Number(existing.quantity||0)+1;
   else cart.push({id:p.id,name:p.name,price,image:asset(p.image),quantity:1});
   try{localStorage.setItem('ecom-demo-cart',JSON.stringify(cart))}catch(e){}
   window.dispatchEvent(new Event('ecom-cart-updated'));
   const count=cart.reduce((n,item)=>n+Number(item.quantity||0),0);
   document.querySelectorAll('#header-cart-count,#cart-item-count').forEach(el=>el.textContent=count);
   document.querySelectorAll('.cart-feedback').forEach(el=>el.textContent=p.name+' added to cart.');
   toast(p.name+' added to cart');
 }

 document.addEventListener('DOMContentLoaded',()=>{
   const link=document.createElement('link');link.rel='stylesheet';link.href='/css/storefront.css';document.head.appendChild(link);
   updateBadge();decorateCards();detailPage();renderWishlist();initProductSearch();
   const all=document.getElementById('ecom-select-all');if(all)all.addEventListener('change',()=>{document.querySelectorAll('.ecom-wish-select').forEach(cb=>cb.checked=all.checked);renderWishlist()});
   const remove=document.getElementById('ecom-remove-selected');if(remove)remove.addEventListener('click',()=>{const selected=[...document.querySelectorAll('.ecom-wish-select:checked')].map(cb=>cb.value);if(!selected.length)return;setIds(getIds().filter(id=>!selected.includes(id)));renderWishlist();toast('Successfully removed from wishlist')});
 });
})();
