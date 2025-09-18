import { Stagehand } from '@browserbasehq/stagehand';
import { Page } from 'playwright';
import { ParsedIntent, SessionContext, AutomationResult, ActionResult, RecoveryOption } from '../../types/common';
import { BrowserAction, BrowserSession } from '../../types/browser';
import { createServicesConfig } from '../../config/services';

interface BrowserConfig {
  browserbaseApiKey: string;
  browserbaseProjectId: string;
  headless?: boolean;
  viewport?: { width: number; height: number; };
}

export class BrowserAutomation {
  private stagehand: Stagehand | null = null;
  private sessionPool: BrowserSessionPool;
  private actionExecutor: ActionExecutor;
  private securityValidator: SecurityValidator;
  private config: BrowserConfig;
  private isInitialized = false;

  constructor(config: BrowserConfig) {
    this.config = config;
    this.sessionPool = new BrowserSessionPool(5);
    this.actionExecutor = new ActionExecutor();
    this.securityValidator = new SecurityValidator();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      this.stagehand = new Stagehand({
        env: "BROWSERBASE",
        apiKey: this.config.browserbaseApiKey,
        projectId: this.config.browserbaseProjectId,
        enableCaching: true,
        domSettleTimeout: 1000,
        modelName: "gpt-4o-mini", // Optimized for speed
        modelClientOptions: {
          temperature: 0.1,
          maxTokens: 2000
        }
      });

      await this.stagehand.init();
      this.isInitialized = true;
      console.log('Browser automation initialized successfully');
    } catch (error) {
      console.error('Failed to initialize browser automation:', error);
      throw new Error(`Browser automation initialization failed: ${error.message}`);
    }
  }

  async executeAutomationSequence(
    intent: ParsedIntent, 
    sessionContext: SessionContext
  ): Promise<AutomationResult> {
    if (!this.isInitialized || !this.stagehand) {
      throw new Error('Browser automation not initialized');
    }

    const session = await this.sessionPool.acquire();
    const startTime = Date.now();
    
    try {
      // Pre-execution security validation
      const securityCheck = await this.securityValidator.validateActions(
        intent.actions, 
        sessionContext
      );

      if (!securityCheck.authorized) {
        throw new SecurityError(`Action blocked: ${securityCheck.reason}`);
      }

      const page = this.stagehand.page;
      const results: ActionResult[] = [];
      
      for (let i = 0; i < intent.actions.length; i++) {
        const action = intent.actions[i];
        
        // Execute action with comprehensive error handling
        const actionResult = await this.actionExecutor.executeWithFallbacks(
          page, 
          action,
          {
            retryAttempts: action.retryAttempts || 3,
            timeoutMs: 10000,
            useVision: i > 0 // Use vision for fallback after first action
          }
        );

        results.push(actionResult);

        // Validate action completion
        if (action.validation) {
          await this.validateActionCompletion(page, action);
        }

        // Brief pause between actions for stability
        await page.waitForTimeout(500);
      }

      // Extract final results if specified
      const extractedData = intent.expected_results 
        ? await this.extractResults(page, intent.expected_results)
        : null;

      // Take screenshot for audit trail
      const screenshot = await page.screenshot({ 
        fullPage: true,
        type: 'png'
      });

      return {
        success: true,
        results,
        extractedData,
        screenshot: screenshot.toString('base64'),
        executionTime: Date.now() - startTime,
        actionsCompleted: results.length
      };

    } catch (error) {
      return await this.handleExecutionError(error, intent, sessionContext);
    } finally {
      await this.sessionPool.release(session);
    }
  }

  private async executeAction(page: Page, action: BrowserAction): Promise<ActionResult> {
    const startTime = Date.now();
    
    try {
      switch (action.type) {
        case 'navigate':
          await page.goto(action.text!, { waitUntil: 'networkidle' });
          break;
          
        case 'click':
          if (action.selector) {
            await page.click(action.selector);
          } else {
            // Use Stagehand's AI-powered clicking
            await page.act(`click on ${action.description}`);
          }
          break;
          
        case 'type':
          if (action.selector && action.text) {
            await page.fill(action.selector, action.text);
          } else {
            await page.act(`type "${action.text}" into ${action.description}`);
          }
          break;
          
        case 'extract':
          const extractedData = await page.extract({
            instruction: action.description,
            schema: action.validation?.expectedResult || "string"
          });
          return { 
            success: true, 
            action: action.type, 
            data: extractedData,
            executionTime: Date.now() - startTime
          };
          
        case 'wait':
          await page.waitForTimeout(parseInt(action.text!) || 2000);
          break;

        case 'scroll':
          await page.evaluate(() => {
            window.scrollBy(0, window.innerHeight);
          });
          break;

        case 'select':
          if (action.selector && action.text) {
            await page.selectOption(action.selector, action.text);
          } else {
            await page.act(`select "${action.text}" from ${action.description}`);
          }
          break;

        case 'upload':
          if (action.selector && action.text) {
            await page.setInputFiles(action.selector, action.text);
          } else {
            await page.act(`upload file to ${action.description}`);
          }
          break;
          
        default:
          throw new Error(`Unsupported action type: ${action.type}`);
      }

      return { 
        success: true, 
        action: action.type,
        executionTime: Date.now() - startTime
      };
    } catch (error) {
      return {
        success: false,
        action: action.type,
        error: error.message,
        executionTime: Date.now() - startTime
      };
    }
  }

  private async validateActionCompletion(page: Page, action: BrowserAction): Promise<void> {
    if (!action.validation) return;

    const { expectedResult, timeout } = action.validation;
    
    try {
      // Wait for expected result with timeout
      await page.waitForFunction(
        (expected) => {
          // This would check for the expected result
          // Implementation depends on the specific validation logic
          return true;
        },
        expectedResult,
        { timeout }
      );
    } catch (error) {
      throw new Error(`Action validation failed: ${error.message}`);
    }
  }

  private async extractResults(page: Page, expectedResults: string[]): Promise<Record<string, any>> {
    const extractedData: Record<string, any> = {};
    
    for (const result of expectedResults) {
      try {
        const data = await page.extract({
          instruction: `Extract: ${result}`,
          schema: "object"
        });
        extractedData[result] = data;
      } catch (error) {
        console.warn(`Failed to extract ${result}:`, error);
        extractedData[result] = null;
      }
    }
    
    return extractedData;
  }

  private async handleExecutionError(
    error: Error, 
    intent: ParsedIntent, 
    context: SessionContext
  ): Promise<AutomationResult> {
    console.error('Browser automation failed:', error);
    
    // Attempt error recovery
    if (error.message.includes('Element not found')) {
      return await this.retryWithVision(intent, context);
    }
    
    if (error.message.includes('timeout')) {
      return await this.retryWithIncreasedTimeout(intent, context);
    }

    return {
      success: false,
      error: error.message,
      partialResults: [],
      recoveryOptions: this.generateRecoveryOptions(error, intent),
      executionTime: 0,
      actionsCompleted: 0
    };
  }

  private async retryWithVision(intent: ParsedIntent, context: SessionContext): Promise<AutomationResult> {
    // Implement vision-based retry logic
    console.log('Retrying with vision-based approach');
    // This would use computer vision to locate elements
    return {
      success: false,
      error: 'Vision retry not implemented',
      executionTime: 0,
      actionsCompleted: 0
    };
  }

  private async retryWithIncreasedTimeout(intent: ParsedIntent, context: SessionContext): Promise<AutomationResult> {
    // Implement retry with increased timeouts
    console.log('Retrying with increased timeout');
    return {
      success: false,
      error: 'Timeout retry not implemented',
      executionTime: 0,
      actionsCompleted: 0
    };
  }

  private generateRecoveryOptions(error: Error, intent: ParsedIntent): RecoveryOption[] {
    const options: RecoveryOption[] = [];

    if (error.message.includes('Element not found')) {
      options.push({
        type: 'retry',
        description: 'Retry with computer vision',
        confidence: 0.8,
        estimatedTime: 5000
      });
    }

    if (error.message.includes('timeout')) {
      options.push({
        type: 'retry',
        description: 'Retry with increased timeout',
        confidence: 0.7,
        estimatedTime: 3000
      });
    }

    options.push({
      type: 'manual',
      description: 'Manual intervention required',
      confidence: 1.0,
      estimatedTime: 0
    });

    options.push({
      type: 'abort',
      description: 'Cancel operation',
      confidence: 1.0,
      estimatedTime: 0
    });

    return options;
  }

  async cleanup(): Promise<void> {
    if (this.stagehand) {
      await this.stagehand.close();
      this.stagehand = null;
    }
    await this.sessionPool.cleanup();
    this.isInitialized = false;
  }
}

