// TinyCloud Drive: one page. The address (#drive/folder/) says where you are, so Back and reload work.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var state = { drive: "applications", prefix: "", q: "" }, drives = [], seq = 0;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // Every answer is worked out in this page from the owner's TinyCloud (drive.bundle.js); a sign-in that ended shows
  // the sign-in screen again.
  function api(path) {
    return window.TinyDrive.request(path).catch(function (e) { if (e && e.signin) showSignIn(e.message); throw e; });
  }
  function showSignIn(note) {
    $("signin").hidden = false;
    document.querySelector(".shell").hidden = true;
    $("searchform").hidden = true;
    $("signin-note").textContent = note || "";
    $("signin-btn").disabled = false;
  }
  function q(o) { return Object.keys(o).map(function (k) { return k + "=" + encodeURIComponent(o[k]); }).join("&"); }
  function human(n) {
    if (n == null) return "—";
    if (n < 1024) return n + " B";
    if (n < 1048576) return Math.round(n / 1024) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  }
  function when(s) {
    if (!s) return "—";
    var d = new Date(s);
    if (isNaN(d)) return "—";
    var now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString([], d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { year: "numeric", month: "short", day: "numeric" });
  }

  // ---- where you are
  function fromHash() {
    var h = decodeURIComponent(location.hash.replace(/^#/, ""));
    var i = h.indexOf("/");
    var d = i < 0 ? h : h.slice(0, i);
    state.drive = drives.some(function (x) { return x.id === d; }) ? d : "applications";
    state.prefix = i < 0 ? "" : h.slice(i + 1);
    state.q = "";
    $("q").value = "";
  }
  function go(drive, prefix) {
    var h = "#" + encodeURIComponent(drive) + "/" + prefix.split("/").map(encodeURIComponent).join("/");
    if (location.hash === h) load(); else location.hash = h;
  }

  function drawDrives() {
    $("drives").innerHTML = drives.map(function (d) {
      return '<button type="button" data-drive="' + esc(d.id) + '" aria-current="' + (d.id === state.drive) + '"><span>' + esc(d.icon) + "</span>" + esc(d.name) + "</button>";
    }).join("");
  }

  function rowHtml(it) {
    var sub = it.kind === "folder" ? it.count + (it.count === 1 ? " item" : " items") + (it.name !== it.id ? " · " + it.id : "")
      : [it.title ? it.name : "", it.where || ""].filter(Boolean).join(" · ");
    return '<li><button type="button" class="row" data-kind="' + it.kind + '" data-path="' + esc(it.path) + '">' +
      '<span class="ic" aria-hidden="true">' + esc(it.icon) + "</span>" +
      '<span class="nm"><b>' + esc(it.title || it.name) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" +
      '<span class="c-date">' + esc(when(it.modified)) + "</span>" +
      '<span class="c-size">' + (it.kind === "folder" ? (it.size ? human(it.size) + "+" : "—") : human(it.size)) + "</span></button></li>";
  }

  // Records are read in the background for their date, size and title: while some are, the page asks again (quietly)
  var again = null, tries = 0, canAdd = false;
  function load(quiet) {
    var my = ++seq;
    clearTimeout(again);
    if (!quiet) tries = 0;
    drawDrives();
    if (!quiet) {
      $("list").innerHTML = "";
      $("status").textContent = "Loading…";
      // name the drive at once: if it can't be read, the place shown is still the one that was asked for
      if (!state.q && !state.prefix) $("crumbs").innerHTML = '<li><button type="button" data-prefix="">' + esc(nameOf(state.drive)) + "</button></li>";
    }
    var path = state.q ? "api/search?" + q({ drive: state.drive, q: state.q }) : "api/list?" + q({ drive: state.drive, prefix: state.prefix });
    api(path).then(function (j) {
      if (my !== seq) return;
      if (state.q) {
        $("crumbs").innerHTML = '<li><button type="button" data-prefix="">' + esc(nameOf(state.drive)) + '</button></li><li><button type="button" disabled>Search: ' + esc(state.q) + "</button></li>";
      } else {
        $("crumbs").innerHTML = j.crumbs.map(function (c) { return '<li><button type="button" data-prefix="' + esc(c[1]) + '">' + esc(c[0]) + "</button></li>"; }).join("");
      }
      $("accessbtn").hidden = !!state.q;
      // My files takes new files and folders; Apps and Agents are other programs' records and stay read only
      canAdd = !!j.canAdd && !state.q;
      $("uploadbtn").hidden = $("folderbtn").hidden = !canAdd;
      $("readonly").textContent = canAdd ? "You can add files and folders here. TinyDrive can't change or delete what is already here."
        : "Read only. TinyDrive can't change or delete anything.";
      $("list").innerHTML = j.items.map(rowHtml).join("");
      $("status").textContent = j.items.length ? (j.more ? "Showing the first 200 matches." : j.reading ? "Reading " + j.reading + " records for their dates and titles…" : "")
        : state.q ? "Nothing matches." : "This folder is empty.";
      if (j.reading && tries++ < 20) again = setTimeout(function () { if (my === seq) load(true); }, 2500);
      document.title = (state.q ? "Search" : j.crumbs[j.crumbs.length - 1][0]) + " · TinyCloud Drive";
    }, function (e) { if (my === seq) problem(e); });
  }
  // Inside One a drive can be refused ("Not now" on One's card) or its access can end: say so, and offer to ask again.
  function problem(e) {
    $("status").textContent = e.message;
    if (!e || !e.embed || e.revoked) return;
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "Ask again";
    b.addEventListener("click", function () { load(); });
    $("status").appendChild(b);
  }
  function nameOf(id) { var d = drives.filter(function (x) { return x.id === id; })[0]; return d ? d.name : id; }

  // ---- the sheet: a record's preview, or who has access
  function openSheet(title, sub, html) {
    $("sheet-title").textContent = title;
    $("sheet-sub").textContent = sub || "";
    $("sheet-body").innerHTML = html;
    $("sheet").hidden = false;
    $("sheet").querySelector(".panel header button").focus();
  }
  function closeSheet() { $("sheet").hidden = true; }

  function card(v, depth) {
    if (v === null || v === undefined) return '<span class="dim">—</span>';
    if (Array.isArray(v)) {
      if (!v.length) return "(none)";
      if (v.every(function (x) { return x === null || typeof x !== "object"; })) return esc(v.join(", "));
      var inner = v.map(function (x, i) { return "<dt>" + (i + 1) + "</dt><dd>" + card(x, depth + 1) + "</dd>"; }).join("");
      return depth > 1 ? "<details><summary>" + v.length + " items</summary><dl class=\"kv\">" + inner + "</dl></details>" : '<dl class="kv">' + inner + "</dl>";
    }
    if (typeof v === "object") {
      var keys = Object.keys(v);
      var body = keys.map(function (k) { return "<dt>" + esc(label(k)) + "</dt><dd>" + card(v[k], depth + 1) + "</dd>"; }).join("");
      return depth > 1 ? "<details><summary>" + keys.length + " fields</summary><dl class=\"kv\">" + body + "</dl></details>" : '<dl class="kv">' + body + "</dl>";
    }
    if (typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v)) return esc(new Date(v).toLocaleString()) + ' <small class="dim">' + esc(v) + "</small>";
    if (typeof v === "string" && v.length > 280) return "<details><summary>" + esc(v.slice(0, 140)) + "…</summary>" + esc(v) + "</details>";
    return esc(v);
  }
  function label(k) { return k.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, function (c) { return c.toUpperCase(); }); }

  function md(text) {             // a small, safe Markdown: headings, lists, code, bold, italic, links as text
    var out = [], code = false, buf = [];
    text.split("\n").forEach(function (line) {
      if (/^```/.test(line)) { if (code) { out.push("<pre>" + esc(buf.join("\n")) + "</pre>"); buf = []; } code = !code; return; }
      if (code) { buf.push(line); return; }
      var h = /^(#{1,3})\s+(.*)$/.exec(line);
      if (h) { out.push("<h" + h[1].length + ">" + inline(h[2]) + "</h" + h[1].length + ">"); return; }
      var li = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
      if (li) { out.push("<li>" + inline(li[1]) + "</li>"); return; }
      out.push(line.trim() ? "<p>" + inline(line) + "</p>" : "");
    });
    if (code) out.push("<pre>" + esc(buf.join("\n")) + "</pre>");
    return '<div class="md">' + out.join("").replace(/(<li>.*?<\/li>)+/g, function (m) { return "<ul>" + m + "</ul>"; }) + "</div>";
  }
  function inline(s) {
    return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 <small>($2)</small>");
  }

  function openFile(key) {
    openSheet(key.split("/").pop(), "Loading…", "");
    api("api/file?" + q({ drive: state.drive, key: key })).then(function (f) {
      var sub = [nameOf(state.drive) + " / " + key, when(f.modified), human(f.size), f.type].filter(function (x) { return x && x !== "—"; }).join(" · ");
      var html;
      if (f.kind === "image") html = '<img src="' + esc(f.url) + '" alt="' + esc(f.name) + '">';
      else if (f.kind === "json") html = card(f.value, 1) + '<details><summary>Raw JSON</summary><pre class="raw">' + esc(JSON.stringify(f.value, null, 2)) + "</pre></details>";
      else if (f.kind === "markdown") html = md(f.text) + (f.cut ? '<p class="note">Only the first 512 KB is shown.</p>' : "");
      else if (f.kind === "text") html = '<pre class="raw">' + esc(f.text) + "</pre>" + (f.cut ? '<p class="note">Only the first 512 KB is shown.</p>' : "");
      else html = '<p class="note">This record is not text or a picture, so there is no preview.</p>';
      html += '<p><button type="button" class="pill" id="dlbtn">Download</button> <span id="dlnote" class="note" role="status"></span></p>';
      openSheet(f.title || f.name, sub, html);
      $("dlbtn").addEventListener("click", function () { saveFile(key); });
    }, function (e) { openSheet(key.split("/").pop(), "", '<p class="note">' + esc(e.message) + "</p>"); });
  }

  function openAccess() {
    var where = state.prefix ? state.prefix : "the whole " + nameOf(state.drive) + " drive";
    openSheet("Who has access", nameOf(state.drive) + (state.prefix ? " / " + state.prefix : ""), '<p class="note">Loading…</p>');
    api("api/access?" + q({ drive: state.drive, prefix: state.prefix })).then(function (j) {
      var html = '<div class="grant"><b>You (owner)</b><div class="can"><span class="tag">everything</span></div><small class="dim">Your passkey on OpenKey</small></div>';
      html += j.rows.map(function (r) {
        return '<div class="grant"><b>' + esc(r.who) + "</b>" +
          '<div class="can">' + r.can.map(function (c) { return '<span class="tag' + (c === "read" ? "" : " w") + '">' + esc(c) + "</span>"; }).join("") +
          '<span class="tag">' + esc(r.via) + "</span></div>" +
          "<small>" + (r.inside ? "Only part of this folder: " : "Covers: ") + esc(r.scope) + " · until " + esc(r.until ? new Date(r.until).toLocaleString() : "no end date") + "</small>" +
          '<br><small class="dim">' + esc(r.did) + "</small></div>";
      }).join("");
      if (!j.rows.length) html += '<p class="note">No agent or app has an active grant here. Only you can reach ' + esc(where) + ".</p>";
      html += '<p class="note"><b>What TinyDrive can\u2019t tell yet:</b></p><ul class="note">' + j.missing.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul>";
      $("sheet-body").innerHTML = html;
    }, function (e) {
      var html = '<p class="note">' + esc(e.message) + "</p>";
      // Inside One: the same place in TinyDrive's own tab, where its own sign-in can list the grants
      if (e && e.ownTab) html += '<p class="note">Open TinyDrive in its own tab and sign in there to see it.</p>' +
        '<p><a class="pill" target="_blank" rel="noopener" href="' + esc(location.origin + location.pathname + location.hash) + '">Open TinyDrive in its own tab</a></p>';
      $("sheet-body").innerHTML = html;
    });
  }

  // ---- a file, saved on this device
  function saveFile(key) {
    var b = $("dlbtn"), note = $("dlnote");
    b.disabled = true;
    note.textContent = "Getting the file…";
    window.TinyDrive.download(state.drive, key).then(function (f) {
      var a = document.createElement("a");
      a.href = f.url;
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(f.url); }, 60000);
      note.textContent = "Saved to your downloads.";
      b.disabled = false;
    }, function (e) { note.textContent = e.message; b.disabled = false; });
  }

  // ---- adding files and folders to My files
  // The access to add files is asked for once, when it is first needed. Inside TinyCloud One, One asks on its own
  // card. On TinyDrive's own page it is one more OpenKey approval, started by a tap (a passkey needs one).
  function withUploads(then) {
    if (window.TinyDrive.canUpload()) return then();
    if (window.TinyDrive.embedded()) {
      upnote("Waiting for your OK in TinyCloud One…");
      return window.TinyDrive.allowUploads().then(function () { upnote(""); then(); }, function (e) { upnote(e.message); });
    }
    openSheet("Allow uploads", "My files",
      '<p class="note">To add files, TinyDrive needs one more approval in OpenKey. It can then <b>add</b> files and folders to My files. It still can\u2019t delete anything, and Apps and Agents stay read only.</p>' +
      '<p><button type="button" class="go" id="allowbtn">Allow uploads</button> <span id="allownote" class="note" role="status"></span></p>');
    $("allowbtn").addEventListener("click", function () {
      $("allowbtn").disabled = true;
      window.TinyDrive.allowUploads(function (t) { $("allownote").textContent = t; }).then(function () { closeSheet(); then(); }, function (e) {
        $("allowbtn").disabled = false;
        var m = String((e && e.message) || "");
        $("allownote").textContent = /reject|denied|cancel/i.test(m) ? "Not approved. Nothing was added." : (m || "It didn\u2019t finish.");
      });
    });
  }

  // What an upload says, on its own line above the list (the list's own line changes as it loads)
  function upnote(text) { $("upnote").textContent = text || ""; $("upnote").hidden = !text; }

  function uploadFiles(files) {
    var list = Array.prototype.slice.call(files || []), prefix = state.prefix, done = 0, renamed = [], failed = [];
    if (!list.length) return;
    function next(i) {
      if (i >= list.length) {
        var said = done ? "Added " + done + (done === 1 ? " file" : " files") + "." : "";
        if (renamed.length) said += " Kept both: " + renamed.join(", ") + ".";
        if (failed.length) said += " Not added: " + failed.join(" ");
        upnote(said.trim());
        if (prefix === state.prefix && state.drive === window.TinyDrive.filesDrive) load();
        return;
      }
      window.TinyDrive.upload(prefix, list[i], function (t) { upnote((list.length > 1 ? (i + 1) + " of " + list.length + ": " : "") + t); })
        .then(function (r) { done++; if (r.renamed) renamed.push(r.name); next(i + 1); },
              function (e) { failed.push(e.message); next(i + 1); });
    }
    next(0);
  }

  function askFolder() {
    openSheet("New folder", nameOf(state.drive) + (state.prefix ? " / " + state.prefix : ""),
      '<form id="folderform" class="sheetform"><input id="foldername" type="text" maxlength="180" placeholder="Folder name" autocomplete="off" enterkeyhint="done">' +
      '<button type="submit" class="go">Create</button></form><p id="foldernote" class="note" role="status"></p>');
    $("foldername").focus();
    $("folderform").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("foldername").value;
      $("foldernote").textContent = "Creating…";
      window.TinyDrive.newFolder(state.prefix, name).then(function () { closeSheet(); load(); }, function (err) { $("foldernote").textContent = err.message; });
    });
  }

  $("uploadbtn").addEventListener("click", function () { withUploads(function () { $("filepick").click(); }); });
  $("filepick").addEventListener("change", function () { var f = $("filepick").files; uploadFiles(f); $("filepick").value = ""; });
  $("folderbtn").addEventListener("click", function () { withUploads(askFolder); });

  // Drop files on the list. A dropped folder has no bytes to read here, so it is named and left out.
  var main = document.querySelector("main");
  function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0; }
  main.addEventListener("dragover", function (e) { if (!hasFiles(e)) return; e.preventDefault(); main.classList.toggle("dropping", canAdd); });
  main.addEventListener("dragleave", function (e) { if (e.target === main) main.classList.remove("dropping"); });
  main.addEventListener("drop", function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    main.classList.remove("dropping");
    if (!canAdd) { upnote("Files go to My files. Open My files, then drop them there."); return; }
    var files = [], folders = 0, items = e.dataTransfer.items || [];
    for (var i = 0; i < e.dataTransfer.files.length; i++) {
      var entry = items[i] && items[i].webkitGetAsEntry ? items[i].webkitGetAsEntry() : null;
      if (entry && entry.isDirectory) folders++; else files.push(e.dataTransfer.files[i]);
    }
    if (!files.length) { upnote("A folder can\u2019t be dropped yet. Make the folder here, then drop its files in it."); return; }
    withUploads(function () { uploadFiles(files); });
  });

  // ---- events
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-drive],[data-prefix],[data-kind],[data-close]");
    if (!t) return;
    if (t.dataset.close !== undefined) return closeSheet();
    if (t.dataset.drive) return go(t.dataset.drive, "");
    if (t.dataset.prefix !== undefined) return go(state.drive, t.dataset.prefix);
    if (t.dataset.kind === "folder") return go(state.drive, t.dataset.path);
    if (t.dataset.kind === "file") return openFile(t.dataset.path);
  });
  $("accessbtn").addEventListener("click", openAccess);
  $("home").addEventListener("click", function (e) { e.preventDefault(); go(state.drive, ""); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("sheet").hidden) closeSheet(); });
  $("searchform").addEventListener("submit", function (e) {
    e.preventDefault();
    state.q = $("q").value.trim();
    if (!state.q) return go(state.drive, state.prefix);
    load();
  });
  window.addEventListener("hashchange", function () { closeSheet(); upnote(""); fromHash(); load(); });

  function start() {
    api("api/drives").then(function (j) {
      drives = j.drives;
      $("demo").hidden = !j.demo;
      $("signin").hidden = true;
      document.querySelector(".shell").hidden = false;
      $("searchform").hidden = false;
      fromHash();
      load();
    }, function (e) { $("status").textContent = e.message; });
  }
  $("signin-btn").addEventListener("click", function () {
    $("signin-btn").disabled = true;
    window.TinyDrive.signIn(function (t) { $("signin-note").textContent = t; }).then(start, function (e) {
      $("signin-btn").disabled = false;
      var m = String((e && e.message) || "");
      $("signin-note").textContent = /reject|denied|cancel/i.test(m) ? "Not approved. Tap Sign in to try again." : (m || "Sign-in didn't finish.") + " Tap Sign in to try again.";
    });
  });
  $("install-btn").addEventListener("click", function () {
    var b = $("install-btn");
    b.disabled = true;
    window.TinyDrive.install(function (t) { $("install-status").textContent = t; }).then(function (r) {
      $("install-status").textContent = "Installed: " + r.files + " files (" + (r.bytes / 1048576).toFixed(1) + " MB) in your Apps space, folder xyz.tinycloud.tinydrive, and TinyDrive is in your list of apps.";
      b.textContent = "Installed";
    }, function (e) {
      b.disabled = false;
      var m = String((e && e.message) || "");
      $("install-status").textContent = /reject|denied|cancel/i.test(m) ? "Not approved. Nothing was stored." : "The install didn't finish: " + m + " Tap to try again.";
    });
  });

  // ---- inside TinyCloud One: no sign-in screen. One hands over the access; the page waits for it, then opens.
  function waitInOne(note, retry) {
    $("signin").hidden = true;
    document.querySelector(".shell").hidden = true;
    $("searchform").hidden = true;
    $("onewait").hidden = false;
    $("onewait-note").textContent = note;
    $("onewait-btn").hidden = !retry;
  }
  function startInOne() {
    waitInOne("Opening your TinyCloud…", false);
    window.TinyDrive.startEmbedded(
      function (theme) { document.documentElement.dataset.theme = theme; },
      function () { closeSheet(); waitInOne("TinyCloud One closed this session. Open Drive again from TinyCloud One.", false); }
    ).then(function () { $("onewait").hidden = true; start(); }, function (e) {
      waitInOne(e && e.silent ? "TinyCloud One didn't answer." : (e && e.message) || "TinyDrive couldn't open inside TinyCloud One.", !(e && e.revoked));
    });
  }
  $("onewait-btn").addEventListener("click", startInOne);

  if (window.TinyDrive.embedded()) {
    document.documentElement.classList.add("in-one");
    startInOne();
  } else showSignIn("");
})();
