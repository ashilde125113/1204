import { applyConstraintsAndRank, createQuery, formatClock, formatCurrency, formatDuration, formatLegDate } from "./domain/itinerary.js";
import { searchTransitOptions } from "./services/mockTransitService.js";
import { deleteUserFavorites, deleteFavorite, listFavorites, renameFavorite, saveFavorite } from "./services/favoritesRepository.js";
import { getCurrentUser, sendPasswordResetDemo, signInWithEmail, signOut } from "./services/mockAuthService.js";
import { observeFirebaseAuth, signInWithGoogle } from "./services/firebaseAuthService.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const elements = {
  form: $("#search-form"),
  origin: $("#origin"),
  destination: $("#destination"),
  outboundDate: $("#outbound-date"),
  outboundTime: $("#outbound-time"),
  outboundPeriod: $("#outbound-period"),
  returnEnabled: $("#return-enabled"),
  returnBlock: $("#return-block"),
  returnOrigin: $("#return-origin"),
  returnDestination: $("#return-destination"),
  returnDate: $("#return-date"),
  returnTime: $("#return-time"),
  returnPeriod: $("#return-period"),
  passengerCount: $("#passenger-count"),
  studentDiscount: $("#student-discount"),
  equalPreference: $("#equal-preference"),
  ranks: [$("#rank-first"), $("#rank-second"), $("#rank-third")],
  maxBudget: $("#max-budget"),
  maxTransfers: $("#max-transfers"),
  maxWalk: $("#max-walk"),
  latestArrival: $("#latest-arrival"),
  formError: $("#form-error"),
  searchButton: $("#search-button"),
  resultsPanel: $(".results-panel"),
  resultsIntro: $("#results-intro"),
  resultsContent: $("#results-content"),
  resultsTitle: $("#results-title"),
  resultCount: $("#result-count"),
  querySummary: $("#query-summary"),
  providerStatus: $("#provider-status"),
  resultList: $("#result-list"),
  loadingState: $("#loading-state"),
  emptyState: $("#empty-state"),
  detailDialog: $("#detail-dialog"),
  detailContent: $("#detail-content"),
  authDialog: $("#auth-dialog"),
  authForm: $("#auth-form"),
  authEmail: $("#auth-email"),
  authPassword: $("#auth-password"),
  authError: $("#auth-error"),
  authTitle: $("#auth-title"),
  authSubmit: $("#auth-submit"),
  toggleAuthMode: $("#toggle-auth-mode"),
  accountButton: $("#account-button"),
  accountLabel: $("#account-label"),
  accountAvatar: $("#account-avatar"),
  favoritesDialog: $("#favorites-dialog"),
  favoritesContent: $("#favorites-content"),
  favoriteCount: $("#favorite-count"),
  toastRegion: $("#toast-region"),
};

const state = {
  user: getCurrentUser(),
  authMode: "signin",
  sortBy: "recommended",
  currentQuery: null,
  routes: [],
  visibleRoutes: [],
  rejected: [],
  providerStatuses: [],
  googleEstimate: null,
  editingFavoriteId: null,
  pendingFavoriteRouteId: null,
  busy: false,
};

function localDateOffset(days) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  toast.className = `toast ${type === "error" ? "error" : ""}`;
  toast.textContent = message;
  elements.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 3200);
}

function setDialog(dialog, open) {
  if (open && !dialog.open) dialog.showModal();
  if (!open && dialog.open) dialog.close();
}

function parseOptionalNumber(input) {
  if (input.trim() === "") return null;
  const number = Number(input);
  return Number.isFinite(number) && number >= 0 ? number : NaN;
}

function readFormData() {
  const constraints = {
    maxBudget: parseOptionalNumber(elements.maxBudget.value),
    maxTransfers: parseOptionalNumber(elements.maxTransfers.value),
    maxWalkMeters: parseOptionalNumber(elements.maxWalk.value),
    latestArrival: elements.latestArrival.value || "",
  };
  return {
    origin: elements.origin.value,
    destination: elements.destination.value,
    outboundDate: elements.outboundDate.value,
    outboundTime: elements.outboundTime.value,
    outboundPeriod: elements.outboundPeriod.value,
    returnEnabled: elements.returnEnabled.checked,
    returnOrigin: elements.returnOrigin.value,
    returnDestination: elements.returnDestination.value,
    returnDate: elements.returnDate.value,
    returnTime: elements.returnTime.value,
    returnPeriod: elements.returnPeriod.value,
    passengerCount: Number(elements.passengerCount.value),
    studentDiscount: elements.studentDiscount.checked,
    equalPreference: elements.equalPreference.checked,
    preferenceOrder: elements.ranks.map((select) => select.value),
    constraints,
  };
}

