// shared/schema.ts - Single source of truth for all types
// ============================================================================
// This file is the canonical schema for both Chrome extension and Figma plugin.
// Do NOT create duplicate type definitions elsewhere.
// ============================================================================

// ============================================================================
// CAPTURE & JOB TYPES
// ============================================================================

export type CaptureEngine = "puppeteer" | "extension";
export type CaptureSource = "extension" | "cli" | "api";

export interface Viewport {
  width: number;
  height: number;
  deviceScaleFactor?: number;
}

export interface JobStatus {
  state: "queued" | "processing" | "ready" | "failed";
  reason?: string | null;
}

export interface JobRecord {
  id: string;
  url: string;
  source: CaptureSource;
  viewport: Viewport;
  createdAt: string;
  updatedAt: string;
  status: JobStatus;
}

// ============================================================================
// DESIGN TOKENS
// ============================================================================

export interface ColorToken {
  id: string;
  name: string;
  value: string; // hex or rgba
}

export interface TextStyleToken {
  id: string;
  name: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
}

export interface SpacingToken {
  id: string;
  name: string;
  value: number;
}

export interface Tokens {
  colors: ColorToken[];
  textStyles: TextStyleToken[];
  spacing: SpacingToken[];
}

// ============================================================================
// BASIC TYPES (Colors, Transforms, etc.)
// ============================================================================

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type Transform2D = [[number, number, number], [number, number, number]];

export type BlendMode =
  | "NORMAL"
  | "MULTIPLY"
  | "SCREEN"
  | "OVERLAY"
  | "DARKEN"
  | "LIGHTEN"
  | "COLOR_DODGE"
  | "COLOR_BURN"
  | "HARD_LIGHT"
  | "SOFT_LIGHT"
  | "DIFFERENCE"
  | "EXCLUSION"
  | "HUE"
  | "SATURATION"
  | "COLOR"
  | "LUMINOSITY";

// ============================================================================
// FILL, STROKE, EFFECT TYPES
// ============================================================================

export interface GradientStop {
  position: number;
  color: RGBA;
}

export interface Fill {
  type: "SOLID" | "GRADIENT_LINEAR" | "GRADIENT_RADIAL" | "IMAGE" | "SVG";
  visible?: boolean;
  opacity?: number;
  color?: RGBA;
  gradientStops?: GradientStop[];
  gradientTransform?: Transform2D;
  imageHash?: string;
  svgRef?: string;
  scaleMode?: "FILL" | "FIT" | "CROP" | "TILE";
  imageTransform?: Transform2D;
  rotation?: number;
  objectFit?: "fill" | "contain" | "cover" | "none" | "scale-down";
  objectPosition?: string;
  blendMode?: BlendMode;
}

export interface Stroke {
  type: "SOLID" | "GRADIENT_LINEAR";
  color?: RGBA;
  opacity?: number;
  thickness: number;
  strokeAlign: "INSIDE" | "OUTSIDE" | "CENTER";
  dashPattern?: number[];
}

export interface Effect {
  type: "DROP_SHADOW" | "INNER_SHADOW" | "LAYER_BLUR" | "BACKGROUND_BLUR";
  visible: boolean;
  radius: number;
  color?: RGBA;
  offset?: { x: number; y: number };
  spread?: number;
  blendMode?: BlendMode;
}

export interface CornerRadius {
  topLeft: number;
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
}

export interface BorderSide {
  width: number;
  style: string;
  color?: RGBA;
}

// ============================================================================
// TEXT STYLE
// ============================================================================

export interface TextStyle {
  fontFamily: string;
  fontFamilyStack?: string[];
  fontWeight: number;
  fontSize: number;
  lineHeight: { value: number; unit: "PIXELS" | "PERCENT" | "AUTO" };
  letterSpacing: { value: number; unit: "PIXELS" | "PERCENT" };
  textAlignHorizontal: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
  textAlignVertical: "TOP" | "CENTER" | "BOTTOM";
  textCase?: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE";
  textDecoration?: "NONE" | "UNDERLINE" | "STRIKETHROUGH";
  lineHeightPx?: number;
  paragraphSpacing?: number;
  paragraphIndent?: number;
  fontStyle?: "normal" | "italic" | "oblique";
  textTransform?: string;
  whiteSpace?: string;
  wordWrap?: string;
  textOverflow?: string;
  listStyleType?: string;
  listStylePosition?: string;
  fills: Fill[];
  effects?: Effect[];
  fontVariant?: string;
  fontStretch?: string;
  textRendering?: string;
  wordSpacing?: number;
  textIndent?: number;
  blendMode?: BlendMode;
}

