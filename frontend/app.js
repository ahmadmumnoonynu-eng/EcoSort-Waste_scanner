"use strict";

const $ = (id) => document.getElementById(id);

const icons = {
  scan: "M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4m2-3h14",
  history: "M3 12a9 9 0 1 0 2-6M3 3v5h5m4-1v5l3 2",
  bars: "M4 20V10h3v10zm7 0V4h3v16zm7 0v-7h3v7z",
  model: "M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0",
  upload: "M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4",
  camera: "M4 7h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  replace: "M3 7h17l-4-4M21 17H4l4 4",
  close: "M5 5l14 14M5 19 19 5",
  shield: "M12 3 4 6v5q0 6 8 10 8-4 8-10V6L12 3Zm-4 9 3 3 5-6",
  external: "M14 4h6v6m0-6L9 15m1-10H5q-1 0-1 1v13q0 1 1 1h13q1 0 1-1v-5",
  cpu: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  paper: "M5 3h9l5 5v13H5zM14 3v6h5M9 12h6m-6 4h4",
  plastic: "M10 2h4v3h-4zM10 5v2L7 11v9l1 1h8l1-1v-9l-3-4V5M7 12h10m-10 5h10",
  metal: "M7 6v12c0 4 10 4 10 0V6M7 6c0-4 10-4 10 0s-10 4-10 0ZM7 16c0 4 10 4 10 0M11 6h2",
  glass: "M6 3h12l1 6a7 6 0 1 1-14 0zM12 15v6m-4 0h8M6 8h12",
  leaf: "M4 15C2 6 14 7 20 3c1 12-4 18-13 15M3 21l11-11",
  other: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1",
};

function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[name] +
    '"/></svg>'
  );
}

document.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon)));

// One entry per model label: name, bin, tile. The tile looks the same as the first EcoSort build.
const MATERIALS = {
  can: ["Can", "Metal recycling", "metal"],
  glass: ["Glass", "Glass recycling", "glass"],
  organic: ["Organic waste", "Food waste", "leaf"],
  other: ["Other / unknown", "General waste", "other"],
  paper: ["Paper", "Paper recycling", "paper"],
  plastic_bottle: ["Plastic bottle", "Plastic recycling", "plastic"],
  plastic_other: ["Other plastic", "Plastic recycling, check the mark", "plastic"],
};

const name = (label) => (MATERIALS[label] ? MATERIALS[label][0] : label);
const percent = (x) => (x * 100).toFixed(0) + "%";
const count = (n) => n + (n === 1 ? " scan" : " scans");

let file = null;
let current = null;
let page = 1;
let timer;

const MAX_BYTES = 8 * 1024 * 1024;

function notify(message) {
  clearTimeout(timer);
  $("toast").textContent = message;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 4000);
}

/* ---------- theme and health ---------- */

const root = document.documentElement;

function paintTheme() {
  const dark = root.dataset.mode === "dark";
  $("theme").innerHTML = icon(dark ? "sun" : "moon");
  $("theme").title = dark ? "Switch to light theme" : "Switch to dark theme";
}

if (localStorage.getItem("ecosort-theme") === "dark") root.dataset.mode = "dark";
paintTheme();

$("theme").addEventListener("click", () => {
  root.dataset.mode = root.dataset.mode === "dark" ? "light" : "dark";
  localStorage.setItem("ecosort-theme", root.dataset.mode);
  paintTheme();
});

async function health() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) throw new Error("bad status");
    $("connection").textContent = "Online";
    $("connection").classList.add("ok");
  } catch (error) {
    // The containers may still be starting, so try again in a few seconds.
    $("connection").textContent = "Offline";
    $("connection").classList.remove("ok");
    setTimeout(health, 5000);
  }
}

/* ---------- pages ---------- */

