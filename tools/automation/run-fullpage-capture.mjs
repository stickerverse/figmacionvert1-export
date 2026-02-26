import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const EXT_DIST = path.join(REPO_ROOT, "chrome-extension", "dist");
const MANIFEST_PATH = path.join(EXT_DIST, "manifest.json");
const RUNS_DIR = path.join(REPO_ROOT, "runs");

// CHANGE THIS to the page you want to test
const TARGET_URL = process.argv.includes("--url")
  ? process.argv[process.argv.indexOf("--url") + 1]
  : "https://example.com";

// You MUST set this to match your UI button text
const FULL_PAGE_BUTTON_LABELS = [
  "Initialize Capture",
  "Full Page Capture",
  "Full page capture",
  "FULL PAGE CAPTURE",
];

function assertExists(p, label) {
  if (!fs.existsSync(p)) throw new Error(`Missing ${label}: ${p}`);
}

function rmrf(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

function mkdirp(p) {
  fs.mkdirSync(p, { recursive: true });
}

function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function run(cmd, cwd) {
  execSync(cmd, { stdio: "inherit", cwd });
}

async function waitForExtensionServiceWorker(context, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const sw = context
      .serviceWorkers()
      .find((w) => w.url().startsWith("chrome-extension://"));
    if (sw) return sw;
    await new Promise((r) => setTimeout(r, 200));
  }

  // Provoke SW creation
  const page = await context.newPage();
  await page.goto("chrome://extensions/");
  await page.waitForTimeout(1000);
  await page.close();

  const sw = context
    .serviceWorkers()
    .find((w) => w.url().startsWith("chrome-extension://"));
  if (sw) return sw;

  throw new Error("Extension service worker not detected. Extension likely not loaded.");
}