export interface InlineTextSegment {
  id: string;
  characters: string;
  textStyle: TextStyle;
  layout: {
    x: number;
    y: number;
    width: number;
    height: number;
    lineIndex?: number;
    segmentIndex?: number;
  };
}

// ============================================================================
// AUTO LAYOUT
// ============================================================================

export type SchemaAutoLayout = null | {
  mode: "HORIZONTAL" | "VERTICAL";
  wrap: boolean;
  primaryAxisSizingMode: "FIXED" | "AUTO";
  counterAxisSizingMode: "FIXED" | "AUTO";
  padding: { top: number; right: number; bottom: number; left: number };
  itemSpacing: number;
  alignItems: "MIN" | "CENTER" | "MAX" | "BASELINE" | "SPACE_BETWEEN";
  justifyContent: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  layoutGrow?: number;
  layoutAlign?: "STRETCH" | "INHERIT";
  validation: {
    safe: boolean;
    tolerancePx: number;
    maxChildDeltaPx: number;
    avgChildDeltaPx: number;
    reasons: string[];
  };
  evidence: {
    display: string;
    flexDirection?: string;
    gap?: number;
    childCount: number;
    usedMainAxis: "x" | "y";
  };
};

// ============================================================================
// GRID LAYOUT
// ============================================================================

export interface GridLayoutData {
  isGrid: boolean;
  templateColumns: string;
  templateRows: string;
  templateAreas?: string[][];
  columnGap: number;
  rowGap: number;
  autoFlow?: string;
  autoColumns?: string;
  autoRows?: string;
  justifyItems?: string;
  alignItems?: string;
  justifyContent?: string;
  alignContent?: string;
  computedColumnSizes: number[];
  computedRowSizes: number[];
  conversionStrategy: "nested-auto-layout" | "absolute-positioning" | "hybrid";
  figmaAnnotations?: string[];
}

export interface GridChildData {
  columnStart?: string | number;
  columnEnd?: string | number;
  rowStart?: string | number;
  rowEnd?: string | number;
  columnSpan?: number;
  rowSpan?: number;
  gridArea?: string;
  justifySelf?: string;
  alignSelf?: string;
  computedColumn: number;
  computedRow: number;
  computedColumnSpan: number;
  computedRowSpan: number;
}

// ============================================================================
// TRANSFORM & FILTER DATA
// ============================================================================

export interface TransformData {
  matrix: number[];
  translate?: { x: number; y: number; z?: number };
  scale?: { x: number; y: number; z?: number };
  rotate?: { x: number; y: number; z: number; angle: number };
  skew?: { x: number; y: number };
  originalFunctions?: TransformFunction[];
}

export interface TransformFunction {
  type:
    | "translate"
    | "translateX"
    | "translateY"
    | "translate3d"
    | "translateZ"
    | "scale"
    | "scaleX"
    | "scaleY"
    | "scale3d"
    | "scaleZ"
    | "rotate"
    | "rotateX"
    | "rotateY"
    | "rotateZ"
    | "rotate3d"
    | "skew"
    | "skewX"
    | "skewY"
    | "matrix"
    | "matrix3d"
    | "perspective";
  values: number[];
}

export interface FilterData {
  type:
    | "blur"
    | "brightness"
    | "contrast"
    | "dropShadow"
    | "grayscale"
    | "hueRotate"
    | "invert"
    | "plugin"
    | "capture"
    | "fallback"
    | "opacity"
    | "saturate"
    | "sepia";
  value: number;
  unit?: "px" | "%" | "deg";
  color?: RGBA;
  offset?: { x: number; y: number };
}

export interface ClipPathData {
  type: "circle" | "ellipse" | "inset" | "polygon" | "path" | "url" | "none";
  value: string;
}

export interface MaskData {
  type: "alpha" | "luminance" | "url" | "none";
  value: string;
}

export interface BackgroundLayer {
  type: "color" | "gradient" | "image";
  fill: Fill;
  position?: { x: string; y: string };
  size?: { width: string; height: string };
  repeat?: string;
  clip?: string;
  origin?: string;
  attachment?: string;
}

export interface OutlineData {
  color: RGBA;
  width: number;
  style:
    | "solid"
    | "dashed"
    | "dotted"
    | "double"
    | "groove"
    | "ridge"
    | "inset"
    | "outset"
    | "none";
}

export interface ScrollData {
  scrollWidth: number;
  scrollHeight: number;
  scrollTop: number;
  scrollLeft: number;
  overscrollBehaviorX?: string;
  overscrollBehaviorY?: string;
}

// ============================================================================
// INTERACTION & VARIANT DATA
// ============================================================================

export interface InteractionData {
  type: "HOVER" | "FOCUS" | "ACTIVE" | "CLICK";
  targetId?: string;
  description?: string;
}

