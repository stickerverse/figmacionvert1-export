#!/usr/bin/env node
/**
 * Automated Capture Test Harness
 *
 * Usage: node test/capture-harness.js --url https://example.com
 *
 * This harness:
 * - Launches Chrome with extension loaded (persistent context)
 * - Freezes page state (disables animations, stabilizes viewport)
 * - Triggers capture workflow
 * - Collects telemetry and artifacts
 * - Exits with code 0 (pass) or 1 (fail)
 */

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

// Parse args
const args = process.argv.slice(2);
const urlIndex = args.indexOf('--url');
const testUrl = urlIndex >= 0 ? args[urlIndex + 1] : 'https://stripe.com';
const timeoutIndex = args.indexOf('--timeout');
const captureTimeout = timeoutIndex >= 0 ? parseInt(args[timeoutIndex + 1], 10) : 120000; // 2 min default

const runId = new Date().toISOString().replace(/[:.]/g, '-');
const runDir = path.join(__dirname, '..', 'runs', runId);
const testName = new URL(testUrl).hostname.replace(/\./g, '_');

// Ensure run directory exists
fs.mkdirSync(runDir, { recursive: true });

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🤖 AUTOMATED CAPTURE TEST HARNESS');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`📍 URL: ${testUrl}`);
console.log(`📁 Run directory: ${runDir}`);
console.log(`⏱️  Timeout: ${captureTimeout}ms`);
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

// Telemetry collection
const events = [];
const consoleLogs = [];
let captureResult = null;
let fatalError = null;

async function main() {
  const extensionPath = path.join(__dirname, '..', 'chrome-extension', 'dist');

  // Verify extension exists
  if (!fs.existsSync(extensionPath)) {
    console.error('❌ Extension not built. Run: npm run build');
    process.exit(1);
  }

  console.log(`✅ Extension path: ${extensionPath}\n`);

  // Launch persistent context with extension
  const userDataDir = path.join(__dirname, '..', '.test-chrome-profile');
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false, // Cannot load extensions in headless mode
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--disable-blink-features=AutomationControlled',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-infobars',
      '--window-size=1920,1080',
    ],
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
  });

  const page = context.pages()[0] || await context.newPage();

  // Collect console messages
  page.on('console', (msg) => {
    const text = msg.text();
    consoleLogs.push(`[${msg.type().toUpperCase()}] ${text}`);

    // Parse telemetry events
    if (text.includes('[TELEMETRY]') || text.includes('[DIAGNOSTICS]')) {
      try {
        const jsonMatch = text.match(/\{.*\}/);
        if (jsonMatch) {
          const event = JSON.parse(jsonMatch[0]);
          events.push({
            timestamp: Date.now(),
            ...event
          });
        }
      } catch (e) {
        // Not JSON, just a log
      }
    }

    // Detect fatal errors
    if (text.includes('CAPTURE_EMPTY_TREE') ||
        text.includes('NAN_GUARD') ||
        text.includes('FATAL')) {
      fatalError = text;
    }
  });

  try {
    const targetHost = new URL(testUrl).hostname;
    const isRealtimeApp = targetHost.includes('mail.google.com');
    const waitUntilMode = isRealtimeApp ? 'domcontentloaded' : 'networkidle';

    console.log(`🌐 Navigating to: ${testUrl}`);
    await page.goto(testUrl, { waitUntil: waitUntilMode, timeout: 45000 });
    if (isRealtimeApp) {
      // Gmail keeps background network activity open; allow UI hydration before capture.
      await page.waitForTimeout(4000);
    }
    console.log('✅ Page loaded\n');

    // Take initial screenshot
    await page.screenshot({
      path: path.join(runDir, 'page-before.png'),
      fullPage: true
    });

    // Freeze page state for deterministic capture
    console.log('🧊 Freezing page state...');
    await page.evaluate(() => {
      // Disable all animations
      const style = document.createElement('style');
      style.textContent = `
        *, *::before, *::after {
          animation-duration: 0s !important;
          animation-delay: 0s !important;
          transition-duration: 0s !important;
          transition-delay: 0s !important;
        }
      `;
      document.head.appendChild(style);

      // Lock scroll position
      window.scrollTo(0, 0);
      document.documentElement.style.scrollBehavior = 'auto';

      // Stabilize fonts (wait for font loading)
      if (document.fonts) {
        document.fonts.ready.then(() => {
          console.log('[HARNESS] Fonts ready');
        });
      }
    });
    console.log('✅ Page frozen\n');

    // Wait for extension content script to load
    console.log('⏳ Waiting for extension content script...');
    await page.waitForFunction(() => {
      return typeof window.__CAPTURE_READY__ !== 'undefined' ||
             performance.getEntriesByType('resource').some(r => r.name.includes('content-script'));
    }, { timeout: 10000 }).catch(() => {
      console.warn('⚠️  Content script detection timed out, proceeding anyway');
    });
    console.log('✅ Extension ready\n');

    // Set up capture completion listener
    const capturePromise = page.evaluate(() => {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Capture timeout - no completion event received'));
        }, 120000); // 2 min timeout

        window.addEventListener('message', function handler(event) {
          if (event.data.type === 'CAPTURE_COMPLETE' ||
              event.data.type === 'CAPTURE_COMPLETION_REPORT') {
            clearTimeout(timeout);
            window.removeEventListener('message', handler);
            resolve(event.data);
          } else if (event.data.type === 'CAPTURE_ERROR') {
            clearTimeout(timeout);
            window.removeEventListener('message', handler);
            reject(new Error(event.data.error || 'Capture failed'));
          }
        });

        // Also listen to chrome.storage for diagnostics
        if (typeof chrome !== 'undefined' && chrome.storage) {
          chrome.storage.local.get(['captureResult'], (result) => {
            if (result.captureResult) {
              clearTimeout(timeout);
              resolve(result.captureResult);
            }
          });
        }
      });
    });

    // Trigger capture via chrome.runtime.sendMessage
    console.log('🚀 Triggering capture...');
    await page.evaluate(() => {
      // Simulate extension popup triggering capture
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'start-capture' });
      } else {
        // Fallback: dispatch event
        window.postMessage({ type: 'START_CAPTURE' }, '*');
      }
    });

    // Wait for capture to complete
    console.log('⏳ Waiting for capture completion...\n');
    captureResult = await Promise.race([
      capturePromise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Capture timeout exceeded')), captureTimeout)
      )
    ]);

    console.log('✅ Capture completed\n');
    console.log('Result:', JSON.stringify(captureResult, null, 2));

    // Take post-capture screenshot
    await page.screenshot({
      path: path.join(runDir, 'page-after.png'),
      fullPage: true
    });

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    fatalError = error.message;

    // Take error screenshot
    await page.screenshot({
      path: path.join(runDir, 'error.png'),
      fullPage: true
    }).catch(() => {});
  } finally {
    await context.close();
  }

  // Generate artifacts
  await generateArtifacts();

  // Determine pass/fail
  const passed = evaluateInvariants();

  if (passed) {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ TEST PASSED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    process.exit(0);
  } else {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('❌ TEST FAILED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log(`📁 Artifacts: ${runDir}\n`);
    process.exit(1);
  }
}