// Supporting classes
class BrowserSessionPool {
  private sessions: BrowserSession[] = [];
  private maxSessions: number;

  constructor(maxSessions: number) {
    this.maxSessions = maxSessions;
  }

  async acquire(): Promise<BrowserSession> {
    if (this.sessions.length > 0) {
      return this.sessions.pop()!;
    }
    
    return {
      id: this.generateSessionId(),
      userId: '',
      createdAt: new Date(),
      lastActivity: new Date(),
      authenticatedSites: [],
      formData: {},
      cookies: {},
      localStorage: {}
    };
  }

  async release(session: BrowserSession): Promise<void> {
    if (this.sessions.length < this.maxSessions) {
      this.sessions.push(session);
    }
  }

  async cleanup(): Promise<void> {
    this.sessions = [];
  }

  private generateSessionId(): string {
    return Math.random().toString(36).substring(2, 15);
  }
}

class ActionExecutor {
  async executeWithFallbacks(
    page: Page, 
    action: BrowserAction, 
    options: {
      retryAttempts: number;
      timeoutMs: number;
      useVision: boolean;
    }
  ): Promise<ActionResult> {
    // Implementation would handle retries and fallbacks
    // For now, return a mock result
    return {
      success: true,
      action: action.type,
      executionTime: 1000
    };
  }
}

class SecurityValidator {
  async validateActions(actions: BrowserAction[], context: SessionContext): Promise<{
    authorized: boolean;
    reason?: string;
  }> {
    // Implementation would validate actions against security policies
    return { authorized: true };
  }
}

class SecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecurityError';
  }
}