function showPage() {
  const target = location.hash.slice(1) || "scan";
  document.querySelectorAll(".page").forEach((section) => {
    section.hidden = section.id !== target;
  });
  document.querySelectorAll("nav a").forEach((link) => {
    if (link.dataset.page === target) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (target === "history") loadHistory();
  if (target === "stats") loadStats();
  if (target === "model") loadModel();
}

window.addEventListener("hashchange", showPage);

/* ---------- photo ---------- */

function showPhoto(chosen) {
  if (chosen.type && !chosen.type.startsWith("image/")) {
    notify("That file is not an image.");
    return;
  }
  if (chosen.size > MAX_BYTES) {
    notify("Please use a photo smaller than 8 MB.");
    return;
  }
  file = chosen;
  current = null;
  $("preview").src = URL.createObjectURL(chosen);
  $("photoName").textContent = chosen.name;
  $("photoTools").hidden = false;
  $("empty").hidden = true;
  $("picture").hidden = false;
  $("submitArea").hidden = false;
  $("classify").disabled = false;
  $("inputCard").classList.add("loaded");
  $("result").hidden = true;
}

function clearPhoto() {
  file = null;
  current = null;
  $("preview").removeAttribute("src");
  $("photoTools").hidden = true;
  $("empty").hidden = false;
  $("picture").hidden = true;
  $("submitArea").hidden = true;
  $("classify").disabled = true;
  $("inputCard").classList.remove("loaded");
  $("result").hidden = true;
}

$("browse").addEventListener("click", () => $("picker").click());
$("camera").addEventListener("click", () => $("capture").click());
$("replace").addEventListener("click", () => $("picker").click());
$("clear").addEventListener("click", clearPhoto);

["picker", "capture"].forEach((id) => {
  $(id).addEventListener("change", (event) => {
    if (event.target.files[0]) showPhoto(event.target.files[0]);
    event.target.value = "";
  });
});

const drop = $("drop");

drop.addEventListener("dragover", (event) => {
  event.preventDefault();
  drop.classList.add("over");
});

drop.addEventListener("dragleave", () => drop.classList.remove("over"));

drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("over");
  const dropped = event.dataTransfer.files[0];
  if (dropped) showPhoto(dropped);
});

document.querySelectorAll("[data-sample]").forEach((button) => {
  button.addEventListener("click", async () => {
    const response = await fetch("photos/" + button.dataset.sample);
    const blob = await response.blob();
    showPhoto(new File([blob], button.dataset.sample, { type: blob.type }));
    location.hash = "scan";
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

/* ---------- classify ---------- */

$("classify").addEventListener("click", async () => {
  if (!file) return;
  const button = $("classify");
  button.disabled = true;
  button.innerHTML = "Reading the photo...";

  const body = new FormData();
  body.append("file", file);

  try {
    const response = await fetch("/api/scans", { method: "POST", body });
    const data = await response.json();
    if (!response.ok) {
      notify(data.detail || "The server could not read this photo.");
      return;
    }
    current = data;
    showResult(data);
  } catch (error) {
    notify("The server is not reachable.");
  } finally {
    button.disabled = false;
    button.innerHTML = icon("scan") + "Classify item";
  }
});

function bar(label, share, text) {
  return (
    '<div class="candidate"><div class="row"><span>' +
    name(label) +
    "</span><b>" +
    text +
    '</b></div><div class="track"><span style="width:' +
    Math.round(share * 100) +
    '%"></span></div></div>'
  );
}

function candidate(label, score) {
  return bar(label, score, percent(score));
}

function showResult(row) {
  const tile = MATERIALS[row.predicted][2];
  $("result").hidden = false;
  $("resultState").textContent = row.needs_review ? "Needs review" : "Saved";
  $("resultState").className = row.needs_review ? "pill check" : "pill";
  $("answer").textContent = name(row.predicted);
  $("binline").innerHTML =
    '<span class="tile tile-' + tile + '">' + icon(tile) + "</span> Bin: " + MATERIALS[row.predicted][1];
  $("topScore").textContent = percent(row.score) + " confidence";
  $("candidates").innerHTML = row.top3.map((item) => candidate(item.label, item.score)).join("");
  $("feedback").value = row.feedback || row.predicted;
  $("saved").textContent = row.feedback ? "Saved answer: " + name(row.feedback) : "";
}

$("save").addEventListener("click", async () => {
  if (!current) return;
  const answer = $("feedback").value;
  const response = await fetch("/api/scans/" + current.id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ feedback: answer }),
  });
  if (!response.ok) {
    $("saved").textContent = "Could not save the answer.";
    return;
  }
  current = await response.json();
  $("saved").textContent =
    answer === current.predicted
      ? "Saved. The model was right."
      : "Saved. Corrected to " + name(answer) + ".";
});

/* ---------- history ---------- */

function status(row) {
  if (!row.feedback) return row.needs_review ? "Needs review" : "No answer yet";
  return row.feedback === row.predicted ? "Confirmed" : "Corrected to " + name(row.feedback);
}

async function loadHistory() {
  let data;
  try {
    data = await (await fetch("/api/scans?page=" + page)).json();
  } catch (error) {
    notify("The server is not reachable.");
    return;
  }
  $("logs").innerHTML = data.items.length
    ? data.items
        .map(
          (row) =>
            "<tr><td>" +
            row.id +
            "</td><td>" +
            row.created_at +
            "</td><td>" +
            name(row.predicted) +
            "</td><td>" +
            percent(row.score) +
            "</td><td>" +
            status(row) +
            '</td><td><button class="link danger" data-delete="' +
            row.id +
            '">Delete</button></td></tr>'
        )
        .join("")
    : '<tr><td colspan="6" class="muted">No scans yet.</td></tr>';

  $("logs").querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => removeScan(Number(button.dataset.delete)));
  });
  $("recordCount").textContent = count(data.total);
  $("pageNo").textContent = "Page " + data.page;
  $("previous").disabled = data.page <= 1;
  $("next").disabled = data.page * data.per_page >= data.total;
}

