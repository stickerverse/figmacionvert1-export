/**
 * Modern popup UI with live capture preview and terminal progress
 */

// Global error handlers
window.addEventListener("error", (event) => {
  console.error("[GLOBAL_ERROR]", event.message, event.error);
});

window.addEventListener("unhandledrejection", (event) => {
  console.error("[UNHANDLED_REJECTION]", event.reason);
});

// ===== PERSISTENT CAPTURE STATE =====
// Restore capture state from background script
function restoreCaptureState(state: any) {
  if (!state) return;

  console.log("[POPUP] Restoring capture state:", state);

  // Restore basic state
  isCapturing = state.isCapturing || false;
  captureStartTime = state.startTime || 0;

  // Restore UI state based on stage
  if (state.isCapturing) {
    // Show terminal
    if (terminal) terminal.classList.add("active");

    // Restore progress
    updateProgressRing(
      state.progress || 0,
      state.statusMessage || "In progress...",
      state.stage || "capturing",
    );

    // Restore logs
    if (state.logs && Array.isArray(state.logs)) {
      state.logs.forEach((logEntry: any) => {
        const levelClass =
          logEntry.level === "error"
            ? "terminal-error"
            : logEntry.level === "success"
              ? "terminal-success"
              : logEntry.level === "warning"
                ? "terminal-warning"
                : "terminal-info";
        logToTerminal(logEntry.message, levelClass);
      });
    }

    updateStatus(state.statusMessage || "Capture in progress...");
  }
}

// Request current capture state on popup load
async function loadCurrentCaptureState() {
  try {
    const response = await chrome.runtime.sendMessage({
      type: "GET_CAPTURE_STATE",
    });
    if (response && response.state) {
      restoreCaptureState(response.state);
    }
  } catch (error) {
    console.error("[POPUP] Failed to load capture state:", error);
  }
}

// Listen for capture state updates from background script
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "CAPTURE_STATE_UPDATE") {
    console.log("[POPUP] Received capture state update:", message.state);
    restoreCaptureState(message.state);
  }
});

// DOM Elements
const captureFullPageBtn = document.getElementById(
  "capture-full-page",
) as HTMLButtonElement;
const captureComponentBtn = document.getElementById(
  "capture-component",
) as HTMLButtonElement;
const captureMultipleBtn = document.getElementById(
  "capture-multiple",
) as HTMLButtonElement;
const captureDownloadBtn = document.getElementById(
  "capture-download",
) as HTMLButtonElement;
const capturePreview = document.getElementById(
  "capture-preview",
) as HTMLDivElement;
const previewStatus = document.getElementById(
  "preview-status",
) as HTMLSpanElement;
const previewCanvas = document.getElementById(
  "preview-canvas",
) as HTMLCanvasElement;
const laserScan = document.getElementById("laser-scan") as HTMLDivElement;
const terminal = document.getElementById("terminal") as HTMLDivElement;
const terminalLog = document.getElementById("terminal-log") as HTMLDivElement;
const terminalStats = document.getElementById(
  "terminal-stats",
) as HTMLSpanElement;
const terminalClearBtn = document.getElementById(
  "terminal-clear",
) as HTMLButtonElement;
const terminalMinimizeBtn = document.getElementById(
  "terminal-minimize",
) as HTMLButtonElement;
// Connection UI elements removed per user request
const captureDialog = document.getElementById(
  "capture-dialog",
) as HTMLDivElement;
const captureDialogClose = document.getElementById(
  "capture-dialog-close",
) as HTMLButtonElement;

// Settings Elements
const btnSettings = document.getElementById(
  "btn-settings",
) as HTMLButtonElement;
const settingsPanel = document.getElementById(
  "settings-panel",
) as HTMLDivElement;
const settingsClose = document.getElementById(
  "settings-close",
) as HTMLButtonElement;
const strictFidelityToggle = document.getElementById(
  "strict-fidelity-toggle",
) as HTMLInputElement;
const enhancedModeToggle = document.getElementById(
  "enhanced-mode-toggle",
) as HTMLInputElement;

// State
let isCapturing = false;
let captureStartTime = 0;
const logEntries: Array<{
  timestamp: Date;
  level: string;
  message: string;
  data?: any;
}> = [];

// Debugging Stages
type CaptureStage =
  | "idle"
  | "capturingDom"
  | "uploadingPayload"
  | "waitingForJob"
  | "waitingForFigma"
  | "complete"
  | "error";

let completionTimeout: number | null = null;
let jobStatusPollInterval: number | null = null;
let currentJobId: string | null = null;

function setStage(stage: CaptureStage, jobId: string = "unknown") {
  console.log("[CAPTURE_STAGE]", stage);
  let percent = 0;

  switch (stage) {
    case "capturingDom":
      percent = 25;
      break;
    case "uploadingPayload":
      percent = 60;
      break;
    case "waitingForJob":
      percent = 90;
      break;
    case "waitingForFigma":
      percent = 98;
      break;
    case "complete":
      percent = 100;
      break;
    case "error":
      percent = 0;
      break;
  }

  console.log("[CAPTURE_PROGRESS]", { stage, percent });
  updateProgressRing(percent, stage);

  // Watchdog logic
  if (stage === "waitingForFigma") {
    currentJobId = jobId;
    waitForCompletionOrTimeout(jobId);
    startJobStatusPolling(jobId);
  } else if (stage === "complete" || stage === "error") {
    if (completionTimeout !== null) {
      clearTimeout(completionTimeout);
      completionTimeout = null;
    }
    stopJobStatusPolling();
    currentJobId = null;
  }
}

