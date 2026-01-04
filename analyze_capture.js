const path = process.argv[2] || 'figma-plugin/src/page-capture-1767486214968.json';

let data;
try {
    const fs = require('fs');
    data = JSON.parse(fs.readFileSync(path, 'utf8'));
} catch (err) {
    console.error(`Error loading capture file: ${err.message}`);
    process.exit(1);
}

// Handle multiViewport or direct structure
const root = data.captures && data.captures.length > 0 
    ? data.captures[0].data.root 
    : data.root;

if (!root) {
    console.error('Error: No root node found in capture data');
    process.exit(1);
}

function findNode(node, id) {
    if (node.id === id) return node;
    if (node.children) {
        for (const child of node.children) {
            const result = findNode(child, id);
            if (result) return result;
        }
    }
    return null;
}

const bodyStr = JSON.stringify(root).substring(0, 200);
console.log("Root type:", root.type, "Root tag:", root.htmlTag);

// Helper to count nodes
let totalNodes = 0;
let nodesWithFrame = 0;
let nodesWithoutType = 0;

function traverse(node) {
    totalNodes++;
    if (node.type === "FRAME") nodesWithFrame++;
    if (!node.type) nodesWithoutType++;
    
    if (node.children) node.children.forEach(traverse);
}

traverse(root);
console.log(`Total nodes: ${totalNodes}`);
console.log(`Nodes with type='FRAME': ${nodesWithFrame}`);
console.log(`Nodes without type: ${nodesWithoutType}`);

// Find body (should be node_1 based on grep)
const body = findNode(root, 'node_1');
if (body) {
    console.log("\nBody (node_1) children:");
    body.children.forEach(c => {
        console.log(`- ID: ${c.id}, Name: "${c.name}", Type: "${c.type}", Tag: "${c.htmlTag}"`);
    });
} else {
    console.log("Body node_1 not found");
}
