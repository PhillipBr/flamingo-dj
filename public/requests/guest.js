"use strict";

const { categories, playlists, tracks } = window.flamingoCatalog;
const search = document.querySelector("#search");
const categoryNav = document.querySelector("#categories");
const playlistSelect = document.querySelector("#playlists");
const list = document.querySelector("#tracks");
const more = document.querySelector("#more");
const reset = document.querySelector("#reset");
const empty = document.querySelector("#empty");
const heading = document.querySelector("#heading");
const count = document.querySelector("#count");
const confirmation = document.querySelector("#confirmation");
const feedback = document.querySelector("#request-feedback");
const send = confirmation.querySelector('[value="send"]');
const cancel = confirmation.querySelector('[value="cancel"]');
const catalog = document.querySelector("#catalog");
const receipt = document.querySelector("#request-receipt");
const receiptTitle = document.querySelector("#receipt-title");
const receiptTrack = document.querySelector("#receipt-track");
const closePage = document.querySelector("#close-page");
const closeHint = document.querySelector("#close-hint");
closePage.addEventListener("click", () => {
  window.close();
  closeHint.hidden = false;
});
let selectedRequest;
let guestId;

function getGuestId() {
  if (!guestId) {
    try {
      guestId = localStorage.getItem("flamingo-guest-id") || crypto.randomUUID();
      localStorage.setItem("flamingo-guest-id", guestId);
    } catch {
      guestId ||= crypto.randomUUID();
    }
  }
  return guestId;
}

confirmation.addEventListener("cancel", (event) => {
  if (send.disabled) event.preventDefault();
});
confirmation.querySelector("form").addEventListener("submit", async (event) => {
  if (event.submitter !== send) return;
  event.preventDefault();
  if (!selectedRequest || send.disabled) return;
  send.disabled = true;
  cancel.disabled = true;
  feedback.textContent = "Sending…";
  try {
    const config = await fetch("./config.json", { signal: AbortSignal.timeout(10000) });
    if (!config.ok) throw new Error("Missing configuration");
    const { url, key } = await config.json();
    if (!url || !key) throw new Error("Missing configuration");
    const reply = await fetch(url.replace(/\/$/, "") + "/rest/v1/rpc/submit_dj_guest_request", {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_song_id: selectedRequest.id,
        p_title: selectedRequest.title,
        p_artist: selectedRequest.artist || "Unknown artist",
        p_guest_id: getGuestId(),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!reply.ok) throw new Error("Request failed");
    confirmation.close("send");
    receiptTrack.textContent = [selectedRequest.title, selectedRequest.artist].filter(Boolean).join(" — ");
    catalog.hidden = true;
    receipt.hidden = false;
    receiptTitle.focus();
    if (window.opener) window.close();
  } catch {
    feedback.textContent = "Could not send the request. Please try again.";
  } finally {
    send.disabled = false;
    cancel.disabled = false;
  }
});

const confirmSong = document.querySelector("#confirm-song");
const confirmArtist = document.querySelector("#confirm-artist");
const confirmCover = document.querySelector("#confirm-cover");
confirmCover.addEventListener("error", () => { confirmCover.hidden = true; });
const normalize = (value) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const trackIdentity = (value) => normalize(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const manualRequest = document.querySelector("#manual-request");
const manualForm = document.querySelector("#manual-form");
const manualTitle = document.querySelector("#manual-title");
const manualError = document.querySelector("#manual-error");
manualRequest.addEventListener("toggle", () => {
  if (manualRequest.open && !manualTitle.value.trim()) {
    manualTitle.value = search.value.trim().slice(0, manualTitle.maxLength);
  }
});

function confirmRequest({ id, title, artist, artwork }) {
  selectedRequest = { id, title, artist };
  feedback.textContent = "";
  confirmSong.textContent = title;
  confirmArtist.textContent = artist;
  confirmCover.hidden = !artwork;
  if (artwork) confirmCover.src = artwork;
  else confirmCover.removeAttribute("src");
  confirmation.showModal();
}

manualForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const fields = new FormData(manualForm);
  const title = String(fields.get("title")).trim();
  const artist = String(fields.get("artist")).trim();
  if (!title) {
    manualTitle.value = "";
    manualTitle.reportValidity();
    return;
  }
  const button = event.submitter;
  if (button.disabled) return;
  button.disabled = true;
  manualError.hidden = true;
  try {
    const identity = JSON.stringify([title, artist].map((value) => normalize(value).replace(/\s+/g, " ")));
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
    const token = Array.from(new Uint8Array(hash, 0, 16), byte => byte.toString(16).padStart(2, "0")).join("");
    selectTrack(undefined);
    confirmRequest({ id: "text:" + token, title, artist });
  } catch {
    manualError.textContent = "Could not prepare the request. Please try again.";
    manualError.hidden = false;
  } finally {
    button.disabled = false;
  }
});
const ranked = Object.entries(tracks).map(([id, [title, artist, popularity, artwork]]) => ({
  id, title, artist, popularity, artwork,
  identity: JSON.stringify([trackIdentity(title), trackIdentity(artist)]),
  search: normalize(title + " " + artist),
})).sort((first, second) =>
  second.popularity - first.popularity || first.title.localeCompare(second.title)
);
const batch = 40;
let categoryIndex = -1;
let limit = batch;
let activeIds;
let selectedIdentity;