async function checkJobStatus(
  jobId: string,
): Promise<"completed" | "in-progress" | "not-found"> {
  const statusUrls = [
    "http://127.0.0.1:4411/api/jobs",
    "http://localhost:4411/api/jobs",
    "http://127.0.0.1:5511/api/jobs",
    "http://localhost:5511/api/jobs",
  ];

  for (const baseUrl of statusUrls) {
    try {
      // Check if job is in history (completed)
      const historyResponse = await fetch(`${baseUrl}/history`, {
        method: "GET",
        headers: { "cache-control": "no-cache" },
      });

      if (historyResponse.ok) {
        const historyData = await historyResponse.json();
        const jobs = historyData?.jobs || [];
        const jobInHistory = jobs.find((j: any) => j.id === jobId);

        if (jobInHistory) {
          console.log(
            `[JOB_STATUS] Job ${jobId} found in history - Figma has processed it`,
          );
          return "completed";
        }
      }

      // Check if job still exists in queue
      const jobResponse = await fetch(`${baseUrl}/${jobId}`, {
        method: "GET",
        headers: { "cache-control": "no-cache" },
      });

      if (jobResponse.ok) {
        const jobData = await jobResponse.json();
        if (jobData?.job) {
          console.log(
            `[JOB_STATUS] Job ${jobId} still in queue - waiting for Figma`,
          );
          return "in-progress";
        }
      } else if (jobResponse.status === 404) {
        // Job not found in queue - check history one more time
        console.log(
          `[JOB_STATUS] Job ${jobId} not in queue, checking history...`,
        );
        // Already checked history above, so if not there either, it's likely completed
        return "completed";
      }
    } catch (err) {
      console.warn(`[JOB_STATUS] Failed to check ${baseUrl}:`, err);
      continue;
    }
  }

  return "not-found";
}

function startJobStatusPolling(jobId: string) {
  if (jobStatusPollInterval !== null) {
    clearInterval(jobStatusPollInterval);
  }

  let pollCount = 0;
  const maxPolls = 120; // 2 minutes max (120 * 1s)

  jobStatusPollInterval = window.setInterval(async () => {
    pollCount++;

    // Check job status
    const status = await checkJobStatus(jobId);

    if (status === "completed") {
      console.log(`[JOB_STATUS] Job ${jobId} completed by Figma`);
      stopJobStatusPolling();
      setStage("complete", jobId);
      updateStatus("Figma import completed");
      logToTerminal(
        `✅ Figma import completed for job ${jobId}`,
        "terminal-success",
      );
    } else if (status === "not-found" && pollCount >= 10) {
      // After 10 polls, if job not found anywhere, assume it was completed
      console.log(
        `[JOB_STATUS] Job ${jobId} not found after ${pollCount} polls - assuming completed`,
      );
      stopJobStatusPolling();
      setStage("complete", jobId);
      updateStatus("Figma import completed");
      logToTerminal(
        `✅ Job ${jobId} processed (not found in queue/history)`,
        "terminal-success",
      );
    } else if (pollCount >= maxPolls) {
      console.warn(`[JOB_STATUS] Polling timeout after ${maxPolls} attempts`);
      stopJobStatusPolling();
      // Don't fail here - let the timeout handler deal with it
    }
  }, 1000); // Poll every second
}

function stopJobStatusPolling() {
  if (jobStatusPollInterval !== null) {
    clearInterval(jobStatusPollInterval);
    jobStatusPollInterval = null;
  }
}

function waitForCompletionOrTimeout(jobId: string) {
  if (completionTimeout !== null) {
    clearTimeout(completionTimeout);
  }

  completionTimeout = window.setTimeout(() => {
    console.error("[CAPTURE_TIMEOUT] Stuck at 98%. Last known jobId:", jobId);
    stopJobStatusPolling();
    alert(
      "Capture appears stuck waiting for Figma completion.\n\n" +
        "Check:\n" +
        "- capture-service logs\n" +
        "- Figma plugin console\n" +
        "- network requests to /figma-report or job status endpoints.",
    );
    setStage("error");
    updateStatus("Capture timed out waiting for Figma");
    finishCapture();
  }, 60_000); // 60s timeout
}

/**
 * Initialize popup
 */
// Prevent duplicate initialization
let isInitialized = false;

function init() {
  if (isInitialized) {
    console.warn("⚠️ Popup already initialized, skipping duplicate init");
    return;
  }
  isInitialized = true;

  log("info", "Extension popup initialized");

  // Debug: Log all button elements to verify they exist
  console.log("[POPUP] Button elements check:", {
    captureFullPageBtn: !!captureFullPageBtn,
    captureComponentBtn: !!captureComponentBtn,
    captureMultipleBtn: !!captureMultipleBtn,
    captureDownloadBtn: !!captureDownloadBtn,
    documentReadyState: document.readyState,
    bodyExists: !!document.body,
  });

  // Load any ongoing capture state from background
  loadCurrentCaptureState();

  // Set up event listeners with null checks
  if (!captureFullPageBtn) {
    console.error("[POPUP] ❌ capture-full-page button not found!");
    console.error(
      "[POPUP] Available elements:",
      Array.from(document.querySelectorAll("button")).map((b) => b.id),
    );
  } else {
    console.log("[POPUP] ✅ Adding click listener to capture-full-page button");
    captureFullPageBtn.addEventListener("click", () => {
      console.log("[POPUP] 🖱️ capture-full-page button clicked!");
      startCapture("send");
    });
  }

  if (!captureComponentBtn) {
    console.error("[POPUP] ❌ capture-component button not found!");
  } else {
    captureComponentBtn.addEventListener("click", () =>
      log("info", "Component capture coming soon!"),
    );
  }

  if (!captureMultipleBtn) {
    console.error("[POPUP] ❌ capture-multiple button not found!");
  } else {
    captureMultipleBtn.addEventListener("click", () => {
      // Capture a standard responsive set (mobile/tablet/desktop)
      startCapture("send", [
        { name: "Mobile 375", width: 375, height: 667, deviceScaleFactor: 2 },
        { name: "Tablet 768", width: 768, height: 1024, deviceScaleFactor: 2 },
        {
          name: "Desktop 1440",
          width: 1440,
          height: 900,
          deviceScaleFactor: 1,
        },
      ]);
    });
  }

  if (!captureDownloadBtn) {
    console.error("[POPUP] ❌ capture-download button not found!");
  } else {
    captureDownloadBtn.addEventListener("click", () =>
      startCapture("download"),
    );
  }
  terminalClearBtn.addEventListener("click", clearTerminal);
  terminalMinimizeBtn.addEventListener("click", toggleTerminal);

  // Copy All button
  const terminalCopyBtn = document.getElementById("terminal-copy");
  if (terminalCopyBtn) {
    terminalCopyBtn.addEventListener("click", copyTerminalToClipboard);
  }
  captureDialogClose?.addEventListener("click", () => hideCaptureDialog());

  // Settings listeners
  btnSettings?.addEventListener("click", () => {
    settingsPanel.classList.remove("hidden");
  });

  settingsClose?.addEventListener("click", () => {
    settingsPanel.classList.add("hidden");
  });

  // Load settings
  chrome.storage.local.get(["strictFidelity", "enhancedMode"], (result) => {
    if (result.strictFidelity !== undefined) {
      if (strictFidelityToggle)
        strictFidelityToggle.checked = result.strictFidelity;
    }
    if (result.enhancedMode !== undefined) {
      if (enhancedModeToggle) enhancedModeToggle.checked = result.enhancedMode;
    }
  });

  // Save settings
  strictFidelityToggle?.addEventListener("change", () => {
    chrome.storage.local.set({ strictFidelity: strictFidelityToggle.checked });
  });

  enhancedModeToggle?.addEventListener("change", () => {
    chrome.storage.local.set({ enhancedMode: enhancedModeToggle.checked });
  });

  // Debug listeners removed

  // Success modal listeners
  const successModalOverlay = document.getElementById("success-modal-overlay");
  const successModal = document.getElementById("success-modal");

  if (successModalOverlay && successModal) {
    successModalOverlay.addEventListener("click", () => {
      successModal.classList.add("hidden");
    });
  }

  // Listen for background messages
  chrome.runtime.onMessage.addListener(handleMessage);

  // Initial connection checks
  const checkConnections = async () => {
    log("info", "Verifying connections...");

    // Get title element inside card (don't destroy card structure)
    const titleEl = captureFullPageBtn.querySelector(".card-title");

    // Disable capture button while checking
    captureFullPageBtn.disabled = true;
    if (titleEl) titleEl.textContent = "Connecting...";
    captureFullPageBtn.classList.add("disabled");

    const figmaOk = await checkFigmaConnection();

    if (figmaOk) {
      log("success", "✅ Figma plugin verified!");
      captureFullPageBtn.disabled = false;
      if (titleEl) titleEl.textContent = "Capture Full Page";
      captureFullPageBtn.classList.remove("disabled");

      // Update UI to show ready state
      const statusEl = document.getElementById("status");
      if (statusEl) {
        statusEl.textContent = "Ready to capture";
        statusEl.className = "status success";
      }
    } else {
      log(
        "warning",
        "⚠️ Figma plugin not detected. Please open the plugin in Figma.",
      );
      // Allow capture even if plugin isn't detected; user can download JSON
      captureFullPageBtn.disabled = false;
      if (titleEl) titleEl.textContent = "Capture Full Page";
      captureFullPageBtn.classList.remove("disabled");

      // Keep checking if not connected
      setTimeout(checkConnections, 2000);

      const statusEl = document.getElementById("status");
      if (statusEl) {
        statusEl.textContent =
          "Plugin not detected. Capture will download if Figma is closed.";
        statusEl.className = "status warning";
      }
    }
  };

  // Initial check
  checkConnections();

  // Periodic checks (every 5 seconds)
  setInterval(checkConnections, 5000);
}

