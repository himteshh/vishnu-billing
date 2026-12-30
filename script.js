(() => {
  "use strict";

  const MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];
  const MIN_PREVIEW_ROWS = 10;
  const STORAGE_KEY = "vishnu_billing_draft_v1";
  const UPI_ID = "vishnutravels1153@oksbi";
  const UPI_NAME = "Vishnu Tour and Travels";
  let lastQrUri = "";

  const state = {
    items: [createEmptyItem(1)]
  };

  // DOM Elements
  const clientNameEl = document.getElementById("clientName");
  const clientAddressEl = document.getElementById("clientAddress");
  const clientGstinEl = document.getElementById("clientGstin");
  const invoiceNoEl = document.getElementById("invoiceNo");
  const invoiceDateEl = document.getElementById("invoiceDate");
  const invoiceStateEl = document.getElementById("invoiceState");
  const daysColHeaderEl = document.getElementById("daysColHeader");
  const formDaysHeaderEl = document.getElementById("formDaysHeader");
  const itemsBodyEl = document.getElementById("itemsBody");
  const addRowBtn = document.getElementById("addRowBtn");
  const taxTypeEl = document.getElementById("taxType");
  const otherChargesEl = document.getElementById("otherCharges");
  const qrAmountLockEl = document.getElementById("qrAmountLock");
  const qrToggleStatusEl = document.getElementById("qrToggleStatus");
  const printBtn = document.getElementById("printBtn");
  const resetBtn = document.getElementById("resetBtn");
  const mobilePreviewBtn = document.getElementById("mobilePreviewBtn");
  const mobileBackBtn = document.getElementById("mobileBackBtn");
  const mobilePrintBtn = document.getElementById("mobilePrintBtn");

  // Form summary elements
  const formGrossEl = document.getElementById("formGross");
  const formTaxEl = document.getElementById("formTax");
  const formTotalEl = document.getElementById("formTotal");

  // Preview elements
  const prevClientNameEl = document.getElementById("prevClientName");
  const prevClientAddressEl = document.getElementById("prevClientAddress");
  const prevClientGstinEl = document.getElementById("prevClientGstin");
  const prevInvoiceNoEl = document.getElementById("prevInvoiceNo");
  const prevInvoiceDateEl = document.getElementById("prevInvoiceDate");
  const prevStateEl = document.getElementById("prevState");
  const prevDaysHeaderEl = document.getElementById("prevDaysHeader");
  const prevItemsBodyEl = document.getElementById("prevItemsBody");

  const wordsCellEl = document.getElementById("wordsCell");
  const prevAmountWordsEl = document.getElementById("prevAmountWords");
  const prevGrossEl = document.getElementById("prevGross");
  const prevSgstEl = document.getElementById("prevSgst");
  const prevCgstEl = document.getElementById("prevCgst");
  const prevIgstEl = document.getElementById("prevIgst");
  const prevOtherChargesEl = document.getElementById("prevOtherCharges");
  const prevTotalEl = document.getElementById("prevTotal");
  const prevUpiQrEl = document.getElementById("prevUpiQr");
  const prevQrAmountEl = document.getElementById("prevQrAmount");
  const sgstRowEl = document.getElementById("sgstRow");
  const cgstRowEl = document.getElementById("cgstRow");
  const igstRowEl = document.getElementById("igstRow");

  const previewStageEl = document.getElementById("previewStage");
  const invoiceScaleBoxEl = document.getElementById("invoiceScaleBox");
  const invoiceSheetEl = document.getElementById("invoiceSheet");

  function createEmptyItem(slNo) {
    return {
      slNo: String(slNo),
      vehicleNo: "",
      days: "",
      description: "CAB SERVICE (PICKUP & DROP)",
      totalKm: "",
      rate: "",
      price: "",
      manualPrice: false
    };
  }

  function saveDraft() {
    try {
      const payload = {
        clientName: clientNameEl.value,
        clientAddress: clientAddressEl.value,
        clientGstin: clientGstinEl.value,
        invoiceNo: invoiceNoEl.value,
        invoiceDate: invoiceDateEl.value,
        invoiceState: invoiceStateEl.value,
        daysColHeader: daysColHeaderEl.value,
        taxType: taxTypeEl.value,
        otherCharges: otherChargesEl.value,
        qrAmountLock: Boolean(qrAmountLockEl && qrAmountLockEl.checked),
        items: state.items
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return;

      if (typeof saved.clientName === "string") clientNameEl.value = saved.clientName;
      if (typeof saved.clientAddress === "string") clientAddressEl.value = saved.clientAddress;
      if (typeof saved.clientGstin === "string") clientGstinEl.value = saved.clientGstin;
      if (typeof saved.invoiceNo === "string") invoiceNoEl.value = saved.invoiceNo;
      if (typeof saved.invoiceDate === "string") invoiceDateEl.value = saved.invoiceDate;
      if (typeof saved.invoiceState === "string") invoiceStateEl.value = saved.invoiceState;
      if (typeof saved.daysColHeader === "string") daysColHeaderEl.value = saved.daysColHeader;
      if (saved.taxType === "SGST_CGST" || saved.taxType === "IGST") {
        taxTypeEl.value = saved.taxType;
      }
      if (typeof saved.otherCharges === "string") otherChargesEl.value = saved.otherCharges;
      if (qrAmountLockEl && typeof saved.qrAmountLock === "boolean") {
        qrAmountLockEl.checked = saved.qrAmountLock;
      }

      if (Array.isArray(saved.items) && saved.items.length > 0) {
        state.items = saved.items.map((item, idx) => ({
          slNo: typeof item?.slNo === "string" ? item.slNo : String(idx + 1),
          vehicleNo: typeof item?.vehicleNo === "string" ? item.vehicleNo : "",
          days: typeof item?.days === "string" ? item.days : "",
          description:
            typeof item?.description === "string"
              ? item.description
              : "CAB SERVICE (PICKUP & DROP)",
          totalKm: typeof item?.totalKm === "string" ? item.totalKm : "",
          rate: typeof item?.rate === "string" ? item.rate : "",
          price: typeof item?.price === "string" ? item.price : "",
          manualPrice: Boolean(item?.manualPrice)
        }));
      }
    } catch {
      // Ignore malformed stored JSON
    }
  }

  function round2(num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  }

  function formatINR(value) {
    const num = Number(value) || 0;
    return num.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatNumberClean(raw) {
    if (raw === "" || raw === null || raw === undefined) return "";
    const num = Number(raw);
    if (!Number.isFinite(num)) return String(raw);
    const hasFraction = Math.abs(num % 1) > 1e-9;
    return num.toLocaleString("en-IN", {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2
    });
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate) return "";
    const parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    const year = parts[0];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const day = parts[2].padStart(2, "0");
    if (monthIndex < 0 || monthIndex > 11) return isoDate;
    return `${day}-${MONTHS[monthIndex]}-${year}`;
  }

  function twoDigitWords(n) {
    const ones = [
      "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
      "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
      "Seventeen", "Eighteen", "Nineteen"
    ];
    const tens = [
      "", "", "Twenty", "Thirty", "Forty", "Fifty",
      "Sixty", "Seventy", "Eighty", "Ninety"
    ];
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return o ? `${tens[t]} ${ones[o]}` : tens[t];
  }

  function integerToIndianWords(num) {
    if (num === 0) return "Zero";

    const parts = [];
    const crores = Math.floor(num / 10000000);
    if (crores > 0) {
      parts.push(`${integerToIndianWords(crores)} Crore`);
      num %= 10000000;
    }

    const lakhs = Math.floor(num / 100000);
    if (lakhs > 0) {
      parts.push(`${twoDigitWords(lakhs)} Lakh`);
      num %= 100000;
    }

    const thousands = Math.floor(num / 1000);
    if (thousands > 0) {
      parts.push(`${twoDigitWords(thousands)} Thousand`);
      num %= 1000;
    }

    const hundreds = Math.floor(num / 100);
    if (hundreds > 0) {
      parts.push(`${twoDigitWords(hundreds)} Hundred`);
      num %= 100;
    }

    if (num > 0) {
      parts.push(twoDigitWords(num));
    }

    return parts.join(" ").trim();
  }

  function numberToIndianRupeesWords(amount) {
    const safeAmount = Math.max(0, Number(amount) || 0);
    const totalPaise = Math.round(safeAmount * 100);
    const rupees = Math.floor(totalPaise / 100);
    const paise = totalPaise % 100;

    if (rupees === 0 && paise === 0) {
      return "Zero Rupees Only";
    }

    if (rupees === 0) {
      return `${twoDigitWords(paise)} ${paise === 1 ? "Paisa" : "Paise"} Only`;
    }

    const rupeeLabel = rupees === 1 ? "Rupee" : "Rupees";
    let result = `${integerToIndianWords(rupees)} ${rupeeLabel}`;

    if (paise > 0) {
      const paiseLabel = paise === 1 ? "Paisa" : "Paise";
      result += ` and ${twoDigitWords(paise)} ${paiseLabel}`;
    }

    return `${result} Only`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getRowComputedPrice(item) {
    if (item.manualPrice && item.price !== "") {
      const manual = parseFloat(item.price);
      return Number.isFinite(manual) ? round2(manual) : 0;
    }
    const km = parseFloat(item.totalKm);
    const rate = parseFloat(item.rate);
    if (Number.isFinite(km) && Number.isFinite(rate)) {
      return round2(km * rate);
    }
    if (item.price !== "") {
      const fallback = parseFloat(item.price);
      return Number.isFinite(fallback) ? round2(fallback) : 0;
    }
    return 0;
  }

  function renderFormItems() {
    itemsBodyEl.innerHTML = "";
    const daysLabel = daysColHeaderEl.value.trim() || "30";

    state.items.forEach((item, index) => {
      const tr = document.createElement("tr");
      const displayPrice =
        item.manualPrice
          ? item.price
          : item.totalKm !== "" && item.rate !== ""
            ? round2(parseFloat(item.totalKm) * parseFloat(item.rate)).toFixed(2)
            : item.price;

      tr.innerHTML = `
        <td data-label="Sl. No" data-col="slNo"><input type="text" data-field="slNo" data-idx="${index}" value="${escapeHtml(item.slNo)}" /></td>
        <td data-label="Vehicle No." data-col="vehicleNo"><input type="text" data-field="vehicleNo" data-idx="${index}" value="${escapeHtml(item.vehicleNo)}" placeholder="UP81..." /></td>
        <td data-label="${escapeHtml(daysLabel)}" data-col="days"><input type="text" data-field="days" data-idx="${index}" value="${escapeHtml(item.days)}" class="num-input" placeholder="-" /></td>
        <td data-label="Description" data-col="description"><input type="text" data-field="description" data-idx="${index}" value="${escapeHtml(item.description)}" /></td>
        <td data-label="Total Km" data-col="totalKm"><input type="number" step="any" min="0" data-field="totalKm" data-idx="${index}" value="${escapeHtml(item.totalKm)}" class="num-input" placeholder="0" /></td>
        <td data-label="Rate" data-col="rate"><input type="number" step="any" min="0" data-field="rate" data-idx="${index}" value="${escapeHtml(item.rate)}" class="num-input" placeholder="0" /></td>
        <td data-label="Price (₹)" data-col="price"><input type="number" step="0.01" min="0" data-field="price" data-idx="${index}" value="${escapeHtml(displayPrice)}" class="num-input" placeholder="0.00" /></td>
        <td data-label="Action" data-col="action">
          <div class="row-btn-group">
            <button type="button" class="btn-mini btn-add-inline" data-action="add" data-idx="${index}" title="Add row below">+</button>
            <button type="button" class="btn-mini btn-remove" data-action="remove" data-idx="${index}" title="Remove row">&minus;</button>
          </div>
        </td>
      `;

      itemsBodyEl.appendChild(tr);
    });
  }

  function renumberSlNos() {
    state.items.forEach((item, idx) => {
      item.slNo = String(idx + 1);
    });
  }

  function renderUpiQr(grandTotal) {
    const lockAmount = Boolean(qrAmountLockEl && qrAmountLockEl.checked);
    const hasPositiveAmount = grandTotal > 0;
    const uri =
      lockAmount && hasPositiveAmount
        ? `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent(UPI_NAME)}&am=${grandTotal.toFixed(2)}&cu=INR`
        : `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent(UPI_NAME)}&cu=INR`;

    if (qrToggleStatusEl) {
      if (lockAmount) {
        qrToggleStatusEl.textContent = hasPositiveAmount
          ? `ON \u2014 QR prefills \u20B9 ${formatINR(grandTotal)}`
          : "ON \u2014 Add bill amount to prefill QR";
      } else {
        qrToggleStatusEl.textContent = "OFF \u2014 Customer can enter any amount";
      }
    }

    if (prevQrAmountEl) {
      if (lockAmount && hasPositiveAmount) {
        prevQrAmountEl.textContent = `\u20B9 ${formatINR(grandTotal)}`;
        prevQrAmountEl.hidden = false;
      } else {
        prevQrAmountEl.textContent = "";
        prevQrAmountEl.hidden = true;
      }
    }

    if (prevUpiQrEl && window.VishnuQR && uri !== lastQrUri) {
      prevUpiQrEl.innerHTML = window.VishnuQR.renderQRSVG(uri, 3);
      lastQrUri = uri;
    }
  }

  function renderPreview() {
    // Client & Invoice Meta
    prevClientNameEl.textContent = clientNameEl.value.trim();
    prevClientAddressEl.textContent = clientAddressEl.value.trim();
    prevClientGstinEl.textContent = clientGstinEl.value.trim().toUpperCase();
    prevInvoiceNoEl.textContent = invoiceNoEl.value.trim();
    prevInvoiceDateEl.textContent = formatDisplayDate(invoiceDateEl.value);
    prevStateEl.textContent = invoiceStateEl.value.trim();

    const daysHeaderText = daysColHeaderEl.value.trim() || "30";
    formDaysHeaderEl.textContent = daysHeaderText;
    prevDaysHeaderEl.textContent = daysHeaderText;
    itemsBodyEl.querySelectorAll('td[data-col="days"]').forEach((td) => {
      td.setAttribute("data-label", daysHeaderText);
    });

    // Preview Line Items + Minimum 10 Visual Grid Rows
    prevItemsBodyEl.innerHTML = "";
    const totalRows = Math.max(MIN_PREVIEW_ROWS, state.items.length);
    let grossTotal = 0;

    for (let i = 0; i < totalRows; i++) {
      const tr = document.createElement("tr");
      const item = state.items[i];

      if (item) {
        const rowAmount = getRowComputedPrice(item);
        const hasAmount =
          rowAmount > 0 ||
          item.manualPrice ||
          (item.totalKm !== "" && item.rate !== "");

        grossTotal = round2(grossTotal + rowAmount);

        tr.innerHTML = `
          <td class="cell-center">${escapeHtml(item.slNo)}</td>
          <td class="cell-center">${escapeHtml(item.vehicleNo)}</td>
          <td class="cell-center">${escapeHtml(item.days)}</td>
          <td class="cell-left">${escapeHtml(item.description)}</td>
          <td class="cell-right">${escapeHtml(formatNumberClean(item.totalKm))}</td>
          <td class="cell-right">${escapeHtml(formatNumberClean(item.rate))}</td>
          <td class="cell-right">${hasAmount ? formatINR(rowAmount) : ""}</td>
        `;
      } else {
        tr.innerHTML = `
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
        `;
      }

      prevItemsBodyEl.appendChild(tr);
    }

    // Totals & GST Calculations
    const otherCharges = round2(Math.max(0, parseFloat(otherChargesEl.value) || 0));
    const taxType = taxTypeEl.value;

    let totalTax = 0;
    if (taxType === "IGST") {
      const igst = round2(grossTotal * 0.05);
      totalTax = igst;

      sgstRowEl.classList.add("hidden-row");
      cgstRowEl.classList.add("hidden-row");
      igstRowEl.classList.remove("hidden-row");
      wordsCellEl.rowSpan = 4;

      prevIgstEl.textContent = formatINR(igst);
    } else {
      const sgst = round2(grossTotal * 0.025);
      const cgst = round2(grossTotal * 0.025);
      totalTax = round2(sgst + cgst);

      sgstRowEl.classList.remove("hidden-row");
      cgstRowEl.classList.remove("hidden-row");
      igstRowEl.classList.add("hidden-row");
      wordsCellEl.rowSpan = 5;

      prevSgstEl.textContent = formatINR(sgst);
      prevCgstEl.textContent = formatINR(cgst);
    }

    const grandTotal = round2(grossTotal + totalTax + otherCharges);

    prevGrossEl.textContent = formatINR(grossTotal);
    prevOtherChargesEl.textContent = formatINR(otherCharges);
    prevTotalEl.textContent = formatINR(grandTotal);
    prevAmountWordsEl.textContent = numberToIndianRupeesWords(grandTotal);

    // Left Form Summary Strip
    formGrossEl.textContent = `\u20B9 ${formatINR(grossTotal)}`;
    formTaxEl.textContent = `\u20B9 ${formatINR(totalTax)}`;
    formTotalEl.textContent = `\u20B9 ${formatINR(grandTotal)}`;

    renderUpiQr(grandTotal);
    saveDraft();
  }

  function fitPreviewToStage() {
    if (window.matchMedia("print").matches) return;

    const stageStyle = getComputedStyle(previewStageEl);
    const padX = parseFloat(stageStyle.paddingLeft) + parseFloat(stageStyle.paddingRight);
    const availableWidth = previewStageEl.clientWidth - padX;
    const sheetWidth = invoiceSheetEl.offsetWidth;
    const sheetHeight = invoiceSheetEl.offsetHeight;

    if (!availableWidth || !sheetWidth) return;

    const scale = Math.min(1, availableWidth / sheetWidth);
    invoiceSheetEl.style.transform = `scale(${scale})`;
    invoiceScaleBoxEl.style.width = `${Math.floor(sheetWidth * scale)}px`;
    invoiceScaleBoxEl.style.height = `${Math.ceil(sheetHeight * scale)}px`;
  }

  // Event Listeners: Form Inputs
  [
    clientNameEl,
    clientAddressEl,
    clientGstinEl,
    invoiceNoEl,
    invoiceDateEl,
    invoiceStateEl,
    daysColHeaderEl,
    taxTypeEl,
    otherChargesEl,
    qrAmountLockEl
  ].filter(Boolean).forEach((el) => {
    el.addEventListener("input", renderPreview);
    el.addEventListener("change", renderPreview);
  });

  // Delegated Line Item Inputs
  itemsBodyEl.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    const idx = Number(target.dataset.idx);
    const field = target.dataset.field;
    const item = state.items[idx];
    if (!item || !field) return;

    item[field] = target.value;

    if (field === "totalKm" || field === "rate") {
      item.manualPrice = false;
      const priceInput = itemsBodyEl.querySelector(`input[data-field="price"][data-idx="${idx}"]`);
      if (priceInput) {
        if (item.totalKm !== "" && item.rate !== "") {
          const calc = round2(parseFloat(item.totalKm) * parseFloat(item.rate));
          item.price = calc.toFixed(2);
          priceInput.value = item.price;
        } else {
          item.price = "";
          priceInput.value = "";
        }
      }
    } else if (field === "price") {
      item.manualPrice = target.value !== "";
    }

    renderPreview();
  });

  // Delegated Row Add/Remove Buttons
  itemsBodyEl.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;

    const action = btn.dataset.action;
    const idx = Number(btn.dataset.idx);

    if (action === "add") {
      state.items.splice(idx + 1, 0, createEmptyItem(idx + 2));
      renumberSlNos();
      renderFormItems();
      renderPreview();
    } else if (action === "remove") {
      if (state.items.length === 1) {
        state.items[0] = createEmptyItem(1);
      } else {
        state.items.splice(idx, 1);
        renumberSlNos();
      }
      renderFormItems();
      renderPreview();
    }
  });

  addRowBtn.addEventListener("click", () => {
    state.items.push(createEmptyItem(state.items.length + 1));
    renderFormItems();
    renderPreview();
  });

  resetBtn.addEventListener("click", () => {
    clientNameEl.value = "";
    clientAddressEl.value = "";
    clientGstinEl.value = "";
    otherChargesEl.value = "0.00";
    taxTypeEl.value = "SGST_CGST";
    state.items = [createEmptyItem(1)];
    renderFormItems();
    renderPreview();
  });

  printBtn.addEventListener("click", () => {
    const originalTitle = document.title;
    const invNo = (invoiceNoEl.value || "Invoice").trim().replace(/\s+/g, "_");
    const client = (clientNameEl.value || "Vishnu_Tour_and_Travels")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_");

    document.title = `Tax_Invoice_${invNo}_${client}`;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 300);
  });

  // Mobile Preview Toggle
  if (mobilePreviewBtn) {
    mobilePreviewBtn.addEventListener("click", () => {
      document.body.classList.add("mobile-preview-open");
      window.scrollTo({ top: 0, behavior: "auto" });
      requestAnimationFrame(() => {
        fitPreviewToStage();
      });
    });
  }

  if (mobileBackBtn) {
    mobileBackBtn.addEventListener("click", () => {
      document.body.classList.remove("mobile-preview-open");
      window.scrollTo({ top: 0, behavior: "auto" });
    });
  }

  if (mobilePrintBtn) {
    mobilePrintBtn.addEventListener("click", () => {
      printBtn.click();
    });
  }

  // Keep A4 Preview Scaled Cleanly
  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) {
      document.body.classList.remove("mobile-preview-open");
    }
    fitPreviewToStage();
  });
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(fitPreviewToStage).observe(previewStageEl);
  }

  // Initial Render
  loadDraft();
  renderFormItems();
  renderPreview();
  fitPreviewToStage();

  // PWA Service Worker & Install Prompt
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.warn("Service worker registration failed:", err);
      });
    });
  }

  const pwaTopbar = document.getElementById("pwaTopbar");
  const installAppBtn = document.getElementById("installAppBtn");
  const installModal = document.getElementById("installModal");
  const installModalText = document.getElementById("installModalText");
  const closeInstallModalBtn = document.getElementById("closeInstallModalBtn");
  let deferredInstallPrompt = null;

  function getInstallInstructions() {
    const ua = navigator.userAgent;
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /^((?!chrome|android).)*safari/i.test(ua);
    if (isIOS) {
      return "In Safari, tap the Share button at the bottom and choose \"Add to Home Screen\" to install the Vishnu Billing app.";
    }
    if (isSafari) {
      return "In Safari on Mac, click File → \"Add to Dock…\" in the top menu bar to install Vishnu Billing as a standalone app.";
    }
    return "Click the Install icon in your browser's address bar (or open the browser menu → \"Install page as app\") to download Vishnu Billing.";
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });

  if (installAppBtn) {
    installAppBtn.addEventListener("click", async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice && choice.outcome === "accepted" && pwaTopbar) {
          pwaTopbar.style.display = "none";
        }
      } else if (installModal && installModalText) {
        installModalText.textContent = getInstallInstructions();
        installModal.hidden = false;
      }
    });
  }

  if (closeInstallModalBtn && installModal) {
    closeInstallModalBtn.addEventListener("click", () => {
      installModal.hidden = true;
    });
    installModal.addEventListener("click", (event) => {
      if (event.target === installModal) {
        installModal.hidden = true;
      }
    });
  }

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (pwaTopbar) {
      pwaTopbar.style.display = "none";
    }
    if (installModal) {
      installModal.hidden = true;
    }
  });

  // Terms & Conditions Modal
  const openTermsBtn = document.getElementById("openTermsBtn");
  const termsModal = document.getElementById("termsModal");
  const closeTermsModalBtn = document.getElementById("closeTermsModalBtn");

  if (openTermsBtn && termsModal) {
    openTermsBtn.addEventListener("click", () => {
      termsModal.hidden = false;
    });
  }

  if (closeTermsModalBtn && termsModal) {
    closeTermsModalBtn.addEventListener("click", () => {
      termsModal.hidden = true;
    });
    termsModal.addEventListener("click", (event) => {
      if (event.target === termsModal) {
        termsModal.hidden = true;
      }
    });
  }
})();