function validateForm(data) {
  if (!data.origin.trim() || !data.destination.trim()) return "請輸入去程出發地與目的地。";
  if (data.origin.trim() === data.destination.trim()) return "出發地與目的地需為不同地點。";
  if (!data.outboundDate || !data.outboundTime) return "請完成去程日期與希望出發時間。";
  if (data.outboundDate < localDateOffset(0)) return "去程日期不可早於今天。";
  if (!Number.isInteger(data.passengerCount) || data.passengerCount < 1 || data.passengerCount > 9) return "旅客人數請設定為 1 至 9 人。";
  if (Object.values(data.constraints).some((value) => Number.isNaN(value))) return "限制條件請填入 0 或正整數。";
  if (data.returnEnabled) {
    if (!data.returnOrigin.trim() || !data.returnDestination.trim()) return "請輸入回程出發地與目的地。";
    if (data.returnOrigin.trim() === data.returnDestination.trim()) return "回程出發地與目的地需為不同地點。";
    if (!data.returnDate || !data.returnTime) return "請完成回程日期與希望出發時間。";
    if (data.returnDate < data.outboundDate) return "回程日期不可早於去程日期。";
  }
  return "";
}

function setRoundTrip(enabled, syncLocations = false) {
  elements.returnEnabled.checked = enabled;
  elements.returnBlock.hidden = !enabled;
  $("#one-way-mode").classList.toggle("is-selected", !enabled);
  $("#round-trip-mode").classList.toggle("is-selected", enabled);
  $("#one-way-mode").setAttribute("aria-pressed", String(!enabled));
  $("#round-trip-mode").setAttribute("aria-pressed", String(enabled));
  for (const input of [elements.returnOrigin, elements.returnDestination, elements.returnDate, elements.returnTime]) input.required = enabled;
  if (enabled && syncLocations) {
    elements.returnOrigin.value = elements.destination.value;
    elements.returnDestination.value = elements.origin.value;
  }
}

function updateRankHint() {
  const equal = elements.equalPreference.checked;
  elements.ranks.forEach((select) => { select.disabled = equal; });
  $("#weight-hint").textContent = equal ? "費用、時間與便利度各占 1/3" : "預設權重：60%・30%・10%";
}

function enforceUniqueRanks(changedSelect) {
  if (elements.equalPreference.checked) return;
  const selected = elements.ranks.map((select) => select.value);
  if (new Set(selected).size === selected.length) return;
  const otherOptions = ["cost", "time", "convenience"].filter((value) => value !== changedSelect.value);
  const changedIndex = elements.ranks.indexOf(changedSelect);
  const duplicateIndex = elements.ranks.findIndex((select, index) => index !== changedIndex && select.value === changedSelect.value);
  const replacement = otherOptions.find((option) => !selected.some((value, index) => index !== duplicateIndex && value === option));
  if (duplicateIndex >= 0 && replacement) elements.ranks[duplicateIndex].value = replacement;
}

function renderAccount() {
  if (state.user) {
    elements.accountLabel.textContent = "登出";
    elements.accountAvatar.textContent = (state.user.displayName || state.user.email || "使").slice(0, 1).toUpperCase();
    elements.accountButton.title = `目前登入：${state.user.email}`;
  } else {
    elements.accountLabel.textContent = "登入";
    elements.accountAvatar.textContent = "訪";
    elements.accountButton.title = "登入以保存常用路線";
  }
  updateFavoriteCount();
}

function updateFavoriteCount() {
  const count = state.user ? listFavorites(state.user.uid).length : 0;
  elements.favoriteCount.textContent = String(count);
  elements.favoriteCount.hidden = count === 0;
}