export interface VariantData {
  state: "default" | "hover" | "focus" | "active" | "disabled";
  properties: Partial<ElementNode>;
  axes?: Record<string, string>;
}

// ============================================================================
// ELEMENT NODE (Main DOM node interface)
// ============================================================================

export interface ElementNode {
  id: string;
  type:
    | "FRAME"
    | "TEXT"
    | "RECTANGLE"
    | "VECTOR"
    | "IMAGE"
    | "COMPONENT"
    | "INSTANCE";
  name: string;
  zIndex?: number;

  layout: {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation?: number;
    untransformedWidth?: number;
    untransformedHeight?: number;
    minWidth?: number;
    maxWidth?: number;
    minHeight?: number;
    maxHeight?: number;
    boxSizing?: "border-box" | "content-box";
    display?: string;
    flexDirection?: string;
    justifyContent?: string;
    alignItems?: string;
    alignContent?: string;
    gap?: string;
    flexWrap?: string;
    flexGrow?: string | number;
    flexShrink?: string | number;
    flexBasis?: string;
    alignSelf?: string;
  };

  absoluteLayout?: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
    zIndex?: number;
  };

  renderedMetrics?: {
    width: number;
    height: number;
    actualBoundingBoxAscent?: number;
    actualBoundingBoxDescent?: number;
    fontBoundingBoxAscent?: number;
    fontBoundingBoxDescent?: number;
    lineHeightPx?: number;
  };

  viewportLayout?: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };

  stackingContext?: {
    zIndex: number;
    isStackingContext: boolean;
    stackingParent?: string;
  };

  hasOverlappingElements?: boolean;
  autoLayout?: SchemaAutoLayout;

  layoutContext?: {
    display?: string;
    position?: string;
    float?: string;
    clear?: string;
    overflow?: string;
    overflowX?: string;
    overflowY?: string;
    transform?: string;
    transformOrigin?: string;
    zIndex?: string;
    flexDirection?: string;
    flexWrap?: string;
    justifyContent?: string;
    alignItems?: string;
    alignContent?: string;
    gap?: string;
    rowGap?: string;
    columnGap?: string;
    gridTemplateColumns?: string;
    gridTemplateRows?: string;
    gridAutoFlow?: string;
    gridAutoColumns?: string;
    gridAutoRows?: string;
    flex?: string;
    flexGrow?: string;
    flexShrink?: string;
    flexBasis?: string;
    alignSelf?: string;
    justifySelf?: string;
    gridColumn?: string;
    gridRow?: string;
    gridArea?: string;
    width?: string;
    height?: string;
    minWidth?: string;
    minHeight?: string;
    maxWidth?: string;
    maxHeight?: string;
    margin?: string;
    padding?: string;
  };

  responsiveStyles?: {
    [breakpoint: string]: {
      [cssProperty: string]: string | number;
    };
  };

  component?: {
    name: string;
    options: Record<string, any>;
  };

  isInteractive?: boolean;
  interactionType?:
    | "button"
    | "link"
    | "dropdown"
    | "input"
    | "textarea"
    | "checkbox"
    | "radio"
    | "accordion"
    | "tab"
    | "menu"
    | "modal"
    | "interactive";
  interactionMetadata?: {
    tagName?: string;
    role?: string | null;
    href?: string | null;
    type?: string | null;
    hasOnClick?: boolean;
    tabIndex?: string | null;
  };

  gridLayout?: GridLayoutData;
  gridChild?: GridChildData;

  fills?: Fill[];
  strokes?: Stroke[];
  strokeWeight?: number;
  strokeAlign?: "INSIDE" | "OUTSIDE" | "CENTER";
  borderSides?: {
    top?: BorderSide;
    right?: BorderSide;
    bottom?: BorderSide;
    left?: BorderSide;
  };
  effects?: Effect[];
  cornerRadius?: CornerRadius | number;
  opacity?: number;
  blendMode?: BlendMode;
  mixBlendMode?: BlendMode;
  backgroundBlendMode?: BlendMode;

  characters?: string;
  textStyle?: TextStyle;
  textAutoResize?: "WIDTH_AND_HEIGHT" | "HEIGHT" | "NONE";

  vectorData?: {
    svgPath: string;
    svgCode: string;
    fills: Fill[];
  };

  svgContent?: string;
  svgBaseUrl?: string;

  imageHash?: string;
  imageAssetId?: string;
  backgroundImageAssetId?: string;
  screenshotAssetId?: string;

  designTokens?: {
    fillTokenId?: string;
    strokeTokenId?: string;
    textStyleTokenId?: string;
    fontFamilyTokenId?: string;
    fontSizeTokenId?: string;
    spacingTokenId?: string;
    radiusTokenId?: string;
    fill?: string;
    stroke?: string;
    textStyle?: string;
    fontFamily?: string;
    fontSize?: string;
    fontWeight?: string;
    lineHeight?: string;
    letterSpacing?: string;
    borderRadius?: string;
    gap?: string;
    padding?: string;
    width?: string;
    height?: string;
  };

  isShadowHost?: boolean;
  isComponent?: boolean;
  componentId?: string;
  componentKey?: string;
  componentSimilarity?: number;
  variants?: VariantData[];

  pseudoElements?: {
    before?: ElementNode;
    after?: ElementNode;
  };

  pluginData?: Record<string, any>;

  htmlTag: string;
  cssClasses: string[];
  cssId?: string;
  dataAttributes?: Record<string, string>;
  ariaLabel?: string;
  cssCustomProperties?: Record<string, string>;

  children: ElementNode[];

  constraints?: {
    horizontal: "MIN" | "CENTER" | "MAX" | "STRETCH" | "SCALE";
    vertical: "MIN" | "CENTER" | "MAX" | "STRETCH" | "SCALE";
  };

  interactions?: InteractionData[];

  position?: "static" | "relative" | "absolute" | "fixed" | "sticky";
  positionValues?: {
    top?: string;
    right?: string;
    bottom?: string;
    left?: string;
  };
  display?: string;
  visibility?: "visible" | "hidden" | "collapse";
  pointerEvents?: string;
  overflow?: {
    horizontal: "visible" | "hidden" | "scroll" | "auto" | "clip";
    vertical: "visible" | "hidden" | "scroll" | "auto" | "clip";
  };
  order?: number;
  isStackingContext?: boolean;

  transform?: TransformData;
  transformOrigin?: { x: number; y: number; z?: number };
  perspective?: number;

  filters?: FilterData[];
  backdropFilters?: FilterData[];
  clipPath?: ClipPathData;
  mask?: MaskData;

  backgrounds?: BackgroundLayer[];
  outline?: OutlineData;

  scrollData?: ScrollData;
  contentHash?: string;
  componentSignature?: string;

  inlineTextSegments?: InlineTextSegment[];
  domTextNodeIds?: string[];

  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
    viewportX: number;
    viewportY: number;
    hasTransform: boolean;
  };

  computedPosition?: {
    position: "static" | "relative" | "absolute" | "fixed" | "sticky";
    transform: string | null;
    zIndex: number;
  };

  viewport?: {
    scrollX: number;
    scrollY: number;
    devicePixelRatio: number;
  };

  mlUIType?: string;
  mlConfidence?: number;
}

