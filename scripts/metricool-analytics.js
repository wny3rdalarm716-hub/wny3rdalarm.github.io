/* Public website audience measurement only. No form data or custom user identifiers. */
(function () {
  "use strict";
  if (window.__wnyMetricoolLoaded || navigator.globalPrivacyControl === true ||
      navigator.doNotTrack === "1" || window.doNotTrack === "1" ||
      location.search || location.hash) return;
  window.__wnyMetricoolLoaded = true;
  var script = document.createElement("script");
  script.async = true;
  script.src = "https://tracker.metricool.com/resources/be.js";
  script.referrerPolicy = "origin";
  script.onload = function () {
    if (window.beTracker && typeof window.beTracker.t === "function") {
      window.beTracker.t({hash:"cb681c12dd368538c4f6103752bf696e"});
    }
  };
  document.head.appendChild(script);
})();
