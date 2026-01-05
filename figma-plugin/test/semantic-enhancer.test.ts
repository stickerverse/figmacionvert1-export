/**
 * Tests for Semantic Tree Enhancer
 *
 * Tests semantic role detection, auto-layout detection,
 * component pattern detection, and naming without needing Figma.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  enhanceTreeStructure,
  detectAutoLayoutDirection,
  detectComponentPatterns,
  generateSemanticName,
  type SemanticEnhancementOptions,
  type SemanticMetadata,
} from '../src/semantic-tree-enhancer';

describe('Semantic Tree Enhancer', () => {
  const defaultOptions: SemanticEnhancementOptions = {
    enableAutoLayout: true,
    detectComponents: true,
    groupByRole: false,
    applyNamingConventions: true,
    addVisualMarkers: true,
    minComponentInstances: 3,
  };

  describe('detectAutoLayoutDirection', () => {
    it('should detect HORIZONTAL from flexbox row', () => {
      const node = {
        computedStyle: {
          display: 'flex',
          flexDirection: 'row',
        },
        children: [
          { rect: { top: 0, left: 0, width: 100, height: 40 } },
          { rect: { top: 0, left: 100, width: 100, height: 40 } },
        ],
      };

      const direction = detectAutoLayoutDirection(node);
      expect(direction).toBe('HORIZONTAL');
    });

    it('should detect VERTICAL from flexbox column', () => {
      const node = {
        computedStyle: {
          display: 'flex',
          flexDirection: 'column',
        },
        children: [
          { rect: { top: 0, left: 0, width: 300, height: 50 } },
          { rect: { top: 60, left: 0, width: 300, height: 50 } },
        ],
      };

      const direction = detectAutoLayoutDirection(node);
      expect(direction).toBe('VERTICAL');
    });

    it('should detect HORIZONTAL from geometric alignment', () => {
      const node = {
        children: [
          { rect: { top: 10, left: 0, width: 100, height: 40 } },
          { rect: { top: 12, left: 110, width: 100, height: 40 } },
          { rect: { top: 11, left: 220, width: 100, height: 40 } },
        ],
      };

      const direction = detectAutoLayoutDirection(node);
      expect(direction).toBe('HORIZONTAL');
    });

    it('should detect VERTICAL from geometric alignment', () => {
      const node = {
        children: [
          { rect: { top: 0, left: 10, width: 300, height: 50 } },
          { rect: { top: 60, left: 12, width: 300, height: 50 } },
          { rect: { top: 120, left: 11, width: 300, height: 50 } },
        ],
      };

      const direction = detectAutoLayoutDirection(node);
      expect(direction).toBe('VERTICAL');
    });

    it('should return NONE for single child', () => {
      const node = {
        children: [
          { rect: { top: 0, left: 0, width: 100, height: 40 } },
        ],
      };

      const direction = detectAutoLayoutDirection(node);
      expect(direction).toBe('NONE');
    });
  });

  describe('detectComponentPatterns', () => {
    it('should detect repeating product cards', () => {
      const productCards = [
        {
          htmlTag: 'div',
          cssClasses: ['product-card'],
          children: [
            { htmlTag: 'img' },
            { htmlTag: 'h3' },
            { htmlTag: 'p' },
            { htmlTag: 'button' },
          ],
          rect: { width: 300, height: 400 },
        },
        {
          htmlTag: 'div',
          cssClasses: ['product-card'],
          children: [
            { htmlTag: 'img' },
            { htmlTag: 'h3' },
            { htmlTag: 'p' },
            { htmlTag: 'button' },
          ],
          rect: { width: 300, height: 400 },
        },
        {
          htmlTag: 'div',
          cssClasses: ['product-card'],
          children: [
            { htmlTag: 'img' },
            { htmlTag: 'h3' },
            { htmlTag: 'p' },
            { htmlTag: 'button' },
          ],
          rect: { width: 300, height: 400 },
        },
      ];

      const patterns = detectComponentPatterns(productCards, 3);

      expect(patterns).toHaveLength(1);
      expect(patterns[0].instances).toHaveLength(3);
      expect(patterns[0].name).toContain('Component');
      expect(patterns[0].confidence).toBeGreaterThan(0);
    });

    it('should not detect pattern with less than minInstances', () => {
      const cards = [
        {
          htmlTag: 'div',
          children: [{ htmlTag: 'img' }, { htmlTag: 'h3' }],
          rect: { width: 300, height: 400 },
        },
        {
          htmlTag: 'div',
          children: [{ htmlTag: 'img' }, { htmlTag: 'h3' }],
          rect: { width: 300, height: 400 },
        },
      ];

      const patterns = detectComponentPatterns(cards, 3);

      expect(patterns).toHaveLength(0);
    });

    it('should detect multiple different patterns', () => {
      const nodes = [
        // Pattern 1: Product cards (3 instances)
        { htmlTag: 'div', cssClasses: ['card'], children: [{ htmlTag: 'img' }, { htmlTag: 'h3' }], rect: { width: 300, height: 400 } },
        { htmlTag: 'div', cssClasses: ['card'], children: [{ htmlTag: 'img' }, { htmlTag: 'h3' }], rect: { width: 300, height: 400 } },
        { htmlTag: 'div', cssClasses: ['card'], children: [{ htmlTag: 'img' }, { htmlTag: 'h3' }], rect: { width: 300, height: 400 } },
        // Pattern 2: List items (3 instances)
        { htmlTag: 'li', children: [{ htmlTag: 'span' }], rect: { width: 200, height: 40 } },
        { htmlTag: 'li', children: [{ htmlTag: 'span' }], rect: { width: 200, height: 40 } },
        { htmlTag: 'li', children: [{ htmlTag: 'span' }], rect: { width: 200, height: 40 } },
      ];

      const patterns = detectComponentPatterns(nodes, 3);

      expect(patterns.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('generateSemanticName', () => {
    it('should use aria-label when available', () => {
      const node = { ariaLabel: 'Main Navigation', htmlTag: 'nav' };
      const metadata: SemanticMetadata = {};

      const name = generateSemanticName(node, [], metadata);

      expect(name).toBe('Main Navigation');
    });

    it('should use semantic role', () => {
      const node = { htmlTag: 'nav' };
      const metadata: SemanticMetadata = { role: 'NAVIGATION' };

      const name = generateSemanticName(node, [], metadata);

      expect(name).toBe('NAVIGATION');
    });

    it('should use component type', () => {
      const node = { htmlTag: 'div', cssClasses: ['product-card'] };
      const metadata: SemanticMetadata = { componentType: 'Product Card' };

      const name = generateSemanticName(node, [], metadata);

      expect(name).toBe('Product Card');
    });

    it('should format camelCase to Title Case', () => {
      const node = { htmlTag: 'div', cssClasses: ['productCard'] };
      const metadata: SemanticMetadata = {};

      const name = generateSemanticName(node, [], metadata);

      expect(name).toBe('Product Card');
    });

    it('should handle kebab-case', () => {
      const node = { htmlTag: 'div', cssClasses: ['product-card'] };
      const metadata: SemanticMetadata = {};

      const name = generateSemanticName(node, [], metadata);

      expect(name).toBe('Product Card');
    });

    it('should truncate long text content', () => {
      const node = {
        type: 'TEXT',
        text: 'This is a very long text that should be truncated to 30 characters maximum',
      };
      const metadata: SemanticMetadata = {};

      const name = generateSemanticName(node, [], metadata);

      expect(name.length).toBeLessThanOrEqual(33); // 30 chars + "..."
      expect(name).toContain('...');
    });
  });

  describe('enhanceTreeStructure', () => {
    it('should add semantic metadata to navigation', () => {
      const navSchema = {
        htmlTag: 'nav',
        role: 'navigation',
        cssClasses: ['navbar'],
        children: [
          { htmlTag: 'a', text: 'Home', rect: { top: 0, left: 0, width: 100, height: 40 } },
          { htmlTag: 'a', text: 'About', rect: { top: 0, left: 100, width: 100, height: 40 } },
        ],
        rect: { top: 0, left: 0, width: 300, height: 40 },
        computedStyle: { display: 'flex', flexDirection: 'row' },
      };

      const enhanced = enhanceTreeStructure(navSchema, defaultOptions);

      expect(enhanced.metadata).toBeDefined();
      expect(enhanced.metadata.role).toBe('NAVIGATION');
      expect(enhanced.metadata.layoutDirection).toBe('HORIZONTAL');
      expect(enhanced.name).toContain('Navigation');
    });

    it('should detect components in product grid', () => {
      const gridSchema = {
        htmlTag: 'div',
        cssClasses: ['product-grid'],
        rect: { top: 0, left: 0, width: 1000, height: 500 },
        children: [
          {
            htmlTag: 'div',
            cssClasses: ['product-card'],
            children: [
              { htmlTag: 'img', rect: { top: 0, left: 0, width: 300, height: 200 } },
              { htmlTag: 'h3', text: 'Product A', rect: { top: 200, left: 0, width: 300, height: 30 } },
              { htmlTag: 'button', text: 'Buy', rect: { top: 230, left: 0, width: 300, height: 40 } },
            ],
            rect: { top: 0, left: 0, width: 300, height: 400 },
          },
          {
            htmlTag: 'div',
            cssClasses: ['product-card'],
            children: [
              { htmlTag: 'img', rect: { top: 0, left: 0, width: 300, height: 200 } },
              { htmlTag: 'h3', text: 'Product B', rect: { top: 200, left: 0, width: 300, height: 30 } },
              { htmlTag: 'button', text: 'Buy', rect: { top: 230, left: 0, width: 300, height: 40 } },
            ],
            rect: { top: 0, left: 320, width: 300, height: 400 },
          },
          {
            htmlTag: 'div',
            cssClasses: ['product-card'],
            children: [
              { htmlTag: 'img', rect: { top: 0, left: 0, width: 300, height: 200 } },
              { htmlTag: 'h3', text: 'Product C', rect: { top: 200, left: 0, width: 300, height: 30 } },
              { htmlTag: 'button', text: 'Buy', rect: { top: 230, left: 0, width: 300, height: 40 } },
            ],
            rect: { top: 0, left: 640, width: 300, height: 400 },
          },
        ],
      };

      const enhanced = enhanceTreeStructure(gridSchema, defaultOptions);

      // Check that component metadata was added
      const firstCard = enhanced.children[0];
      expect(firstCard.metadata.isRepeating).toBe(true);
      expect(firstCard.metadata.componentType).toBeDefined();
    });

    it('should preserve original structure when groupByRole is false', () => {
      const schema = {
        htmlTag: 'div',
        rect: { top: 0, left: 0, width: 1000, height: 1000 },
        children: [
          { htmlTag: 'header', id: 'h1', rect: { top: 0, left: 0, width: 1000, height: 100 } },
          { htmlTag: 'main', id: 'm1', rect: { top: 100, left: 0, width: 1000, height: 800 } },
          { htmlTag: 'footer', id: 'f1', rect: { top: 900, left: 0, width: 1000, height: 100 } },
        ],
      };

      const enhanced = enhanceTreeStructure(schema, {
        ...defaultOptions,
        groupByRole: false,
      });

      expect(enhanced.children).toHaveLength(3);
      expect(enhanced.children[0].id).toBe('h1');
      expect(enhanced.children[1].id).toBe('m1');
      expect(enhanced.children[2].id).toBe('f1');
    });
  });

  describe('Real-world fixtures', () => {
    it('should enhance navigation fixture correctly', async () => {
      const fs = await import('fs/promises');
      const path = await import('path');

      const fixturePath = path.join(__dirname, 'fixtures/navigation-schema.json');
      const fixtureData = await fs.readFile(fixturePath, 'utf-8');
      const schema = JSON.parse(fixtureData);

      const enhanced = enhanceTreeStructure(schema, defaultOptions);

      expect(enhanced.metadata.role).toBe('NAVIGATION');
      expect(enhanced.metadata.layoutDirection).toBe('HORIZONTAL');
      expect(enhanced.name).toContain('Navigation');
    });

    it('should detect components in product grid fixture', async () => {
      const fs = await import('fs/promises');
      const path = await import('path');

      const fixturePath = path.join(__dirname, 'fixtures/product-grid-schema.json');
      const fixtureData = await fs.readFile(fixturePath, 'utf-8');
      const schema = JSON.parse(fixtureData);

      const enhanced = enhanceTreeStructure(schema, defaultOptions);

      // All 3 product cards should be marked as repeating
      const cards = enhanced.children.filter((c: any) => c.cssClasses?.includes('product-card'));
      expect(cards).toHaveLength(3);

      cards.forEach((card: any) => {
        expect(card.metadata.isRepeating).toBe(true);
        expect(card.metadata.componentType).toBeDefined();
      });
    });
  });
});