function isWebTab(tab: chrome.tabs.Tab): boolean {
  const url = tab.url || "";
  return (
    typeof tab.id === "number" &&
    !url.startsWith("chrome-extension://") &&
    !url.startsWith("chrome://")
  );
}

async function getActiveWebTab(): Promise<chrome.tabs.Tab | null> {
  // CRITICAL FIX: Since popup is now a detached window, lastFocusedWindow points to the popup itself
  // We need to query ALL windows to find the actual browser tab

  // First try: active tab in any normal window (not popup)
  const allWindows = await chrome.windows.getAll({
    populate: true,
    windowTypes: ["normal"],
  });

  for (const window of allWindows) {
    const activeTab = window.tabs?.find((tab) => tab.active && isWebTab(tab));
    if (activeTab) {
      console.log(
        `[TAB-QUERY] Found active web tab: ${activeTab.id} (${activeTab.url})`,
      );
      return activeTab;
    }
  }

  // Fallback: any web tab in any window
  const allTabs = await chrome.tabs.query({});
  const webTab = allTabs.find(isWebTab);
  if (webTab) {
    console.log(
      `[TAB-QUERY] Using fallback web tab: ${webTab.id} (${webTab.url})`,
    );
    return webTab;
  }

  console.error("[TAB-QUERY] No web tabs found in any window");
  return null;
}

/**
 * Start full page capture
 */
async function startCapture(
  mode: "send" | "download" = "send",
  viewports?: Array<{
    name?: string;
    width?: number;
    height?: number;
    deviceScaleFactor?: number;
  }>,
) {
  if (isCapturing) return;

  isCapturing = true;
  captureStartTime = Date.now();
  // Multiple pages feature is opt-in; default to locking navigation to the current page
  const allowNavigation = Boolean(
    captureMultipleBtn?.classList.contains("selected"),
  );

  // Show preview and terminal
  capturePreview.classList.remove("hidden");
  capturePreview.classList.add("active"); // Activate for progress ring
  terminal.classList.remove("hidden");

  // Show progress ring overlay
  const progressOverlay = document.getElementById("progress-ring-overlay");
  if (progressOverlay) {
    progressOverlay.classList.add("visible");
  }

  clearTerminal();
  log("info", "Starting full page capture...");
  updateStatus("Initializing capture");

  try {
    // Explicitly set delivery mode
    try {
      await chrome.runtime.sendMessage({
        type: "SET_CAPTURE_MODE",
        mode: mode,
      });
      log("info", `Capture mode set to: ${mode}`);
    } catch (error) {
      log("warning", "Could not set delivery mode, falling back to default");
    }

    // Get the active web tab (works from side panel context)
    const tab = await getActiveWebTab();
    if (!tab?.id) {
      throw new Error("No active tab found");
    }

    log("info", `Target URL: ${tab.url}`);
    log("info", `Tab ID: ${tab.id}`);

    // Content script is auto-injected via manifest (content-script.js)
    // No manual injection needed here

    // Take initial screenshot for preview
    await updatePreview(tab.id);

    // Send capture command to background
    log("info", "Sending capture command to background script...");
    setStage("capturingDom");

    // Get strict fidelity setting
    const settings = await chrome.storage.local.get(["strictFidelity"]);
    const strictFidelity = settings.strictFidelity !== false; // Default to true

    await new Promise<void>((resolve, reject) => {
      chrome.runtime.sendMessage(
        {
          type: "START_CAPTURE",
          tabId: tab.id,
          allowNavigation,
          mode,
          viewports,
          strictFidelity,
        },
        (response) => {
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || "";
            // Only treat as hard fail if background explicitly reported it.
            if (
              msg.includes(
                "The message port closed before a response was received",
              )
            ) {
              // Soft warning, extension will emit CAPTURE_ERROR if it's real.
              log(
                "warning",
                "Background channel closed early (harmless if capture starts)",
              );
              resolve(); // Treat as success to let flow continue
              return;
            }

            reject(new Error(msg));
            return;
          }
          if (response && response.ok === false) {
            reject(new Error(response.error || "Failed to start capture"));
            return;
          }
          resolve();
        },
      );
    });

    // Show loading state
    const statusEl = document.getElementById("status");
    if (statusEl) {
      statusEl.textContent = "Capturing page...";
      statusEl.className = "status";
      statusEl.style.display = "block";
    }
    log("info", "Capture started; waiting for progress updates...");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    log("error", `Capture failed: ${message}`);
    updateStatus("Capture failed");
    finishCapture();
  }
}

