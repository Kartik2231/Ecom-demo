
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
 const normalizeText=value=>String(value||'').replace(/\s+/g,' ').trim().toLowerCase();
 const escapeHtml=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const asset=name=>'/assets/'+String(name||'').replace(/^.*\//,'');
 function toast(message){let old=document.querySelector('.ecom-toast');if(old)old.remove();let el=document.createElement('div');el.className='ecom-toast';el.textContent=message;document.body.appendChild(el);setTimeout(()=>el.remove(),2600)}
 function updateBadge(){let count=getIds().length;document.querySelectorAll('[data-ecom-wishlist-count]').forEach(el=>el.textContent=count)}
 window.addEventListener('storage', updateBadge);
 function productUrl(p){return '/product?id='+encodeURIComponent(p.id)}
 function productForCard(card){
   const raw=normalizeText(card.getAttribute('data-name'));
   const title=normalizeText(card.querySelector('h3,h4')?.textContent);
   const exactTitle=products.find(p=>normalizeText(p.title)===title);
   if(exactTitle)return exactTitle;
   const exactName=products.find(p=>normalizeText(p.name)===raw||normalizeText(p.title)===raw);
   if(exactName)return exactName;
   const text=normalizeText(card.innerText);
   return products.find(p=>text.includes(normalizeText(p.title)))
     ||products.find(p=>text.includes(normalizeText(p.name)));
 }
 function decorateCards(){
   document.querySelectorAll('article.best-product-card, article[data-name], .image-box').forEach(card=>{
     let p=productForCard(card);
     if(!p)return;
     card.dataset.ecomProductId=p.id;
     card.querySelectorAll('a').forEach(link=>{link.href=productUrl(p)});
     if(!card.matches('.image-box')&&!card.querySelector('.ecom-heart-btn')){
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
   document.getElementById('ecom-live-search-results')?.remove();
   let results=document.getElementById('ecom-search-results-page');
   if(!results){
     results=document.createElement('section');
     results.id='ecom-search-results-page';
     results.className='ecom-search-results-page';
     results.setAttribute('aria-live','polite');
     results.addEventListener('click',event=>{
       const addButton=event.target.closest('[data-search-add]');
       if(addButton){
         if(addSearchProductToCart(addButton.dataset.searchAdd)){
           addButton.textContent='Added to Cart';
           setTimeout(()=>{addButton.textContent='Add to Cart'},1100);
         }
         return;
       }
       const buyButton=event.target.closest('[data-search-buy]');
       if(!buyButton)return;
       buyButton.disabled=true;
       buyButton.textContent='Saving cart...';
       if(!addSearchProductToCart(buyButton.dataset.searchBuy)){
         buyButton.disabled=false;
         buyButton.textContent='Buy Now';
         return;
       }
       if(!window.ecomMongoCartSyncNow){
         window.location.assign('/checkout');
         return;
       }
       window.ecomMongoCartSyncNow()
         .then(()=>window.location.assign('/checkout'))
         .catch(error=>{
           buyButton.disabled=false;
           buyButton.textContent='Buy Now';
           toast(`Could not start checkout: ${error.message}`);
         });
     });
   }
   function searchProducts(){
     const query=input.value.trim();
     if(!query){results.remove();return}
     const normalizedQuery=query.toLowerCase();
     const matches=products.filter(product=>
       `${product.name} ${product.title} ${product.description}`.toLowerCase().includes(normalizedQuery),
     );
     const visibleMatches=matches.slice(0,6);
     results.innerHTML='<div class="ecom-search-results-heading"><div><span>Product search</span><h2>Results for “'+escapeHtml(query)+'”</h2></div><strong>Showing '+visibleMatches.length+' of '+matches.length+' matching offers</strong></div>'+
       (visibleMatches.length
         ? '<div class="ecom-search-results-grid">'+visibleMatches.map(product=>
           '<article class="ecom-search-result-card"><a class="ecom-search-result-link" href="'+productUrl(product)+'"><img src="'+asset(product.image)+'" alt="'+escapeHtml(product.title)+'"><div><span class="ecom-search-offer-label">'+(product.offerNumber?'Offer '+product.offerNumber:'Regular price')+'</span><h3>'+escapeHtml(product.name)+'</h3><p>'+escapeHtml(product.title)+'</p><strong>'+escapeHtml(product.price)+'</strong></div></a><div class="ecom-search-result-actions"><button type="button" data-search-add="'+escapeHtml(product.id)+'">Add to Cart</button><button type="button" data-search-buy="'+escapeHtml(product.id)+'">Buy Now</button></div></article>',
         ).join('')+'</div>'
         : '<p class="ecom-search-no-results">No products match “'+escapeHtml(query)+'”. Try another product name.</p>');
     const header=document.querySelector('header');
     if(!results.isConnected){
       if(header)header.insertAdjacentElement('afterend',results);
       else document.body.prepend(results);
     }
   }
   input.addEventListener('input',()=>{if(!input.value.trim())results.remove()});
   input.addEventListener('keydown',e=>{
     if(e.key==='Enter'){e.preventDefault();searchProducts()}
   });
   searchButton.addEventListener('click',searchProducts);
 }
 function addProductToCart(p){
   let cart=[];try{cart=JSON.parse(localStorage.getItem('ecom-demo-cart')||'[]');if(!Array.isArray(cart))cart=[]}catch(e){cart=[]}
   const price=Number(String(p.price).replace(/[^0-9.]/g,''))||0;
   const existing=cart.find(item=>item.id===p.id);
   if(existing)existing.quantity=Number(existing.quantity||0)+1;
   else cart.push({id:p.id,name:p.name,price,image:asset(p.image),quantity:1});
   try{localStorage.setItem('ecom-demo-cart',JSON.stringify(cart))}catch(e){console.error('Could not save the cart to browser storage.',e);toast('Could not update the cart. Please try again.');return false}
   window.dispatchEvent(new Event('ecom-cart-updated'));
   const count=cart.reduce((n,item)=>n+Number(item.quantity||0),0);
   document.querySelectorAll('#header-cart-count,#cart-item-count').forEach(el=>el.textContent=count);
   document.querySelectorAll('.cart-feedback').forEach(el=>el.textContent=p.name+' added to cart.');
   toast(p.name+' added to cart');
   return true;
 }
 function addSearchProductToCart(id){
   const p=byId(id);if(!p)return false;
   return addProductToCart(p);
 }
 function initHomeAddToCartButtons(){
   document.querySelectorAll('.image-box button').forEach(button=>{
     if(normalizeText(button.textContent)!=='add to cart'||button.dataset.ecomAddToCartBound)return;
     const card=button.closest('.image-box');
     const p=card&&productForCard(card);
     if(!p){
       button.disabled=true;
       console.error('Homepage Add to Cart button has no matching catalog product.',button);
       return;
     }
     button.dataset.ecomAddToCartBound='true';
     button.addEventListener('click',event=>{
       event.preventDefault();
       event.stopPropagation();
       if(addProductToCart(p)){
         const originalText=button.textContent;
         button.textContent='Added to Cart';
         setTimeout(()=>{button.textContent=originalText},1100);
       }
     });
   });
 }
 function initShopCartRemoval(){
   const list=document.getElementById('shop-products');
   if(!list)return;

   function readCart(){
     const saved=localStorage.getItem('ecom-demo-cart')||'[]';
     const cart=JSON.parse(saved);
     if(!Array.isArray(cart))throw new Error('Cart data is invalid.');
     return cart;
   }
   function showError(row,error){
     let message=row.querySelector('[data-cart-remove-error]');
     if(!message){
       message=document.createElement('p');
       message.dataset.cartRemoveError='';
       message.setAttribute('role','alert');
       row.appendChild(message);
     }
     message.textContent=`Could not remove this item: ${error.message}`;
   }
   function decorateRows(){
     let cart;
     try{cart=readCart()}catch(error){console.error('Could not read the cart to add remove controls.',error);return}
     const rows=list.querySelectorAll('.shop-product');
     rows.forEach((row,index)=>{
       const item=cart[index];
       if(!item)return;
       let button=row.querySelector('[data-remove-cart-item]');
       if(!button){
         button=document.createElement('button');
         button.type='button';
         button.className='shop-btn secondary';
         button.dataset.removeCartItem='';
         button.style.marginTop='10px';
         button.textContent='Remove item';
         const buyButton=row.querySelector('.shop-btn');
         if(buyButton)buyButton.insertAdjacentElement('afterend',button);
         else row.appendChild(button);
       }
       button.dataset.itemId=String(item.id);
     });
   }
   function updateSummary(cart){
     const count=cart.reduce((sum,item)=>sum+Number(item.quantity||0),0);
     const subtotal=cart.reduce((sum,item)=>sum+Number(item.price||0)*Number(item.quantity||0),0);
     const countNode=document.getElementById('shop-count');
     const subtotalNode=document.getElementById('shop-subtotal');
     const summary=document.getElementById('shop-summary');
     if(countNode)countNode.textContent=count;
     if(subtotalNode)subtotalNode.textContent='$'+subtotal.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
     if(summary)summary.hidden=!cart.length;
     if(cart.length||list.querySelector('.shop-empty'))return;
     const empty=document.createElement('div');
     empty.className='shop-empty';
     empty.innerHTML='<h2>Your cart is empty</h2><p>Add products on the home page and they will appear here exactly as selected.</p>';
     const link=document.createElement('a');
     link.className='shop-btn';
     link.href='/';
     link.textContent='Browse products';
     empty.appendChild(link);
     list.appendChild(empty);
   }

   list.addEventListener('click',event=>{
     const button=event.target.closest('[data-remove-cart-item]');
     if(!button)return;
     let cart;
     try{cart=readCart()}catch(error){showError(button.closest('.shop-product'),error);return}
     const index=cart.findIndex(item=>String(item.id)===button.dataset.itemId);
     if(index<0){showError(button.closest('.shop-product'),new Error('The item is no longer in your cart.'));return}
     cart.splice(index,1);
     try{localStorage.setItem('ecom-demo-cart',JSON.stringify(cart))}catch(error){showError(button.closest('.shop-product'),error);return}
     button.closest('.shop-product').remove();
     updateSummary(cart);
     window.dispatchEvent(new Event('ecom-cart-updated'));
   });

   new MutationObserver(decorateRows).observe(list,{childList:true});
   decorateRows();
 }

 function initAccountLink(){
   const icon=document.querySelector('.shopping-icons > svg');
   if(!icon||icon.closest('a'))return;
   const wrapper=document.createElement('div');
   wrapper.className='ecom-account-menu';
   const link=document.createElement('a');
   link.href='/login';
   link.className='ecom-account-link';
   link.setAttribute('aria-label','Log in or create an account');
   link.setAttribute('aria-haspopup','true');
   link.setAttribute('aria-expanded','false');
   link.title='Log in or create an account';
   const dropdown=document.createElement('div');
   dropdown.className='ecom-account-dropdown';
   dropdown.hidden=true;
   dropdown.setAttribute('role','menu');
   dropdown.setAttribute('aria-label','Account menu');
   icon.parentNode.insertBefore(wrapper,icon);
   wrapper.append(link,dropdown);
   link.appendChild(icon);
   function setExpanded(expanded){link.setAttribute('aria-expanded',String(expanded&&!dropdown.hidden))}
   wrapper.addEventListener('mouseenter',()=>setExpanded(true));
   wrapper.addEventListener('mouseleave',()=>setExpanded(false));
   wrapper.addEventListener('focusin',()=>setExpanded(true));
   wrapper.addEventListener('focusout',event=>{if(!wrapper.contains(event.relatedTarget))setExpanded(false)});
   function addMenuItem(label,href){
     const item=document.createElement('a');
     item.href=href;
     item.textContent=label;
     item.setAttribute('role','menuitem');
     dropdown.appendChild(item);
   }
   fetch('/api/auth/me')
     .then(async response=>{
       if(response.status===401)return null;
       if(!response.ok)throw new Error(`Account request failed (${response.status}).`);
       return response.json();
     })
     .then(result=>{
       const name=result?.user?.name?.trim();
       if(!name){
         dropdown.hidden=false;
         addMenuItem('Log in','/login');
         addMenuItem('Create account','/register');
         return;
       }
       const label=document.createElement('span');
       label.className='ecom-account-name';
       label.textContent=name;
       link.appendChild(label);
       link.href='/';
       link.removeAttribute('aria-label');
       link.removeAttribute('aria-haspopup');
       link.removeAttribute('aria-expanded');
       link.setAttribute('aria-label',`Home, signed in as ${name}`);
       link.title=`Signed in as ${name}`;
     })
     .catch(error=>console.error('Could not load the signed-in account for the header.',error));
 }

 function initCartDrawer(){
   const toggle=document.getElementById('header-cart-toggle');
   const panel=document.getElementById('header-cart-panel');
   if(!toggle||!panel)return;
   const closeButton=panel.querySelector('#cart-panel-close');
   const heading=panel.querySelector('.header-cart-panel-heading h2');
   if(heading){
     heading.id='cart-panel-title';
     panel.setAttribute('aria-labelledby',heading.id);
   }
   panel.setAttribute('role','dialog');
   panel.setAttribute('aria-modal','true');
   panel.classList.add('ecom-cart-drawer');

   const overlay=document.createElement('div');
   overlay.className='ecom-cart-overlay';
   overlay.hidden=true;
   overlay.setAttribute('aria-hidden','true');
   document.body.appendChild(overlay);
   document.body.appendChild(panel);

   const previousOverflow=document.body.style.overflow;
   let wasOpen=false;
   function syncDrawer(){
     const isOpen=!panel.hidden;
     overlay.hidden=!isOpen;
     overlay.setAttribute('aria-hidden',String(!isOpen));
     panel.setAttribute('aria-hidden',String(!isOpen));
     if(isOpen)panel.removeAttribute('inert');
     else panel.setAttribute('inert','');
     toggle.setAttribute('aria-expanded',String(isOpen));
     if(isOpen===wasOpen)return;
     wasOpen=isOpen;
     document.body.style.overflow=isOpen?'hidden':previousOverflow;
     if(isOpen)closeButton?.focus({preventScroll:true});
     else if(document.contains(toggle))toggle.focus({preventScroll:true});
   }

   overlay.addEventListener('click',()=>{panel.hidden=true});
   new MutationObserver(syncDrawer).observe(panel,{attributes:true,attributeFilter:['hidden']});
   syncDrawer();
 }

 function initCategoryLinks(){
   const submenu=document.getElementById('category-submenu');
   if(!submenu)return;

   function productLink(name){
     const normalized=name.toLowerCase();
     let product;
     if(/\b(laptop|macbook)\b/.test(normalized))product=baseProducts.find(item=>item.id==='macbook-air');
     else if(/\b(headphone|earbud|earphone)\b/.test(normalized))product=baseProducts.find(item=>item.id==='philips-headphones');
     else if(/\b(watch|bracelet|pocket watch|smart ring)\b/.test(normalized))product=baseProducts.find(item=>item.id==='apple-watch');
     return product?productUrl(product):'/shop-grid';
   }

   function activateLinks(){
     submenu.querySelectorAll('.category-submenu-grid a').forEach(link=>{
       const href=productLink(link.textContent.trim());
       if(link.getAttribute('href')===href)return;
       const activeLink=link.cloneNode(true);
       activeLink.href=href;
       link.replaceWith(activeLink);
     });
   }

   new MutationObserver(activateLinks).observe(submenu,{childList:true,subtree:true});
   activateLinks();
 }

 function initShopNowLinks(){
   document.querySelectorAll('a').forEach(link=>{
     const label=link.cloneNode(true);
     label.querySelectorAll('img').forEach(image=>image.remove());
     if(label.textContent.trim().toLowerCase()==='shop now')link.href='/checkout';
   });
 }

 function initLatestDeals(){
   const section=document.querySelector('.latest-deal');
   if(!section)return;

   const digits=Array.from(section.querySelectorAll('span'))
     .filter(span=>span.textContent.trim()==='00');
   if(digits.length!==4)return;

   const timer=digits[0].closest('.flex');
   if(timer){
     timer.setAttribute('role','timer');
     timer.setAttribute('aria-label','Time remaining until this month’s offers end');
   }

   const viewAll=Array.from(section.querySelectorAll('a'))
     .find(link=>link.textContent.trim().toLowerCase().startsWith('view all'));
   if(viewAll)viewAll.href='/shop-grid';

   const updateCountdown=()=>{
     const now=new Date();
     const deadline=new Date(now.getFullYear(),now.getMonth()+1,1);
     const remaining=Math.max(0,deadline.getTime()-now.getTime());
     const values=[
       Math.floor(remaining/86400000),
       Math.floor((remaining%86400000)/3600000),
       Math.floor((remaining%3600000)/60000),
       Math.floor((remaining%60000)/1000),
     ];
     digits.forEach((digit,index)=>{digit.textContent=String(values[index]).padStart(2,'0')});
   };

   updateCountdown();
   window.setInterval(updateCountdown,1000);
 }

 document.addEventListener('DOMContentLoaded',()=>{
   const link=document.createElement('link');link.rel='stylesheet';link.href='/css/storefront.css';document.head.appendChild(link);
   updateBadge();decorateCards();detailPage();renderWishlist();initProductSearch();initHomeAddToCartButtons();initShopCartRemoval();initAccountLink();initCartDrawer();initCategoryLinks();initShopNowLinks();initLatestDeals();
   const all=document.getElementById('ecom-select-all');if(all)all.addEventListener('change',()=>{document.querySelectorAll('.ecom-wish-select').forEach(cb=>cb.checked=all.checked);renderWishlist()});
   const remove=document.getElementById('ecom-remove-selected');if(remove)remove.addEventListener('click',()=>{const selected=[...document.querySelectorAll('.ecom-wish-select:checked')].map(cb=>cb.value);if(!selected.length)return;setIds(getIds().filter(id=>!selected.includes(id)));renderWishlist();toast('Successfully removed from wishlist')});
 });
})();
