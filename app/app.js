(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pages = ['home', 'incidents', 'weather', 'gallery', 'settings', 'notifications', 'community', 'explore', 'studio', 'release', 'library', 'creator', 'history'];
  let installPrompt = null;
  let incidentRequest = 0;
  let weatherRequest = 0;

  function navigate() {
    const name = location.hash.slice(1);
    const page = pages.includes(name) ? name : 'home';
    pages.forEach(id => { $(id).hidden = id !== page; });
    document.querySelectorAll('.bottom-nav a').forEach(link => {
      if (link.dataset.page === page || (link.dataset.page === 'explore' && ['studio','release','community','notifications','library','creator','history'].includes(page))) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    if (page === 'notifications') document.dispatchEvent(new Event('wny-history-refresh'));
    if (page === 'incidents') loadIncidents();
    if (page === 'home' || page === 'weather') loadWeather();
  }
  window.addEventListener('hashchange', navigate);

  function text(tag, value, className) {
    const element = document.createElement(tag);
    element.textContent = value;
    if (className) element.className = className;
    return element;
  }
  function emptyIncidents(message) {
    const card = document.createElement('div');
    card.className = 'card empty';
    card.append(text('span', 'PUBLIC FEED', 'card-label'), text('h2', 'No reviewed updates available'), text('p', message));
    $('incident-list').replaceChildren(card);
  }
  // Never render free-form feed content. A publisher must explicitly review an
  // item and set reviewed: true; only these exact public categories are shown.
  const categories = new Map([
    ['STRUCTURE FIRE', 'Structure fire'], ['VEHICLE FIRE', 'Vehicle fire'],
    ['BRUSH FIRE', 'Brush fire'], ['OUTSIDE FIRE', 'Outside fire'], ['FIRE', 'Fire']
  ]);
  function incidentCard(label, title, detail) {
    const card = document.createElement('article');
    card.className = 'card incident-card';
    card.append(text('span', label, 'card-label'), text('h2', title), text('p', detail));
    return card;
  }
  const previewButton = $('preview-incident');
  previewButton.addEventListener('click', () => {
    const preview = $('incident-preview');
    preview.hidden = !preview.hidden;
    previewButton.setAttribute('aria-expanded', String(!preview.hidden));
    previewButton.textContent = preview.hidden ? 'SHOW SAMPLE' : 'HIDE SAMPLE';
    preview.replaceChildren();
    if (!preview.hidden) preview.append(incidentCard('DEMO ONLY · NOT A REAL INCIDENT', 'Structure fire', 'Western New York · Fictional completed incident · Not published'));
  });
  let incidentController;
  async function loadIncidents() {
    const request = ++incidentRequest;
    incidentController?.abort();
    const controller = new AbortController();
    incidentController = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    $('incident-status').textContent = 'Checking the public feed…';
    $('incident-list').replaceChildren();
    try {
      const response = await fetch('./reviewed-incidents.json', {cache: 'no-store', signal: controller.signal});
      if (!response.ok) throw new Error('Feed unavailable');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Invalid feed');
      if (request !== incidentRequest) return;
      const now = Date.now();
      const entries = data.filter(item => item && item.reviewed === true && typeof item.type === 'string' && categories.has(item.type.trim().toUpperCase()) && typeof item.time === 'string' && Number.isFinite(Date.parse(item.time)) && Date.parse(item.time) <= now + 300000 && Date.parse(item.time) >= now - 86400000).sort((a,b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, 15);
      if (!entries.length) emptyIncidents('No recent summaries have been published to the reviewed feed. Website updates do not appear here automatically.');
      else entries.forEach(item => {
        $('incident-list').append(incidentCard('REVIEWED PUBLIC SUMMARY', categories.get(item.type.trim().toUpperCase()), 'Western New York · Reviewed ' + new Date(item.time).toLocaleString()));
      });
      $('incident-status').textContent = 'Feed checked ' + new Date().toLocaleTimeString() + ' · ' + entries.length + ' published summaries';
    } catch (_) {
      if (request !== incidentRequest) return;
      emptyIncidents('The feed could not be reached. Reconnect and try again.');
      $('incident-status').textContent = 'Public feed unavailable';
    } finally { clearTimeout(timeout); }
  }
  $('refresh-incidents').addEventListener('click', loadIncidents);
  setInterval(() => { if (!document.hidden && navigator.onLine && !$('incidents').hidden) loadIncidents(); }, 60000);


  const counties = {
    erie: {name: 'Erie', zone: 'NYC029', station: 'KBUF', point: '42.8864,-78.8784'},
    niagara: {name: 'Niagara', zone: 'NYC063', station: 'KIAG', point: '43.0962,-79.0377'},
    chautauqua: {name: 'Chautauqua', zone: 'NYC013', station: 'KJHW', point: '42.0970,-79.2353'},
    cattaraugus: {name: 'Cattaraugus', zone: 'NYC009', station: 'KOLE', point: '42.0776,-78.4297'},
    allegany: {name: 'Allegany', zone: 'NYC003', station: 'KELZ', point: '42.1220,-77.9481'},
    genesee: {name: 'Genesee', zone: 'NYC037', station: 'KGVQ', point: '42.9981,-78.1875'},
    orleans: {name: 'Orleans', zone: 'NYC073', station: 'KGVQ', point: '43.2464,-78.1936'},
    wyoming: {name: 'Wyoming', zone: 'NYC121', station: 'KGVQ', point: '42.7401,-78.1328'}
  };
  function readLocal(key, fallback) { try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; } }
  function writeLocal(key, value) { try { localStorage.setItem(key, value); return true; } catch (_) { return false; } }
  const countyKey = 'wny-app-weather-county';
  const savedCounty = readLocal(countyKey, 'erie');
  $('weather-county').value = Object.prototype.hasOwnProperty.call(counties, savedCounty) ? savedCounty : 'erie';
  $('weather-county').addEventListener('change', () => {
    $('weather-preference-status').textContent = writeLocal(countyKey, $('weather-county').value) ? 'Selection saved on this device.' : 'Selection could not be saved on this device.';
    loadWeather();
  });
  ['incidents', 'weather'].forEach(kind => {
    const checkbox = $('pref-' + kind), key = 'wny-app-notification-' + kind;
    checkbox.checked = readLocal(key, 'false') === 'true';
    checkbox.addEventListener('change', () => {
      $('notification-status').textContent = writeLocal(key, String(checkbox.checked)) ? 'Preference saved on this device. Automatic category delivery is not configured.' : 'Preference could not be saved. Automatic category delivery is not configured.';
    });
  });
  function weatherIcon(description) {
    const condition = (description || '').toLowerCase();
    if (/thunder|storm/.test(condition)) return '⛈';
    if (/snow|sleet|ice|freez/.test(condition)) return '❄';
    if (/rain|shower|drizzle/.test(condition)) return '☂';
    if (/fog|haze|smoke/.test(condition)) return '≋';
    if (/cloud|overcast/.test(condition)) return '☁';
    if (/sun|clear/.test(condition)) return '☀';
    return '◌';
  }

  const pendingWeather = new Map();
  function getJSON(url) {
    const parsed = new URL(url);
    if (parsed.origin !== 'https://api.weather.gov') return Promise.reject(new Error('Unexpected NWS source'));
    const key = parsed.href;
    if (pendingWeather.has(key)) return pendingWeather.get(key);
    const promise = fetchWeatherJSON(key).finally(() => pendingWeather.delete(key));
    pendingWeather.set(key, promise);
    return promise;
  }
  async function fetchWeatherJSON(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, {cache: 'no-store', credentials: 'omit', redirect: 'error', headers: {Accept: 'application/geo+json'}, signal: controller.signal});
      if (!response.ok) throw new Error('NWS unavailable');
      const data = await response.json();
      if (!data || typeof data !== 'object') throw new Error('Invalid NWS response');
      return data;
    } finally { clearTimeout(timeout); }
  }
  // NWS sometimes publishes an observation without a temperature. Use only
  // a recent, timestamped measurement from the same station, never a forecast.
  function validTemperatureObservation(p, now = Date.now()) {
    if (!p || typeof p !== 'object' || !Number.isFinite(p.temperature?.value)) return false;
    const time = Date.parse(p.timestamp);
    return Number.isFinite(time) && time <= now + 300000 && time >= now - 3 * 3600000;
  }
  async function stationTemperatureObservation(api, station) {
    const base = api + '/stations/' + station + '/observations';
    let latest;
    try { latest = (await getJSON(base + '/latest')).properties; } catch (_) { /* Try station history. */ }
    if (validTemperatureObservation(latest)) return {properties: latest, previous: false};
    const history = await getJSON(base + '?limit=24');
    const now = Date.now();
    const candidates = Array.isArray(history.features) ? history.features.map(f => f?.properties)
      .filter(p => validTemperatureObservation(p, now))
      .sort((a,b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)) : [];
    if (!candidates.length) throw new Error('No recent measured temperature');
    return {properties: candidates[0], previous: true};
  }
  async function loadAlertCoverage(api, county) {
    const scope = $('weather').hidden ? 'local' : $('alert-scope').value;
    const urls = scope === 'national' ? [api + '/alerts/active'] : (scope === 'regional' ? Object.values(counties) : [county]).map(c => api + '/alerts/active?zone=' + encodeURIComponent(c.zone));
    const features = new Map(); let partial = false, successes = 0;
    for (let i = 0; i < urls.length; i += 4) {
      const results = await Promise.allSettled(urls.slice(i,i+4).map(getJSON));
      for (const result of results) {
        if (result.status !== 'fulfilled' || !Array.isArray(result.value.features)) {partial=true;continue;}
        successes++;
        if (result.value.pagination?.next) partial=true;
        for (const item of result.value.features) {
          const id = item?.id || item?.properties?.id;
          if (typeof id !== 'string' || !item.properties) {partial=true;continue;}
          features.set(id,item);
        }
      }
    }
    if (!successes) throw Error('NWS alerts unavailable');
    return {features:[...features.values()].sort((a,b)=>(Date.parse(b.properties.sent)||0)-(Date.parse(a.properties.sent)||0)),partial};
  }
  $('alert-scope').addEventListener('change', loadWeather);
  async function loadWeather() {
    const request = ++weatherRequest;
    if (!navigator.onLine) {
      $('weather-status').textContent = 'Offline — reconnect for current weather.';
      $('home-weather-temp').textContent = 'Weather unavailable';
      $('home-weather-condition').textContent = 'Reconnect for current NWS information.';
      $('home-weather-time').textContent = '';
      ['weather-current','weather-alerts','weather-forecast'].forEach(id => { $(id).textContent = 'Reconnect for current NWS information.'; });
      return;
    }
    const api = 'https://api.weather.gov';
    const county = counties[$('weather-county').value] || counties.erie;
    const countyLabel = county.name.toUpperCase() + ' COUNTY';
    ['home-weather-location', 'weather-alerts-location', 'weather-forecast-location'].forEach(id => { $(id).textContent = countyLabel; });
    $('weather-alerts-location').textContent = !$('weather').hidden && $('alert-scope').value === 'regional' ? 'WESTERN NEW YORK' : !$('weather').hidden && $('alert-scope').value === 'national' ? 'NATIONWIDE' : countyLabel;
    $('weather-observation-location').textContent = countyLabel + ' · NEARBY STATION ' + county.station;
    $('weather-observation-kind').textContent = ' · STATION OBSERVATION';
    $('home-weather-icon').textContent = '◌';
    let observationDescription = '';
    let forecastDescription = '';
    function updateHomeCondition() {
      if (request !== weatherRequest) return;
      $('home-weather-condition').textContent = observationDescription || (forecastDescription ? 'Forecast: ' + forecastDescription : 'Current condition unavailable. Tap for details.');
      $('home-weather-icon').textContent = weatherIcon(observationDescription || forecastDescription);
    }
    $('weather-status').textContent = 'Loading current NWS information…';
    $('weather-current').textContent = 'Loading current conditions…';
    $('weather-alerts').textContent = 'Loading alerts…';
    $('weather-forecast').textContent = 'Loading forecast…';
    $('home-weather-temp').textContent = 'Checking weather…';
    $('home-weather-condition').textContent = 'Loading current conditions…';
    $('home-weather-time').textContent = '';

    // Render each response independently so a slow forecast cannot block the preview.
    const observation = stationTemperatureObservation(api, county.station).then(({properties: p, previous}) => {
      if (request !== weatherRequest) return;
      const degrees = Math.round(p.temperature.value * 9 / 5 + 32) + '°F';
      observationDescription = typeof p.textDescription === 'string' ? p.textDescription.trim() : '';
      const condition = observationDescription || 'Conditions not reported';
      const observed = (previous ? 'Last valid reading · ' : 'Observed ') + new Date(p.timestamp).toLocaleString();
      $('weather-observation-kind').textContent = previous ? ' · LAST VALID OBSERVATION' : ' · LATEST OBSERVATION';
      $('home-weather-temp').textContent = degrees;
      updateHomeCondition();
      $('home-weather-time').textContent = observed;
      $('weather-current').replaceChildren(text('div', degrees, 'temperature'), text('p', condition), text('small', observed));
    }).catch(error => {
      if (request === weatherRequest) {
        $('home-weather-temp').textContent = 'Temperature unavailable';
        updateHomeCondition();
        $('home-weather-time').textContent = '';
        $('weather-current').textContent = 'No recent measured temperature from this station. See the forecast below or refresh.';
      }
      throw error;
    });
    const alerts = loadAlertCoverage(api, county).then(data => {
      if (request !== weatherRequest) return;
      if (!Array.isArray(data.features)) throw new Error('Invalid alerts');
      const items = data.features.slice(0, 60);
      $('weather-alerts').replaceChildren();
      if (!items.length) $('weather-alerts').textContent = data.partial ? 'Coverage incomplete. No alerts returned by successful requests; check official NWS sources.' : 'No active NWS alerts returned for this coverage.';
      if(data.partial || data.features.length > items.length) $('weather-alerts').append(text('p', data.partial ? 'Some alert data could not be verified. Check official NWS sources.' : 'Showing the first 60 alerts. See official NWS for the full list.', 'fine-print'));
      items.forEach(item => {
        const p = item && item.properties || {};
        const card = document.createElement('div'); card.className = 'weather-item';
        card.append(text('strong', p.event || 'Weather alert'), text('p', p.headline || 'See NWS for details.'), text('p', p.areaDesc || 'Affected area not reported.'), text('small', 'Expires: ' + (Number.isFinite(Date.parse(p.expires)) ? new Date(p.expires).toLocaleString() : 'Not reported')));
        $('weather-alerts').appendChild(card);
      });
      if(data.partial) return 'partial';
    }).catch(error => {
      if (request === weatherRequest) $('weather-alerts').textContent = 'Alerts unavailable. Refresh or check NWS for official updates.';
      throw error;
    });
    const forecast = getJSON(api + '/points/' + county.point).then(point => {
      const url = new URL(point.properties.forecast);
      if (url.origin !== api) throw new Error('Unexpected forecast source');
      return getJSON(url.href);
    }).then(data => {
      if (request !== weatherRequest) return;
      const periods = data.properties && data.properties.periods;
      if (!Array.isArray(periods) || !periods.length) throw new Error('Invalid forecast');
      forecastDescription = typeof periods[0].shortForecast === 'string' ? periods[0].shortForecast.trim() : '';
      updateHomeCondition();
      $('weather-forecast').replaceChildren();
      periods.slice(0, 10).forEach(period => {
        const item = document.createElement('div'); item.className = 'weather-item';
        const icon = text('span', weatherIcon(period.shortForecast), 'weather-symbol'); icon.setAttribute('aria-hidden', 'true');
        item.append(icon, text('strong', (period.name || 'Forecast') + ' · ' + period.temperature + '°' + period.temperatureUnit), text('p', period.shortForecast || ''));
        $('weather-forecast').appendChild(item);
      });
    }).catch(error => {
      if (request === weatherRequest) $('weather-forecast').textContent = 'Forecast unavailable. Refresh or check NWS Buffalo.';
      throw error;
    });
    const results = await Promise.allSettled([observation, alerts, forecast]);
    if (request !== weatherRequest) return;
    $('weather-status').textContent = results.every(result => result.status === 'fulfilled' && result.value !== 'partial') ? 'NWS checked ' + new Date().toLocaleTimeString() : 'Some NWS information unavailable. Try refreshing.';
  }
  $('refresh-weather').addEventListener('click', loadWeather);
  setInterval(() => { if (!document.hidden && navigator.onLine && (!$('weather').hidden || !$('home').hidden)) loadWeather(); }, 300000);
  window.addEventListener('offline', () => {
    ++incidentRequest; ++weatherRequest;
    incidentController?.abort();
    $('incident-status').textContent = 'Offline';
    emptyIncidents('Reconnect to check for current public summaries.');
    $('weather-status').textContent = 'Offline';
    $('home-weather-temp').textContent = 'Weather unavailable';
    $('home-weather-condition').textContent = 'Reconnect to see current NWS information.';
    $('home-weather-time').textContent = '';
    ['weather-current', 'weather-alerts', 'weather-forecast'].forEach(id => { $(id).textContent = 'Reconnect to see current NWS information.'; });
  });

  window.addEventListener('online', () => { if (!$('home').hidden || !$('weather').hidden) loadWeather(); if (!$('incidents').hidden) loadIncidents(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) { if (!$('incidents').hidden) loadIncidents(); if (!$('home').hidden || !$('weather').hidden) loadWeather(); } });

  // Browsers do not reliably expose installations to an ordinary browser tab.
  const appModes = ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].map(mode => window.matchMedia('(display-mode: ' + mode + ')'));
  let installedThisSession = false;
  function isInstalledView() {
    return installedThisSession || navigator.standalone === true || appModes.some(mode => mode.matches) || document.referrer.startsWith('android-app://');
  }
  function updateInstallVisibility() { $('install-card').hidden = isInstalledView(); }
  appModes.forEach(mode => {
    if (mode.addEventListener) mode.addEventListener('change', updateInstallVisibility);
    else if (mode.addListener) mode.addListener(updateInstallVisibility);
  });
  updateInstallVisibility();
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (isInstalledView()) return;
    installPrompt = event;
    $('install-help').textContent = 'Install the app on this device, or use your browser’s install menu.';
  });
  $('install').addEventListener('click', async () => {
    if (installPrompt) {
      const prompt = installPrompt; installPrompt = null;
      try { await prompt.prompt(); await prompt.userChoice; } catch (_) { /* Browser menu instructions remain available. */ }
    }
    $('install-help').textContent = 'On iPhone: open in Safari, tap Share, then Add to Home Screen. On Android: use your browser’s Install app or Add to Home screen menu.';
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; installedThisSession = true; updateInstallVisibility(); });

  $('share-app').addEventListener('click', async () => {
    const url = new URL('./', location.href).href;
    const status = $('share-status');
    const fallback = $('share-fallback');
    status.textContent = '';
    fallback.hidden = true;
    if (navigator.share) {
      try {
        await navigator.share({title: 'WNY 3RD ALARM', text: 'Capturing the action. Supporting those who respond.', url});
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      status.textContent = 'App link copied.';
    } catch (_) {
      $('share-url').value = url;
      fallback.hidden = false;
      status.textContent = 'Copy the app link below to share it.';
      $('share-url').focus();
      $('share-url').select();
    }
  });

  const viewer = $('photo-viewer');
  const viewerPhoto = $('viewer-photo');
  const allPhotoButtons = Array.from(document.querySelectorAll('.photo-open'));
  let photoButtons = [...allPhotoButtons];
  let photoIndex = 0;
  let favorites = new Set();
  try { const saved = JSON.parse(readLocal('wny-photo-favorites','[]')); if(Array.isArray(saved)) favorites = new Set(saved.filter(id=>allPhotoButtons.some(b=>b.closest('figure').dataset.photoId===id))); } catch (_) {}
  const figures = allPhotoButtons.map(b=>b.closest('figure'));
  const photoId = b=>b.closest('figure').dataset.photoId;
  let staffOrder=figures.map(f=>f.dataset.photoId);
  let galleryConfirmed=false;
  let pendingPhoto = new URL(location.href).searchParams.get('photo');
  function updateFavoriteButtons(){
    for(const b of document.querySelectorAll('[data-favorite-id]')) { const on=favorites.has(b.dataset.favoriteId); b.textContent=on?'♥ Saved':'♡ Save'; b.setAttribute('aria-pressed',String(on)); }
    const current=photoButtons[photoIndex]; const on=!!current&&favorites.has(photoId(current)); $('viewer-favorite').textContent=on?'♥':'♡'; $('viewer-favorite').setAttribute('aria-pressed',String(on)); $('viewer-favorite').setAttribute('aria-label',on?'Remove favorite':'Save favorite');
  }
  function toggleFavorite(id){ if(favorites.has(id))favorites.delete(id);else favorites.add(id); const ok=writeLocal('wny-photo-favorites',JSON.stringify([...favorites])); $('photo-action-status').textContent=ok?'Favorites updated on this device.':'Favorites updated for this session only.'; applyPhotoFilters(); }
  function applyPhotoFilters(){
    const current=photoButtons[photoIndex];const q=$('photo-search').value.toLowerCase().trim().split(/\s+/).filter(Boolean);const by=$('photo-filter').value;const sort=$('photo-sort').value;
    const grid=document.querySelector('#gallery .photo-grid'); const sorted=[...figures].sort((a,b)=>{const title=f=>f.querySelector('figcaption b').textContent;const credit=f=>f.querySelector('figcaption span').textContent;return sort==='title'?title(a).localeCompare(title(b)):sort==='photographer'?credit(a).localeCompare(credit(b))||title(a).localeCompare(title(b)):staffOrder.indexOf(a.dataset.photoId)-staffOrder.indexOf(b.dataset.photoId);});
    for(const f of sorted){const caption=f.querySelector('figcaption');const hay=(caption.textContent+' '+f.querySelector('img').alt).toLowerCase(); const credit=caption.querySelector('span').textContent.replace('PHOTO: ',''); const pass=q.every(t=>hay.includes(t))&&(by==='all'||credit===by)&&(!$('photo-favorites-only').checked||favorites.has(f.dataset.photoId)); f.dataset.filtered=String(!pass);}
    if (sorted.some((f,i)=>grid.children[i]!==f)) for(const f of sorted) grid.append(f);
    photoButtons=sorted.filter(f=>!f.hidden&&f.dataset.filtered!=='true').map(f=>f.querySelector('.photo-open'));
    $('photo-results').textContent=photoButtons.length+' photograph'+(photoButtons.length===1?'':'s')+(photoButtons.length?'':' — try clearing your filters');
    if(viewer.open){const i=photoButtons.indexOf(current);if(i<0)viewer.close();else showPhoto(i);}
    updateFavoriteButtons();
  }
  for(const f of figures){const b=document.createElement('button');b.type='button';b.className='photo-favorite';b.dataset.favoriteId=f.dataset.photoId;b.onclick=()=>toggleFavorite(f.dataset.photoId);f.append(b);}
  let searchTimer;
  $('photo-search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(applyPhotoFilters,120);});
  for(const id of ['photo-filter','photo-sort','photo-favorites-only'])$(id).addEventListener('change',applyPhotoFilters);
  $('viewer-favorite').onclick=()=>{if(photoButtons[photoIndex])toggleFavorite(photoId(photoButtons[photoIndex]));};
  $('viewer-share').onclick=async()=>{const b=photoButtons[photoIndex];if(!b||b.closest('figure').hidden)return;const url=new URL('./',location.href);url.searchParams.set('photo',photoId(b));url.hash='gallery';const title=b.closest('figure').querySelector('figcaption b').textContent;try{if(navigator.share){await navigator.share({title:'WNY 3RD ALARM — '+title,url:url.href});}else if(navigator.clipboard){await navigator.clipboard.writeText(url.href);$('photo-action-status').textContent='Photo link copied.';viewer.close();}else throw Error('Sharing unavailable');}catch(e){if(e.name==='AbortError')return;viewer.close();$('photo-action-status').textContent='Copy this photo link: '+url.href;}};
  document.addEventListener('wny-gallery-order',e=>{const order=e.detail?.order;if(Array.isArray(order)&&order.length===figures.length&&new Set(order).size===figures.length&&figures.every(f=>order.includes(f.dataset.photoId)))staffOrder=[...order];applyPhotoFilters();});
  function retryURL(source) {
    const url = new URL(source, location.href);
    url.searchParams.set('retry', String(Date.now()));
    return url.href;
  }
  photoButtons.forEach(button => {
    const image = button.querySelector('img');
    image.dataset.source = image.getAttribute('src');
    const frame = document.createElement('div'); frame.className = 'photo-frame';
    button.before(frame); frame.appendChild(button);
    const message = text('span', 'Loading photo…', 'image-message');
    message.setAttribute('role', 'status'); frame.appendChild(message);
    const retry = text('button', 'Retry photo', 'image-retry'); retry.type = 'button'; retry.hidden = true;
    retry.setAttribute('aria-label', 'Retry ' + image.alt); frame.after(retry);
    function success() { message.hidden = true; retry.hidden = true; }
    function failure() { message.hidden = false; message.textContent = 'Photo unavailable'; retry.hidden = false; }
    image.addEventListener('load', success); image.addEventListener('error', failure);
    if (image.complete) { if (image.naturalWidth) success(); else if (image.currentSrc) failure(); }
    retry.addEventListener('click', () => { message.textContent = 'Loading photo…'; message.hidden = false; retry.hidden = true; image.src = retryURL(image.dataset.source); });
  });
  function viewerLoading() { $('viewer-load').textContent = 'Loading photo…'; $('viewer-load').hidden = false; $('viewer-retry').hidden = true; }
  viewerPhoto.addEventListener('load', () => { $('viewer-load').hidden = true; $('viewer-retry').hidden = true; });
  viewerPhoto.addEventListener('error', () => { $('viewer-load').textContent = 'Photo unavailable'; $('viewer-load').hidden = false; $('viewer-retry').hidden = false; });
  $('viewer-retry').addEventListener('click', () => { viewerLoading(); viewerPhoto.src = retryURL(photoButtons[photoIndex].querySelector('img').dataset.source); });
  function showPhoto(index) {
    photoIndex = index;
    const figure = photoButtons[index].closest('figure');
    const image = figure.querySelector('img');
    if (viewerPhoto.src !== image.src || !viewerPhoto.naturalWidth) { viewerLoading(); viewerPhoto.src = image.src; } viewerPhoto.alt = image.alt;
    if (viewerPhoto.complete && viewerPhoto.naturalWidth) $('viewer-load').hidden = true;
    $('photo-caption').textContent = figure.querySelector('figcaption').innerText.replace(/\s+/g, ' ').trim() + ' · ' + (index + 1) + ' / ' + photoButtons.length;
    $('viewer-prev').disabled = index === 0;
    $('viewer-next').disabled = index === photoButtons.length - 1;
    updateFavoriteButtons();
  }
  allPhotoButtons.forEach(button => button.addEventListener('click', () => {
    const index = photoButtons.indexOf(button); if(index < 0) return;
    showPhoto(index); viewer.showModal(); $('viewer-close').focus();
  }));
  document.addEventListener('wny-gallery-changed', () => {
    galleryConfirmed=true;applyPhotoFilters();
    if(pendingPhoto&&galleryConfirmed){const id=pendingPhoto;pendingPhoto=null;const b=photoButtons.find(b=>photoId(b)===id);if(b&&location.hash==='#gallery'&&!viewer.open){showPhoto(photoButtons.indexOf(b));viewer.showModal();$('viewer-close').focus();}}
  });
  applyPhotoFilters();
  $('viewer-close').addEventListener('click', () => viewer.close());
  $('viewer-prev').addEventListener('click', () => { if (photoIndex > 0) showPhoto(photoIndex - 1); });
  $('viewer-next').addEventListener('click', () => { if (photoIndex < photoButtons.length - 1) showPhoto(photoIndex + 1); });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' && photoIndex > 0) { event.preventDefault(); showPhoto(photoIndex - 1); }
    if (event.key === 'ArrowRight' && photoIndex < photoButtons.length - 1) { event.preventDefault(); showPhoto(photoIndex + 1); }
  });
  let touchStart = null;
  const viewerImage = viewer.querySelector('.viewer-image');
  viewerImage.addEventListener('touchstart', event => {
    if (event.touches.length === 1) touchStart = {x: event.touches[0].clientX, y: event.touches[0].clientY};
    else touchStart = null;
  }, {passive: true});
  viewerImage.addEventListener('touchend', event => {
    if (!touchStart || event.changedTouches.length !== 1) { touchStart = null; return; }
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    if (dx < 0 && photoIndex < photoButtons.length - 1) showPhoto(photoIndex + 1);
    if (dx > 0 && photoIndex > 0) showPhoto(photoIndex - 1);
  }, {passive: true});
  viewerImage.addEventListener('touchcancel', () => { touchStart = null; });

  let registration = null;
  const PAGE_VERSION = '3.3';
  let workerCheck = 0;
  const watchedWorkers = new WeakSet();
  function checkWorkerVersion(worker) {
    if (!worker) return Promise.resolve(null);
    return new Promise(resolve => {
      const channel = new MessageChannel();
      let timer;
      const finish = value => { clearTimeout(timer); channel.port1.close(); resolve(value); };
      timer = setTimeout(() => finish(null), 2000);
      channel.port1.onmessage = event => finish(typeof event.data === 'string' ? event.data : null);
      try { worker.postMessage('GET_VERSION', [channel.port2]); } catch (_) { finish(null); }
    });
  }
  async function inspectWorkers() {
    const run = ++workerCheck;
    const controller = navigator.serviceWorker.controller;
    const activeVersion = await checkWorkerVersion(controller);
    if (run !== workerCheck) return;
    const status = $('update-status'), reload = $('reload-update');
    reload.hidden = true;
    if (registration?.installing) {
      status.textContent = 'An app update is being prepared…';
    } else if (registration?.waiting) {
      status.textContent = 'An update is waiting to activate. Close other app tabs and reopen.';
    } else if (activeVersion && activeVersion !== PAGE_VERSION) {
      status.textContent = 'Page V' + PAGE_VERSION + ' and worker V' + activeVersion + ' differ. Reload after deployment completes.';
      reload.hidden = false;
    } else if (activeVersion === PAGE_VERSION) {
      status.textContent = 'App and service worker are running V' + PAGE_VERSION + '.';
    } else {
      status.textContent = 'Could not verify the active service worker. Reopen the app after deployment.';
    }
  }
  function watchWorker(worker) {
    if (!worker || watchedWorkers.has(worker)) return;
    watchedWorkers.add(worker);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration?.installing && !registration?.waiting) {
        ++workerCheck;
        $('update-status').textContent = 'Update installation did not finish. Try checking again.';
      } else inspectWorkers();
    });
  }
  $('reload-update').addEventListener('click', () => location.reload());
  $('check-update').addEventListener('click', async () => {
    if (!registration) { $('update-status').textContent = 'Update checks are unavailable in this browser.'; return; }
    $('update-status').textContent = 'Checking for updates…';
    try { await registration.update(); watchWorker(registration.installing); await inspectWorkers(); }
    catch (_) { ++workerCheck; $('update-status').textContent = 'Update check failed. Check your connection and try again.'; }
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', inspectWorkers);
    navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'}).then(reg => {
      registration = reg;
      watchWorker(reg.installing); watchWorker(reg.waiting);
      reg.addEventListener('updatefound', () => { watchWorker(reg.installing); inspectWorkers(); });
      inspectWorkers();
      reg.update().then(() => { watchWorker(reg.installing); inspectWorkers(); }).catch(() => {});
    }).catch(() => { $('update-status').textContent = 'Update checks are unavailable.'; });
  } else $('update-status').textContent = 'Update checks are unavailable in this browser.';
  $('local-notification-test').addEventListener('click', async () => {
    const status = $('local-test-status');
    try {
      if (!('Notification' in window) || !registration?.active) throw new Error('Open the installed app and allow its service worker to finish loading.');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Notification permission was not granted.');
      await registration.showNotification('WNY 3RD ALARM · DEVICE TEST', {
        body: 'Local notification test. No emergency or remote message.',
        icon: new URL('./icons/icon-192.png', registration.scope).href,
        tag: 'wny-local-test'
      });
      try { await globalThis.wnyNotificationHistory.record('local'); status.textContent = 'Local test requested and recorded. Check your notification shade and Notification Center.'; }
      catch (_) { status.textContent = 'Local test requested, but device history could not be saved. Check your notification shade.'; }
    } catch (error) { status.textContent = error.message; }
  });
  navigate();
})();
