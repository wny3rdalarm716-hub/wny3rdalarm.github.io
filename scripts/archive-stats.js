/* Derive counts only from the reviewed public photo catalog. */
(async () => {
  const summary = document.getElementById('archive-stats-summary');
  const list = document.getElementById('archive-credit-counts');
  if (!summary || !list) return;
  try {
    const res = await fetch('photo-catalog.json', {cache: 'no-cache'});
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data)) return;
    const bySlug = new Map();
    for (const item of data) {
      if (item && typeof item.slug === 'string' && /^[a-z0-9-]+$/.test(item.slug)
          && typeof item.credit === 'string' && item.credit.trim()) bySlug.set(item.slug, item);
    }
    const rows = [...bySlug.values()];
    const departments = new Set(rows.map(p => typeof p.department === 'string' ? p.department.trim() : '').filter(Boolean));
    const counts = new Map();
    for (const p of rows) {
      // Keep credit display consistent with the public archive without adding personal links.
      const credit = p.credit.trim();
      counts.set(credit, (counts.get(credit) || 0) + 1);
    }
    summary.textContent = rows.length + ' catalogued photo pages · ' + departments.size + ' named departments and teams · ' + counts.size + ' contributing photographers.';
    list.replaceChildren(...[...counts.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])).map(([credit,n])=>{
      const li=document.createElement('li'); li.textContent=credit+': '+n; return li;
    }));
  } catch (_) { /* Keep the published summary when the catalog cannot be reached. */ }
})();
