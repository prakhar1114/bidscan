/* bidscan.in — site behaviour + booking funnel */
(function () {
  "use strict";

  var CONFIG = {
    calLink: "prakhar-bidscan/30min",
    calNamespace: "demo",
    brand: "#0f5e63",
    // Step-1 answers are emailed here even if the visitor never books (FormSubmit, free).
    // First submission triggers a one-time activation email to this address.
    leadEndpoint: "https://formsubmit.co/ajax/5558de3573aa2a2f160932823a455a7c"
  };

  /* ---------- portal marquee ---------- */
  var portals = [
    "GeM", "CPPP · eprocure.gov.in", "IREPS", "DefProc", "BHEL", "NTPC", "BEL", "BEML", "IOCL",
    "Coal India", "Mazagon Dock", "GRSE", "Goa Shipyard", "MIDHANI", "MP Tenders", "CG e-Proc",
    "Maha Tenders", "UP Tenders", "Rajasthan e-Proc", "Punjab e-Proc", "Haryana e-Tenders",
    "Delhi e-Proc", "WB Tenders", "Odisha Tenders", "Jharkhand Tenders", "TN Tenders",
    "Kerala e-Tenders", "Uttarakhand", "HP Tenders", "J&K Tenders", "Assam Tenders", "PMGSY"
  ];
  var track = document.getElementById("portal-track");
  if (track) {
    var html = portals.map(function (p) { return "<span>" + p + "</span>"; }).join("");
    track.innerHTML = html + html; // duplicated for seamless loop
  }

  /* ---------- pricing toggle (yearly default) ---------- */
  var PRICES = {
    yearly: { amt: "₹4,400", note: "billed yearly (₹52,800) · <s>₹5,500</s> · <b>Save ₹13,200</b>" },
    monthly: { amt: "₹5,500", note: "billed monthly · switch to yearly to save 20%" }
  };
  var tbtns = document.querySelectorAll(".toggle button");
  tbtns.forEach(function (b) {
    b.addEventListener("click", function () {
      var p = PRICES[b.dataset.period];
      tbtns.forEach(function (x) { var on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); });
      document.getElementById("price-amt").textContent = p.amt;
      document.getElementById("price-note").innerHTML = p.note;
    });
  });
  if (tbtns.length) document.getElementById("price-note").innerHTML = PRICES.yearly.note;

  /* ---------- nav border on scroll ---------- */
  var nav = document.getElementById("nav");
  var onScroll = function () { nav.classList.toggle("scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- reveal on scroll ---------- */
  var rv = document.querySelectorAll(".rv");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    rv.forEach(function (el) { io.observe(el); });
  } else {
    rv.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- mobile sticky CTA hides near the form ---------- */
  var mcta = document.getElementById("mcta");
  var book = document.getElementById("book");
  if (mcta && book) {
    var checkCta = function () {
      var r = book.getBoundingClientRect();
      mcta.classList.toggle("hide", r.top < window.innerHeight - 80 && r.bottom > 0 || window.scrollY < 200);
    };
    window.addEventListener("scroll", checkCta, { passive: true });
    window.addEventListener("resize", checkCta);
    checkCta();
  }

  /* ---------- booking funnel ---------- */
  var form = document.getElementById("lead-form");
  var err = document.getElementById("form-err");
  var calWrap = document.getElementById("cal-wrap");
  var doneMsg = document.getElementById("done-msg");
  var fs1 = document.getElementById("fs1");
  var fs2 = document.getElementById("fs2");
  var calLoaded = false;
  var STORE = "bidscan_lead_v1";

  // restore previous answers
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved) {
      ["name", "company", "phone", "email", "products"].forEach(function (k) {
        if (saved[k] && form.elements[k]) form.elements[k].value = saved[k];
      });
      if (saved.stage) form.querySelectorAll('[name="stage"]').forEach(function (r) { r.checked = r.value === saved.stage; });
      if (saved.states) form.querySelectorAll('[name="states"]').forEach(function (c) { c.checked = saved.states.indexOf(c.value) > -1; });
    }
  } catch (e) { /* ignore */ }

  function collect() {
    var f = form.elements;
    return {
      name: f.name.value.trim(),
      company: f.company.value.trim(),
      phone: f.phone.value.trim(),
      email: f.email.value.trim(),
      products: f.products.value.trim(),
      stage: (form.querySelector('[name="stage"]:checked') || {}).value || "",
      states: Array.prototype.map.call(form.querySelectorAll('[name="states"]:checked'), function (c) { return c.value; })
    };
  }

  function validate(d) {
    var bad = [];
    if (!d.name) bad.push("name");
    if (!d.company) bad.push("company");
    if (d.phone.replace(/\D/g, "").length < 10) bad.push("phone");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) bad.push("email");
    if (d.products.length < 3) bad.push("products");
    ["name", "company", "phone", "email", "products"].forEach(function (k) {
      form.elements[k].classList.toggle("invalid", bad.indexOf(k) > -1);
    });
    return bad;
  }

  form.addEventListener("input", function (e) { e.target.classList.remove("invalid"); });

  function notesFor(d) {
    return [
      "Company: " + d.company,
      "WhatsApp: " + d.phone,
      "Makes: " + d.products,
      "Bids today: " + (d.stage || "—"),
      "States: " + (d.states.join(", ") || "—")
    ].join("\n");
  }

  function sendLead(d, status) {
    if (!CONFIG.leadEndpoint || !window.fetch) return;
    var body = {
      _subject: (status === "booked" ? "Meeting booked: " : "New lead: ") + d.company + " (" + d.name + ")",
      _template: "table",
      _captcha: "false",
      status: status,
      name: d.name, company: d.company, whatsapp: d.phone, email: d.email,
      products: d.products, bidding_today: d.stage, states: d.states.join(", "),
      page: location.href
    };
    fetch(CONFIG.leadEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body)
    }).catch(function () { /* non-blocking */ });
  }

  function loadCal(d) {
    var target = document.getElementById("cal-inline");
    var config = { name: d.name, email: d.email, notes: notesFor(d), layout: "month_view", theme: "light" };

    if (calLoaded && window.Cal && Cal.ns[CONFIG.calNamespace]) {
      target.innerHTML = "";
    }
    /* Cal.com embed loader (official snippet) */
    (function (C, A, L) { var p = function (a, ar) { a.q.push(ar); }; var doc = C.document; C.Cal = C.Cal || function () { var cal = C.Cal; var ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; doc.head.appendChild(doc.createElement("script")).src = A; cal.loaded = true; } if (ar[0] === L) { var api = function () { p(api, arguments); }; var namespace = ar[1]; api.q = api.q || []; if (typeof namespace === "string") { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ["initNamespace", namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, "https://app.cal.com/embed/embed.js", "init");

    Cal("init", CONFIG.calNamespace, { origin: "https://app.cal.com" });
    var ns = Cal.ns[CONFIG.calNamespace];
    ns("inline", { elementOrSelector: "#cal-inline", calLink: CONFIG.calLink, config: config });
    ns("ui", { theme: "light", hideEventTypeDetails: false, layout: "month_view", cssVarsPerTheme: { light: { "cal-brand": CONFIG.brand } } });
    if (!calLoaded) {
      ns("on", {
        action: "linkReady",
        callback: function () { var l = target.querySelector(".cal-loading"); if (l) l.remove(); }
      });
      ns("on", {
        action: "bookingSuccessful",
        callback: function () {
          sendLead(collect(), "booked");
          calWrap.classList.remove("show");
          doneMsg.classList.add("show");
          fs2.classList.remove("on"); fs2.classList.add("done");
          try { localStorage.removeItem(STORE); } catch (e) { }
        }
      });
    }
    calLoaded = true;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var d = collect();
    var bad = validate(d);
    err.classList.toggle("show", bad.length > 0);
    if (bad.length) { form.elements[bad[0]].focus(); return; }

    try { localStorage.setItem(STORE, JSON.stringify(d)); } catch (e2) { }
    sendLead(d, "step1");

    form.style.display = "none";
    calWrap.classList.add("show");
    fs1.classList.remove("on"); fs1.classList.add("done");
    fs2.classList.add("on");
    document.getElementById("cal-hello").textContent = "Thanks, " + d.name.split(" ")[0] + " — pick a time that works for you.";
    loadCal(d);
    document.getElementById("funnel").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.getElementById("cal-back").addEventListener("click", function () {
    calWrap.classList.remove("show");
    form.style.display = "";
    fs2.classList.remove("on");
    fs1.classList.remove("done"); fs1.classList.add("on");
  });
})();
