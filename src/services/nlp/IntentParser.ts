import OpenAI from 'openai';
import { z } from 'zod';
import { ParsedIntent, SessionContext } from '../../types/common';
import { BrowserAction } from '../../types/browser';
import { createServicesConfig } from '../../config/services';

const BrowserActionSchema = z.object({
  type: z.enum(['navigate', 'click', 'type', 'wait', 'extract', 'scroll', 'select', 'upload']),
  selector: z.string().optional(),
  text: z.string().optional(),
  coordinates: z.object({ x: z.number(), y: z.number() }).optional(),
  description: z.string(),
  validation: z.object({
    expectedResult: z.string(),
    timeout: z.number().default(5000)
  }).optional(),
  retryAttempts: z.number().default(3),
  fallbackActions: z.array(z.any()).optional()
});

const ParsedIntentSchema = z.object({
  actions: z.array(BrowserActionSchema),
  confidence: z.number().min(0).max(1),
  intent_type: z.enum(['navigation', 'transaction', 'data_extraction', 'analysis', 'authentication']),
  risk_assessment: z.enum(['low', 'medium', 'high']),
  requires_confirmation: z.boolean(),
  expected_results: z.array(z.string()).optional(),
  context_requirements: z.array(z.string()).optional(),
  description: z.string(),
  estimated_duration: z.number().optional(),
  dependencies: z.array(z.string()).optional()
});

export class IntentParser {
  private openai: OpenAI;
  private config: any;

  constructor() {
    const servicesConfig = createServicesConfig();
    this.config = servicesConfig.openai;
    this.openai = new OpenAI({ 
      apiKey: this.config.apiKey,
      timeout: this.config.timeout
    });
  }