/**
 * Update preview with screenshot
 */
async function updatePreview(tabId: number) {
  try {
    log("info", "Capturing screenshot for preview...");

    const dataUrl = await chrome.tabs.captureVisibleTab({
      format: "png",
    });

    const img = new Image();
    img.onload = () => {
      const ctx = previewCanvas.getContext("2d");
      if (ctx) {
        previewCanvas.width = img.width;
        previewCanvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        log("success", `Screenshot captured: ${img.width}x${img.height}`);
      }
    };
    img.src = dataUrl;

    // Start laser animation
    if (laserScan) {
      laserScan.style.animation = "none";
      setTimeout(() => {
        laserScan.style.animation = "laser-scan 3s ease-in-out infinite";
      }, 10);
    }
  } catch (error) {
    log("warning", "Screenshot preview unavailable");
  }
}

/**
 * Update preview status
 */
function updateStatus(status: string) {
  if (previewStatus) {
    previewStatus.textContent = status;
  }
  const ethStatus = document.getElementById("ethereal-status");
  if (ethStatus) {
    ethStatus.textContent = status;
  }
}

/**
 * Update circular progress ring
 */
function updateProgressRing(
  percent: number,
  label: string = "",
  phase?: string,
  detail?: string,
) {
  // Update progress bar visualization (with ring fallback for older markup)
  const clampedPercent = Number.isFinite(percent)
    ? Math.max(0, Math.min(100, percent))
    : 0;
  const progressFill = document.querySelector(
    ".progress-fill",
  ) as HTMLDivElement | null;
  const ring = document.querySelector(
    ".progress-ring-fill",
  ) as SVGCircleElement | null;
  const progressPanel = document.getElementById("capture-progress");
  const percentText = document.querySelector(
    ".progress-percent",
  ) as HTMLElement | null;
  const labelText = document.querySelector(
    ".progress-label",
  ) as HTMLElement | null;
  const phaseText = document.getElementById("progress-phase");
  const detailText = document.getElementById("progress-detail");

  if (progressFill) {
    progressFill.style.width = `${clampedPercent}%`;
  }

  if (ring) {
    const circumference = 2 * Math.PI * 54; // radius = 54
    const offset = circumference - (clampedPercent / 100) * circumference;
    ring.style.strokeDashoffset = offset.toString();

    if (clampedPercent >= 100) {
      ring.classList.add("complete");
      ring.classList.remove("active");
    } else if (clampedPercent > 0) {
      ring.classList.add("active");
      ring.classList.remove("complete");
    }
  }

  if (percentText) {
    percentText.textContent = `${Math.round(clampedPercent)}%`;
  }

  if (progressPanel) {
    progressPanel.classList.toggle(
      "active",
      clampedPercent > 0 && clampedPercent < 100,
    );
  }

  if (labelText && label) {
    labelText.textContent = label;
  }

  if (phaseText) {
    if (phase) {
      phaseText.textContent = phase;
      phaseText.classList.remove("hidden");
      phaseText.style.display = "block";
    } else {
      phaseText.textContent = "";
      phaseText.classList.add("hidden");
      phaseText.style.display = "none";
    }
  }

  if (detailText) {
    if (detail) {
      detailText.textContent = detail;
      detailText.classList.remove("hidden");
      detailText.style.display = "block";
    } else {
      detailText.textContent = "";
      detailText.classList.add("hidden");
      detailText.style.display = "none";
    }
  }
}

function updateModalButton(
  button: HTMLButtonElement,
  icon: string,
  text: string,
) {
  const iconEl = button.querySelector(".btn-icon");
  const textEl = button.querySelector(".btn-text");

  if (iconEl) {
    iconEl.textContent = icon;
  }

  if (textEl) {
    textEl.textContent = text;
  }
}

/**
 * Show success dialog with capture details
 * @param data - The capture payload (WebToFigmaSchema)
 * @param dataSize - Payload size in bytes (from message field)
 * @param dataSizeKB - Payload size in KB (from message field)
 */
