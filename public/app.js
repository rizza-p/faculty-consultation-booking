// Small helpers. The site still works if this file does not load.
(function () {
  // Ask before a risky action: <form data-confirm="Cancel this consultation?">
  document.addEventListener("submit", function (e) {
    var msg = e.target && e.target.getAttribute && e.target.getAttribute("data-confirm");
    if (msg && !window.confirm(msg)) e.preventDefault();
  });

  // A select with data-autosubmit sends its form when you choose a value.
  document.querySelectorAll("select[data-autosubmit]").forEach(function (sel) {
    sel.addEventListener("change", function () { if (sel.value && sel.form) sel.form.submit(); });
  });

  // Bar widths come from data-w (a percent). Inline styles are blocked by our security policy.
  document.querySelectorAll(".bar-fill[data-w]").forEach(function (el) {
    el.style.width = Math.max(0, Math.min(100, Number(el.getAttribute("data-w")))) + "%";
  });

  // Close the mobile menu when a link is chosen.
  document.querySelectorAll(".sidebar a").forEach(function (a) {
    a.addEventListener("click", function () {
      var t = document.getElementById("nav-toggle");
      if (t) t.checked = false;
    });
  });

  // End time follows the start time on the availability form.
  var start = document.getElementById("starts_at");
  var end = document.getElementById("ends_at");
  if (start && end) {
    start.addEventListener("change", function () { if (!end.value || end.value < start.value) end.value = start.value; end.min = start.value; });
  }
})();