function parseExtensionIdFromUrl(url) {
  const m = url.match(/^chrome-extension:\/\/([a-z]{32})\//);
  if (!m) throw new Error(`Could not parse extension ID from: ${url}`);
  return m[1];
}

function readManifest() {
  assertExists(MANIFEST_PATH, "manifest.json");
  const raw = fs.readFileSync(MANIFEST_PATH, "utf8");
  return JSON.parse(raw);
}

function getPopupPath(manifest) {
  // MV3: action.default_popup
  const popup = manifest?.action?.default_popup
    || manifest?.browser_action?.default_popup
    || manifest?.page_action?.default_popup;

  if (!popup) {
    throw new Error(
      "Could not find action.default_popup in manifest.json. " +
      "If your extension uses a different UI entrypoint, update getPopupPath()."
    );
  }
  return popup;
}

async function clickFullPageCaptureInPopup(popupPage) {
  // Wait for popup UI to render
  await popupPage.waitForLoadState("domcontentloaded");

  // Prefer data-testid selector (most stable for automation)
  const testidBtn = popupPage.locator('[data-testid="full-page-capture"]');
  if (await testidBtn.count()) {
    await testidBtn.first().click({ timeout: 5000 });
    return true;
  }

  // Common stable id used by the current popup implementation.
  const idBtn = popupPage.locator("#capture-full-page");
  if (await idBtn.count()) {
    await idBtn.first().click({ timeout: 5000 });
    return true;
  }

  // Fallback: Try by role/name first (most robust)
  for (const label of FULL_PAGE_BUTTON_LABELS) {
    const btn = popupPage.getByRole("button", { name: label });
    if (await btn.count()) {
      await btn.first().click({ timeout: 5000 });
      return true;
    }
  }

  // Fallback: locate any clickable element containing the text
  for (const label of FULL_PAGE_BUTTON_LABELS) {
    const locator = popupPage.locator(`text=${JSON.stringify(label)}`);
    if (await locator.count()) {
      // click closest button-like ancestor if possible
      const candidate = locator.first();
      await candidate.click({ timeout: 5000 });
      return true;
    }
  }

  return false;
}

async function main() {
  // 1) Rebuild extension every run so changes are included
  console.log("\n=== BUILD EXTENSION ===");
  run("npm ci", path.join(REPO_ROOT, "chrome-extension"));
  run("npm run build", path.join(REPO_ROOT, "chrome-extension"));

  assertExists(EXT_DIST, "extension dist folder");
  assertExists(MANIFEST_PATH, "manifest.json");

  const manifest = readManifest();
  const popupPath = getPopupPath(manifest);

  // 2) Use a fresh Chrome profile each run to guarantee new code is loaded
  const stamp = nowStamp();
  const runDir = path.join(RUNS_DIR, stamp);
  const userDataDir = path.join(runDir, "chrome-profile");

  mkdirp(runDir);
  rmrf(userDataDir);
  mkdirp(userDataDir);

  console.log("\n=== LAUNCH CHROME WITH EXTENSION ===");
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    // Stealth mode: realistic viewport and user agent
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    args: [
      `--disable-extensions-except=${EXT_DIST}`,
      `--load-extension=${EXT_DIST}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-component-update",
      // Stealth mode: evade bot detection
      "--disable-blink-features=AutomationControlled",
      "--disable-dev-shm-usage",
      "--disable-infobars",
      "--window-size=1440,900",
    ],
    bypassCSP: true, // Allow our extension to inject scripts
    ignoreHTTPSErrors: true,
  });

  // Capture console logs to a file for agent parsing
  const logPath = path.join(runDir, "console.log");
  const eventsPath = path.join(runDir, "events.ndjson");
  const reportPath = path.join(runDir, "report.json");

  const logStream = fs.createWriteStream(logPath, { flags: "a" });
  const eventsStream = fs.createWriteStream(eventsPath, { flags: "a" });

  const telemetryEvents = [];
  let captureCompletionReport = null;

  context.on("page", (p) => {
    p.on("console", (msg) => {
      const text = msg.text();
      const line = `[${new Date().toISOString()}] [${p.url()}] ${msg.type()}: ${text}\n`;
      logStream.write(line);

      // Parse telemetry events
      if (text.includes('[TELEMETRY]')) {
        try {
          const jsonMatch = text.match(/\[TELEMETRY\]\s*(\{.*\})/);
          if (jsonMatch) {
            const event = JSON.parse(jsonMatch[1]);
            telemetryEvents.push(event);
            eventsStream.write(JSON.stringify(event) + '\n');
          }
        } catch (e) {
          // Not valid JSON
        }
      }

      // Check for completion report
      if (text.includes('CAPTURE_COMPLETION_REPORT') || text.includes('CAPTURE COMPLETION REPORT')) {
        console.log('✅ Capture completion signal detected');
      }
    });

    p.on("pageerror", (err) => {
      const line = `[${new Date().toISOString()}] [${p.url()}] pageerror: ${err?.stack || err}\n`;
      logStream.write(line);
    });

    // Listen for postMessage events (completion report)
    p.evaluateHandle(() => {
      window.addEventListener('message', (event) => {
        if (event.data.type === 'CAPTURE_COMPLETION_REPORT') {
          console.log('[COMPLETION_REPORT]', JSON.stringify(event.data));
        }
      });
    }).catch(() => {});
  });

  try {
    // 3) Verify extension loaded and derive extension ID
    const sw = await waitForExtensionServiceWorker(context);
    const extId = parseExtensionIdFromUrl(sw.url());

    console.log("✅ EXTENSION LOADED");
    console.log(`   Extension ID: ${extId}`);
    console.log(`   Popup Path:   ${popupPath}`);

    // 4) Navigate target page in a normal tab
    const page = await context.newPage();

    // Listen for completion report on main page
    page.on('console', (msg) => {
      const text = msg.text();
      if (text.includes('[COMPLETION_REPORT]')) {
        try {
          const jsonMatch = text.match(/\[COMPLETION_REPORT\]\s*(\{.*\})/);
          if (jsonMatch) {
            captureCompletionReport = JSON.parse(jsonMatch[1]);
          }
        } catch (e) {
          console.error('Failed to parse completion report:', e);
        }
      }
    });

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    // Optional: stabilize page for deterministic captures (recommended)
    // Disable animations/transitions
    await page.addStyleTag({
      content: `
        * { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
      `,
    });

    // Wait for page to settle
    await page.waitForTimeout(1000);

    // CRITICAL: Close any other tabs so our target is the only/active one
    // The popup queries for the "active tab" so we need to ensure stripe.com is it
    const pages = context.pages();
    for (const p of pages) {
      const url = p.url();
      // Close about:blank and other non-target pages (but keep the extension popup we're about to open)
      if (url === 'about:blank' || url === 'chrome://newtab/') {
        await p.close();
      }
    }

    // 5) Bring target page to focus (make it the active tab)
    await page.bringToFront();
    
    // 6) Open the extension popup directly (equivalent to clicking toolbar icon)
    // The popup will query chrome.tabs for the active tab, which should now be our target page
    const popupUrl = `chrome-extension://${extId}/${popupPath}`;
    const popup = await context.newPage();
    
    // IMPORTANT: Bring the TARGET page back to front BEFORE the popup loads
    // This ensures chrome.tabs.query({active: true}) returns our target page
    await page.bringToFront();
    await popup.goto(popupUrl, { waitUntil: "domcontentloaded" });

    // 6) Click "Full Page Capture"
    const clicked = await clickFullPageCaptureInPopup(popup);
    if (!clicked) {
      throw new Error(
        `Could not find/click the "Full Page Capture" button in popup.\n` +
        `Update FULL_PAGE_BUTTON_LABELS or add a data-testid selector in your popup UI for automation stability.`
      );
    }

    console.log("✅ Clicked Full Page Capture");
    console.log("Waiting for capture completion signal...");

    // 7) Wait for completion signal
    const completionRegex = /CAPTURE_COMPLETION_REPORT|CAPTURE COMPLETION REPORT|✅.*CAPTURE COMPLETE/i;

    const timeoutMs = 120000;
    const start = Date.now();
    let done = false;

    while (Date.now() - start < timeoutMs) {
      // Check if completion report was received
      if (captureCompletionReport) {
        done = true;
        break;
      }

      // Quick heuristic: scan the log file for completion marker
      if (fs.existsSync(logPath)) {
        const txt = fs.readFileSync(logPath, "utf8");
        if (completionRegex.test(txt)) {
          done = true;
          break;
        }
      }
      await new Promise((r) => setTimeout(r, 500));
    }

    if (!done) {
      throw new Error(
        `Timed out waiting for capture completion log.\n` +
        `Check ${logPath} for details.`
      );
    }

    console.log("✅ Capture completion detected");

    // Generate final report
    const report = {
      runId: stamp,
      url: TARGET_URL,
      timestamp: new Date().toISOString(),
      result: 'SUCCESS',
      events: {
        total: telemetryEvents.length,
        byStage: {},
        bySeverity: {
          info: telemetryEvents.filter(e => e.severity === 'info').length,
          warn: telemetryEvents.filter(e => e.severity === 'warn').length,
          error: telemetryEvents.filter(e => e.severity === 'error').length,
          fatal: telemetryEvents.filter(e => e.severity === 'fatal').length,
        }
      },
      completionReport: captureCompletionReport,
      artifacts: {
        logs: logPath,
        events: eventsPath,
        report: reportPath,
      }
    };

    // Count events by stage
    telemetryEvents.forEach(e => {
      if (e.stage) {
        report.events.byStage[e.stage] = (report.events.byStage[e.stage] || 0) + 1;
      }
    });

    // Evaluate invariants
    const failures = [];

    // INVARIANT 1: No fatal events
    const fatalEvents = telemetryEvents.filter(e => e.severity === 'fatal');
    if (fatalEvents.length > 0) {
      failures.push(`Fatal events detected: ${fatalEvents.map(e => e.code).join(', ')}`);
    }

    // INVARIANT 2: Schema has root with children
    if (captureCompletionReport && captureCompletionReport.schema) {
      const rootChildren = captureCompletionReport.schema.root?.children?.length || 0;
      if (rootChildren === 0) {
        failures.push('CAPTURE_EMPTY_TREE: Root has zero children');
      }
    }

    if (failures.length > 0) {
      report.result = 'FAIL';
      report.failures = failures;
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

      console.log('\n❌ TEST FAILED');
      failures.forEach((f, i) => {
        console.log(`   ${i + 1}. ${f}`);
      });
      console.log(`\n📁 Artifacts: ${runDir}\n`);
      process.exit(1);
    }

    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n📁 Artifacts: ${runDir}`);
    console.log('\n✅ TEST PASSED\n');

  } finally {
    logStream.end();
    eventsStream.end();
    await context.close();
  }
}

main().catch((err) => {
  console.error("❌ FAILED:", err?.stack || err);
  process.exit(1);
});
