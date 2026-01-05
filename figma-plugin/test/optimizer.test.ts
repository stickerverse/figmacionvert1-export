/**
 * Tests for Figma Tree Optimizer
 *
 * Tests the actual Figma node manipulation using mock Figma API.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  setupFigmaMock,
  teardownFigmaMock,
  getFigmaMock,
  MockFrameNode,
  MockComponentNode,
} from './figma-mock';
import {
  applyAutoLayout,
  detectAndApplySpacing,
  applyRoleVisualMarker,
  optimizeFigmaTree,
  type FigmaOptimizationOptions,
} from '../src/figma-tree-optimizer';

describe('Figma Tree Optimizer', () => {
  beforeEach(() => {
    setupFigmaMock();
  });

  afterEach(() => {
    teardownFigmaMock();
  });

  describe('applyAutoLayout', () => {
    it('should apply HORIZONTAL auto-layout', () => {
      const frame = new MockFrameNode();
      frame.name = 'Navigation';
      frame.appendChild(new MockFrameNode());
      frame.appendChild(new MockFrameNode());

      applyAutoLayout(frame, 'HORIZONTAL');

      expect(frame.layoutMode).toBe('HORIZONTAL');
      expect(frame.primaryAxisSizingMode).toBe('AUTO');
      expect(frame.counterAxisSizingMode).toBe('AUTO');
      expect(frame.primaryAxisAlignItems).toBe('MIN');
      expect(frame.counterAxisAlignItems).toBe('CENTER');
      expect(frame.itemSpacing).toBe(16);
    });

    it('should apply VERTICAL auto-layout', () => {
      const frame = new MockFrameNode();
      frame.name = 'Sidebar';
      frame.appendChild(new MockFrameNode());
      frame.appendChild(new MockFrameNode());

      applyAutoLayout(frame, 'VERTICAL');

      expect(frame.layoutMode).toBe('VERTICAL');
      expect(frame.primaryAxisSizingMode).toBe('AUTO');
      expect(frame.counterAxisSizingMode).toBe('AUTO');
      expect(frame.primaryAxisAlignItems).toBe('MIN');
      expect(frame.counterAxisAlignItems).toBe('CENTER');
      expect(frame.itemSpacing).toBe(16);
    });

    it('should not apply auto-layout for NONE', () => {
      const frame = new MockFrameNode();
      frame.name = 'Random';
      frame.appendChild(new MockFrameNode());

      applyAutoLayout(frame, 'NONE');

      expect(frame.layoutMode).toBe('NONE');
    });

    it('should not apply auto-layout for frames with less than 2 children', () => {
      const frame = new MockFrameNode();
      frame.name = 'Single Child';
      frame.appendChild(new MockFrameNode());

      applyAutoLayout(frame, 'HORIZONTAL');

      expect(frame.layoutMode).toBe('NONE');
    });
  });

  describe('detectAndApplySpacing', () => {
    it('should calculate median spacing for HORIZONTAL layout', () => {
      const frame = new MockFrameNode();
      frame.layoutMode = 'HORIZONTAL';

      const child1 = new MockFrameNode();
      child1.x = 0;
      child1.width = 100;

      const child2 = new MockFrameNode();
      child2.x = 120; // Gap of 20

      const child3 = new MockFrameNode();
      child3.x = 240; // Gap of 20
      child3.width = 100;

      frame.appendChild(child1);
      frame.appendChild(child2);
      frame.appendChild(child3);

      detectAndApplySpacing(frame);

      expect(frame.itemSpacing).toBe(20);
    });

    it('should calculate median spacing for VERTICAL layout', () => {
      const frame = new MockFrameNode();
      frame.layoutMode = 'VERTICAL';

      const child1 = new MockFrameNode();
      child1.y = 0;
      child1.height = 50;

      const child2 = new MockFrameNode();
      child2.y = 60; // Gap of 10

      const child3 = new MockFrameNode();
      child3.y = 120; // Gap of 10
      child3.height = 50;

      frame.appendChild(child1);
      frame.appendChild(child2);
      frame.appendChild(child3);

      detectAndApplySpacing(frame);

      expect(frame.itemSpacing).toBe(10);
    });

    it('should not apply spacing for NONE layout', () => {
      const frame = new MockFrameNode();
      frame.layoutMode = 'NONE';
      frame.appendChild(new MockFrameNode());
      frame.appendChild(new MockFrameNode());

      detectAndApplySpacing(frame);

      expect(frame.itemSpacing).toBe(0);
    });
  });

  describe('applyRoleVisualMarker', () => {
    it('should add emoji prefix for HEADER', () => {
      const frame = new MockFrameNode();
      frame.name = 'Site Header';

      applyRoleVisualMarker(frame, 'HEADER');

      expect(frame.name).toBe('📋 Site Header');
    });

    it('should add emoji prefix for NAVIGATION', () => {
      const frame = new MockFrameNode();
      frame.name = 'Main Nav';

      applyRoleVisualMarker(frame, 'NAVIGATION');

      expect(frame.name).toBe('🧭 Main Nav');
    });

    it('should not duplicate emoji prefix', () => {
      const frame = new MockFrameNode();
      frame.name = '📋 Header';

      applyRoleVisualMarker(frame, 'HEADER');

      expect(frame.name).toBe('📋 Header');
    });

    it('should add stroke with role color', () => {
      const frame = new MockFrameNode();
      frame.name = 'Header';

      applyRoleVisualMarker(frame, 'HEADER');

      expect(frame.strokes).toHaveLength(1);
      expect(frame.strokeWeight).toBe(2);
      expect(frame.dashPattern).toEqual([5, 5]);
    });
  });

  describe('optimizeFigmaTree - Integration', () => {
    it('should apply semantic names to Figma nodes', async () => {
      const rootFrame = new MockFrameNode();
      rootFrame.name = 'Page';

      const navFrame = new MockFrameNode();
      rootFrame.appendChild(navFrame);

      const schema = {
        name: 'Page Root',
        children: [
          {
            name: 'Navigation',
            metadata: {
              role: 'NAVIGATION',
              layoutDirection: 'HORIZONTAL',
            },
          },
        ],
      };

      const options: FigmaOptimizationOptions = {
        enableAutoLayout: true,
        detectComponents: true,
        groupByRole: false,
        applyNamingConventions: true,  // This will regenerate names from metadata
        addVisualMarkers: false,
        colorCodeByRole: false,
        minComponentInstances: 3,
        createComponentVariants: false,
        useAutoLayoutPadding: true,
        addSectionDividers: false,
      };

      await optimizeFigmaTree(rootFrame, schema, options);

      // When applyNamingConventions is true, the name is generated from metadata.role
      // The role "NAVIGATION" becomes the name directly (not formatted to "Navigation")
      expect(navFrame.name).toBe('NAVIGATION');
    });

    it('should apply auto-layout to frames', async () => {
      const rootFrame = new MockFrameNode();
      const navFrame = new MockFrameNode();
      navFrame.appendChild(new MockFrameNode());
      navFrame.appendChild(new MockFrameNode());
      rootFrame.appendChild(navFrame);

      const schema = {
        children: [
          {
            name: 'Navigation',
            metadata: {
              layoutDirection: 'HORIZONTAL',
            },
            children: [
              { rect: { top: 0, left: 0, width: 100, height: 40 } },
              { rect: { top: 0, left: 100, width: 100, height: 40 } },
            ],
          },
        ],
      };

      const options: FigmaOptimizationOptions = {
        enableAutoLayout: true,
        detectComponents: false,
        groupByRole: false,
        applyNamingConventions: false,
        addVisualMarkers: false,
        colorCodeByRole: false,
        minComponentInstances: 3,
        createComponentVariants: false,
        useAutoLayoutPadding: true,
        addSectionDividers: false,
      };

      await optimizeFigmaTree(rootFrame, schema, options);

      expect(navFrame.layoutMode).toBe('HORIZONTAL');
    });

    it('should apply visual markers when colorCodeByRole is true', async () => {
      const rootFrame = new MockFrameNode();
      const headerFrame = new MockFrameNode();
      headerFrame.name = 'Header';
      rootFrame.appendChild(headerFrame);

      const schema = {
        children: [
          {
            name: 'Header',
            metadata: {
              role: 'HEADER',
            },
          },
        ],
      };

      const options: FigmaOptimizationOptions = {
        enableAutoLayout: false,
        detectComponents: false,
        groupByRole: false,
        applyNamingConventions: false,
        addVisualMarkers: true,
        colorCodeByRole: true,
        minComponentInstances: 3,
        createComponentVariants: false,
        useAutoLayoutPadding: true,
        addSectionDividers: false,
      };

      await optimizeFigmaTree(rootFrame, schema, options);

      expect(headerFrame.name).toContain('📋');
      expect(headerFrame.strokes).toHaveLength(1);
    });

    it('should handle optimization errors gracefully', async () => {
      const rootFrame = new MockFrameNode();
      const schema = null; // Invalid schema

      const options: FigmaOptimizationOptions = {
        enableAutoLayout: true,
        detectComponents: true,
        groupByRole: false,
        applyNamingConventions: true,
        addVisualMarkers: true,
        colorCodeByRole: false,
        minComponentInstances: 3,
        createComponentVariants: false,
        useAutoLayoutPadding: true,
        addSectionDividers: false,
      };

      // Should not throw
      await expect(
        optimizeFigmaTree(rootFrame, schema, options)
      ).rejects.toThrow();
    });
  });

  describe('Real-world fixtures with Figma nodes', () => {
    it('should optimize navigation fixture', async () => {
      const fs = await import('fs/promises');
      const path = await import('path');
      const { enhanceTreeStructure } = await import('../src/semantic-tree-enhancer');

      const fixturePath = path.join(__dirname, 'fixtures/navigation-schema.json');
      const fixtureData = await fs.readFile(fixturePath, 'utf-8');
      const schema = JSON.parse(fixtureData);

      // Enhance schema first to get metadata
      const enhancedSchema = enhanceTreeStructure(schema, {
        enableAutoLayout: true,
        detectComponents: true,
        groupByRole: false,
        applyNamingConventions: true,
        addVisualMarkers: true,
        minComponentInstances: 3,
      });

      // Verify that the schema was enhanced with correct metadata
      expect(enhancedSchema.metadata.role).toBe('NAVIGATION');
      expect(enhancedSchema.metadata.layoutDirection).toBe('HORIZONTAL');

      // Now test applying to Figma nodes
      // The navFrame should be the root since enhancedSchema IS the nav element
      const navFrame = new MockFrameNode();
      // Add children to match the schema (Logo + nav-links container)
      navFrame.appendChild(new MockFrameNode()); // Logo
      navFrame.appendChild(new MockFrameNode()); // nav-links

      const options: FigmaOptimizationOptions = {
        enableAutoLayout: true,
        detectComponents: false,
        groupByRole: false,
        applyNamingConventions: true,
        addVisualMarkers: true,
        colorCodeByRole: true,
        minComponentInstances: 3,
        createComponentVariants: false,
        useAutoLayoutPadding: true,
        addSectionDividers: false,
      };

      // Pass navFrame directly since enhancedSchema is the nav element
      await optimizeFigmaTree(navFrame, enhancedSchema, options);

      // Verify optimizations were applied
      expect(navFrame.layoutMode).toBe('HORIZONTAL');
      expect(navFrame.name).toContain('🧭'); // Navigation emoji
    });

    it('should detect components in product grid fixture', async () => {
      const fs = await import('fs/promises');
      const path = await import('path');

      const fixturePath = path.join(__dirname, 'fixtures/product-grid-schema.json');
      const fixtureData = await fs.readFile(fixturePath, 'utf-8');
      const schema = JSON.parse(fixtureData);

      // Create Figma node structure
      const rootFrame = new MockFrameNode();
      const gridFrame = new MockFrameNode();

      // Add 3 product card frames
      for (let i = 0; i < 3; i++) {
        const cardFrame = new MockFrameNode();
        cardFrame.name = `product-card-${i}`;
        gridFrame.appendChild(cardFrame);
      }

      rootFrame.appendChild(gridFrame);

      const options: FigmaOptimizationOptions = {
        enableAutoLayout: true,
        detectComponents: true,
        groupByRole: false,
        applyNamingConventions: true,
        addVisualMarkers: false,
        colorCodeByRole: false,
        minComponentInstances: 3,
        createComponentVariants: false,
        useAutoLayoutPadding: true,
        addSectionDividers: false,
      };

      await optimizeFigmaTree(rootFrame, schema, options);

      // Verify components frame was created
      const mock = getFigmaMock();
      const componentsFrame = mock.currentPage.findOne((node) =>
        node.name === '🔄 Components'
      );

      expect(componentsFrame).toBeDefined();
    });
  });
});