function showSuccessDialog(data: any, dataSize?: number, dataSizeKB?: string) {
  const modal = document.getElementById("success-modal");
  if (!modal) return;

  // Safely get viewport string - handle undefined values properly
  let viewport = "Natural";
  if (data.metadata?.viewportName) {
    viewport = data.metadata.viewportName;
  } else if (
    data.metadata?.viewport?.width &&
    data.metadata?.viewport?.height
  ) {
    viewport = `${data.metadata.viewport.width}×${data.metadata.viewport.height}`;
  } else if (data.viewport?.width && data.viewport?.height) {
    // Schema v2 path
    viewport = `${data.viewport.width}×${data.viewport.height}`;
  }

  // Calculate size - use message fields if available, otherwise estimate
  const sizeBytes = dataSize || JSON.stringify(data).length;
  const sizeMB = (sizeBytes / (1024 * 1024)).toFixed(2);

  // Get element count from schema v2 structure
  let elements = 0;

  // Helper to recursively count all nodes
  const countNodes = (node: any): number => {
    if (!node) return 0;
    let count = 1; // Count this node
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) {
        count += countNodes(child);
      }
    }
    return count;
  };

  if (data.meta?.diagnostics?.nodeCount) {
    // Primary: schema v2 diagnostics
    elements = data.meta.diagnostics.nodeCount;
  } else if (data.metadata?.extractionSummary?.totalElements) {
    // Legacy: old extraction summary
    elements = data.metadata.extractionSummary.totalElements;
  } else if (data.root) {
    // Fallback: recursively count nodes in tree
    elements = countNodes(data.root);
  }

  const duration = ((Date.now() - captureStartTime) / 1000).toFixed(1);

  const modalSubtitle = document.getElementById("modal-subtitle-stats");
  const btnSendFigma = document.getElementById(
    "btn-send-figma",
  ) as HTMLButtonElement;
  const btnDownloadJson = document.getElementById(
    "btn-download-json",
  ) as HTMLButtonElement;
  const btnCloseModal = document.getElementById(
    "close-modal-link",
  ) as HTMLButtonElement;

  if (modalSubtitle) {
    // Determine the viewport text cleanly, fallback to "1" if we can't get a proper string
    // "viewport" usually looks like "Responsive" or "1920×1080". If it's something like "Natural", assume 1 viewport.
    const viewportText = isNaN(Number(viewport)) ? "1" : viewport;
    modalSubtitle.innerHTML = `${viewportText} viewport captured &bull; ${(sizeBytes / 1024).toFixed(1)} KB`;
  }

  if (btnCloseModal) {
    btnCloseModal.onclick = () => modal.classList.add("hidden");
  }

  if (btnDownloadJson) {
    btnDownloadJson.onclick = async () => {
      updateModalButton(btnDownloadJson, "⏳", "Preparing...");
      try {
        if (data.chunked) {
          // Trigger background download
          const response = await chrome.runtime.sendMessage({
            type: "TRIGGER_DOWNLOAD",
          });
          if (response?.ok) {
            updateModalButton(btnDownloadJson, "✅", "Downloaded!");
          } else {
            console.error("Background download failed:", response?.error);
            updateModalButton(btnDownloadJson, "❌", "Failed");
          }
        } else {
          // Direct download
          const blob = new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json",
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `page-capture-${Date.now()}.json`;
          a.click();
          URL.revokeObjectURL(url);
          updateModalButton(btnDownloadJson, "✅", "Downloaded!");
        }
      } catch (err) {
        console.error("Download failed:", err);
        updateModalButton(btnDownloadJson, "❌", "Failed");
      }
      setTimeout(() => {
        updateModalButton(btnDownloadJson, "💾", "Download JSON");
      }, 2000);
    };
  }

  if (btnSendFigma) {
    btnSendFigma.onclick = () => {
      updateModalButton(btnSendFigma, "⏳", "Sending...");
      btnSendFigma.disabled = true;

      const payloadToSend = data.chunked ? null : data;
      chrome.runtime.sendMessage(
        {
          type: "SEND_TO_HANDOFF",
          payload: payloadToSend,
        },
        (response) => {
          if (chrome.runtime.lastError || !response?.success) {
            console.error(
              "Failed to send to Figma:",
              chrome.runtime.lastError || response?.error,
            );
            updateModalButton(btnSendFigma, "❌", "Send Failed");
          } else {
            updateModalButton(btnSendFigma, "✅", "Sent to Figma!");
          }
          btnSendFigma.disabled = false;
          setTimeout(() => {
            updateModalButton(btnSendFigma, "📥", "Send to Figma Plugin");
          }, 3000);
        },
      );
    };
  }

  modal.classList.remove("hidden");

  // Show success toast
  showToast(
    "success",
    "Capture Complete",
    "Data successfully sent to Figma plugin",
  );
}

/**
 * Show toast notification
 */
function showToast(
  type: "info" | "success" | "warning" | "error",
  title: string,
  message?: string,
) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;

  const icons = {
    info: "ℹ️",
    success: "✓",
    warning: "⚠️",
    error: "✕",
  };

  toast.innerHTML = `
    <div class="toast-icon">${icons[type]}</div>
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      ${message ? `<div class="toast-message">${message}</div>` : ""}
    </div>
    <button class="toast-close">×</button>
  `;

  container.appendChild(toast);

  // Auto-dismiss after 4 seconds
  const timeoutId = setTimeout(() => {
    toast.classList.add("removing");
    setTimeout(() => toast.remove(), 200);
  }, 4000);

  // Close button
  const closeBtn = toast.querySelector(".toast-close");
  closeBtn?.addEventListener("click", () => {
    clearTimeout(timeoutId);
    toast.classList.add("removing");
    setTimeout(() => toast.remove(), 200);
  });
}

/**
 * Finish capture
 */
function finishCapture() {
  isCapturing = false;
  const duration = ((Date.now() - captureStartTime) / 1000).toFixed(2);
  log("info", `Capture completed in ${duration}s`);

  // Stop laser animation after a delay
  setTimeout(() => {
    if (laserScan) {
      laserScan.style.animation = "none";
    }
  }, 2000);
}

/**
 * Handle messages from background script
 */
function handleMessage(message: any, sender: any, sendResponse: any) {
  // Log EVERY raw message for full debugging visibility
  const msgType = message.type || "UNKNOWN";
  const rawSnapshot: Record<string, any> = { type: msgType };
  for (const key of Object.keys(message)) {
    if (key === "data" || key === "rawSchemaJson") {
      // Don't dump huge payloads; just note their size
      const val = message[key];
      rawSnapshot[key] =
        typeof val === "string"
          ? `[string ${val.length} chars]`
          : typeof val === "object" && val !== null
            ? `[object keys: ${Object.keys(val).join(", ")}]`
            : val;
    } else {
      rawSnapshot[key] = message[key];
    }
  }
  log("info", `📩 MSG [${msgType}]`, rawSnapshot);

  switch (message.type) {
    case "CAPTURE_PROGRESS":
      handleCaptureProgress(message);
      break;

    case "CAPTURE_COMPLETE":
      handleCaptureComplete(message);
      break;

    case "CAPTURE_ERROR":
      handleCaptureError(message);
      break;

    case "EXTRACTION_PROGRESS":
      handleExtractionProgress(message);
      break;

    case "CAPTURE_REMOTE_JOB_QUEUED":
      handleRemoteJobQueued(message);
      break;

    case "EXTENSION_ERROR":
      handleExtensionError(message);
      break;

    default:
      log("warning", `Unhandled message type: ${msgType}`);
      break;
  }
}

/**
 * Handle CAPTURE_REMOTE_JOB_QUEUED - job successfully queued on server
 */
