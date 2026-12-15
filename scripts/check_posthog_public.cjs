/* Offline regression tests; all network calls are mocked. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'posthog-public.js'), 'utf8');
const root = 'https://wny3rdalarm716-hub.github.io/wny3rdalarm.github.io/';
const settle = () => new Promise(resolve => setImmediate(resolve));
async function simulate({ url = root, consent = null, gpc = false, dnt = '0' } = {}) {
  const requests = [], events = {}, controls = {};
  const button = { addEventListener: (name, fn) => controls[name] = fn, setAttribute() {} };
  const location = new URL(url);
  const crypto = { randomUUID: () => 'mock-visit-id' };
  const window = { crypto, addEventListener: (name, fn) => events[name] = fn };
  const localStorage = { getItem: () => consent, setItem: (_, value) => consent = value };
  const document = { currentScript: {src: root+'scripts/posthog-public.js'}, querySelectorAll: () => [button], addEventListener() {} };
  const fetch = async (url, options) => {
    requests.push({url, options});
    return {ok: true, json: async () => ({projectToken: 'phc_mock', host: 'https://us.i.posthog.com'})};
  };
  vm.runInNewContext(source, {window, document, location, navigator:{globalPrivacyControl:gpc, doNotTrack:dnt}, localStorage, crypto, URL, fetch});
  await settle();
  const captured = () => requests.filter(r => r.options.method === 'POST').map(r => JSON.parse(r.options.body));
  return {requests, events, controls, location, captured};
}
(async () => {
  for (const options of [{}, {consent:'yes',gpc:true}, {consent:'yes',dnt:'1'}, {consent:'yes',url:root+'?private=example'}, {consent:'yes',url:root+'app/#incidents'}, {consent:'yes',url:root+'app/#settings'}, {consent:'yes',url:root+'app/admin/'}, {consent:'yes',url:root+'join.html'}]) {
    const s = await simulate(options);
    assert.equal(s.requests.length,0, 'Blocked contexts must send no requests');
  }
  const s = await simulate();
  s.controls.click(); await settle();
  assert.equal(s.captured().length,1);
  assert.equal(s.captured()[0].event,'wny_public_view');
  assert.deepEqual(Object.keys(s.captured()[0].properties).sort(), ['$geoip_disable','$process_person_profile','distinct_id','section'].sort());
  assert.equal(s.captured()[0].properties.$process_person_profile,false);
  s.controls.click(); s.location.hash='#gallery'; s.events.hashchange(); await settle();
  assert.equal(s.captured().length,1,'Opt-out must prevent subsequent events');
  const app = await simulate({consent:'yes',url:root+'app/#history'});
  app.events['wny-public-quiz-completed'](); await settle();
  assert.deepEqual(app.captured().map(x=>x.event), ['wny_public_view','wny_quiz_completed']);
  app.location.hash='#incidents';app.events.hashchange();app.events['wny-public-quiz-completed']();await settle();
  assert.equal(app.captured().length,2);
  console.log('PostHog opt-in, privacy exclusions, minimal payload, and quiz events passed (mock network).');
})().catch(e=>{console.error(e);process.exitCode=1;});