// Legacy alias for backward compatibility
export type AnalyzedNode = ElementNode;

// ============================================================================
// ASSET REGISTRIES
// ============================================================================

export interface FontDefinition {
  family: string;
  weights: number[];
  source: "google" | "system" | "custom";
  url?: string;
}

export interface ImageAsset {
  id: string;
  url: string;
  width: number;
  height: number;
  contentType?: string;
  data: string;
  placeholderColor?: RGBA;
  hash?: string;
  mimeType?: string;
  figmaOptimized?: boolean;
  originalDimensions?: { width: number; height: number };
  optimizations?: string[];
  compressionRatio?: number;
}

export interface SVGAsset {
  id: string;
  hash: string;
  svgCode: string;
  width: number;
  height: number;
  url?: string;
  contentType?: string;
}

export interface GradientAsset {
  hash: string;
  type: "linear" | "radial";
  stops: GradientStop[];
  transform: Transform2D;
}

export interface AssetRegistry {
  images: Record<string, ImageAsset>;
  svgs: Record<string, SVGAsset>;
  fonts?: Record<string, FontDefinition>;
  gradients?: Record<string, GradientAsset>;
}

export interface ColorStyle {
  id: string;
  name: string;
  color: RGBA;
  usageCount: number;
}

export interface StyleRegistry {
  colors: Record<string, ColorStyle>;
  textStyles: Record<string, TextStyle>;
  effects: Record<string, Effect[]>;
}

// ============================================================================
// COMPONENT & VARIANT REGISTRIES
// ============================================================================

export interface ComponentDefinition {
  id: string;
  name: string;
  description?: string;
  masterElementId: string;
  domSelector?: string;
  variantId?: string;
  properties?: Record<string, any>;
}

export interface ComponentRegistry {
  definitions: Record<string, ComponentDefinition>;
}

export interface VariantSet {
  elementId: string;
  componentId: string;
  variants: VariantData[];
  metadata: {
    tagName: string;
    selector: string;
    interactionTypes: string[];
    variantAxes?: string[];
  };
}

