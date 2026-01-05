/**
 * Fidelity Verification Script
 * Captures a webpage and analyzes the JSON for layout preservation metrics.
 * Verifies that the Chrome Extension is extracting properties required for the tree-normalizer fix.
 */

const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");

const EXTENSION_PATH = path.join(__dirname, "../chrome-extension/dist");
// Use a complex page (YouTube) to test layout preservation
const TEST_URL = "https://www.youtube.com/watch?v=NIk_0AW5hFU";
const OUTPUT_DIR = path.join(__dirname, "../test-output");

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

async function verifyFidelity() {
  console.log("🔍 Starting Fidelity Verification Capture...");
  
  if (!fs.existsSync(EXTENSION_PATH)) {
    console.error("❌ Extension not found at " + EXTENSION_PATH);
    console.error("Please run: cd chrome-extension && npm run build");
    process.exit(1);
  }

  const browser = await puppeteer.launch({
    headless: false, // Must be false for extension to work
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--start-maximized",
    ],
    defaultViewport: { width: 1920, height: 1080 },
    timeout: 90000,
  });

  try {
    const page = await browser.newPage();
    let capturedJSON = null;

    // Intercept messages
    await page.exposeFunction("__saveCapture", (data) => {
      console.log("✅ Capture data received!");
      capturedJSON = data;
    });

    // Forward console logs
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));

    await page.evaluateOnNewDocument(() => {
      window.addEventListener("message", (event) => {
        if (event.data.type === "EXTRACTION_COMPLETE") {
          window.__saveCapture(event.data.data);
        }
        if (event.data.type === "EXTRACTION_ERROR") {
          console.error("❌ EXTRACTION_ERROR:", event.data.error);
        }
      });
    });

    console.log(`📍 Navigating to ${TEST_URL}...`);
    await page.goto(TEST_URL, { waitUntil: "networkidle2", timeout: 60000 });
    
    console.log("⏳ Waiting 5s for page to settle...");
    await new Promise(r => setTimeout(r, 5000));

    console.log("📸 Triggering capture...");
    await page.evaluate(() => {
      window.postMessage({ type: "START_EXTRACTION", allowNavigation: false }, "*");
    });

    // Wait for capture
    const start = Date.now();
    while ((Date.now() - start) < 120000 && !capturedJSON) {
      await new Promise(r => setTimeout(r, 1000));
      if ((Date.now() - start) % 5000 < 100) process.stdout.write(".");
    }
    console.log(""); // Newline

    if (!capturedJSON) {
      throw new Error("Capture timed out!");
    }

    // Save RAW capture
    const timestamp = Date.now();
    const outputFile = path.join(OUTPUT_DIR, `fidelity-verify-${timestamp}.json`);
    fs.writeFileSync(outputFile, JSON.stringify(capturedJSON, null, 2));
    console.log(`📁 Saved capture to: ${outputFile}`);

    // ANALYZE METRICS
    analyzeMetrics(capturedJSON);

  } catch (e) {
    console.error("❌ Verification failed:", e);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

function analyzeMetrics(json) {
  console.log("\n📊 Verification Metrics Analysis");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const root = json.captures?.[0]?.data?.root || json.root;
  if (!root) {
    console.error("❌ Invalid JSON schema: No root found");
    return;
  }

  let totalNodes = 0;
  let nodesWithAutoLayout = 0;
  let nodesWithLayoutMode = 0;
  let nodesWithPadding = 0;
  let nodesWithSizing = 0;
  let nodesWithGap = 0;
  let containerCandidates = 0;

  function traverse(node) {
    totalNodes++;
    
    const hasAutoLayout = !!node.autoLayout;
    // layoutMode is often top-level property in raw extraction, or inside autoLayout
    const layoutMode = node.layoutMode || node.autoLayout?.layoutMode;
    const hasLayoutMode = layoutMode && layoutMode !== "NONE";
    
    const layout = node.layout || {};
    const hasPadding = (
      (layout.paddingTop > 0) || (layout.paddingBottom > 0) || 
      (layout.paddingLeft > 0) || (layout.paddingRight > 0) ||
      (node.autoLayout?.paddingTop > 0)
    );
    
    const hasSizing = (
      (layout.minWidth > 0) || (layout.minHeight > 0) ||
      (layout.maxWidth > 0) || (layout.maxHeight > 0)
    );

    const hasGap = (typeof node.itemSpacing === 'number' && node.itemSpacing > 0) || (typeof layout.gap !== 'undefined' && parseFloat(layout.gap) > 0);

    if (hasAutoLayout) nodesWithAutoLayout++;
    if (hasLayoutMode) nodesWithLayoutMode++;
    if (hasPadding) nodesWithPadding++;
    if (hasSizing) nodesWithSizing++;
    if (hasGap) nodesWithGap++;

    // "Container Candidate" = would be preserved by new logic
    if (hasAutoLayout || hasLayoutMode || hasPadding || hasSizing || hasGap) {
      containerCandidates++;
    }

    if (node.children) {
      node.children.forEach(traverse);
    }
  }

  traverse(root);

  console.log(`Total Nodes Captured:      ${totalNodes}`);
  console.log(`Nodes with AutoLayout:     ${nodesWithAutoLayout}`);
  console.log(`Nodes with LayoutMode:     ${nodesWithLayoutMode}`);
  console.log(`Nodes with Padding:        ${nodesWithPadding}`);
  console.log(`Nodes with Explicit Size:  ${nodesWithSizing}`);
  console.log(`Nodes with Gap:            ${nodesWithGap}`);
  console.log("----------------------------------------");
  console.log(`✅ CONTAINER PRESERVATION CANDIDATES: ${containerCandidates}`);
  console.log(`🚀 Potential Preservation Rate: ${((containerCandidates / totalNodes) * 100).toFixed(1)}%`);
  
  if (containerCandidates > 0) {
    console.log("\n✅ SUCCESS: Extension is extracting structural properties correctly.");
    console.log("   The tree-normalizer will use these properties to preserve containers.");
  } else {
    console.log("\n❌ FAILURE: No structural properties found. Tree collapse likely.");
  }
}

verifyFidelity();
