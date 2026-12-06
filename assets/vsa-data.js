/* === Vasai Sports Arena — Centralized Data & Service Layer (Frontend Mock, Supabase-Ready) === */
(function (global) {
  "use strict";

  var PREFIXES = { badminton: "vnb", turf: "vst", gaming: "vgz" };
  var CH_NAME = "vsa_sync_bus";
  var channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CH_NAME) : null;

  function pref(facility) {
    return PREFIXES[facility] || "vsa";
  }

  function readStore(key, fallback) {
    try {
      var raw = global.localStorage ? global.localStorage.getItem(key) : null;
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStore(key, val) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function notifyChange(topic, facility) {
    try {
      if (channel) channel.postMessage({ topic: topic, facility: facility, ts: Date.now() });
    } catch (e) {}
    try {
      if (typeof global.dispatchEvent === "function" && typeof CustomEvent === "function") {
        global.dispatchEvent(new CustomEvent("vsa:data", { detail: { topic: topic, facility: facility } }));
      }
    } catch (e) {}
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /* -------------------- 1. CENTRALIZED PRICING SERVICE -------------------- */
  var DEFAULT_PRICES = {
    badminton: { 1: 400, 2: 400 },
    turf: { 1: 800, 2: 800, 3: 800 },
    gaming: {
      pc: { 0.25: 15, 0.5: 30, 1: 50, 2: 70, 3: 100 },
      sim: { 0.25: 50, 0.5: 100, 1: 170 },
      vr: { 0.25: 70, 0.5: 120, 1: 180 },
      ps: {
        1: { 0.25: 40, 0.5: 80, 1: 120, 2: 180 },
        2: { 0.25: 50, 0.5: 100, 1: 180, 2: 300 },
        3: { 0.25: 80, 0.5: 150, 1: 260, 2: 350 },
        4: { 0.25: 120, 0.5: 200, 1: 300, 2: 500 }
      },
      coupleHourly: 100
    }
  };

  var pricingService = {
    getDefaults: function (facility) {
      return clone(DEFAULT_PRICES[facility] || {});
    },
    getPrices: function (facility) {
      var def = this.getDefaults(facility);
      var saved = readStore(pref(facility) + "_prices", null);
      if (!saved || typeof saved !== "object") return def;
      if (facility === "badminton") {
        return {
          1: (+saved[1] > 0) ? Math.round(+saved[1]) : def[1],
          2: (+saved[2] > 0) ? Math.round(+saved[2]) : def[2]
        };
      }
      if (facility === "turf") {
        return {
          1: (+saved[1] > 0) ? Math.round(+saved[1]) : def[1],
          2: (+saved[2] > 0) ? Math.round(+saved[2]) : def[2],
          3: (+saved[3] > 0) ? Math.round(+saved[3]) : def[3]
        };
      }
      if (facility === "gaming") {
        ["pc", "sim", "vr"].forEach(function (cat) {
          if (saved[cat]) {
            Object.keys(def[cat]).forEach(function (k) {
              if (+saved[cat][k] > 0) def[cat][k] = Math.round(+saved[cat][k]);
            });
          }
        });
        if (saved.ps) {
          [1, 2, 3, 4].forEach(function (pl) {
            if (saved.ps[pl]) {
              Object.keys(def.ps[pl]).forEach(function (k) {
                if (+saved.ps[pl][k] > 0) def.ps[pl][k] = Math.round(+saved.ps[pl][k]);
              });
            }
          });
        }
        if (+saved.coupleHourly > 0) def.coupleHourly = Math.round(+saved.coupleHourly);
        return def;
      }
      return def;
    },
    savePrices: function (facility, payload) {
      if (!payload || typeof payload !== "object") {
        return { ok: false, error: "Invalid price data." };
      }
      if (facility === "badminton") {
        var c1 = Math.round(+payload[1]), c2 = Math.round(+payload[2]);
        if (!(c1 > 0) || !(c2 > 0)) return { ok: false, error: "All court prices must be greater than ₹0." };
        writeStore(pref(facility) + "_prices", { 1: c1, 2: c2 });
        notifyChange("prices", facility);
        return { ok: true, data: { 1: c1, 2: c2 } };
      }
      if (facility === "turf") {
        var t1 = Math.round(+payload[1]), t2 = Math.round(+payload[2]), t3 = Math.round(+payload[3]);
        if (!(t1 > 0) || !(t2 > 0) || !(t3 > 0)) return { ok: false, error: "All turf prices must be greater than ₹0." };
        writeStore(pref(facility) + "_prices", { 1: t1, 2: t2, 3: t3 });
        notifyChange("prices", facility);
        return { ok: true, data: { 1: t1, 2: t2, 3: t3 } };
      }
      if (facility === "gaming") {
        var clean = this.getDefaults("gaming");
        var cats = ["pc", "sim", "vr"];
        for (var i = 0; i < cats.length; i++) {
          var cat = cats[i], keys = Object.keys(clean[cat]);
          for (var j = 0; j < keys.length; j++) {
            var k = keys[j], v = Math.round(+(payload[cat] && payload[cat][k]));
            if (!(v > 0)) return { ok: false, error: "All " + cat.toUpperCase() + " prices must be greater than ₹0." };
            clean[cat][k] = v;
          }
        }
        for (var pl = 1; pl <= 4; pl++) {
          var pkeys = Object.keys(clean.ps[pl]);
          for (var m = 0; m < pkeys.length; m++) {
            var pk = pkeys[m], pv = Math.round(+(payload.ps && payload.ps[pl] && payload.ps[pl][pk]));
            if (!(pv > 0)) return { ok: false, error: "All PlayStation " + pl + "P prices must be greater than ₹0." };
            clean.ps[pl][pk] = pv;
          }
        }
        if (payload.coupleHourly != null) {
          var cp = Math.round(+payload.coupleHourly);
          if (!(cp > 0)) return { ok: false, error: "Couple PS5 price must be greater than ₹0." };
          clean.coupleHourly = cp;
        }
        writeStore(pref(facility) + "_prices", clean);
        notifyChange("prices", facility);
        return { ok: true, data: clean };
      }
      return { ok: false, error: "Unknown facility." };
    },
    getMinRate: function (facility) {
      var p = this.getPrices(facility);
      if (facility === "badminton") return Math.min(p[1], p[2]);
      if (facility === "turf") return Math.min(p[1], p[2], p[3]);
      if (facility === "gaming") return Math.min(p.pc[0.25], p.sim[0.25], p.vr[0.25], p.ps[1][0.25]);
      return 0;
    },
    getGamingPriceTable: function () {
      var p = this.getPrices("gaming");
      return [
        ["PlayStation", "15 min · 30 min · 1 hr · 2 hr", [1, 2, 3, 4].map(function (pl) {
          return [pl + (pl > 1 ? " players" : " player"), p.ps[pl][0.25], p.ps[pl][0.5], p.ps[pl][1], p.ps[pl][2]];
        })],
        ["Racing simulator", "15 min · 30 min · 1 hr", [["", p.sim[0.25], p.sim[0.5], p.sim[1]]]],
        ["VR gaming", "15 min · 30 min · 1 hr", [["", p.vr[0.25], p.vr[0.5], p.vr[1]]]],
        ["PC gaming", "15 min · 30 min · 1 hr · 2 hr · 3 hr", [["", p.pc[0.25], p.pc[0.5], p.pc[1], p.pc[2], p.pc[3]]]]
      ];
    }
  };

  /* -------------------- 2. OFFER SERVICE -------------------- */
  var offerService = {
    list: function (facility) {
      var arr = readStore(pref(facility) + "_offers", []);
      return Array.isArray(arr) ? arr : [];
    },
    save: function (facility, item) {
      if (!item || !String(item.title || "").trim()) return { ok: false, error: "Please enter an offer name." };
      var rate = Math.round(+item.rate);
      if (!(rate > 0)) return { ok: false, error: "Please enter a valid price per hour." };
      if (!item.days || !item.days.length) return { ok: false, error: "Select at least one day." };
      if (item.to <= item.from) return { ok: false, error: "End time must be after start time." };
      if (!item.start || !item.end || item.end < item.start) return { ok: false, error: "Select valid start and end dates." };

      var list = this.list(facility);
      var id = item.id || ("O" + Date.now() + "_" + Math.floor(Math.random() * 1000));
      var record = Object.assign({}, item, { id: id, title: String(item.title).trim(), rate: rate });
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { idx = i; break; }
      }
      if (idx >= 0) list[idx] = record;
      else list.push(record);

      try {
        writeStore(pref(facility) + "_offers", list);
      } catch (e) {
        return { ok: false, error: "Could not save offer (storage full)." };
      }
      notifyChange("offers", facility);
      return { ok: true, data: list, item: record };
    },
    toggle: function (facility, id) {
      var list = this.list(facility);
      var found = false;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { list[i].on = !list[i].on; found = true; break; }
      }
      if (!found) return { ok: false, error: "Offer not found." };
      writeStore(pref(facility) + "_offers", list);
      notifyChange("offers", facility);
      return { ok: true, data: list };
    },
    remove: function (facility, id) {
      var list = this.list(facility);
      var next = list.filter(function (o) { return o.id !== id; });
      if (next.length === list.length) return { ok: false, error: "Offer not found." };
      writeStore(pref(facility) + "_offers", next);
      notifyChange("offers", facility);
      return { ok: true, data: next };
    }
  };

  /* -------------------- 3. BOOKING SERVICE -------------------- */
  var bookingService = {
    list: function (facility) {
      var arr = readStore(pref(facility) + "_bookings", []);
      return Array.isArray(arr) ? arr.filter(function (x) { return x && x.by !== "seed"; }) : [];
    },
    saveAll: function (facility, arr) {
      writeStore(pref(facility) + "_bookings", arr || []);
      notifyChange("bookings", facility);
      return { ok: true, data: arr || [] };
    }
  };

  /* -------------------- 4. TOURNAMENT SERVICE -------------------- */
  var tournamentService = {
    list: function (facility) {
      var arr = readStore(pref(facility) + "_tournaments", []);
      return Array.isArray(arr) ? arr : [];
    },
    saveAll: function (facility, arr) {
      writeStore(pref(facility) + "_tournaments", arr || []);
      notifyChange("tournaments", facility);
      return { ok: true, data: arr || [] };
    }
  };

  /* -------------------- 5. FUTURE SUPABASE AUTH & ADMIN INTERFACE -------------------- */
  var authService = {
    backendConnected: false,
    validateRegistration: function (data) {
      var name = String(data.name || "").trim();
      var mobile = String(data.mobile || "").trim();
      var email = String(data.email || "").trim();
      var pw = String(data.password || "");
      var cpw = String(data.confirmPassword || "");
      if (name.length < 2) return { ok: false, error: "Enter your full name." };
      if (!/^\d{10}$/.test(mobile)) return { ok: false, error: "Enter a valid 10-digit mobile number." };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
      if (pw.length < 8) return { ok: false, error: "Password must be at least 8 characters." };
      if (pw !== cpw) return { ok: false, error: "Passwords do not match." };
      return {
        ok: true,
        pendingBackend: true,
        message: "Validation passed. Owner/Admin provisioning via Supabase Auth will be enabled once the backend is connected (no passwords are stored locally)."
      };
    },
    validateLogin: function (data) {
      var email = String(data.email || "").trim();
      var pw = String(data.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
      if (!pw) return { ok: false, error: "Enter your password." };
      return {
        ok: true,
        pendingBackend: true,
        message: "Email/Password sign-in will authenticate against Supabase Auth once connected. Use Quick Local Access (PIN) for frontend preview."
      };
    },
    validatePasswordReset: function (email) {
      var em = String(email || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return { ok: false, error: "Enter your registered email address." };
      return {
        ok: true,
        pendingBackend: true,
        message: "Password recovery email will be sent via Supabase Auth once connected."
      };
    },
    validatePinSetup: function (len, pin, confirmPin) {
      var rx = len === 6 ? /^\d{6}$/ : /^\d{4}$/;
      if (!rx.test(String(pin || ""))) return { ok: false, error: "Enter a valid " + len + "-digit numeric PIN." };
      if (pin !== confirmPin) return { ok: false, error: "PINs do not match." };
      return {
        ok: true,
        pendingBackend: true,
        message: "Device-bound PIN setup validated. Encrypted PIN binding activates after Supabase Auth is connected (not stored in plaintext)."
      };
    }
  };

  var adminService = {
    getPasskeySupportInfo: function () {
      var supported = !!(global.PublicKeyCredential && global.navigator && global.navigator.credentials);
      return {
        webAuthnAvailable: supported,
        pendingBackend: true,
        message: supported
          ? "This device supports Fingerprint / Face Unlock (Passkeys). WebAuthn registration for multiple devices will be enabled after your final domain and Supabase backend are connected."
          : "Biometric Passkeys are not supported in this browser; Email & Password remains your primary login."
      };
    }
  };

  global.VSA = {
    pricingService: pricingService,
    offerService: offerService,
    bookingService: bookingService,
    tournamentService: tournamentService,
    authService: authService,
    adminService: adminService,
    onSync: function (cb) {
      if (channel) {
        channel.addEventListener("message", function (e) { cb(e.data); });
      }
      global.addEventListener("vsa:data", function (e) { cb(e.detail); });
      global.addEventListener("storage", function (e) { cb({ storageKey: e.key }); });
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