export interface VariantsRegistry {
  variants: Record<string, VariantSet>;
  statistics: {
    totalVariants: number;
    elementsWithVariants: number;
    statesPerElement: { [state: string]: number };
  };
}

// ============================================================================
// DESIGN TOKEN REGISTRIES
// ============================================================================

export interface DesignTokenRegistry {
  colors: Record<string, any>;
  typography: Record<string, any>;
  spacing: Record<string, any>;
  shadows: Record<string, any>;
  borderRadius: Record<string, any>;
}

export type TokenType = "COLOR" | "FLOAT" | "STRING" | "BOOLEAN";

export type TokenScope =
  | "ALL_SCOPES"
  | "TEXT_CONTENT"
  | "CORNER_RADIUS"
  | "WIDTH_HEIGHT"
  | "GAP"
  | "STROKE_COLOR"
  | "EFFECT_COLOR"
  | "ALL_FILLS"
  | "FRAME_FILL"
  | "SHAPE_FILL"
  | "TEXT_FILL";

export interface TokenValue {
  type: "SOLID" | "ALIAS" | "VARIABLE_ALIAS" | "EXPRESSION";
  value: any;
  resolvedType?: "COLOR" | "NUMBER" | "STRING" | "BOOLEAN";
  originalValue?: string;
}

export interface DesignToken {
  id: string;
  name: string;
  originalName: string;
  type: TokenType;
  value: TokenValue;
  scopes: TokenScope[];
  collection: string;
  description?: string;
  resolvedValue?: any;
  references?: string[];
  referencedBy?: string[];
  figmaVariableId?: string;
  figmaCollectionId?: string;
  figmaStyleId?: string;
}

export interface TokenCollection {
  id: string;
  name: string;
  type: TokenType;
  description?: string;
  variables: string[];
}

export interface TokenAlias {
  from: string;
  to: string;
  context?: string;
}

export interface TokenUsage {
  count: number;
  elements: string[];
  properties: string[];
  computed: boolean;
}

export interface DesignTokensRegistry {
  variables: Record<string, DesignToken>;
  collections: Record<string, TokenCollection>;
  aliases: Record<string, TokenAlias>;
  usage: Record<string, TokenUsage>;
}

// ============================================================================
// PAGE METADATA
// ============================================================================

export interface CaptureOptions {
  captureHoverStates: boolean;
  captureFocusStates: boolean;
  detectComponents: boolean;
  extractSVGs: boolean;
  captureDepth: "shallow" | "medium" | "deep";
  viewports: ViewportConfig[];
}

export interface ViewportConfig {
  name: string;
  width: number;
  height: number;
}

export interface PageMetadata {
  url: string;
  title: string;
  timestamp: string;
  captureCoordinateSystem?: "css-pixels" | "device-pixels";
  viewport: {
    width: number;
    height: number;
    devicePixelRatio: number;
    layoutViewportWidth?: number;
    layoutViewportHeight?: number;
    scrollHeight?: number;
    screenshotScale?: number;
    scrollX?: number;
    scrollY?: number;
  };
  fonts: FontDefinition[];
  breakpoint?: "mobile" | "tablet" | "desktop";
  colorScheme?: "light" | "dark" | "no-preference";
  colorSchemeDetection?: {
    prefersColorScheme: "light" | "dark" | "no-preference";
    documentColorScheme?: string;
    metaColorScheme?: string;
    rootBackgroundLuminance?: number;
    isDarkMode: boolean;
  };
  mediaQueries?: Array<{
    query: string;
    type: string;
    features: Record<string, string>;
  }>;
  responsiveBreakpoints?: Array<{
    name: string;
    width: number;
    height?: number;
  }>;
  captureEngine?: CaptureEngine;
  captureOptions?: CaptureOptions;
  extractionSummary?: {
    scrollComplete: boolean;
    totalElements: number;
    visibleElements: number;
    tokensExtracted: boolean;

    enhancedComponentDetection?: boolean;
    componentDetectionMethod?: string;
    autoLayoutCandidates?: number;
    autoLayoutAppliedSafe?: number;
    autoLayoutRejected?: number;
    topRejectReasons?: Array<{ reason: string; count: number }>;
    performanceMetrics?: {
      validationCount: number;
      validationTimeouts: number;
      skippedDueToChildCount: number;
      skippedDueToTimeout: number;
      circuitBreakerActivated: boolean;
    };
  };

  // Reliability Tracking
  fullCapture?: boolean;
  partialReason?: string;
  createdAt?: string;
  captureId?: string;