function startSearch() {
  elements.form.requestSubmit();
}

function setLoading(loading) {
  state.busy = loading;
  elements.searchButton.disabled = loading;
  elements.searchButton.innerHTML = loading ? "<span>正在整理路線</span><span class=\"button-dots\">···</span>" : '<span>搜尋可行路線</span><span aria-hidden="true">→</span>';
  elements.resultsPanel.setAttribute("aria-busy", String(loading));
  elements.loadingState.hidden = !loading;
  elements.resultsIntro.hidden = loading || Boolean(state.currentQuery);
  elements.resultsContent.hidden = loading || !state.currentQuery;
  elements.emptyState.hidden = true;
}

function getRankedResult(sortBy = state.sortBy) {
  return applyConstraintsAndRank(state.routes, state.currentQuery, sortBy);
}

function renderQuerySummary() {
  const query = state.currentQuery;
  const roundTrip = query.returnTrip;
  elements.resultsTitle.textContent = roundTrip ? "你的來回行程選擇" : "找到適合你的路";
  const flags = [
    `${query.passengerCount} 位旅客`,
    query.studentDiscount ? "含模擬學生優惠" : "一般票價示範",
    roundTrip ? "來回" : "單程",
  ];
  elements.querySummary.innerHTML = `
    <div><div class="query-route">${escapeHtml(query.origin)}<span>→</span>${escapeHtml(query.destination)}${roundTrip ? ` <span>⇄</span> ${escapeHtml(roundTrip.origin)}<span>→</span>${escapeHtml(roundTrip.destination)}` : ""}</div>
    <div>${escapeHtml(query.outbound.date)} · ${escapeHtml(query.outbound.time)}${roundTrip ? `　/　${escapeHtml(roundTrip.date)} · ${escapeHtml(roundTrip.time)}` : ""}</div></div>
    <div class="query-flags">${flags.map((flag) => `<span class="mini-chip">${escapeHtml(flag)}</span>`).join("")}</div>`;
}

function renderProviderStatus() {
  const available = state.providerStatuses.filter((item) => item.status === "demo").length;
  const unavailable = state.providerStatuses.length - available;
  elements.providerStatus.innerHTML = `
    <span class="provider-status-icon" aria-hidden="true">i</span>
    <div class="provider-status-copy"><p><strong>模擬服務　${available} 類別有示範資料，${unavailable} 類別無此路線資料。</strong> 所有班次、費用、座位及優惠皆為前端模擬，不代表即時營運資訊。</p>
    <div class="provider-tags">${state.providerStatuses.map((item) => `<span class="provider-tag ${item.status === "demo" ? "is-demo" : "is-missing"}" title="${escapeHtml(item.mode)}：${escapeHtml(item.label)}">${escapeHtml(item.mode)}</span>`).join("")}</div></div>`;
}

function renderGoogleEstimate() {
  const previous = document.querySelector("#google-estimate");
  if (!previous) return;
  if (!state.googleEstimate?.available) {
    previous.hidden = true;
    return;
  }
  previous.hidden = false;
  previous.innerHTML = `<strong>Google Maps 大眾運輸估時：${formatDuration(state.googleEstimate.durationMinutes)}</strong><span>依起訖地與出發時間估算，與下方模擬班次分開呈現${state.googleEstimate.distanceMeters ? ` · 約 ${formatCurrency(Math.round(state.googleEstimate.distanceMeters))} 公尺` : ""}。</span>`;
}

function renderLegSummary(route) {
  return route.legs.map((leg) => `
    <div class="leg-summary-row">
      <span class="leg-label">${escapeHtml(leg.label)}</span>
      <strong>${escapeHtml(leg.date)} ${formatClock(leg.departureAt)} → ${formatClock(leg.arrivalAt)}</strong>
      <span class="data-label">模擬資料</span>
    </div>`).join("");
}