function selectTrack(identity) {
  selectedIdentity = identity;
  for (const row of list.children) {
    const selected = row.dataset.track === identity;
    row.classList.toggle("selected", selected);
    row.querySelector(".track-selection").setAttribute("aria-pressed", String(selected));
  }
}

function selectCategory(index) {
  categoryIndex = index;
  categoryNav.querySelectorAll("button").forEach((button, position) => {
    button.setAttribute("aria-pressed", String(position === index + 1));
  });
  const category = categories[index];
  playlistSelect.hidden = !category;
  playlistSelect.replaceChildren();
  if (category) {
    playlistSelect.add(new Option("All " + category.name, ""));
    for (const id of category.playlists) playlistSelect.add(new Option(playlists[id].name, id));
  }
  updateScope();
}

function updateScope() {
  const category = categories[categoryIndex];
  const playlist = playlists[playlistSelect.value];
  activeIds = category && new Set(playlist?.tracks ?? category.playlists.flatMap((id) => playlists[id].tracks));
  limit = batch;
  render();
}

function render() {
  const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const seen = new Set();
  const matches = ranked.filter((track) => {
    if ((activeIds && !activeIds.has(track.id)) ||
        !terms.every((term) => track.search.includes(term)) ||
        seen.has(track.identity)) {
      return false;
    }
    seen.add(track.identity);
    return true;
  });
  const playlist = playlists[playlistSelect.value];
  heading.textContent = playlist?.name ?? categories[categoryIndex]?.name ?? (terms.length ? "Search results" : "Popular tracks");
  count.textContent = matches.length.toLocaleString() + (matches.length === 1 ? " track" : " tracks");
  list.hidden = matches.length === 0;
  empty.hidden = matches.length > 0;
  reset.hidden = matches.length > 0 || categoryIndex === -1;
  more.hidden = matches.length <= limit;
  list.replaceChildren(...matches.slice(0, limit).map(({ id, title, artist, identity, artwork }) => {
    const row = document.createElement("li");
    const info = document.createElement("button");
    const name = document.createElement("strong");
    const credit = document.createElement("span");
    const button = document.createElement("button");
    name.textContent = title;
    credit.textContent = artist;
    row.dataset.track = identity;
    row.addEventListener("click", () => selectTrack(identity));
    info.type = "button";
    info.className = "track-selection";
    button.type = "button";
    button.className = "request";
    button.textContent = "Send request";
    button.setAttribute("aria-label", "Send request for " + title + " by " + artist);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      selectTrack(identity);
      confirmRequest({ id, title, artist, artwork });
    });
    info.append(name, credit);
    row.append(info, button);
    return row;
  }));
  selectTrack(selectedIdentity);
}

["All tracks", ...categories.map(({ name }) => name)].forEach((name, position) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = name;
  button.addEventListener("click", () => selectCategory(position - 1));
  categoryNav.append(button);
});
playlistSelect.addEventListener("change", updateScope);
search.addEventListener("input", () => { limit = batch; render(); });
reset.addEventListener("click", () => { selectCategory(-1); search.focus(); });
more.addEventListener("click", () => { limit += batch; render(); });
selectCategory(-1);
