/**
 * Diagnostics Bus - Machine-Readable Telemetry for Automated Testing
 *
 * Provides a centralized event stream for:
 * - Automated test harness consumption
 * - Agent-driven debugging
 * - Production monitoring
 *
 * All events follow a strict schema with:
 * - stage: Where in the pipeline (content_script, extractor, serializer, etc.)
 * - code: Stable enum identifier (CAPTURE_EMPTY_TREE, IMAGE_FETCH_FAILED, etc.)
 * - severity: info | warn | error | fatal
 * - context: Relevant data (nodeId, url, viewport, etc.)
 */

export type DiagnosticStage =
  | 'content_script'
  | 'extractor'
  | 'serializer'
  | 'handoff'
  | 'plugin_import'
  | 'ai_analysis'
  | 'asset_fetch';

export type DiagnosticSeverity = 'info' | 'warn' | 'error' | 'fatal';

export type DiagnosticCode =
  // Tree extraction
  | 'CAPTURE_EMPTY_TREE'
  | 'ROOT_NODE_MISSING'
  | 'TREE_DEPTH_EXCEEDED'
  | 'PHANTOM_CONTAINER_PRUNED'
  | 'VISIBILITY_HIDDEN_RECURSION'

  // Geometry validation
  | 'NAN_GUARD_TRIPPED'
  | 'INFINITY_DETECTED'
  | 'NEGATIVE_DIMENSION'
  | 'ZERO_SIZE_ELEMENT'

  // Asset fetching
  | 'IMAGE_FETCH_FAILED'
  | 'IMAGE_FETCH_CORS'
  | 'IMAGE_FETCH_TIMEOUT'
  | 'FONT_UNAVAILABLE'
  | 'FONT_LOAD_FAILED'

  // Serialization
  | 'CIRCULAR_REFERENCE'
  | 'SERIALIZATION_FAILED'
  | 'SCHEMA_VALIDATION_FAILED'

  // AI Analysis
  | 'AI_ANALYSIS_TIMEOUT'
  | 'AI_ANALYSIS_FAILED'
  | 'AI_MODEL_UNAVAILABLE'

  // Capture flow
  | 'CAPTURE_STARTED'
  | 'CAPTURE_COMPLETED'
  | 'CAPTURE_FAILED'
  | 'CAPTURE_TIMEOUT'

  // General
  | 'UNKNOWN_ERROR';

export interface DiagnosticEvent {
  timestamp: number;
  stage: DiagnosticStage;
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  message: string;
  context?: {
    nodeId?: string;
    url?: string;
    viewport?: { width: number; height: number };
    scrollOffset?: { x: number; y: number };
    value?: any;
    stack?: string;
    [key: string]: any;
  };
}

class DiagnosticsBus {
  private events: DiagnosticEvent[] = [];
  private listeners: ((event: DiagnosticEvent) => void)[] = [];
  private consoleEnabled = true;
  private storageEnabled = true;

  /**
   * Emit a diagnostic event
   */
  emit(event: Omit<DiagnosticEvent, 'timestamp'>): void {
    const fullEvent: DiagnosticEvent = {
      timestamp: Date.now(),
      ...event,
    };

    this.events.push(fullEvent);

    // Console output (human-readable + machine-parseable)
    if (this.consoleEnabled) {
      const prefix = this.getSeverityPrefix(fullEvent.severity);
      const shortCode = fullEvent.code.substring(0, 25);
      console.log(
        `${prefix} [${fullEvent.stage}] ${shortCode}: ${fullEvent.message}`
      );

      // Also log as JSON for easy parsing
      console.log(`[TELEMETRY] ${JSON.stringify(fullEvent)}`);
    }

    // Notify listeners
    this.listeners.forEach((listener) => {
      try {
        listener(fullEvent);
      } catch (e) {
        console.error('[DiagnosticsBus] Listener error:', e);
      }
    });

    // Persist to chrome.storage for test harness
    if (this.storageEnabled && typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.set({
        diagnosticEvents: this.events.slice(-100), // Keep last 100 events
      }).catch(() => {
        // Storage might not be available in all contexts
      });
    }

    // Fail-fast on fatal events
    if (fullEvent.severity === 'fatal') {
      console.error(
        `💀 FATAL: ${fullEvent.code} - ${fullEvent.message}`,
        fullEvent.context
      );
    }
  }