async function removeScan(id) {
  if (!confirm("Delete scan " + id + "?")) return;
  await fetch("/api/scans/" + id, { method: "DELETE" });
  if (current && current.id === id) clearPhoto();
  loadHistory();
}

$("previous").addEventListener("click", () => {
  page = Math.max(1, page - 1);
  loadHistory();
});

$("next").addEventListener("click", () => {
  page += 1;
  loadHistory();
});

/* ---------- stats ---------- */

function box(value, caption) {
  return '<article class="panel"><p>' + caption + "</p><b>" + value + "</b></article>";
}

async function loadStats() {
  let data;
  try {
    data = await (await fetch("/api/stats")).json();
  } catch (error) {
    notify("The server is not reachable.");
    return;
  }
  const labels = Object.keys(MATERIALS);
  const bars = labels
    .map((label) => {
      const count = data.by_material[label] || 0;
      const share = data.total ? count / data.total : 0;
      return bar(label, share, String(count));
    })
    .join("");

  $("statsBody").innerHTML =
    '<div class="metricgrid">' +
    box(data.total, "scans saved") +
    box(data.waiting, "waiting for a person") +
    box(data.reviewed, "answered by a person") +
    box(data.corrected, "corrected") +
    "</div>" +
    '<article class="panel"><div class="panelhead"><h2>Guessed materials</h2>' +
    '<span class="subtle">' + count(data.total) + "</span></div>" +
    bars +
    "</article>";
}

$("refresh").addEventListener("click", loadStats);

/* ---------- model ---------- */

async function loadModel() {
  try {
    const data = await (await fetch("/api/model")).json();
    $("modelLabels").innerHTML = data.labels
      .map((label) => {
        const tile = MATERIALS[label][2];
        return (
          '<div class="guideRow"><span class="tile tile-' +
          tile +
          '">' +
          icon(tile) +
          "</span>" +
          name(label) +
          "</div>"
        );
      })
      .join("");
    $("ruleText").innerHTML =
      "The scanner asks for a human answer when the best score is under <strong>" +
      Math.round(data.review_score * 100) +
      "%</strong> or the answer is <strong>Other</strong>. A high score can still be wrong, so the " +
      "Hard case sample exists. Human answers are stored in their own column and never change the model.";
    $("rulePill").textContent = Math.round(data.review_score * 100) + "% rule";
  } catch (error) {
    // Same as the health dot: the backend may still be starting.
    $("modeNote").textContent = "Server not reachable";
    setTimeout(loadModel, 5000);
  }
}

/* ---------- start ---------- */

// Fill the guide, the review select and the sample rows from the same table.
$("materials").innerHTML = Object.keys(MATERIALS)
  .map((label) => {
    const tile = MATERIALS[label][2];
    return (
      '<div class="guideRow" title="' +
      MATERIALS[label][1] +
      '"><span class="tile tile-' +
      tile +
      '">' +
      icon(tile) +
      "</span>" +
      name(label) +
      "</div>"
    );
  })
  .join("");

$("feedback").innerHTML = Object.keys(MATERIALS)
  .map((label) => '<option value="' + label + '">' + name(label) + "</option>")
  .join("");

$("modeIcon").innerHTML = icon("cpu");
health();
loadModel();
showPage();
