/* WNY 3RD ALARM — Blake's public apparatus photography. */
(() => {
  'use strict';
  const photos = [
    {id:'blake-rescue7',file:'blake-rescue7.png',title:'Hamburg Rescue 7',alt:'Hamburg Volunteer Fire Department Rescue 7, photographed by Blake'},
    {id:'blake-truck6',file:'blake-truck6.png',title:'Hamburg Truck 6',alt:'Hamburg Volunteer Fire Department ladder Truck 6, photographed by Blake'},
    {id:'blake-hazmat203',file:'blake-hazmat203.jpg',title:'Southtowns HazMat Unit 203',alt:'Southtowns HazMat Response Team apparatus Unit 203, photographed by Blake'}
  ];
  const source = document.currentScript?.src;
  if (!source) return;
  const website = document.getElementById('photo-grid');
  const app = document.querySelector('#gallery .photo-grid');
  const grid = website || app;
  if (!grid) return;
  const isApp = !website;
  const filter = document.getElementById(isApp ? 'photo-filter' : 'gallery-photographer');
  if (!filter) return;
  const value = isApp ? 'BLAKE' : 'blake';
  if (![...filter.options].some(o => o.value === value)) {
    const option = document.createElement('option'); option.value = value; option.textContent = 'Blake'; filter.append(option);
  }
  for (const p of photos) {
    if (grid.querySelector(`[data-photo-id="${p.id}"]`)) continue;
    const figure = document.createElement('figure'); figure.dataset.photoId = p.id;
    if (!isApp) { figure.className = 'card gallery-card'; figure.dataset.category = 'fire'; figure.dataset.photographer = 'blake'; }
    const button = document.createElement('button'); button.type = 'button'; button.className = isApp ? 'photo-open' : 'gallery-photo'; button.setAttribute('aria-label', `View ${p.title} photographed by Blake full screen`);
    const image = document.createElement('img'); image.src = new URL('images/'+p.file, source).href; image.alt = p.alt; image.loading = 'lazy'; image.decoding = 'async'; button.append(image);
    const caption = document.createElement('figcaption');
    if (isApp) {
      const title = document.createElement('b'); title.textContent = p.title;
      const credit = document.createElement('span'); credit.textContent = 'PHOTO: BLAKE'; caption.append(title, credit);
    } else caption.textContent = p.title+' | Photo: Blake | WNY 3RD ALARM';
    figure.append(button, caption); grid.append(figure);
  }
  if (isApp) {
    // Keep the original six-photo admin order intact, then append the public additions.
    // Register before app.js so both its viewer and daily-photo logic receive the full order.
    const original = ['rescue7','scene','night','engine4','rescue','police'];
    document.addEventListener('wny-gallery-order', event => {
      const order = event.detail?.order;
      if (Array.isArray(order) && order.length === original.length && new Set(order).size === original.length && original.every(id => order.includes(id))) {
        event.detail.order = [...order, ...photos.map(p=>p.id)];
      }
    }, true);
  }
})();