  async parseVoiceCommand(
    transcript: string, 
    sessionContext: SessionContext
  ): Promise<ParsedIntent> {
    try {
      // Build enhanced prompt with financial domain expertise
      const prompt = this.buildFinancialPrompt(transcript, sessionContext);
      
      const completion = await this.openai.chat.completions.create({
        model: this.config.model,
        messages: [
          {
            role: 'system',
            content: this.getSystemPrompt()
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        functions: [{
          name: 'parse_financial_command',
          description: 'Parse voice command into browser automation steps',
          parameters: ParsedIntentSchema
        }],
        function_call: { name: 'parse_financial_command' },
        temperature: this.config.temperature,
        max_tokens: this.config.maxTokens,
        timeout: this.config.timeout
      });

      const result = completion.choices[0]?.message?.function_call?.arguments;
      if (!result) {
        throw new Error('No function call result received from OpenAI');
      }

      const parsedIntent = ParsedIntentSchema.parse(JSON.parse(result));
      
      // Enhance the parsed intent with additional context
      return this.enhanceParsedIntent(parsedIntent, sessionContext);
      
    } catch (error) {
      console.error('Intent parsing failed:', error);
      throw new Error(`Failed to parse intent: ${error.message}`);
    }
  }

  private getSystemPrompt(): string {
    return `
You are a financial automation assistant with expertise in trading platforms and banking interfaces.
Your role is to parse voice commands into precise browser automation steps.

CRITICAL REQUIREMENTS:
1. Always assess risk level (high for transactions >$1000 or sensitive operations)
2. Require confirmation for high-risk actions
3. Use semantic selectors when possible (aria-labels, data-testids, meaningful text)
4. Include validation steps for critical actions
5. Consider financial compliance requirements (2FA, transaction limits)
6. Handle common financial terminology accurately

FINANCIAL DOMAIN KNOWLEDGE:
- Trading: buy, sell, portfolio, positions, orders, market data, limit orders, stop loss
- Banking: transfer, payment, balance, account, statements, deposits, withdrawals
- Risk: stop loss, limit orders, margin, leverage, options, futures
- Authentication: login, 2FA, security questions, biometrics
- Compliance: KYC, AML, transaction limits, reporting requirements

BROWSER AUTOMATION PATTERNS:
- Navigation: Use meaningful URLs or page titles
- Clicks: Prefer semantic selectors over coordinates
- Forms: Use field labels and names for identification
- Data extraction: Specify clear output schemas
- Validation: Include expected results and timeouts

Always structure responses as browser automation sequences with appropriate risk assessment.
    `;
  }

  private buildFinancialPrompt(transcript: string, context: SessionContext): string {
    const currentPage = context.browserState?.currentUrl || 'unknown';
    const recentHistory = context.conversationHistory.slice(-3).map(entry => 
      `${entry.type}: ${JSON.stringify(entry.content)}`
    ).join('\n');

    return `
Current Session Context:
- User ID: ${context.userId}
- Current page: ${currentPage}
- Previous actions: ${recentHistory}
- User risk profile: ${context.riskProfile?.level || 'medium'}
- Transaction history: ${context.transactionHistory.length} recent transactions

User Voice Command: "${transcript}"

Parse this command into browser automation steps. Consider:
1. Current context and page state
2. Financial compliance requirements
3. Risk assessment for any monetary amounts
4. Multi-factor authentication needs
5. Error recovery strategies
6. User's transaction patterns and limits

Provide structured browser actions with confidence scores and risk assessment.
    `;
  }

  private enhanceParsedIntent(intent: ParsedIntent, context: SessionContext): ParsedIntent {
    // Add context-specific enhancements
    const enhancedIntent = { ...intent };

    // Add estimated duration based on action complexity
    enhancedIntent.estimated_duration = this.calculateEstimatedDuration(intent.actions);

    // Add dependencies based on action types
    enhancedIntent.dependencies = this.extractDependencies(intent.actions);

    // Enhance risk assessment based on user context
    enhancedIntent.risk_assessment = this.assessRiskWithContext(intent, context);

    // Add context requirements
    enhancedIntent.context_requirements = this.identifyContextRequirements(intent, context);

    return enhancedIntent;
  }

  private calculateEstimatedDuration(actions: BrowserAction[]): number {
    const baseTime = 2000; // 2 seconds base
    const actionTime = actions.length * 1500; // 1.5 seconds per action
    const validationTime = actions.filter(a => a.validation).length * 1000; // 1 second per validation
    
    return baseTime + actionTime + validationTime;
  }

  private extractDependencies(actions: BrowserAction[]): string[] {
    const dependencies: string[] = [];
    
    actions.forEach(action => {
      if (action.type === 'navigate') {
        dependencies.push('network_connection');
      }
      if (action.type === 'click' && action.selector?.includes('login')) {
        dependencies.push('authentication');
      }
      if (action.type === 'extract') {
        dependencies.push('data_processing');
      }
    });

    return [...new Set(dependencies)];
  }

  private assessRiskWithContext(intent: ParsedIntent, context: SessionContext): 'low' | 'medium' | 'high' {
    let riskScore = 0;

    // Base risk from intent
    if (intent.intent_type === 'transaction') riskScore += 0.4;
    if (intent.risk_assessment === 'high') riskScore += 0.3;
    if (intent.risk_assessment === 'medium') riskScore += 0.2;

    // Context-based risk
    if (context.riskProfile?.level === 'high') riskScore += 0.2;
    if (context.transactionHistory.length > 10) riskScore += 0.1;

    // Action-based risk
    const hasFinancialActions = intent.actions.some(action => 
      action.description.toLowerCase().includes('buy') ||
      action.description.toLowerCase().includes('sell') ||
      action.description.toLowerCase().includes('transfer') ||
      action.description.toLowerCase().includes('payment')
    );
    if (hasFinancialActions) riskScore += 0.3;

    if (riskScore >= 0.7) return 'high';
    if (riskScore >= 0.4) return 'medium';
    return 'low';
  }

  private identifyContextRequirements(intent: ParsedIntent, context: SessionContext): string[] {
    const requirements: string[] = [];

    if (intent.intent_type === 'transaction') {
      requirements.push('authentication_verified');
      requirements.push('transaction_limits_checked');
    }

    if (intent.actions.some(a => a.type === 'navigate')) {
      requirements.push('network_connection');
    }

    if (intent.actions.some(a => a.description.toLowerCase().includes('2fa'))) {
      requirements.push('mfa_verification');
    }

    return requirements;
  }

  async validateIntent(intent: ParsedIntent): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Validate actions
    if (!intent.actions || intent.actions.length === 0) {
      errors.push('No actions specified');
    }

    // Validate confidence
    if (intent.confidence < 0.5) {
      errors.push('Confidence too low');
    }

    // Validate risk assessment
    if (intent.risk_assessment === 'high' && !intent.requires_confirmation) {
      errors.push('High-risk actions must require confirmation');
    }

    // Validate action descriptions
    intent.actions.forEach((action, index) => {
      if (!action.description || action.description.trim().length === 0) {
        errors.push(`Action ${index + 1} missing description`);
      }
    });

    return {
      valid: errors.length === 0,
      errors
    };
  }
}