  metrics?: {
    timings: {
      total: number;
      analysis: number;
      execution: number;
      validation: number;
      fallback: number;
    };
    stats: {
      complexity: number;
      elements: number;
      gaps: number;
      fallbacks: number;
    };
  };
  readiness?: any;
  alignmentDiagnostics?: {
    totalNodes: number;
    correctedNodes: number;
    zeroSizeNodes: number;
    offscreenNodes: number;
    oversizedNodes: number;
    clampedNodes: number;
    notes: string[];
    corrections?: {
      nodeId: string;
      type: string;
      before: { x: number; y: number; width: number; height: number };
      after: { x: number; y: number; width: number; height: number };
    }[];
  };
  screenshotFallback?: {
    index: number;
    scale: number;
    canCrop: boolean;
  };
  csp?: {
    evalBlocked: boolean;
    mode: string;
  };
  captureMode?: "worker" | "main-thread" | "worker-fallback-main-thread";
  documentBackgroundColor?: string;
  extractionStatus?: "complete" | "partial";
  extractionTimeout?: boolean;
  extractedNodes?: number;
  extractionGaps?: Array<{ element: any; parentId: string }>;
  imageDownloadFailures?: Array<{ url: string; reason: string; phase: string }>;
  scrollOffset?: { top: number; left: number };
}

// ============================================================================
// AI/ML ENHANCEMENT TYPES
// ============================================================================

export interface OCRResult {
  fullText: string;
  wordCount: number;
  confidence: number;
  duration: number;
  words?: Array<{
    text: string;
    confidence: number;
    bbox: { x: number; y: number; width: number; height: number };
  }>;
}

export interface VisionComponentAnalysis {
  summary: Record<string, number>;
  detectedCount: number;
  buttonCount: number;
  inputCount: number;
  cardCount: number;
  navCount: number;
  components?: Array<{
    type: string;
    bbox: { x: number; y: number; width: number; height: number };
    confidence?: number;
  }>;
}

export interface ColorPaletteResult {
  theme: "light" | "dark" | "unknown";
  tokens: Record<string, string>;
  css: string;
  palette: Record<
    string,
    {
      hex: string;
      rgb: { r: number; g: number; b: number };
      hsl: { h: number; s: number; l: number };
      population?: number;
      figma: { r: number; g: number; b: number };
    }
  >;
}

export interface TypographyAnalysis {
  scale: string;
  ratio: number | null;
  baseSize: number;
  roles: Record<string, number>;
  families: string[];
  tokens: Record<string, any>;
}

export interface MLComponentDetections {
  detections: Array<{
    class: string;
    score: number;
    bbox: { x: number; y: number; width: number; height: number };
    uiType?: string;
  }>;
  summary: {
    total: number;
    byType: Record<string, number>;
  };
  imageSize: { width: number; height: number };
  duration: number;
  error?: string;
}

export interface SpacingScaleAnalysis {
  base: number;
  scale: number[];
}

// ============================================================================
// COMPREHENSIVE STATES
// ============================================================================

export interface ComprehensiveStatesRegistry {
  totalElements: number;
  capturedStates: CapturedElementStates[];
  metadata?: {
    captureTimestamp: number;
    captureTimeElapsed: number;
    discoveryMethod: string[];
    totalStatesFound: number;
  };
}

export interface CapturedElementStates {
  elementId: string;
  baseStateId: string;
  discoveredStatesCount: number;
  variantStatesCount: number;
  hiddenContentCount: number;
  interactionFlowsCount: number;
  states: ElementNode[];
  hiddenContent: HiddenContentReference[];
  interactionFlows?: InteractionFlowReference[];
}

export interface HiddenContentReference {
  triggerElementId: string;
  revealedContent: ElementNode[];
  visibilityMethod:
    | "display"
    | "visibility"
    | "opacity"
    | "transform"
    | "position";
  containerElementId?: string;
  zIndex?: number;
}

export interface InteractionFlowReference {
  name: string;
  steps: InteractionStepReference[];
  finalStateId: string;
  reversible: boolean;
}

export interface InteractionStepReference {
  actionType:
    | "click"
    | "hover"
    | "focus"
    | "scroll"
    | "touch"
    | "keyboard"
    | "form-input";
  targetElementId: string;
  expectedChanges: string[];
  actualChanges: ChangeReference[];
  timestamp: number;
}

export interface ChangeReference {
  elementId: string;
  property: string;
  beforeValue: any;
  afterValue: any;
  changeType: "style" | "attribute" | "content" | "structure";
}

// ============================================================================
// VALIDATION TYPES
// ============================================================================

export interface PositionAccuracy {
  isAccurate: boolean;
  deltaX: number;
  deltaY: number;
  confidence: number;
  coordinateSystem: "viewport" | "absolute" | "relative" | "dual-coordinate";
  validationMethod: "dual-coordinate" | "transform-matrix" | "scroll-adjusted";
}