  /**
   * Subscribe to events
   */
  subscribe(listener: (event: DiagnosticEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index >= 0) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Get all events
   */
  getEvents(): DiagnosticEvent[] {
    return [...this.events];
  }

  /**
   * Get events by stage
   */
  getEventsByStage(stage: DiagnosticStage): DiagnosticEvent[] {
    return this.events.filter((e) => e.stage === stage);
  }

  /**
   * Get events by severity
   */
  getEventsBySeverity(severity: DiagnosticSeverity): DiagnosticEvent[] {
    return this.events.filter((e) => e.severity === severity);
  }

  /**
   * Get events by code
   */
  getEventsByCode(code: DiagnosticCode): DiagnosticEvent[] {
    return this.events.filter((e) => e.code === code);
  }

  /**
   * Check if any fatal errors occurred
   */
  hasFatalErrors(): boolean {
    return this.events.some((e) => e.severity === 'fatal');
  }

  /**
   * Generate a completion report for test harness
   */
  generateReport(): {
    totalEvents: number;
    byStage: Record<DiagnosticStage, number>;
    bySeverity: Record<DiagnosticSeverity, number>;
    fatalEvents: DiagnosticEvent[];
    errorEvents: DiagnosticEvent[];
  } {
    const report = {
      totalEvents: this.events.length,
      byStage: {} as Record<DiagnosticStage, number>,
      bySeverity: {} as Record<DiagnosticSeverity, number>,
      fatalEvents: this.getEventsBySeverity('fatal'),
      errorEvents: this.getEventsBySeverity('error'),
    };

    this.events.forEach((event) => {
      report.byStage[event.stage] = (report.byStage[event.stage] || 0) + 1;
      report.bySeverity[event.severity] =
        (report.bySeverity[event.severity] || 0) + 1;
    });

    return report;
  }

  /**
   * Clear all events (useful for testing)
   */
  clear(): void {
    this.events = [];
  }

  /**
   * Configure bus behavior
   */
  configure(options: {
    consoleEnabled?: boolean;
    storageEnabled?: boolean;
  }): void {
    if (options.consoleEnabled !== undefined) {
      this.consoleEnabled = options.consoleEnabled;
    }
    if (options.storageEnabled !== undefined) {
      this.storageEnabled = options.storageEnabled;
    }
  }

  private getSeverityPrefix(severity: DiagnosticSeverity): string {
    switch (severity) {
      case 'info':
        return 'ℹ️';
      case 'warn':
        return '⚠️';
      case 'error':
        return '❌';
      case 'fatal':
        return '💀';
    }
  }
}

// Singleton instance
export const diagnostics = new DiagnosticsBus();

// Convenience methods for common patterns
export const emitInfo = (
  stage: DiagnosticStage,
  code: DiagnosticCode,
  message: string,
  context?: DiagnosticEvent['context']
) => {
  diagnostics.emit({ stage, code, severity: 'info', message, context });
};

export const emitWarn = (
  stage: DiagnosticStage,
  code: DiagnosticCode,
  message: string,
  context?: DiagnosticEvent['context']
) => {
  diagnostics.emit({ stage, code, severity: 'warn', message, context });
};

export const emitError = (
  stage: DiagnosticStage,
  code: DiagnosticCode,
  message: string,
  context?: DiagnosticEvent['context']
) => {
  diagnostics.emit({ stage, code, severity: 'error', message, context });
};

export const emitFatal = (
  stage: DiagnosticStage,
  code: DiagnosticCode,
  message: string,
  context?: DiagnosticEvent['context']
) => {
  diagnostics.emit({ stage, code, severity: 'fatal', message, context });
};
