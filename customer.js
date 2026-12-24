(function () {
  "use strict";

  const SUPABASE_URL = "https://tmnyzkycdiokahujqblt.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_KXmZQiIc_9K74hy4EI-mng_jUYgAr_D";
  const TABLES = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const OFFICE_TABLE = "事務所";
  const BAR_COUNTER = "bar";
  const APPLICATIONS_CATEGORY_ID = "applications";
  const CAST_CATEGORY_ID = "cast-drink";
  const CAST_DRINK_PRICE = 1000;
  const CAST_ROSTER_URL = "https://script.google.com/macros/s/AKfycbzu1tL1BXSywd8-gsGr804Gs-r--F2Ke8Nf9W33Al2eSQvJkDcBCgeaccmD5pkb3b3A8Q/exec";
  const CAST_DAY_CUTOFF_HOUR = 6;
  const CAST_STORAGE_TARGET = "tournament";
  const CAST_STORAGE_SEAT = "__cast__";
  const SEATS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
  const PAYMENT_METHODS = [
    { id: "cash", labelKey: "cash", icon: "¥" },
    { id: "card", labelKey: "card", icon: "▣" },
    { id: "paypay", labelKey: "paypay", icon: "P" },
    { id: "coin", labelKey: "coin", icon: "●" },
    { id: "transit", labelKey: "transit", icon: "IC" },
  ];
  const APPLICATION_LINKS = [
    { label: "①リング預かり申請", href: "https://ggpl-shinjuku-ring-deposit-gg.netlify.app/", image: "./assets/application-results.svg", carryTable: true },
    { label: "②JG Free権利申請", note: "※初回のみ要登録", href: "https://miniapp.line.me/2011431861-jUMUxBv5?store=ggplsj&qr=QR-261001-A58B54C53A70C08C&st=9e94d11a422ee117ae5cf6c8daf6e1038c9fdafc9b40f4bf0e1cadb903d65ec6", image: "./assets/application-jg-free.png" },
    { label: "③ポーカーギルド選手契約", note: "※初回のみ要登録", href: "https://pokerguild-contract.com/ja/", image: "./assets/application-pokerguild.png" },
    { label: "④メニュー表", href: "https://lit.link/ggpldrink", image: "./assets/application-menu.svg" },
    { label: "⑤GGPL新宿各種SNSのご案内", href: "https://lit.link/ggplsns", image: "./assets/application-sns.jpg" },
    { label: "⑥本日のトーナメント情報", href: "https://renewal.pokerguild.jp/ja/clubs/goodgame-poker-live-shinjuku-ehd6s3", image: "./assets/application-tournament.jpg" },
  ];
  const GAME_ID_NOTICE = `【個人認証（eKYC）導入とトランスファー手数料の変更】

2025年7月24日（木）午前1時 より、プレイヤー会員アプリ「GameID」に登録された情報が、身分証の情報や写真と一致しているかを確認する個人認証（eKYC）を導入されています。

2025年8月1日（金）午前1時 より、個人認証を行っていないGameIDアカウントは、以下の操作が制限されます。

・店舗へのコイン送信
・プレイヤーへのコイン送信
・プレイヤーからのコイン受信

個人認証は以下のブラウザからのみ行うことができます

iPhone：Safari Android：Chrome 認証が完了すると、GameID上のアイコンは本人の顔写真に切り替わります。

これにより、そのGameIDが本人のものであることが明示され、年齢（未成年かどうか）や国籍の確認、選手契約内容との照合が可能になります。

また、2025年8月1日（金）から、プレイヤー同士のトランスファー手数料は、これまでの3％から5％に変更させていただきます。`;

  const state = {
    supabase: null,
    menu: [],
    tableNo: requestedTableFromUrl(),
    seatNos: [],
    paymentMethods: [],
    categoryId: "",
    subcategoryId: "",
    cart: [],
    activeItem: null,
    quantity: 1,
    submitting: false,
    language: savedLanguage(),
    connectionOk: true,
    connectionKey: "connecting",
    castNames: [],
    castDirectory: [],
    selectedCastName: "",
    castRosterDate: "",
    castRosterLoading: false,
    castRosterError: false,
    castRosterRequest: 0,
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    applyLanguage();
    renderSetupChoices();
    bindEvents();
    if (!window.supabase) {
      setConnectionState(false, "connectionFailed");
      toast(t("menuSystemUnavailable"));
      return;
    }
    state.supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    await loadMenu();
  }

  function requestedTableFromUrl() {
    const value = new URLSearchParams(window.location.search).get("table");
    const normalized = String(value || "").trim().toUpperCase();
    if (normalized === "OFFICE") return OFFICE_TABLE;
    return TABLES.includes(normalized) ? normalized : "";
  }

  function applicationHref(link) {
    if (!link.carryTable || !TABLES.includes(state.tableNo)) return link.href;
    const url = new URL(link.href);
    url.searchParams.set("table", state.tableNo);
    return url.toString();
  }

  function bindEvents() {
    $(".language-switch").addEventListener("click", handleLanguageChoice);
    $("#seatChoices").addEventListener("click", handleSeatChoice);
    $("#paymentChoices").addEventListener("click", handlePaymentChoice);
    $("#categoryTabs").addEventListener("click", handleCategoryChoice);
    $("#subcategoryTabs").addEventListener("click", handleSubcategoryChoice);
    $("#productSections").addEventListener("click", handleProductChoice);
    $("#itemForm").addEventListener("submit", addActiveItemToCart);
    $("#decreaseQuantity").addEventListener("click", () => changeItemQuantity(-1));
    $("#increaseQuantity").addEventListener("click", () => changeItemQuantity(1));
    $("#openCartButton").addEventListener("click", openCart);
    $("#cartItems").addEventListener("click", handleCartAction);
    $("#submitOrderButton").addEventListener("click", submitOrder);
    $("#continueOrderButton").addEventListener("click", () => $("#successDialog").close());
    window.addEventListener("resize", updateStickyOffsets);
    $$('[data-close-dialog]').forEach((button) => {
      button.addEventListener("click", () => $(`#${button.dataset.closeDialog}`).close());
    });
    [$("#itemDialog"), $("#cartDialog")].forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  function handleLanguageChoice(event) {
    const button = event.target.closest("[data-language]");
    if (!button) return;
    state.language = button.dataset.language === "en" ? "en" : "ja";
    try {
      localStorage.setItem("customerLanguage", state.language);
    } catch (error) {
      console.warn("Language preference could not be saved", error);
    }
    applyLanguage();
  }

  function applyLanguage() {
    const activeSelections = $("#itemDialog").open
      ? $$(".option-group", $("#itemOptions")).map((group) => $("input:checked", group)?.value || "").filter(Boolean)
      : null;
    document.documentElement.lang = state.language;
    $$("[data-language]").forEach((button) => {
      const active = button.dataset.language === state.language;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    $("#appTitle").textContent = t("appTitle");
    document.title = t("appTitle");
    $("#menuTitle").textContent = t("menuTitle");
    $("#menuGuide").textContent = t("menuGuide");
    $("#categoryLabel").textContent = t("category");
    $("#subcategoryLabel").textContent = t("subcategory");
    $("#categoryTabs").setAttribute("aria-label", t("category"));
    $("#subcategoryTabs").setAttribute("aria-label", t("subcategory"));
    $("#cartUnit").textContent = t("points");
    $("#cartReviewText").textContent = t("reviewOrder");
    $("#cartTitle").textContent = t("cartTitle");
    $("#checkoutSetupTitle").textContent = t("checkoutTitle");
    $("#cartTotalLabel").textContent = t("total");
    $("#submitNote").textContent = t("submitNote");
    $("#successTitle").textContent = t("successTitle");
    $("#successSuffix").textContent = t("successSuffix");
    $("#continueOrderButton").textContent = t("continueOrder");
    $$("[data-close-dialog]").forEach((button) => button.setAttribute("aria-label", t("close")));
    $(".quantity-stepper").setAttribute("aria-label", t("quantity"));
    $("#decreaseQuantity").setAttribute("aria-label", t("decreaseQuantity"));
    $("#increaseQuantity").setAttribute("aria-label", t("increaseQuantity"));
    setConnectionState(state.connectionOk, state.connectionKey);
    renderSetupChoices();
    if (state.menu.length) renderMenu();
    renderCartDock();
    if ($("#itemDialog").open && state.activeItem) renderActiveItem(activeSelections);
    if ($("#cartDialog").open) renderCartDialog();
  }

  function renderSetupChoices() {
    normalizeSeatSelection();
    normalizePaymentSelection();
    const seatChoices = $("#seatChoices");
    const castOnly = isCastOnlyCart();
    const barCounterSelected = isBarCounterSelected();
    const officeSelected = isOfficeSelected();
    seatChoices.classList.toggle("is-table-picking", !state.tableNo);
    seatChoices.classList.toggle("is-bar-counter-selected", barCounterSelected);
    seatChoices.classList.toggle("is-office-selected", officeSelected);
    seatChoices.setAttribute("aria-label", barCounterSelected || officeSelected ? t("destinationSelection") : state.tableNo ? t("seatSelection") : t("tableSelection"));
    const multiSeatHint = state.tableNo && !barCounterSelected && !officeSelected && cartCount() >= 2
      ? `<small class="multi-seat-hint">${t("multipleAllowed")}</small>`
      : "";
    const destinationLegend = barCounterSelected || officeSelected ? t("destination") : state.tableNo ? t("seatNumber") : t("table");
    $("#seatChoiceLegend").innerHTML = `${destinationLegend} ${officeSelected ? "" : `<span>${t("required")}</span>`}${multiSeatHint}`;
    seatChoices.innerHTML = barCounterSelected ? `
      <button class="selection-button selected-bar-counter active" type="button" data-change-table>${t("barCounter")}</button>
    ` : officeSelected ? `
      <div class="selection-button selected-office active">${t("office")}</div>
    ` : `
      <div class="poker-table-surface" aria-hidden="true">
        <img class="poker-table-logo logo-left" src="./assets/logo-shinjuku-white.png" alt="">
        <img class="poker-table-logo logo-right" src="./assets/logo-shinjuku-white.png" alt="">
      </div>
      ${state.tableNo ? `
        <button class="poker-table-number${state.tableNo === OFFICE_TABLE ? " is-office" : ""}" type="button" data-change-table aria-label="${t("changeTable")}">${state.tableNo}</button>
      ` : `
        <div class="table-choice-overlay" aria-label="${t("tableSelection")}">
          ${TABLES.map((table) => `
            <button class="selection-button" type="button" data-table="${table}">${table}</button>
          `).join("")}
          ${castOnly ? "" : `<button class="selection-button bar-counter-choice" type="button" data-bar-counter>${t("barCounter")}</button>`}
        </div>
      `}
      ${SEATS.map((seat) => `
        <button class="selection-button poker-seat-button seat-position-${seat}${state.seatNos.includes(seat) ? " active" : ""}" type="button" data-seat="${seat}" aria-label="${state.language === "en" ? `Seat ${seat}` : `${seat}番シート`}"${state.tableNo ? "" : " disabled"}>${seat}</button>
      `).join("")}
    `;
    const multiPaymentHint = cartCount() >= 2 ? `<small class="multi-choice-hint">${t("multipleAllowed")}</small>` : "";
    $("#paymentChoiceLegend").innerHTML = `${t("paymentMethod")} <span${officeSelected ? ' class="optional-hint"' : ""}>${t(officeSelected ? "optional" : "required")}</span>${multiPaymentHint}`;
    $("#paymentChoices").setAttribute("aria-label", t("paymentSelection"));
    $("#paymentChoices").innerHTML = PAYMENT_METHODS.map((method) => `
      <button class="selection-button${state.paymentMethods.includes(method.id) ? " active" : ""}" type="button" data-payment="${method.id}">
        <span class="payment-icon" aria-hidden="true">${method.icon}</span>${t(method.labelKey)}
      </button>
    `).join("");
  }

  function handleTableChoice(event) {
    const button = event.target.closest("[data-table]");
    if (!button) return;
    const nextTable = button.dataset.table;
    if (state.tableNo === nextTable) {
      state.tableNo = "";
      state.seatNos = [];
    } else {
      state.tableNo = nextTable;
      state.seatNos = [];
    }
    renderSetupChoices();
    updateCheckoutState();
  }

  function handleSeatChoice(event) {
    if (event.target.closest("[data-bar-counter]")) {
      state.tableNo = BAR_COUNTER;
      state.seatNos = [];
      renderSetupChoices();
      updateCheckoutState();
      return;
    }
    if (event.target.closest("[data-table]")) {
      handleTableChoice(event);
      return;
    }
    if (event.target.closest("[data-change-table]")) {
      state.tableNo = "";
      state.seatNos = [];
      renderSetupChoices();
      updateCheckoutState();
      return;
    }
    const button = event.target.closest("[data-seat]");
    if (!button || !state.tableNo) return;
    const seat = button.dataset.seat;
    if (cartCount() < 2) {
      state.seatNos = [seat];
    } else if (state.seatNos.includes(seat)) {
      state.seatNos = state.seatNos.filter((value) => value !== seat);
    } else if (state.seatNos.length < Math.min(cartCount(), SEATS.length)) {
      state.seatNos = [...state.seatNos, seat];
    } else {
      toast(t("seatLimit", { count: Math.min(cartCount(), SEATS.length) }));
    }
    renderSetupChoices();
    updateCheckoutState();
  }

  function normalizeSeatSelection() {
    if (isOfficeSelected()) {
      state.seatNos = [];
      return;
    }
    if (isCastOnlyCart() && isBarCounterSelected()) {
      state.tableNo = "";
      state.seatNos = [];
      return;
    }
    if (isBarCounterSelected()) {
      state.seatNos = [];
      return;
    }
    const limit = Math.max(1, Math.min(cartCount(), SEATS.length));
    state.seatNos = state.seatNos.filter((seat) => SEATS.includes(seat)).slice(0, limit);
  }

  function handlePaymentChoice(event) {
    const button = event.target.closest("[data-payment]");
    if (!button) return;
    const paymentMethod = button.dataset.payment;
    if (cartCount() < 2) {
      state.paymentMethods = isOfficeSelected() && state.paymentMethods.includes(paymentMethod) ? [] : [paymentMethod];
    } else if (state.paymentMethods.includes(paymentMethod)) {
      state.paymentMethods = state.paymentMethods.filter((value) => value !== paymentMethod);
    } else if (state.paymentMethods.length < Math.min(cartCount(), PAYMENT_METHODS.length)) {
      state.paymentMethods = [...state.paymentMethods, paymentMethod];
    } else {
      toast(t("paymentLimit", { count: Math.min(cartCount(), PAYMENT_METHODS.length) }));
    }
    renderSetupChoices();
    updateCheckoutState();
  }

  function normalizePaymentSelection() {
    const validMethods = PAYMENT_METHODS.map((method) => method.id);
    const limit = Math.max(1, Math.min(cartCount(), validMethods.length));
    state.paymentMethods = state.paymentMethods.filter((method) => validMethods.includes(method)).slice(0, limit);
  }

  async function loadMenu() {
    const { data, error } = await state.supabase
      .from("drink_app_settings")
      .select("menu")
      .eq("id", "main")
      .maybeSingle();

    if (error || !Array.isArray(data?.menu) || !data.menu.length) {
      console.error(error);
      setConnectionState(false, "menuLoadFailed");
      toast(t("menuUnavailable"));
      return;
    }

    state.menu = normalizeMenu(data.menu);
    const initialCategory = state.menu.find((category) => category.id === "soft" || category.label === "ソフトドリンク") || state.menu[0];
    state.categoryId = initialCategory?.id || "";
    state.subcategoryId = initialCategory?.subcategories[0]?.id || "";
    setConnectionState(true, "acceptingOrders");
    renderMenu();
    updateCheckoutState();
  }

  function currentCastSchedule() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const value = (type) => Number(parts.find((part) => part.type === type)?.value || 0);
    const year = value("year");
    const month = value("month");
    const day = value("day");
    const hour = value("hour");
    const minute = value("minute");
    const beforeCutoff = hour < CAST_DAY_CUTOFF_HOUR;
    const sheetDate = new Date(Date.UTC(year, month - 1, day - (beforeCutoff ? 1 : 0)));
    return {
      sheetName: `${sheetDate.getUTCMonth() + 1}/${sheetDate.getUTCDate()}`,
      currentHour: hour + minute / 60 + (beforeCutoff ? 24 : 0),
    };
  }

  function loadCastNames() {
    const requestId = ++state.castRosterRequest;
    const schedule = currentCastSchedule();
    const sheetName = schedule.sheetName;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    let completed = false;

    state.castRosterLoading = true;
    state.castRosterError = false;
    state.castRosterDate = sheetName;
    if (state.categoryId === CAST_CATEGORY_ID) renderMenu();

    function cleanup() {
      window.clearTimeout(timeout);

    }

    function finish(response) {
      if (completed) return;
      completed = true;
      if (requestId !== state.castRosterRequest) {
        cleanup();
        return;
      }
      const responseOk = response?.ok === true && Array.isArray(response.names);
      state.castNames = responseOk ? response.names : [];
      if (responseOk) {
        state.castRosterDate = response.sheetName;
        if (Array.isArray(response.directory)) state.castDirectory = response.directory;
      }
      state.castRosterLoading = false;
      state.castRosterError = !responseOk;
      if (!state.castNames.includes(state.selectedCastName) && !state.castDirectory.includes(state.selectedCastName)) {
        state.selectedCastName = "";
      }
      cleanup();
      if (state.categoryId === CAST_CATEGORY_ID) renderMenu();
    }

    fetch(CAST_ROSTER_URL, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then(finish)
      .catch(() => finish(null));
  }

  function castCategory() {
    return { id: CAST_CATEGORY_ID, label: "キャスドリ", subcategories: [], items: [] };
  }

  function setConnectionState(ok, labelKey) {
    state.connectionOk = ok;
    state.connectionKey = labelKey;
    const badge = $("#connectionBadge");
    badge.textContent = t(labelKey);
    badge.classList.toggle("is-error", !ok);
  }

  function updateCheckoutState() {
    const seatLabel = state.seatNos.join("・");
    const selectedPaymentLabel = state.paymentMethods.map(paymentLabel).join("・");
    const destinationReady = hasDestination();
    const ready = Boolean(destinationReady && (isOfficeSelected() || state.paymentMethods.length));
    const destination = isBarCounterSelected() ? t("barCounter") : isOfficeSelected() ? t("office") : t("tableSeat", { table: state.tableNo, seat: seatLabel });
    const guide = $("#checkoutGuide");
    if (guide) {
      guide.textContent = ready
        ? selectedPaymentLabel ? t("selectedDestination", { destination, payment: selectedPaymentLabel }) : destination
        : isBarCounterSelected()
          ? t("selectPaymentAtBar")
        : isOfficeSelected()
          ? t("selectPaymentAtOffice")
        : state.tableNo && !state.seatNos.length
          ? t("selectSeatAtTable", { table: state.tableNo })
          : t("selectTableSeatPayment");
    }
    const button = $("#submitOrderButton");
    if (button) button.disabled = !ready || !state.cart.length || state.submitting;
  }

  function renderMenu() {
    const menuCategories = [...state.menu];
    const castInsertIndex = menuCategories.findIndex((category) => category.id === "alcohol") + 1;
    menuCategories.splice(Math.max(0, castInsertIndex), 0, { id: CAST_CATEGORY_ID, label: "キャスドリ" });
    const categories = [{ id: APPLICATIONS_CATEGORY_ID, label: "各種申請" }, ...menuCategories];
    $("#categoryTabs").innerHTML = categories.map((category) => `
      <button class="category-tab${category.id === state.categoryId ? " active" : ""}" type="button" data-category="${escapeHtml(category.id)}">${escapeHtml(menuText(category.label))}</button>
    `).join("");

    const applicationsActive = state.categoryId === APPLICATIONS_CATEGORY_ID;
    const castActive = state.categoryId === CAST_CATEGORY_ID;
    $("#menuTitle").textContent = t(applicationsActive ? "applicationsMenuTitle" : "menuTitle");
    $(".menu-level-secondary").hidden = applicationsActive || castActive;
    $("#menuGuide").textContent = t(applicationsActive
      ? "applicationsMenuGuide"
      : castActive
        ? "castMenuGuide"
        : "menuGuide");
    $("#productSections").classList.toggle("is-applications", applicationsActive);
    $("#productSections").classList.toggle("is-cast-drink", castActive);
    if (applicationsActive) {
      $("#subcategoryTabs").innerHTML = "";
      renderApplications();
      requestAnimationFrame(updateStickyOffsets);
      return;
    }

    const category = activeCategory();
    if (!category) return;
    if (!category.subcategories.some((subcategory) => subcategory.id === state.subcategoryId)) {
      state.subcategoryId = category.subcategories[0]?.id || "";
    }
    $("#subcategoryTabs").innerHTML = category.subcategories.map((subcategory) => `
      <button class="subcategory-tab${subcategory.id === state.subcategoryId ? " active" : ""}" type="button" data-subcategory="${escapeHtml(subcategory.id)}">${escapeHtml(menuText(subcategory.label))}</button>
    `).join("");

    const groups = category.subcategories.map((subcategory) => ({
      ...subcategory,
      items: category.items.filter((item) => item.subcategory_id === subcategory.id),
    })).filter((group) => group.items.length);
    $("#productSections").innerHTML = `${castActive ? renderCastRoster() : ""}${groups.map((group) => `
      <section class="product-group" data-product-group="${escapeHtml(group.id)}">
        <h3>${escapeHtml(menuText(group.label))}</h3>
        <div class="product-grid">
          ${group.items.map((item) => productButton(category, item)).join("")}
        </div>
      </section>
    `).join("")}`;
    requestAnimationFrame(updateStickyOffsets);
  }

  function renderCastRoster() {
    const status = state.castRosterLoading
      ? `<p class="cast-roster-status">${t("castRosterLoading")}</p>`
      : state.castRosterError
        ? `<p class="cast-roster-status is-error">${t("castRosterError")}</p>`
        : state.castNames.length
          ? castNameGrid(state.castNames)
          : `<p class="cast-roster-status">${t("noCastOnDuty")}</p>`;
    return `
      <section class="cast-roster-panel" aria-labelledby="castRosterTitle">
        <div class="cast-roster-heading">
          <div>
            <h3 id="castRosterTitle">${t("selectCast")}</h3>
            <p>${t("castRosterDate", { date: state.castRosterDate || currentCastSchedule().sheetName })}・${formatPrice(CAST_DRINK_PRICE)}</p>
          </div>
          <button class="cast-roster-refresh" type="button" data-refresh-cast-roster aria-label="${t("refreshCastRoster")}" title="${t("refreshCastRoster")}">↻</button>
        </div>
        ${status}
        <p class="cast-roster-guide${state.selectedCastName ? " is-selected" : ""}">${state.selectedCastName
          ? t("selectedCast", { name: state.selectedCastName })
          : t("selectCastFirst")}</p>
        <div class="cast-directory">
          <h4>${t("ggplCastList")}</h4>
          ${castNameGrid(state.castDirectory)}
        </div>
      </section>
    `;
  }

  function castNameGrid(names) {
    return `<div class="cast-name-grid">${names.map((name) => `
      <button class="cast-name-button${name === state.selectedCastName ? " active" : ""}" type="button" data-cast-name="${escapeHtml(name)}" aria-pressed="${name === state.selectedCastName}">${escapeHtml(name)}</button>
    `).join("")}</div>`;
  }

  function renderApplications() {
    $("#productSections").innerHTML = `
      <section class="applications-portal" aria-labelledby="applicationsTitle">
        <div class="applications-inner">
          <div class="applications-heading">
            <p>GG新宿</p>
            <h3 id="applicationsTitle">${escapeHtml(menuText("各種申請・ご案内"))}</h3>
          </div>
          <div class="application-link-list">
            ${APPLICATION_LINKS.map((link) => `
              <a class="application-link" href="${escapeHtml(applicationHref(link))}" target="_blank" rel="noopener noreferrer">
                <span class="application-link-icon" aria-hidden="true">${link.image
                  ? `<img src="${escapeHtml(link.image)}" alt="">`
                  : escapeHtml(link.iconText || "")}</span>
                <span class="application-link-copy">
                  <strong>${escapeHtml(menuText(link.label))}</strong>
                  ${link.note ? `<small>${escapeHtml(menuText(link.note))}</small>` : ""}
                </span>
                <span class="application-link-arrow" aria-hidden="true">↗</span>
              </a>
            `).join("")}
          </div>
          <img class="application-identity-guide" src="./assets/gameid-identity-guide.jpg?v=2026100801" alt="本人確認のお手続き">
          <article class="gameid-notice">
            <h3>GameIDアプリの重要なお知らせ</h3>
            <p>${escapeHtml(GAME_ID_NOTICE)}</p>
          </article>
        </div>
      </section>
    `;
  }

  function updateStickyOffsets() {
    const header = $(".customer-header");
    const primaryLevel = $(".menu-level-primary");
    if (!header || !primaryLevel) return;
    document.documentElement.style.setProperty("--customer-header-height", `${Math.ceil(header.getBoundingClientRect().height)}px`);
    document.documentElement.style.setProperty("--menu-primary-height", `${Math.ceil(primaryLevel.getBoundingClientRect().height)}px`);
  }

  function productButton(category, item) {
    const castItem = category.id === CAST_CATEGORY_ID;
    const count = state.cart.filter((entry) => entry.categoryId === category.id && entry.itemId === item.id
      && (!castItem || entry.castName === state.selectedCastName))
      .reduce((sum, entry) => sum + entry.quantity, 0);
    const productImage = {
      "水": "./assets/crystal-geyser.png",
      "ペリエ": "./assets/perrier.png",
      "レッドブル（ノーマル）": "./assets/red-bull-original.png?v=2026100101",
      "レッドブル（ノンシュガー）": "./assets/red-bull-sugarfree.png?v=2026100501",
      "レッドブル（パープル）": "./assets/red-bull-purple.png?v=2026100501",
      "コロナビール": "./assets/corona-extra.png?v=2026100101",
      "ハイネケン": "./assets/heineken.png?v=2026100101",
      "PUNK IPA": "./assets/punk-ipa.png?v=2026100101",
      "角": "./assets/suntory-kaku.png?v=2026100101",
      "メーカーズマーク": "./assets/makers-mark.png?v=2026100101",
      "ジャックダニエル": "./assets/jack-daniels.png?v=2026100101",
      "I.W ハーパー": "./assets/iw-harper.png?v=2026100101",
      "ワイルドターキー8年": "./assets/wild-turkey-8.png?v=2026100101",
      "ジョニーウォーカー": "./assets/johnnie-walker.png?v=2026100101",
      "グレンフィディック12年": "./assets/glenfiddich-12.png?v=2026100101",
      "ボウモア12年": "./assets/bowmore-12.png?v=2026100101",
      "ラフロイグ10年": "./assets/laphroaig-10.png?v=2026100101",
      "白州": "./assets/hakushu.png?v=2026100101",
      "マッカラン": "./assets/macallan.png?v=2026100101",
      "いいちこ": "./assets/iichiko.png?v=2026100101",
      "黒霧島": "./assets/kuro-kirishima.png?v=2026100101",
      "鍛高譚": "./assets/tantakatan.png?v=2026100101",
      "カシス": "./assets/cassis.png?v=2026100101",
      "ピーチ": "./assets/peachtree.png?v=2026100101",
      "マリブ": "./assets/malibu.png?v=2026100101",
      "ミスティア": "./assets/mistia.png?v=2026100101",
      "カルーア": "./assets/kahlua.png?v=2026100101",
      "コアントロー": "./assets/cointreau.png?v=2026100101",
      "ディタ": "./assets/dita.png?v=2026100101",
      "ジン": "./assets/gin.png?v=2026100101",
      "ウォッカ": "./assets/vodka.png?v=2026100201",
      "ラム": "./assets/rum.png?v=2026100201",
      "サウザテキーラ": "./assets/sauza.png?v=2026100201",
      "サウザ": "./assets/sauza.png?v=2026100201",
      "アネホ1800": "./assets/anejo-1800.png?v=2026100201",
      "タランチュラ": "./assets/tarantula.png?v=2026100201",
      "ストロベリーテキーラ": "./assets/strawberry-tequila.png?v=2026100201",
      "モエ・エ・シャンドン": "./assets/moet-chandon.png?v=2026100301",
      "モエ・エ・シャンドン・ロゼ": "./assets/moet-chandon-rose.png?v=2026100301",
      "ヴーヴ・クリエ・イエロー": "./assets/veuve-yellow.png?v=2026100301",
      "ドン・ペリニョン": "./assets/dom-perignon.png?v=2026100401",
      "ドン・ペリニョン ロゼ": "./assets/dom-perignon-rose.png?v=2026100401",
      "アルマンド・ゴールド": "./assets/armand-gold.png?v=2026100401",
    }[item.name.trim()] || "";
    const splitRedBullName = state.language === "ja"
      ? item.name.trim().match(/^レッドブル（(.+)）$/)
      : null;
    const multilineProductName = splitRedBullName || [
      "オリジナルシャンパン",
      "モエ・エ・シャンドン",
      "モエ・エ・シャンドン・ロゼ",
      "ヴーヴ・クリエ・イエロー",
      "ドン・ペリニョン",
      "ドン・ペリニョン ロゼ",
      "エンジェル",
      "アルマンド・ゴールド",
      "シャンメリー",
    ].includes(item.name.trim());
    const coverProductImage = ["ペリエ", "ハイネケン"].includes(item.name.trim());
    const bottomCropProductImage = item.name.trim() === "黒霧島";
    return `
      <button class="product-button${productImage ? " has-product-image" : ""}" type="button" data-item="${escapeHtml(item.id)}"${castItem && !state.selectedCastName ? " disabled" : ""}>
        ${count ? `<span class="product-cart-count">${count}</span>` : ""}
        <span class="product-name${multilineProductName ? " force-two-lines" : ""}">${splitRedBullName
          ? `<span class="product-name-line">レッドブル</span><span class="product-name-line">${escapeHtml(`（${splitRedBullName[1]}）`)}</span>`
          : escapeHtml(menuText(item.name))}</span>
        <span class="product-price">${formatPrice(item.price)}</span>
        ${productImage ? `<img class="product-image${coverProductImage ? " product-image-square" : ""}${bottomCropProductImage ? " product-image-bottom-crop" : ""}" src="${escapeHtml(productImage)}" alt="" aria-hidden="true">` : ""}
      </button>
    `;
  }

  function handleCategoryChoice(event) {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    state.categoryId = button.dataset.category;
    state.subcategoryId = state.categoryId === APPLICATIONS_CATEGORY_ID
      ? ""
      : activeCategory()?.subcategories?.[0]?.id || "";
    renderMenu();
    if (state.categoryId === CAST_CATEGORY_ID) loadCastNames();
    requestAnimationFrame(ensureMenuHeadingVisible);
  }

  function ensureMenuHeadingVisible() {
    const heading = $(".section-heading");
    const header = $(".customer-header");
    if (!heading || !header) return;
    const headingTop = heading.getBoundingClientRect().top;
    const visibleTop = header.getBoundingClientRect().bottom + 8;
    if (headingTop >= visibleTop) return;
    const top = window.scrollY + headingTop - visibleTop;
    window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
  }

  function handleSubcategoryChoice(event) {
    const button = event.target.closest("[data-subcategory]");
    if (!button) return;
    state.subcategoryId = button.dataset.subcategory;
    renderMenu();
    requestAnimationFrame(() => scrollToProductGroup(state.subcategoryId));
  }

  function scrollToProductGroup(subcategoryId) {
    const group = $(`[data-product-group="${cssEscape(subcategoryId)}"]`);
    const header = $(".customer-header");
    const primaryLevel = $(".menu-level-primary");
    const subcategoryLevel = $(".menu-level-secondary");
    if (!group || !subcategoryLevel) return;
    const offset = (header?.offsetHeight || 0) + (primaryLevel?.offsetHeight || 0) + subcategoryLevel.offsetHeight + 10;
    const top = window.scrollY + group.getBoundingClientRect().top - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  function handleProductChoice(event) {
    if (event.target.closest("[data-refresh-cast-roster]")) {
      loadCastNames();
      return;
    }
    const castNameButton = event.target.closest("[data-cast-name]");
    if (castNameButton) {
      selectCastDrink(castNameButton.dataset.castName);
      renderMenu();
      return;
    }
    const button = event.target.closest("[data-item]");
    if (!button) return;
    const category = activeCategory();
    if (category?.id === CAST_CATEGORY_ID && !state.selectedCastName) {
      toast(t("selectCastFirst"));
      return;
    }
    const item = category?.items.find((entry) => entry.id === button.dataset.item);
    if (!item) return;
    openItem(category, item);
  }

  function selectCastDrink(castName) {
    const existing = state.cart.find((item) => item.categoryId === CAST_CATEGORY_ID && item.castName === castName);
    state.selectedCastName = castName;
    state.cart = [{
      id: existing?.id || crypto.randomUUID(),
      categoryId: CAST_CATEGORY_ID,
      itemId: `cast-${castName}`,
      name: `${castName}　キャスドリ`,
      price: CAST_DRINK_PRICE,
      quantity: 1,
      options: [],
      castName,
    }];
    if (isBarCounterSelected()) state.tableNo = "";
    state.seatNos = [];
    normalizePaymentSelection();
    renderCartDock();
    updateCheckoutState();
  }

  function openItem(category, item) {
    const castName = category.id === CAST_CATEGORY_ID ? state.selectedCastName : "";
    const cartItem = state.cart.find((entry) => entry.categoryId === category.id && entry.itemId === item.id
      && (category.id !== CAST_CATEGORY_ID || entry.castName === castName));
    state.activeItem = { category, item, castName, cartItemId: cartItem?.id || "" };
    state.quantity = cartItem?.quantity || 1;
    renderActiveItem();
    $("#itemDialog").showModal();
  }

  function renderActiveItem(selectedOptions = null) {
    if (!state.activeItem) return;
    const { category, item, cartItemId } = state.activeItem;
    const cartItem = cartItemId ? state.cart.find((entry) => entry.id === cartItemId) : null;
    const options = Array.isArray(selectedOptions) ? selectedOptions : cartItem?.options || [];
    $("#itemCategory").textContent = category.id === CAST_CATEGORY_ID
      ? `${menuText(category.label)} / ${cartItem?.castName || state.activeItem.castName}`
      : menuText(category.label);
    $("#itemName").textContent = menuText(item.name);
    $("#itemPrice").textContent = formatPrice(item.price);
    const description = itemDescription(item.name);
    $("#itemDescription").textContent = description;
    $("#itemDescription").hidden = !description;
    $("#itemQuantity").textContent = String(state.quantity);
    $("#itemOptions").innerHTML = item.optionGroups
      .map((group, groupIndex) => optionGroup(group, groupIndex, options))
      .join("");
    $("#addToCartButton").textContent = cartItem ? t("updateCart") : t("addToCart");
  }

  function itemDescription(itemName) {
    const description = window.DRINK_DESCRIPTIONS?.[String(itemName || "").trim()];
    if (typeof description === "string") return description.trim();
    if (!description || typeof description !== "object") return "";
    const preferred = state.language === "en" ? description.en : description.ja;
    const fallback = state.language === "en" ? description.ja : description.en;
    return String(preferred || fallback || "").trim();
  }

  function optionGroup(group, groupIndex, selectedOptions = []) {
    const name = `option-${groupIndex}`;
    const selectedChoice = group.choices.find((choice) => selectedOptions.includes(String(choice))) || "";
    return `
      <fieldset class="option-group" data-required="${group.required ? "true" : "false"}">
        <legend>${escapeHtml(menuText(group.label))}${group.required ? `<span class="required-label">${t("required")}</span>` : ""}</legend>
        <div class="option-choices">
          ${group.required ? "" : `<label class="option-choice"><input type="radio" name="${name}" value="" ${selectedChoice ? "" : "checked"}><span>${t("none")}</span></label>`}
          ${group.choices.map((choice, index) => `
            <label class="option-choice"><input type="radio" name="${name}" value="${escapeHtml(choice)}" ${selectedChoice === String(choice) || (!selectedChoice && group.required && index === 0) ? "checked" : ""}><span>${escapeHtml(menuText(choice))}</span></label>
          `).join("")}
        </div>
      </fieldset>
    `;
  }

  function changeItemQuantity(delta) {
    if (delta < 0 && state.quantity <= 1) {
      const cartItemId = state.activeItem?.cartItemId;
      const itemName = state.activeItem?.item?.name || "商品";
      if (cartItemId) {
        state.cart = state.cart.filter((entry) => entry.id !== cartItemId);
        renderMenu();
        renderCartDock();
        toast(t("removedFromCart", { item: menuText(itemName) }));
      }
      state.activeItem = null;
      $("#itemDialog").close();
      return;
    }
    state.quantity = Math.max(1, Math.min(20, state.quantity + delta));
    $("#itemQuantity").textContent = String(state.quantity);
  }

  function addActiveItemToCart(event) {
    event.preventDefault();
    if (!state.activeItem) return;
    const { category, item, castName, cartItemId } = state.activeItem;
    const options = $$(".option-group", $("#itemOptions"))
      .map((group) => $("input:checked", group)?.value || "")
      .filter(Boolean);
    const cartItem = cartItemId ? state.cart.find((entry) => entry.id === cartItemId) : null;
    if (category.id !== CAST_CATEGORY_ID && isCastOnlyCart()) {
      state.cart = [];
      state.selectedCastName = "";
    }
    if (cartItem) {
      cartItem.quantity = state.quantity;
      cartItem.options = options;
      if (category.id === CAST_CATEGORY_ID) cartItem.castName = castName;
    } else {
      state.cart.push({
        id: crypto.randomUUID(),
        categoryId: category.id,
        itemId: item.id,
        name: item.name,
        price: item.price,
        quantity: state.quantity,
        options,
        castName: category.id === CAST_CATEGORY_ID ? castName : "",
      });
    }
    state.activeItem = null;
    $("#itemDialog").close();
    renderMenu();
    renderCartDock();
    toast(t(cartItem ? "updatedQuantity" : "addedToCart", { item: menuText(item.name) }));
  }

  function renderCartDock() {
    const count = cartCount();
    $("#cartDock").hidden = count === 0;
    $("#cartCount").textContent = String(count);
    $("#cartUnit").textContent = state.language === "en" && count === 1 ? " item" : t("points");
    $("#cartTotal").textContent = formatPrice(cartTotal());
  }

  function openCart() {
    renderCartDialog();
    $("#cartDialog").showModal();
  }

  function renderCartDialog() {
    renderSetupChoices();
    $("#cartItems").innerHTML = state.cart.map((item) => `
      <article class="cart-item" data-cart-id="${escapeHtml(item.id)}">
        <div>
          <h3>${escapeHtml(menuText(item.name))}${item.categoryId === CAST_CATEGORY_ID ? "" : ` × ${item.quantity}`}</h3>
          ${item.options.length ? `<p>${escapeHtml(item.options.map(menuText).join(" / "))}</p>` : ""}
          <span>${formatPrice(item.price * item.quantity)}</span>
        </div>
        <div class="cart-item-tools">
          ${item.categoryId === CAST_CATEGORY_ID ? "" : `
            <button type="button" data-cart-action="decrease" aria-label="${t("decreaseQuantity")}">−</button>
            <button type="button" data-cart-action="increase" aria-label="${t("increaseQuantity")}">＋</button>
          `}
          <button class="remove-item" type="button" data-cart-action="remove" aria-label="${t("remove")}">×</button>
        </div>
      </article>
    `).join("");
    $("#cartDialog .cart-summary").hidden = false;
    $("#dialogCartTotal").textContent = formatPrice(cartTotal());
    $("#submitOrderButton").disabled = !checkoutReady();
    $("#submitOrderButton").textContent = t(state.submitting ? "submitting" : "submitOrder");
    updateCheckoutState();
  }

  function handleCartAction(event) {
    const button = event.target.closest("[data-cart-action]");
    const row = button?.closest("[data-cart-id]");
    if (!button || !row) return;
    const item = state.cart.find((entry) => entry.id === row.dataset.cartId);
    if (!item) return;
    if (button.dataset.cartAction === "increase") item.quantity = Math.min(20, item.quantity + 1);
    if (button.dataset.cartAction === "decrease") {
      if (item.quantity <= 1) {
        state.cart = state.cart.filter((entry) => entry.id !== item.id);
      } else {
        item.quantity -= 1;
      }
    }
    if (button.dataset.cartAction === "remove") state.cart = state.cart.filter((entry) => entry.id !== item.id);
    if (!state.cart.some((entry) => entry.categoryId === CAST_CATEGORY_ID)) state.selectedCastName = "";
    if (!state.cart.length) $("#cartDialog").close();
    renderMenu();
    renderCartDock();
    renderCartDialog();
  }

  // A store day begins at 06:00 JST. Do not link browsers across days.
  function orderBrowserId(startedAt) {
    const day = new Date(startedAt + (9 - CAST_DAY_CUTOFF_HOUR) * 3600000)
      .toISOString().slice(0, 10);
    const key = "ggsj.mobileOrderDay";
    try {
      const saved = localStorage.getItem(key) || "";
      if (saved.startsWith(day + ":") && /^[a-f0-9]{12}$/.test(saved.slice(11))) return saved.slice(11);
      const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
      localStorage.setItem(key, day + ":" + id);
      return id;
    } catch {
      return null;
    }
  }

  async function submitOrder() {
    if (!checkoutReady()) {
      toast(t("selectDestinationPayment"));
      return;
    }
    if (!state.cart.length || state.submitting) return;
    state.submitting = true;
    renderCartDialog();
    const startedAt = Date.now();
    const submission = isOfficeSelected() ? null : {
      browserId: orderBrowserId(startedAt),
      cartId: crypto.randomUUID(),
      sentAt: startedAt,
    };
    const barCounterSelected = isBarCounterSelected();
    let rowIndex = 0;
    const rows = state.cart.flatMap((item) => Array.from({ length: item.quantity }, (_, index) => {
      const currentRowIndex = rowIndex++;
      const now = new Date(startedAt + currentRowIndex).toISOString();
      const castOrder = item.categoryId === CAST_CATEGORY_ID;
      const noteParts = [];
      if (item.options.length) noteParts.push(`オプション: ${item.options.join(" / ")}`);
      return {
        id: crypto.randomUUID(),
        created_at: now,
        updated_at: now,
        source: "table",
        drink_name: item.name,
        quantity: 1,
        target: castOrder ? CAST_STORAGE_TARGET : barCounterSelected ? "bar" : "ring",
        table_no: castOrder ? state.tableNo : barCounterSelected ? "" : state.tableNo,
        seat_no: castOrder ? (isOfficeSelected() ? CAST_STORAGE_SEAT : `${CAST_STORAGE_SEAT}:${state.seatNos.join("・")}`) : barCounterSelected || isOfficeSelected() ? "" : state.seatNos.join("・"),
        payment_status: "uncollected",
        payment_method: state.paymentMethods.length ? state.paymentMethods[currentRowIndex % state.paymentMethods.length] : "unknown",
        notes: noteParts.join(" / "),
        status: "ordered",
        made_at: null,
        served_at: null,
        paid_at: null,
        events: [submission
          ? { type: "ordered", at: now, ...submission, category: item.categoryId }
          : { type: "ordered", at: now }],
      };
    }));

    let error;
    try {
      ({ error } = await state.supabase.from("drink_orders").insert(rows));
    } catch (failure) {
      error = failure;
    }
    state.submitting = false;
    if (error) {
      console.error(error);
      renderCartDialog();
      toast(t(error.code === "42501" ? "sendPermissionFailed" : "sendFailed"));
      return;
    }

    const table = state.tableNo;
    const seat = state.seatNos.join("・");
    state.cart = [];
    $("#cartDialog").close();
    $("#successTable").textContent = barCounterSelected ? t("barCounter") : isOfficeSelected() ? t("office") : t("successTable", { table, seat });
    $("#successDialog").showModal();
    renderMenu();
    renderCartDock();
  }

  function normalizeMenu(menu) {
    return menu.map((category, categoryIndex) => {
      const subcategories = Array.isArray(category.subcategories) && category.subcategories.length
        ? category.subcategories.map((subcategory, index) => ({
            id: String(subcategory.id || `${categoryIndex}-${index}`),
            label: String(subcategory.label || subcategory.name || "メニュー"),
          }))
        : [{ id: "default", label: "メニュー" }];
      const isAlcohol = category.id === "alcohol" || category.label === "アルコール";
      const visibleSubcategories = isAlcohol
        ? subcategories.filter((subcategory) => subcategory.id !== "champagne" && subcategory.label !== "シャンパン")
        : subcategories;
      const visibleSubcategoryIds = new Set(visibleSubcategories.map((subcategory) => subcategory.id));
      return {
        id: String(category.id || `category-${categoryIndex}`),
        label: String(category.label || category.name || "メニュー"),
        subcategories: visibleSubcategories,
        items: (Array.isArray(category.items) ? category.items : []).map((item, itemIndex) => withStrawOption({
          id: String(item.id || `item-${itemIndex}`),
          name: String(item.name || item.label || "商品"),
          price: Math.max(0, Number(item.price || 0)),
          subcategory_id: String(item.subcategory_id || subcategories[0].id),
          optionGroups: normalizeOptionGroups(item.optionGroups || item.options || []),
        }, category.id, category.label)).filter((item) => visibleSubcategoryIds.has(item.subcategory_id)),
      };
    }).filter((category) => category.items.length);
  }

  function normalizeOptionGroups(groups) {
    return (Array.isArray(groups) ? groups : []).map((group, index) => ({
      id: String(group.id || `option-${index}`),
      label: String(group.label || group.name || "オプション"),
      choices: (Array.isArray(group.choices) ? group.choices : []).map(String).filter(Boolean),
      required: Boolean(group.required),
    })).filter((group) => group.choices.length);
  }

  function withStrawOption(item, categoryId, categoryLabel) {
    const isAlcohol = categoryId === "alcohol" || categoryLabel === "アルコール";
    const isWaterOrPerrier = (categoryId === "soft" || categoryLabel === "ソフトドリンク")
      && ["水", "ペリエ"].includes(item.name);
    if ((!isAlcohol && !isWaterOrPerrier)
      || item.optionGroups.some((group) => group.choices.includes("ストローあり"))) return item;
    return {
      ...item,
      optionGroups: [...item.optionGroups, { id: "straw", label: "ストロー", choices: ["ストローあり"], required: false }],
    };
  }

  function activeCategory() {
    if (state.categoryId === CAST_CATEGORY_ID) return castCategory();
    return state.menu.find((category) => category.id === state.categoryId) || state.menu[0];
  }

  function cartCount() {
    return state.cart.reduce((sum, item) => sum + item.quantity, 0);
  }

  function cartTotal() {
    return state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }

  function isCastOnlyCart() {
    return Boolean(state.cart.length && state.cart.every((item) => item.categoryId === CAST_CATEGORY_ID));
  }

  function checkoutReady() {
    return Boolean(hasDestination() && (isOfficeSelected() || state.paymentMethods.length) && state.cart.length && !state.submitting);
  }

  function hasDestination() {
    return Boolean(state.tableNo && (isBarCounterSelected() || isOfficeSelected() || state.seatNos.length));
  }

  function paymentLabel(value) {
    const method = PAYMENT_METHODS.find((entry) => entry.id === value);
    return method ? t(method.labelKey) : "";
  }

  function isBarCounterSelected() {
    return state.tableNo === BAR_COUNTER;
  }

  function isOfficeSelected() {
    return state.tableNo === OFFICE_TABLE;
  }

  function formatPrice(value) {
    return `¥${Number(value || 0).toLocaleString(state.language === "en" ? "en-US" : "ja-JP")}`;
  }

  function t(key, replacements = {}) {
    const dictionaries = window.CUSTOMER_I18N?.ui || {};
    const template = dictionaries[state.language]?.[key] || dictionaries.ja?.[key] || key;
    return Object.entries(replacements).reduce(
      (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
      template,
    );
  }

  function menuText(value) {
    const text = String(value ?? "");
    return state.language === "en" ? window.CUSTOMER_I18N?.menu?.[text] || text : text;
  }

  function savedLanguage() {
    try {
      return localStorage.getItem("customerLanguage") === "en" ? "en" : "ja";
    } catch (error) {
      console.warn("Language preference could not be read", error);
      return "ja";
    }
  }

  function toast(message) {
    const node = $("#toast");
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { node.hidden = true; }, 2600);
  }

  function cssEscape(value) {
    return window.CSS?.escape ? window.CSS.escape(value) : String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
})();