function handleRemoteJobQueued(message: any) {
  const jobId = message.jobId || "unknown";
  const url = message.url || "";

  logToTerminal(`✅ Job queued on server (ID: ${jobId})`, "terminal-success");
  logToTerminal(`   URL: ${url}`, "terminal-log-entry");

  // Transition to waitingForFigma stage to start polling
  setStage("waitingForFigma", jobId);
  updateStatus("Waiting for Figma plugin to import...");

  // Update status
  const statusEl = document.getElementById("preview-status");
  if (statusEl) {
    statusEl.textContent = "Queued for Figma";
  }
}

/**
 * Handle EXTENSION_ERROR - detailed error reporting to terminal
 */
function handleExtensionError(message: any) {
  const time = new Date(message.timestamp || Date.now()).toLocaleTimeString();
  const source = message.source || "unknown";
  const errorMsg = message.message || "Unknown error";

  // Show terminal if hidden
  const terminal = document.getElementById("terminal");
  if (terminal?.classList.contains("hidden")) {
    terminal.classList.remove("hidden");
  }

  // Log error header
  logToTerminal(`[${time}] ❌ [${source}] ${errorMsg}`, "terminal-error");

  // Log context if present
  if (message.context && Object.keys(message.context).length > 0) {
    logToTerminal(
      `   📎 ${JSON.stringify(message.context)}`,
      "terminal-context",
    );
  }

  // Log stack trace if present (truncated)
  if (message.stack) {
    const stackLines = message.stack.split("\n").slice(0, 3).join("\n");
    logToTerminal(`   📜 ${stackLines}`, "terminal-stack");
  }
}

/**
 * Handle capture progress updates
 */
function handleCaptureProgress(message: any) {
  if (!isCapturing) return;

  // Normalize progress messages coming from both background and content scripts
  // Background: { type: 'CAPTURE_PROGRESS', phase, progress, details }
  // Content script: { type: 'CAPTURE_PROGRESS', status, current, total, viewport, completed }

  const phase: string = message.phase || message.status || "Capturing";

  let percent: number | undefined = undefined;

  if (typeof message.progress === "number") {
    // Direct numeric progress from background script
    percent = message.progress;
  } else if (
    typeof message.current === "number" &&
    typeof message.total === "number" &&
    message.total > 0
  ) {
    // Derive percentage from current/total (multi-viewport capture)
    percent = Math.round((message.current / message.total) * 100);
  } else if (typeof message.percent === "number") {
    // Fallback: some senders may provide a percent field
    percent = Math.round(message.percent);
  }

  // Clamp to [0, 100]
  if (typeof percent !== "number" || Number.isNaN(percent)) {
    percent = 0;
  } else {
    percent = Math.max(0, Math.min(100, percent));
  }

  const details = message.details ||
    message.stats || {
      current: message.current,
      total: message.total,
      viewport: message.viewport,
      completed: message.completed,
    };

  log("info", `${phase}: ${percent}%`, details);

  // Use setStage for critical phases to trigger watchdog
  if (percent >= 97 && percent < 100) {
    setStage("waitingForFigma");
  } else {
    updateStatus(`${phase} - ${percent}%`);
    const detailText = details
      ? `${details.elements ? `${details.elements} elements` : ""}${
          details.images ? `, ${details.images} images` : ""
        }${details.viewport ? ` • ${details.viewport}` : ""}${
          details.sizeKB ? ` • ${details.sizeKB}KB` : ""
        }`.trim()
      : undefined;
    updateProgressRing(percent, phase, phase, detailText);
    updateTerminalStats(percent, details);

    // Ethereal specific metrics
    if (details) {
      if (details.elements) {
        const el = document.getElementById("ethereal-elements");
        if (el) el.textContent = details.elements.toString();
      }
      if (details.sizeKB) {
        const el = document.getElementById("ethereal-size");
        if (el) el.textContent = `${details.sizeKB} KB`;
      }
    }
  }
}

/**
 * Handle extraction progress
 */
function handleExtractionProgress(message: any) {
  // Messages forwarded from injected extraction script via content script
  // Content script sends: { type: 'EXTRACTION_PROGRESS', phase, message, percent, stats }
  // Older paths may send: { phase, current, total, data }

  const phase: string = message.phase || message.status || "Extracting";

  let percent: number | undefined = undefined;

  if (typeof message.percent === "number") {
    percent = Math.round(message.percent);
  } else if (
    typeof message.current === "number" &&
    typeof message.total === "number" &&
    message.total > 0
  ) {
    percent = Math.round((message.current / message.total) * 100);
  }

  if (typeof percent !== "number" || Number.isNaN(percent)) {
    percent = 0;
  } else {
    percent = Math.max(0, Math.min(100, percent));
  }

  const data = message.stats || message.data;
  const progressLabel =
    typeof message.current === "number" && typeof message.total === "number"
      ? `${message.current}/${message.total} (${percent}%)`
      : `${percent}%`;

  // Enhanced image stats logging
  if (data?.imagesFound !== undefined || data?.imagesFetched !== undefined) {
    const imgStats = [];
    if (data.imagesFound !== undefined)
      imgStats.push(`found: ${data.imagesFound}`);
    if (data.imagesFetched !== undefined)
      imgStats.push(`fetched: ${data.imagesFetched}`);
    if (data.imagesFailed !== undefined && data.imagesFailed > 0) {
      imgStats.push(`failed: ${data.imagesFailed}`);
    }
    if (imgStats.length > 0) {
      log("info", `📷 Images: ${imgStats.join(", ")}`);
    }
  }

  if (data) {
    log("data", `${phase}: ${progressLabel}`, data);
  } else if (message.message) {
    log("info", `${phase}: ${message.message} (${percent}%)`);
  } else {
    log("info", `${phase}: ${progressLabel}`);
  }

  updateStatus(`${phase} - ${percent}%`);
  const detailText = data
    ? `${data.elements ? `${data.elements} elements` : ""}${
        data.images ? `, ${data.images} images` : ""
      }${data.imagesFound ? ` (${data.imagesFound} found)` : ""}`.trim()
    : message.message;
  updateProgressRing(percent, phase, phase, detailText);
  updateTerminalStats(percent, data);
}

/**
 * Handle capture completion
 */