function renderRouteCards(routes) {
  if (!routes.length) return;
  elements.resultList.innerHTML = routes.map((route, index) => {
    const favoriteLabel = state.editingFavoriteId ? "更新收藏" : "收藏路線";
    return `
      <article class="route-card ${index === 0 && state.sortBy === "recommended" ? "recommended-card" : ""}" data-route-card="${escapeHtml(route.id)}">
        <div class="route-card-head"><span class="route-index">${String(index + 1).padStart(2, "0")}</span>
          <div class="route-card-copy"><div class="route-name-row"><strong class="route-name">${escapeHtml(route.name)}</strong>${index === 0 && state.sortBy === "recommended" ? '<span class="route-badge recommend">推薦</span>' : ""}<span class="route-badge">模擬</span></div>
          <div class="route-modes">${escapeHtml(route.modeLabel)}${route.reasons?.length ? `　·　${route.reasons.map(escapeHtml).join("／")}` : ""}</div></div>
          <div class="route-pricing"><strong>NT$ ${formatCurrency(route.totalFare)}</strong><small>${route.legs.length === 2 ? "來回示範總額" : "單程示範票價"}</small></div>
        </div>
        <div class="route-metrics">
          <div class="metric"><span class="metric-label">總旅程時間</span><strong class="metric-value">${formatDuration(route.totalDurationMinutes)}</strong></div>
          <div class="metric"><span class="metric-label">抵達時間</span><strong class="metric-value">${formatClock(route.arrivalAt)}</strong></div>
          <div class="metric"><span class="metric-label">轉乘</span><strong class="metric-value">${route.transferCount} 次</strong></div>
          <div class="metric"><span class="metric-label">步行</span><strong class="metric-value">${formatCurrency(route.walkMeters)} 公尺</strong></div>
        </div>
        <div class="leg-summary">${renderLegSummary(route)}</div>
        <div class="route-card-actions"><button class="text-action" type="button" data-action="details" data-route-id="${escapeHtml(route.id)}">查看路線明細</button><button class="text-action primary" type="button" data-action="favorite" data-route-id="${escapeHtml(route.id)}">${favoriteLabel}</button></div>
      </article>`;
  }).join("");
}

function renderNoResults(message, rejected = []) {
  elements.emptyState.hidden = false;
  elements.resultsIntro.hidden = true;
  const reasons = [...new Set(rejected.map((item) => item.reason))];
  const detail = reasons.length ? `目前候選路線未符合：${reasons.join("、")}。` : "請檢查起訖地，或選用一組示範路線。";
  elements.emptyState.innerHTML = `
    <span class="empty-symbol" aria-hidden="true">⌁</span>
    <h3>${message ? "這組行程目前沒有示範資料" : "沒有符合條件的路線"}</h3>
    <p>${escapeHtml(message || detail)}</p>
    ${message ? "" : '<button type="button" id="clear-filters">清除限制後重新搜尋</button>'}
    <div class="empty-routes"><button type="button" data-route="台北|高雄">台北 → 高雄</button><button type="button" data-route="台北|台中">台北 → 台中</button><button type="button" data-route="台中|台南">台中 → 台南</button></div>`;
}

