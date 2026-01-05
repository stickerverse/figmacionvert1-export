/**
 * Mock Figma API for Testing
 *
 * Provides a minimal implementation of Figma's plugin API
 * sufficient for testing the semantic tree optimizer.
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface Paint {
  type: 'SOLID' | 'GRADIENT_LINEAR' | 'IMAGE';
  color?: RGB;
  opacity?: number;
}

export class MockSceneNode {
  id: string;
  name: string = '';
  x: number = 0;
  y: number = 0;
  width: number = 100;
  height: number = 100;
  parent: MockSceneNode | null = null;
  removed: boolean = false;

  constructor() {
    this.id = `mock_${Math.random().toString(36).substr(2, 9)}`;
  }

  remove(): void {
    this.removed = true;
    if (this.parent && 'children' in this.parent) {
      const parentFrame = this.parent as MockFrameNode;
      parentFrame.children = parentFrame.children.filter(c => c !== this);
    }
    this.parent = null;
  }
}

export class MockFrameNode extends MockSceneNode {
  type: 'FRAME' = 'FRAME';
  children: MockSceneNode[] = [];

  // Auto-layout properties
  layoutMode: 'NONE' | 'HORIZONTAL' | 'VERTICAL' = 'NONE';
  primaryAxisSizingMode: 'FIXED' | 'AUTO' = 'FIXED';
  counterAxisSizingMode: 'FIXED' | 'AUTO' = 'FIXED';
  primaryAxisAlignItems: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN' = 'MIN';
  counterAxisAlignItems: 'MIN' | 'CENTER' | 'MAX' = 'MIN';
  itemSpacing: number = 0;

  // Padding
  paddingLeft: number = 0;
  paddingRight: number = 0;
  paddingTop: number = 0;
  paddingBottom: number = 0;

  // Visual properties
  fills: Paint[] = [];
  strokes: Paint[] = [];
  strokeWeight: number = 0;
  dashPattern: number[] = [];
  cornerRadius: number = 0;
  effects: any[] = [];

  appendChild(node: MockSceneNode): void {
    node.parent = this;
    this.children.push(node);
  }

  insertChild(index: number, node: MockSceneNode): void {
    node.parent = this;
    this.children.splice(index, 0, node);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }
}

export class MockComponentNode extends MockFrameNode {
  type: 'COMPONENT' = 'COMPONENT';

  createInstance(): MockInstanceNode {
    const instance = new MockInstanceNode();
    instance.mainComponent = this;
    instance.name = this.name;
    instance.width = this.width;
    instance.height = this.height;
    return instance;
  }

  clone(): MockComponentNode {
    const cloned = new MockComponentNode();
    cloned.name = this.name;
    cloned.width = this.width;
    cloned.height = this.height;
    cloned.fills = [...this.fills];
    cloned.strokes = [...this.strokes];
    cloned.effects = [...this.effects];
    cloned.cornerRadius = this.cornerRadius;
    return cloned;
  }
}

export class MockInstanceNode extends MockFrameNode {
  type: 'INSTANCE' = 'INSTANCE';
  mainComponent: MockComponentNode | null = null;
}

export class MockTextNode extends MockSceneNode {
  type: 'TEXT' = 'TEXT';
  characters: string = '';
  fontSize: number = 16;
  fontName: { family: string; style: string } = { family: 'Inter', style: 'Regular' };
  fills: Paint[] = [];
}

export class MockPageNode extends MockSceneNode {
  type: 'PAGE' = 'PAGE';
  children: MockSceneNode[] = [];

  appendChild(node: MockSceneNode): void {
    node.parent = this;
    this.children.push(node);
  }

  findOne(callback: (node: MockSceneNode) => boolean): MockSceneNode | null {
    for (const child of this.children) {
      if (callback(child)) return child;
      if ('children' in child) {
        const found = this.findInChildren(child as MockFrameNode, callback);
        if (found) return found;
      }
    }
    return null;
  }

  private findInChildren(node: MockFrameNode, callback: (node: MockSceneNode) => boolean): MockSceneNode | null {
    for (const child of node.children) {
      if (callback(child)) return child;
      if ('children' in child) {
        const found = this.findInChildren(child as MockFrameNode, callback);
        if (found) return found;
      }
    }
    return null;
  }
}

export class MockFigma {
  currentPage: MockPageNode = new MockPageNode();

  createFrame(): MockFrameNode {
    return new MockFrameNode();
  }

  createComponent(): MockComponentNode {
    return new MockComponentNode();
  }

  createText(): MockTextNode {
    return new MockTextNode();
  }

  // Helper for tests
  reset(): void {
    this.currentPage = new MockPageNode();
  }
}

// Global mock setup
let mockFigma: MockFigma | null = null;

export function setupFigmaMock(): MockFigma {
  mockFigma = new MockFigma();
  (global as any).figma = mockFigma;

  // Mock global types
  (global as any).FrameNode = MockFrameNode;
  (global as any).ComponentNode = MockComponentNode;
  (global as any).TextNode = MockTextNode;
  (global as any).PageNode = MockPageNode;

  return mockFigma;
}

export function teardownFigmaMock(): void {
  delete (global as any).figma;
  delete (global as any).FrameNode;
  delete (global as any).ComponentNode;
  delete (global as any).TextNode;
  delete (global as any).PageNode;
  mockFigma = null;
}

export function getFigmaMock(): MockFigma {
  if (!mockFigma) {
    throw new Error('Figma mock not setup. Call setupFigmaMock() first.');
  }
  return mockFigma;
}