function handleCaptureComplete(message: any) {
  let { data, dataSize, dataSizeKB } = message;

  log("success", "✓ Capture completed successfully");
  log("data", `Data size: ${dataSizeKB} KB`, { bytes: dataSize });

  // Handle rawSchemaJson format (from chunked transfers)
  if (data?.rawSchemaJson && !data?.assets) {
    try {
      log("info", "Parsing chunked schema data...");
      data = JSON.parse(data.rawSchemaJson);
      log("success", "Schema parsed successfully");
    } catch (e) {
      log("error", `Failed to parse schema: ${e}`);
    }
  }

  // If chunked completion arrived with no payload (we keep it cached in background), preserve a stub
  if (!data && message.chunked) {
    data = { chunked: true };
  }

  // Detailed image diagnostics
  if (data?.assets?.images) {
    const imageKeys = Object.keys(data.assets.images);
    const imageCount = imageKeys.length;

    let imagesWithData = 0;
    let imagesWithoutData = 0;
    let totalImageDataSize = 0;
    const missingDataImages: string[] = [];

    imageKeys.forEach((key) => {
      const img = data.assets.images[key];
      const hasData = !!(img.data || img.base64);
      const dataLen = (img.data || img.base64 || "").length;

      if (hasData && dataLen > 100) {
        imagesWithData++;
        totalImageDataSize += dataLen;
      } else {
        imagesWithoutData++;
        missingDataImages.push(
          `${key} (${img.url?.substring(0, 40) || "no-url"}...)`,
        );
      }
    });

    const dataSizeKBImages = ((totalImageDataSize * 0.75) / 1024).toFixed(1);

    log("info", `📷 Images: ${imageCount} total`);

    if (imagesWithData > 0) {
      log(
        "success",
        `  ✓ ${imagesWithData} images with valid base64 data (~${dataSizeKBImages} KB)`,
      );
    }

    if (imagesWithoutData > 0) {
      log("error", `  ✗ ${imagesWithoutData} images MISSING data!`);
      missingDataImages.slice(0, 5).forEach((img) => {
        log("warning", `    - ${img}`);
      });
      if (missingDataImages.length > 5) {
        log("warning", `    ... and ${missingDataImages.length - 5} more`);
      }
    }

    // Sample first image for debugging
    if (imageKeys.length > 0) {
      const firstKey = imageKeys[0];
      const firstImg = data.assets.images[firstKey];
      log("data", `  Sample image:`, {
        hash: firstKey,
        hasData: !!(firstImg.data || firstImg.base64),
        dataLen: (firstImg.data || firstImg.base64 || "").length,
        dims: `${firstImg.width}x${firstImg.height}`,
        type: firstImg.contentType || firstImg.mimeType || "unknown",
      });
    }
  } else {
    log("warning", "⚠️ No images found in capture!");
    log("warning", `   assets exists: ${!!data?.assets}`);
    log("warning", `   assets.images exists: ${!!data?.assets?.images}`);
  }

  // Node tree stats (schema v2 uses 'root' not 'tree')
  if (data?.root || data?.tree) {
    const countNodesWithImages = (
      node: any,
    ): { total: number; withImageHash: number; withImageFills: number } => {
      let total = 1;
      let withImageHash = node.imageHash ? 1 : 0;
      let withImageFills = 0;

      if (node.fills?.some((f: any) => f.type === "IMAGE")) withImageFills++;
      if (
        node.backgrounds?.some(
          (b: any) => b.fill?.type === "IMAGE" || b.type === "image",
        )
      )
        withImageFills++;

      if (node.children) {
        node.children.forEach((child: any) => {
          const childStats = countNodesWithImages(child);
          total += childStats.total;
          withImageHash += childStats.withImageHash;
          withImageFills += childStats.withImageFills;
        });
      }
      return { total, withImageHash, withImageFills };
    };

    const rootNode = data.root || data.tree; // Schema v2 uses 'root'
    const nodeStats = countNodesWithImages(rootNode);
    log("info", `🌳 Nodes: ${nodeStats.total} total`);
    log("info", `   - ${nodeStats.withImageHash} nodes with imageHash`);
    log(
      "info",
      `   - ${nodeStats.withImageFills} nodes with image fills/backgrounds`,
    );
  }

  log("info", "Sending to cloud service and Figma plugin...");

  updateStatus("Complete!");
  setStage("complete");

  // Keep terminal open but stop laser
  finishCapture();

  // Show success dialog with details
  if (data) {
    setTimeout(() => showSuccessDialog(data, dataSize, dataSizeKB), 500);
  } else {
    showCaptureDialog();
  }
}

/**
 * Handle capture error
 */
function handleCaptureError(message: any) {
  log("error", ` Capture failed: ${message.error}`);

  // Log diagnostic details if available
  if (message.details) {
    const diagnostics = message.details.diagnostics;
    if (diagnostics) {
      const diagInfo = Object.entries(diagnostics)
        .map(([key, value]) => `${key}: ${value}`)
        .join(", ");
      log("warning", ` Diagnostics: ${diagInfo}`);
    }

    if (message.details.reason) {
      log("warning", ` Reason: ${message.details.reason}`);
    }
  }

  updateStatus("Capture failed");
  setStage("error");
  finishCapture();
}

function showCaptureDialog() {
  if (!captureDialog) return;
  captureDialog.classList.remove("hidden");
  // Auto-hide after a few seconds
  setTimeout(() => hideCaptureDialog(), 4000);
}

function hideCaptureDialog() {
  if (!captureDialog) return;
  captureDialog.classList.add("hidden");
}

/**
 * Update terminal stats footer
 */
function updateTerminalStats(progress: number, data?: any) {
  if (!terminalStats) return;

  const elapsed = ((Date.now() - captureStartTime) / 1000).toFixed(1);
  let stats = `[${elapsed}s] ${progress}%`;

  if (data) {
    if (data.nodesProcessed) stats += ` | Nodes: ${data.nodesProcessed}`;
    if (data.imagesFound !== undefined) {
      stats += ` | 📷 ${data.imagesFound}`;
      if (data.imagesFetched !== undefined) {
        stats += `/${data.imagesFetched} fetched`;
      }
      if (data.imagesFailed !== undefined && data.imagesFailed > 0) {
        stats += ` (${data.imagesFailed} failed!)`;
      }
    }
    if (data.memoryMB) stats += ` | ${data.memoryMB}MB`;
  }

  terminalStats.textContent = stats;
}