export interface TransformValidation {
  isValid: boolean;
  isDegenerate: boolean;
  hasUnsupported3D: boolean;
  determinant: number;
  warnings: string[];
}

export interface ValidationThresholds {
  positionTolerance: number;
  sizeTolerance: number;
  confidenceThreshold: number;
  transformDeterminantThreshold: number;
}

export interface ValidationIssue {
  severity: "error" | "warning" | "info";
  type:
    | "positioning"
    | "sizing"
    | "layout"
    | "structure"
    | "transform"
    | "coordinate-accuracy";
  nodeId: string;
  nodeName: string;
  message: string;
  suggestion?: string;
  accuracy?: PositionAccuracy;
  delta?: { x: number; y: number };
  confidence?: number;
}

export interface ValidationReport {
  valid: boolean;
  totalNodes: number;
  issuesCount: number;
  issues: ValidationIssue[];
  stats: {
    zeroSizeNodes: number;
    offScreenNodes: number;
    overlappingNodes: number;
    missingLayoutNodes: number;
    negativePositions: number;
    inaccuratePositions: number;
    degenerateTransforms: number;
    unsupported3DTransforms: number;
    layoutStructureIssues: number;
  };
  accuracyMetrics: {
    averagePositionAccuracy: number;
    worstPositionDelta: number;
    averageConfidence: number;
    coordinateSystemsUsed: string[];
  };
  thresholds: ValidationThresholds;
}

export interface CoordinateMetrics {
  enhancedCoordinateSystem: boolean;
  pixelPerfectAccuracy: number;
  coordinateAccuracy: number;
  transformStability: number;
  totalElements: number;
  coordinateIssues: number;
  precision: string;
}

export interface AssetOptimizationReport {
  applied: boolean;
  originalPayloadSizeMB?: number;
  optimizedPayloadSizeMB?: number;
  compressionRatio?: number;
  assetsProcessed?: number;
  assetsRemoved?: number;
  optimizationRounds?: number;
  preservedAssets?: string[];
  aggressivelyOptimized?: string[];
  removedAssets?: string[];
  error?: string;
  fallbackToEmergencyCompression?: boolean;
}

// ============================================================================
// MAIN SCHEMA
// ============================================================================

export interface WebToFigmaSchema {
  version: string;
  metadata: PageMetadata;
  root: ElementNode;
  assets: AssetRegistry;
  styles: StyleRegistry;
  components?: ComponentRegistry;
  variants?: VariantsRegistry;
  designTokens?: DesignTokenRegistry;
  designTokensRegistry?: DesignTokensRegistry;
  cssVariables?: Record<string, string>;
  screenshot?: string;
  validation?: ValidationReport;
  assetOptimization?: AssetOptimizationReport;
  coordinateMetrics?: CoordinateMetrics;
  comprehensiveStates?: ComprehensiveStatesRegistry;
  diagnostics?: ExtractionDiagnostics;

  // AI/ML Enhancement Results
  ocr?: OCRResult;
  visionComponents?: VisionComponentAnalysis;
  colorPalette?: ColorPaletteResult;
  typography?: TypographyAnalysis;
  mlComponents?: MLComponentDetections;
  spacingScale?: SpacingScaleAnalysis;

  hoverStates?: Array<{
    id: string;
    default: Record<string, string>;
    hover: Record<string, string>;
  }>;

  // Legacy fields for backward compatibility
  url?: string;
  viewport?: Viewport;
  tokens?: Tokens;
  meta?: {
    capturedAt: string;
    captureEngine: CaptureEngine;
    captureSource: CaptureSource;
    diagnostics?: {
      nodeCount: number;
      frameCount: number;
      componentCount: number;
      autoLayoutFrameCount: number;
    };
  };
}

// ============================================================================
// API TYPES
// ============================================================================

export interface CaptureRequestBody {
  url: string;
  viewport?: Viewport;
  source?: CaptureSource;
}

export interface CaptureResponseBody {
  jobId: string;
}

export interface JobWithSchema extends JobRecord {
  schema?: WebToFigmaSchema;
}

// ============================================================================
// DIAGNOSTIC EXPORT TYPES (For Pixel-Perfect Fidelity Debugging)
// ============================================================================

export type PipelinePhase =
  | "CREATED"
  | "PARENTED"
  | "RESIZED"
  | "TRANSFORM_APPLIED"
  | "FILTERS_APPLIED"
  | "FILLS_APPLIED"
  | "STROKES_APPLIED"
  | "EFFECTS_APPLIED"
  | "CHILDREN_PROCESSED"
  | "COMPLETE";