function renderResults() {
  elements.resultsIntro.hidden = true;
  elements.resultsContent.hidden = false;
  elements.emptyState.hidden = true;
  renderQuerySummary();
  renderProviderStatus();
  renderGoogleEstimate();
  const ranked = getRankedResult();
  state.visibleRoutes = ranked.routes;
  state.rejected = ranked.rejected;
  elements.resultCount.textContent = ranked.routes.length
    ? `${ranked.routes.length} 條可行選擇`
    : `0 / ${ranked.totalCandidates} 條符合條件`;
  $$(".sort-tab").forEach((button) => {
    const active = button.dataset.sort === state.sortBy;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (!ranked.routes.length) {
    renderNoResults("", ranked.rejected);
    elements.resultsContent.hidden = false;
    return;
  }
  renderRouteCards(ranked.routes);
}

async function handleSearch(event) {
  event?.preventDefault();
  if (state.busy) return;
  const formData = readFormData();
  const error = validateForm(formData);
  elements.formError.textContent = error;
  if (error) {
    elements.formError.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return;
  }
  state.currentQuery = createQuery(formData);
  state.sortBy = "recommended";
  setLoading(true);
  try {
    const response = await searchTransitOptions(state.currentQuery);
    state.providerStatuses = response.providerStatuses;
    state.googleEstimate = response.googleEstimate;
    state.routes = response.routes;
    state.serviceMessage = response.message;
    setLoading(false);
    elements.resultsContent.hidden = false;
    if (!response.supported) {
      elements.resultsTitle.textContent = "目前沒有這組路線的示範資料";
      elements.resultCount.textContent = "尚無示範路線";
      renderQuerySummary();
      renderProviderStatus();
      renderGoogleEstimate();
      renderNoResults(response.message);
      return;
    }
    renderResults();
    elements.resultsPanel.scrollIntoView({ block: "start", behavior: "smooth" });
  } catch (error) {
    setLoading(false);
    elements.resultsContent.hidden = true;
    elements.emptyState.hidden = false;
    elements.emptyState.innerHTML = `<span class="empty-symbol" aria-hidden="true">!</span><h3>模擬服務暫時無法使用</h3><p>${escapeHtml(error.message || "請稍後再試。")}</p><button type="button" id="retry-search">重新搜尋</button>`;
  }
}

function renderDetail(route) {
  if (!route) return;
  const legs = route.legs.map((leg) => `
    <section class="detail-leg"><div class="detail-leg-heading"><span>${escapeHtml(leg.label)}</span><strong>${escapeHtml(leg.origin)} → ${escapeHtml(leg.destination)}</strong><small>${escapeHtml(leg.date)}</small></div>
      <div class="detail-summary"><div><span>本程費用</span><strong>NT$ ${formatCurrency(leg.totalFare)}</strong></div><div><span>門到門時間</span><strong>${formatDuration(leg.durationMinutes)}</strong></div><div><span>轉乘</span><strong>${leg.transferCount} 次</strong></div></div>
      <div class="timeline">${leg.segments.map((segment, index) => `
        <div class="timeline-item ${index > 0 ? "transfer" : ""}"><span class="timeline-time">${formatClock(segment.departureAt)}–${formatClock(segment.arrivalAt)}</span><strong>${escapeHtml(segment.mode)} · ${escapeHtml(segment.operator)}</strong><span class="segment-price">NT$ ${formatCurrency(segment.fare)}${segment.fareBasis === "vehicle" ? "／車" : "／合計"}</span>
          <p>${escapeHtml(segment.origin)} → ${escapeHtml(segment.destination)} · ${formatDuration(segment.durationMinutes)}${segment.serviceNumber ? ` · ${escapeHtml(segment.serviceNumber)}` : ""}</p>
          ${segment.seatAvailability && !segment.seatAvailability.startsWith("不適用") ? `<p>座位：${escapeHtml(segment.seatAvailability)}</p>` : ""}
          ${segment.fareBasis !== "vehicle" && segment.passengerCount > 1 ? `<p>每人 NT$ ${formatCurrency(segment.farePerPassenger)} × ${segment.passengerCount} 人</p>` : ""}
          ${segment.discount ? `<p>${escapeHtml(segment.discountLabel)}，原示範票價 NT$ ${formatCurrency(segment.originalFare)}</p>` : ""}
          ${segment.waitMinutes ? `<p>接續候車 ${segment.waitMinutes} 分鐘${segment.walkMeters ? ` · 步行 ${segment.walkMeters} 公尺` : ""}</p>` : segment.walkMeters ? `<p>步行 ${segment.walkMeters} 公尺</p>` : ""}
        </div>`).join("")}</div></section>`).join("");
  elements.detailContent.innerHTML = `${legs}<div class="detail-data-note"><strong>示範資料說明</strong>　票價、班次、座位與優惠皆由本機模擬服務產生，來源時間不代表業者資訊。</div><a class="detail-official-link" href="${escapeHtml(route.officialUrl)}" target="_blank" rel="noopener noreferrer">前往業者官方資訊頁 ↗</a>`;
  setDialog(elements.detailDialog, true);
}

function openAuthDialog(pendingRouteId = null) {
  state.pendingFavoriteRouteId = pendingRouteId;
  state.authMode = "signin";
  updateAuthMode();
  elements.authError.textContent = "";
  elements.authEmail.value = "";
  elements.authPassword.value = "";
  setDialog(elements.authDialog, true);
}

function updateAuthMode() {
  const creating = state.authMode === "create";
  elements.authTitle.textContent = creating ? "建立示範帳號" : "登入交通總管";
  elements.authSubmit.textContent = creating ? "建立並登入" : "登入示範帳號";
  elements.authPassword.autocomplete = creating ? "new-password" : "current-password";
  elements.toggleAuthMode.textContent = creating ? "已有示範帳號？登入" : "建立示範帳號";
}

function setUser(user) {
  state.user = user;
  renderAccount();
  setDialog(elements.authDialog, false);
  if (state.pendingFavoriteRouteId) {
    const route = state.routes.find((item) => item.id === state.pendingFavoriteRouteId);
    if (route) saveRouteAsFavorite(route);
  }
  state.pendingFavoriteRouteId = null;
}

function saveRouteAsFavorite(route) {
  if (!state.user || !state.currentQuery) {
    openAuthDialog(route?.id || null);
    return;
  }
  try {
    const existing = state.editingFavoriteId
      ? listFavorites(state.user.uid).find((item) => item.id === state.editingFavoriteId)
      : null;
    const direction = `${state.currentQuery.origin} → ${state.currentQuery.destination}`;
    const name = existing?.name || `${direction}｜${route.name}`;
    const saved = saveFavorite(state.user.uid, {
      id: state.editingFavoriteId || undefined,
      name,
      routeName: route.name,
      query: state.currentQuery,
    });
    state.editingFavoriteId = saved.id;
    updateFavoriteCount();
    showToast(existing ? "常用路線已更新。" : "已加入常用路線。" );
  } catch (error) {
    showToast(error.message || "無法保存常用路線。", "error");
  }
}

function setFormFromFavorite(favorite) {
  const query = favorite.query;
  elements.origin.value = query.origin;
  elements.destination.value = query.destination;
  elements.outboundDate.value = query.outbound.date;
  elements.outboundTime.value = query.outbound.time;
  elements.outboundPeriod.value = query.outbound.period;
  elements.passengerCount.value = String(query.passengerCount || 1);
  elements.studentDiscount.checked = Boolean(query.studentDiscount);
  setRoundTrip(Boolean(query.returnTrip));
  if (query.returnTrip) {
    elements.returnOrigin.value = query.returnTrip.origin;
    elements.returnDestination.value = query.returnTrip.destination;
    elements.returnDate.value = query.returnTrip.date;
    elements.returnTime.value = query.returnTrip.time;
    elements.returnPeriod.value = query.returnTrip.period;
  }
  elements.equalPreference.checked = Boolean(query.equalPreference);
  updateRankHint();
  query.preferenceOrder?.forEach((value, index) => { if (elements.ranks[index]) elements.ranks[index].value = value; });
  elements.maxBudget.value = query.constraints.maxBudget ?? "";
  elements.maxTransfers.value = query.constraints.maxTransfers ?? "";
  elements.maxWalk.value = query.constraints.maxWalkMeters ?? "";
  elements.latestArrival.value = query.constraints.latestArrival || "";
  state.editingFavoriteId = favorite.id;
}

function renderFavorites() {
  if (!state.user) {
    elements.favoritesContent.innerHTML = '<div class="favorites-empty"><strong>登入後管理常用路線</strong>訪客搜尋不會保存查詢歷史。</div>';
    return;
  }
  const favorites = listFavorites(state.user.uid);
  const listMarkup = favorites.length
    ? `<div class="favorite-list">${favorites.map((favorite) => `
      <article class="favorite-item" data-favorite-id="${escapeHtml(favorite.id)}"><div class="favorite-item-head"><div><strong>${escapeHtml(favorite.name)}</strong><p>${escapeHtml(favorite.query.origin)} → ${escapeHtml(favorite.query.destination)}${favorite.query.returnTrip ? `　來回：${escapeHtml(favorite.query.returnTrip.origin)} → ${escapeHtml(favorite.query.returnTrip.destination)}` : ""}<br />${escapeHtml(favorite.routeName || "常用路線")}</p></div></div>
      <div class="favorite-actions"><button type="button" data-favorite-action="load">編輯條件並搜尋</button><button type="button" data-favorite-action="rename">重新命名</button><button class="delete-action" type="button" data-favorite-action="delete">刪除</button></div></article>`).join("")}</div>`
    : '<div class="favorites-empty"><strong>還沒有收藏的路線</strong>搜尋後點選「收藏路線」，即可在這裡管理。</div>';
  const deleteDemoButton = state.user.provider === "firebase-google" ? "" : '<button id="delete-demo-account" type="button">刪除示範帳號與收藏</button>';
  elements.favoritesContent.innerHTML = `${listMarkup}<div class="account-management"><span>登入中：${escapeHtml(state.user.email)}</span>${deleteDemoButton}</div>`;
}

function openFavorites() {
  if (!state.user) {
    showToast("登入後才能查看已保存的常用路線。");
    openAuthDialog();
    return;
  }
  renderFavorites();
  setDialog(elements.favoritesDialog, true);
}

function handleFavoriteAction(event) {
  const button = event.target.closest("[data-favorite-action]");
  if (!button || !state.user) return;
  const item = button.closest("[data-favorite-id]");
  const favorite = listFavorites(state.user.uid).find((entry) => entry.id === item?.dataset.favoriteId);
  if (!favorite) return;
  const action = button.dataset.favoriteAction;
  if (action === "load") {
    setFormFromFavorite(favorite);
    setDialog(elements.favoritesDialog, false);
    elements.formError.textContent = "";
    showToast("已載入收藏條件；可調整後重新搜尋或更新收藏。" );
    startSearch();
  } else if (action === "rename") {
    const name = window.prompt("輸入常用路線名稱", favorite.name);
    if (name?.trim()) {
      renameFavorite(state.user.uid, favorite.id, name);
      renderFavorites();
      updateFavoriteCount();
      showToast("常用路線名稱已更新。" );
    }
  } else if (action === "delete") {
    if (window.confirm(`刪除「${favorite.name}」？`)) {
      deleteFavorite(state.user.uid, favorite.id);
      renderFavorites();
      updateFavoriteCount();
      if (state.editingFavoriteId === favorite.id) state.editingFavoriteId = null;
      showToast("常用路線已刪除。" );
    }
  }
}

function clearConstraintsAndSearch() {
  elements.maxBudget.value = "";
  elements.maxTransfers.value = "";
  elements.maxWalk.value = "";
  elements.latestArrival.value = "";
  startSearch();
}

function handleResultAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const route = state.routes.find((item) => item.id === button.dataset.routeId);
  if (button.dataset.action === "details") renderDetail(route);
  if (button.dataset.action === "favorite") saveRouteAsFavorite(route);
}

function handleRoutePreset(event) {
  const button = event.target.closest("[data-route]");
  if (!button) return;
  const [origin, destination] = button.dataset.route.split("|");
  if (!origin || !destination) return;
  elements.origin.value = origin;
  elements.destination.value = destination;
  elements.form.scrollIntoView({ block: "start", behavior: "smooth" });
  if (state.currentQuery) startSearch();
}

function setDefaultDates() {
  elements.outboundDate.min = localDateOffset(0);
  elements.outboundDate.value = localDateOffset(7);
  elements.returnDate.min = elements.outboundDate.value;
  elements.returnDate.value = localDateOffset(14);
}

function setupEvents() {
  elements.form.addEventListener("submit", handleSearch);
  $("#one-way-mode").addEventListener("click", () => setRoundTrip(false));
  $("#round-trip-mode").addEventListener("click", () => setRoundTrip(true, true));
  elements.returnEnabled.addEventListener("change", () => setRoundTrip(elements.returnEnabled.checked, elements.returnEnabled.checked));
  elements.outboundDate.addEventListener("change", () => {
    elements.returnDate.min = elements.outboundDate.value || localDateOffset(0);
    if (elements.returnDate.value && elements.returnDate.value < elements.returnDate.min) elements.returnDate.value = elements.returnDate.min;
  });
  $("#swap-locations").addEventListener("click", () => {
    [elements.origin.value, elements.destination.value] = [elements.destination.value, elements.origin.value];
    if (elements.returnEnabled.checked && elements.returnOrigin.value === elements.origin.value) {
      elements.returnOrigin.value = elements.destination.value;
      elements.returnDestination.value = elements.origin.value;
    }
  });
  $("#swap-return-locations").addEventListener("click", () => {
    [elements.returnOrigin.value, elements.returnDestination.value] = [elements.returnDestination.value, elements.returnOrigin.value];
  });
  $$("[data-step]").forEach((button) => button.addEventListener("click", () => {
    const current = Number(elements.passengerCount.value) || 1;
    elements.passengerCount.value = String(Math.min(9, Math.max(1, current + Number(button.dataset.step))));
  }));
  elements.equalPreference.addEventListener("change", updateRankHint);
  elements.ranks.forEach((select) => select.addEventListener("change", () => enforceUniqueRanks(select)));
  $$(".sort-tab").forEach((button) => button.addEventListener("click", () => {
    state.sortBy = button.dataset.sort;
    if (state.currentQuery) renderResults();
  }));
  elements.resultList.addEventListener("click", handleResultAction);
  elements.favoritesContent.addEventListener("click", handleFavoriteAction);
  elements.favoritesContent.addEventListener("click", (event) => {
    if (event.target.id === "delete-demo-account" && state.user && state.user.provider !== "firebase-google" && window.confirm("刪除示範帳號及其所有常用路線？")) {
      deleteUserFavorites(state.user.uid);
      signOut();
      state.user = null;
      state.editingFavoriteId = null;
      setDialog(elements.favoritesDialog, false);
      renderAccount();
      showToast("示範帳號資料已刪除。" );
    }
  });
  $("#open-favorites").addEventListener("click", openFavorites);
  elements.accountButton.addEventListener("click", async () => {
    if (state.user) {
      await signOut();
      state.user = null;
      state.editingFavoriteId = null;
      renderAccount();
      showToast("已登出示範帳號。" );
    } else openAuthDialog();
  });
  $("#google-sign-in").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    elements.authError.textContent = "";
    button.disabled = true;
    try {
      const user = await signInWithGoogle();
      setUser(user);
      showToast("已透過 Firebase 登入 Google 帳號。" );
    } catch (error) {
      elements.authError.textContent = error.code === "auth/unauthorized-domain"
        ? "此網站網域尚未加入 Firebase 授權網域。"
        : error.message || "Google 登入失敗，請稍後再試。";
    } finally {
      button.disabled = false;
    }
  });
  elements.authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    elements.authError.textContent = "";
    elements.authSubmit.disabled = true;
    try {
      const result = await signInWithEmail(elements.authEmail.value, elements.authPassword.value, state.authMode === "create");
      setUser(result.user);
      showToast(result.created ? "示範帳號已建立並登入。" : "已登入示範帳號。" );
    } catch (error) {
      elements.authError.textContent = error.message;
    } finally {
      elements.authSubmit.disabled = false;
    }
  });
  elements.toggleAuthMode.addEventListener("click", () => {
    state.authMode = state.authMode === "signin" ? "create" : "signin";
    elements.authError.textContent = "";
    updateAuthMode();
  });
  $("#reset-password").addEventListener("click", async () => {
    try {
      const result = await sendPasswordResetDemo(elements.authEmail.value);
      showToast(`已模擬寄送密碼重設指引至 ${result.email}。` );
      elements.authError.textContent = "示範流程：沒有寄送實際郵件。";
    } catch (error) {
      elements.authError.textContent = error.message;
    }
  });
  $$("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => setDialog(button.closest("dialog"), false)));
  [elements.authDialog, elements.detailDialog, elements.favoritesDialog].forEach((dialog) => dialog.addEventListener("click", (event) => {
    if (event.target === dialog) setDialog(dialog, false);
  }));
  $("#dismiss-notice").addEventListener("click", () => $(".demo-notice").remove());
  document.body.addEventListener("click", (event) => {
    if (event.target.id === "clear-filters") clearConstraintsAndSearch();
    if (event.target.id === "retry-search") startSearch();
    if (event.target.closest("[data-route]")) handleRoutePreset(event);
  });
}

function initialize() {
  setDefaultDates();
  setRoundTrip(false);
  updateRankHint();
  renderAccount();
  setupEvents();
  observeFirebaseAuth((user) => {
    if (user) setUser(user);
    else if (state.user?.provider === "firebase-google") {
      state.user = null;
      renderAccount();
    }
  });
}

initialize();