async function generateArtifacts() {
  console.log('\n📊 Generating artifacts...');

  // events.ndjson (newline-delimited JSON)
  const eventsPath = path.join(runDir, 'events.ndjson');
  fs.writeFileSync(eventsPath, events.map(e => JSON.stringify(e)).join('\n'));
  console.log(`✅ ${eventsPath}`);

  // console.log
  const consoleLogPath = path.join(runDir, 'console.log');
  fs.writeFileSync(consoleLogPath, consoleLogs.join('\n'));
  console.log(`✅ ${consoleLogPath}`);

  // report.json
  const report = generateReport();
  const reportPath = path.join(runDir, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`✅ ${reportPath}`);

  // schema.json (if available in captureResult)
  if (captureResult && captureResult.schema) {
    const schemaPath = path.join(runDir, 'schema.json');
    fs.writeFileSync(schemaPath, JSON.stringify(captureResult.schema, null, 2));
    console.log(`✅ ${schemaPath}`);
  }
}

function generateReport() {
  const report = {
    runId,
    testName,
    url: testUrl,
    timestamp: new Date().toISOString(),
    result: fatalError ? 'FAIL' : 'PASS',
    fatalError,
    events: {
      total: events.length,
      byStage: {},
      bySeverity: {
        info: events.filter(e => e.severity === 'info').length,
        warn: events.filter(e => e.severity === 'warn').length,
        error: events.filter(e => e.severity === 'error').length,
        fatal: events.filter(e => e.severity === 'fatal').length,
      }
    },
    invariants: {},
    captureResult
  };

  // Count events by stage
  events.forEach(e => {
    if (e.stage) {
      report.events.byStage[e.stage] = (report.events.byStage[e.stage] || 0) + 1;
    }
  });

  return report;
}

function evaluateInvariants() {
  const failures = [];

  // INVARIANT 1: No fatal errors
  if (fatalError) {
    failures.push(`Fatal error: ${fatalError}`);
  }

  // INVARIANT 2: Capture completed
  if (!captureResult) {
    failures.push('Capture did not complete');
  }

  // INVARIANT 3: Schema has root node with children
  if (captureResult && captureResult.schema) {
    if (!captureResult.schema.root) {
      failures.push('Schema missing root node');
    } else if (!captureResult.schema.root.children || captureResult.schema.root.children.length === 0) {
      failures.push('CAPTURE_EMPTY_TREE: Root has zero children');
    }
  }

  // INVARIANT 4: No NaN/Infinity in geometry
  const nanEvents = events.filter(e => e.code === 'NAN_GUARD_TRIPPED');
  if (nanEvents.length > 0) {
    failures.push(`NaN/Infinity detected in geometry (${nanEvents.length} instances)`);
  }

  // INVARIANT 5: Fatal severity events
  const fatalEvents = events.filter(e => e.severity === 'fatal');
  if (fatalEvents.length > 0) {
    failures.push(`Fatal events detected (${fatalEvents.length}): ${fatalEvents.map(e => e.code).join(', ')}`);
  }

  if (failures.length > 0) {
    console.log('\n❌ Invariant failures:');
    failures.forEach((f, i) => {
      console.log(`   ${i + 1}. ${f}`);
    });
    return false;
  }

  console.log('\n✅ All invariants passed');
  return true;
}

// Run
main().catch(error => {
  console.error('❌ Harness crashed:', error);
  process.exit(1);
});
