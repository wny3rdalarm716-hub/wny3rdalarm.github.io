/* Optional, anonymous event counts for public photography/history features only.
 * Uses the public PostHog capture API; no third-party scripts, cookies, replay,
 * automatic form/click capture, visitor profiles, search terms or raw URLs.
 */
(function () {
  "use strict";
  var KEY = "wny-optional-posthog-v1";
  var script = document.currentScript;
  if (!script || !window.crypto || typeof crypto.randomUUID !== "function") return;
  var configUrl = new URL("posthog-config.json", script.src);
  var visit = crypto.randomUUID();
  var lastView = "";
  var configPromise;
  var root = "/wny3rdalarm.github.io/";
  var path = location.pathname;
  var app = path === root + "app/" || path === root + "app/index.html";
  function privacyBlocked() {
    return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" ||
      window.doNotTrack === "1" || !!location.search;
  }
  function allowed() {
    try { return !privacyBlocked() && localStorage.getItem(KEY) === "yes"; }
    catch (_) { return false; }
  }
  function section() {
    var hash = location.hash;
    if (location.hostname !== "wny3rdalarm716-hub.github.io") return "";
    if (app) {
      if (hash === "#history") return "app_history";
      if (hash === "#library") return "app_library";
      if (hash === "#gallery") return "app_gallery";
      return "";
    }
    if (path === root || path === root + "index.html") {
      return !hash || ["#history-series", "#gallery"].includes(hash) ? "website_home" : "";
    }
    if (path === root + "apparatus-history.html") {
      return !hash || ["#history-spotlight", "#history-spotlight-002"].includes(hash) ? "website_history" : "";
    }
    return "";
  }
  function config() {
    if (!configPromise) configPromise = fetch(configUrl.href, {
      credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer"
    }).then(function (r) { if (!r.ok) throw Error("Unavailable"); return r.json(); })
      .then(function (c) {
        if (!/^phc_[A-Za-z0-9_-]+$/.test(c.projectToken) ||
            !["https://us.i.posthog.com", "https://eu.i.posthog.com"].includes(c.host)) throw Error("Invalid");
        return c;
      }).catch(function () { configPromise = null; return null; });
    return configPromise;
  }
  function capture(event, area) {
    if (!allowed() || !area || !["wny_public_view", "wny_history_spotlight_view", "wny_quiz_completed", "wny_facebook_link_click"].includes(event)) return;
    config().then(function (c) {
      if (!c || !allowed() || section() !== area) return;
      return fetch(c.host + "/i/v0/e/", {
        method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          api_key: c.projectToken, event: event, distinct_id: visit,
          properties: {distinct_id: visit, section: area, "$process_person_profile": false, "$geoip_disable": true}
        })
      }).catch(function () {});
    }).catch(function () {});
  }
  function view() {
    var area = section();
    if (!allowed() || !area) { lastView = ""; return; }
    var spotlight = !app && area === "website_history" && ["#history-spotlight", "#history-spotlight-002"].includes(location.hash);
    var key = area + (spotlight ? location.hash : "");
    if (lastView === key) return;
    lastView = key;
    capture("wny_public_view", area);
    if (spotlight) capture("wny_history_spotlight_view", area);
  }
  function refreshControls() {
    document.querySelectorAll("[data-wny-analytics-toggle]").forEach(function (button) {
      button.textContent = privacyBlocked() ? "Optional analytics blocked by privacy settings" :
        allowed() ? "Turn optional analytics off" : "Turn optional analytics on";
      button.disabled = privacyBlocked();
      button.setAttribute("aria-pressed", String(allowed()));
    });
  }
  document.querySelectorAll("[data-wny-analytics-toggle]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (privacyBlocked()) return;
      try { localStorage.setItem(KEY, allowed() ? "no" : "yes"); } catch (_) { return; }
      refreshControls(); view();
    });
  });
  window.addEventListener("hashchange", function () { refreshControls(); view(); });
  window.addEventListener("storage", function (e) { if (e.key === KEY) { refreshControls(); view(); } });
  window.addEventListener("wny-public-quiz-completed", function () {
    if (app && section() === "app_history") capture("wny_quiz_completed", "app_history");
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.href !== "https://www.facebook.com/share/18YTqXhhMQ/") return;
    capture("wny_facebook_link_click", section());
  });
  refreshControls(); view();
})();