export type FailureType =
  | "EARLY_RETURN"
  | "WHITE_BLANK_FRAME"
  | "DIMENSION_MISMATCH"
  | "TRANSFORM_FAILED"
  | "RASTERIZATION_FAILED"
  | "MISSING_FILLS"
  | "MISSING_CHILDREN"
  | "UNKNOWN";

export type RasterizationReason =
  | "FILTER"
  | "BLEND_MODE"
  | "UNSUPPORTED_VISUAL"
  | "COMPLEX_TRANSFORM"
  | "USER_OVERRIDE";

export type CaptureMethod =
  | "NATIVE_TAB_CAPTURE"
  | "FOREIGN_OBJECT_SVG"
  | "FAILED";

export interface RasterizationAttempt {
  method: CaptureMethod;
  success: boolean;
  timestamp: number;
  errorMessage?: string;
  captureSize?: { width: number; height: number };
  validation?: {
    passed: boolean;
    issues: string[];
  };
}

export interface RasterizationAudit {
  nodeId: string;
  reason: RasterizationReason;
  cssFeatures: string[];
  attempts: RasterizationAttempt[];
  finalMethod: CaptureMethod | null;
  fallbackChain: CaptureMethod[];
}

export interface NodePipelineStatus {
  schemaNodeId: string;
  figmaNodeId: string | null;
  completedPhases: PipelinePhase[];
  failedAt?: PipelinePhase;
  earlyReturnDetected: boolean;
  completionTimestamp?: number;
  errorMessages: string[];
}

export interface SchemaMappingVerification {
  schemaNodeId: string;
  figmaNodeId: string | null;
  schemaType: string;
  figmaType: string | null;
  expectedDimensions: { width: number; height: number };
  actualDimensions?: { width: number; height: number };
  transformApplied: boolean;
  fillsCount: { expected: number; actual: number };
  strokesCount: { expected: number; actual: number };
  effectsCount: { expected: number; actual: number };
  childrenCount: { expected: number; actual: number };
  dimensionMismatch: boolean;
  countMismatches: string[];
}

export interface LayoutSolverDecision {
  nodeId: string;
  cssLayoutMode: string;
  cssFlexDirection?: string;
  inferredLayoutMode: "HORIZONTAL" | "VERTICAL" | "NONE";
  autoLayoutApplied: boolean;
  autoLayoutProperties?: {
    layoutMode: "HORIZONTAL" | "VERTICAL";
    primaryAxisSizingMode?: string;
    counterAxisSizingMode?: string;
    primaryAxisAlignItems?: string;
    counterAxisAlignItems?: string;
    itemSpacing?: number;
    paddingLeft?: number;
    paddingRight?: number;
    paddingTop?: number;
    paddingBottom?: number;
  };
  fallbackReason?: string;
}

export interface VisualDiffRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelDiffResult {
  nodeId: string;
  pixelDiffPercentage: number;
  diffRegions: VisualDiffRegion[];
  diffType: "color" | "position" | "size" | "missing" | "multiple";
  severity: "critical" | "major" | "minor";
  expectedHash?: string;
  actualHash?: string;
}

export interface NodeDiagnostic {
  nodeId: string;
  pipelineStatus: NodePipelineStatus;
  mappingVerification?: SchemaMappingVerification;
  rasterizationAudit?: RasterizationAudit;
  layoutDecision?: LayoutSolverDecision;
  visualDiff?: PixelDiffResult;
  warnings: string[];
  errors: string[];
}

export interface ImportDiagnosticSummary {
  totalNodes: number;
  successfulNodes: number;
  failedNodes: string[];
  whiteBlankFrames: string[];
  rasterizedNodes: number;
  autoLayoutNodes: number;
  transformedNodes: number;
  earlyReturns: string[];
  criticalFailures: number;
}

export interface ImportDiagnosticExport {
  importId: string;
  timestamp: string;
  schemaVersion: string;
  sourceUrl: string;
  summary: ImportDiagnosticSummary;
  nodeDetails: NodeDiagnostic[];
  performanceMetrics?: {
    totalImportDurationMs: number;
    averageNodeBuildTimeMs: number;
    rasterizationTimeMs: number;
    layoutSolverTimeMs: number;
  };
  visualDiffs?: PixelDiffResult[];
  systemInfo?: {
    figmaVersion: string;
    pluginVersion: string;
    platform: string;
  };
}
export interface ExtractionDiagnostics {
  userAgent: string;
  timestamp: string;
  extractionDurationMs: number;
  totalNodes: number;
  success: boolean;
  earlyReturnReason?: string[];
  logs?: string[];
}