/**
 * Log message to terminal
 */
function log(
  level: "info" | "success" | "error" | "warning" | "data",
  message: string,
  data?: any,
) {
  const timestamp = new Date();
  logEntries.push({ timestamp, level, message, data });

  // Create log line
  const line = document.createElement("div");
  line.className = `terminal-line terminal-${level}`;

  const timeSpan = document.createElement("span");
  timeSpan.className = "terminal-timestamp";
  timeSpan.textContent = formatTime(timestamp);

  const levelSpan = document.createElement("span");
  levelSpan.className = `terminal-level terminal-level-${level}`;
  levelSpan.textContent = `[${level.toUpperCase()}]`;

  const messageSpan = document.createElement("span");
  messageSpan.className = `terminal-message ${level}`;
  messageSpan.textContent = ` ${message}`;

  line.appendChild(timeSpan);
  line.appendChild(levelSpan);
  line.appendChild(messageSpan);

  // Add data if provided — pretty-print for readability
  if (data) {
    const dataSpan = document.createElement("span");
    dataSpan.className = "terminal-data";
    try {
      dataSpan.textContent = ` ${JSON.stringify(data, null, 1)}`;
    } catch {
      dataSpan.textContent = ` [unserializable]`;
    }
    line.appendChild(dataSpan);
  }

  terminalLog.appendChild(line);

  // Auto-scroll to bottom (no line cap — keep everything for post-capture debugging)
  terminalLog.parentElement!.scrollTop =
    terminalLog.parentElement!.scrollHeight;
}

/**
 * Format timestamp
 */
function formatTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  const s = String(date.getSeconds()).padStart(2, "0");
  const ms = String(date.getMilliseconds()).padStart(3, "0");
  return `${h}:${m}:${s}.${ms}`;
}

/**
 * Log a line to the terminal with optional CSS class
 */
function logToTerminal(line: string, cssClass: string = "") {
  if (!terminalLog) return;

  const timestamp = formatTime(new Date());
  const row = document.createElement("div");
  row.className = `terminal-line ${cssClass}`;
  row.textContent = `${timestamp} ${line}`;

  // Append at bottom (chronological), no line cap
  terminalLog.appendChild(row);
  terminalLog.parentElement!.scrollTop =
    terminalLog.parentElement!.scrollHeight;
}

/**
 * Clear terminal
 */
function clearTerminal() {
  terminalLog.innerHTML = "";
  logEntries.length = 0;
  if (terminalStats) {
    terminalStats.textContent = "Ready";
  }
}

/**
 * Copy all terminal output to clipboard for debugging
 */
function copyTerminalToClipboard() {
  const lines: string[] = [];
  lines.push(`=== Web2Figma Capture Log ===`);
  lines.push(`Exported: ${new Date().toISOString()}`);
  lines.push(`Entries: ${logEntries.length}`);
  lines.push(`${"=".repeat(40)}`);
  lines.push("");

  for (const entry of logEntries) {
    const ts = formatTime(entry.timestamp);
    const lvl = `[${entry.level.toUpperCase()}]`.padEnd(10);
    let line = `${ts} ${lvl} ${entry.message}`;
    if (entry.data) {
      try {
        line += `\n           ${JSON.stringify(entry.data, null, 2).split("\n").join("\n           ")}`;
      } catch {
        line += "\n           [unserializable data]";
      }
    }
    lines.push(line);
  }

  lines.push("");
  lines.push(`=== End of Log (${lines.length} lines) ===`);

  const fullText = lines.join("\n");

  navigator.clipboard
    .writeText(fullText)
    .then(() => {
      const copyBtn = document.getElementById("terminal-copy");
      if (copyBtn) {
        const originalHtml = copyBtn.innerHTML;
        copyBtn.classList.add("copied");
        copyBtn.innerHTML = '<span class="terminal-btn-text">✓ Copied!</span>';
        setTimeout(() => {
          copyBtn.innerHTML = originalHtml;
          copyBtn.classList.remove("copied");
        }, 1500);
      }
    })
    .catch(() => {
      // Fallback
      const ta = document.createElement("textarea");
      ta.value = fullText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    });
}

/**
 * Toggle terminal visibility
 */
function toggleTerminal() {
  const body = terminal.querySelector(".terminal-body") as HTMLDivElement;
  const footer = terminal.querySelector(".terminal-footer") as HTMLDivElement;

  if (body && footer) {
    const isMinimized = body.classList.contains("hidden");
    body.classList.toggle("hidden");
    footer.classList.toggle("hidden");
    terminalMinimizeBtn.textContent = isMinimized ? "−" : "+";
  }
}

/**
 * Check Figma plugin connection status via the capture service status endpoint(s).
 * Tries multiple local ports so we don't get stuck on "Waiting for Figma plugin"
 * when the service is running on a different port.
 */
async function checkFigmaConnection() {
  const statusUrls = [
    "http://127.0.0.1:4411/api/status",
    "http://localhost:4411/api/status",
    "http://127.0.0.1:5511/api/status",
    "http://localhost:5511/api/status",
    "http://127.0.0.1:3000/api/status",
    "http://localhost:3000/api/status",
  ];

  for (const statusUrl of statusUrls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000); // 2s timeout

      const response = await fetch(statusUrl, {
        method: "GET",
        headers: { "cache-control": "no-cache" },
        mode: "cors",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const status = await response.json();
        console.log("[POPUP_STATUS_CHECK]", { urlTried: statusUrl, status });

        // Treat either new ({ ok: true }) or old ({ server: 'ok' }) status responses as healthy
        if (status.server === "ok" || status.ok === true) {
          log("success", `Capture service connected via ${statusUrl}`);
          const ethEff = document.getElementById("ethereal-efficiency");
          if (ethEff) ethEff.textContent = "100%";
          return true;
        }
      }
    } catch (error) {
      log("warning", `Capture service unreachable at ${statusUrl}`);
    }
  }

  const ethEff = document.getElementById("ethereal-efficiency");
  if (ethEff) ethEff.textContent = "Offline";
  return false;
}

// Initialize on load - ensure DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    console.log("[POPUP] DOMContentLoaded fired, initializing...");
    init();
  });
} else {
  // DOM is already ready
  console.log("[POPUP] DOM already ready, initializing...");
  init();
}

// Export for webpack
export {};
