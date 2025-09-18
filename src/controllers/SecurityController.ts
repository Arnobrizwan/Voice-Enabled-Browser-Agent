import { Request, Response } from 'express';
import { SecurityManager } from '../services/security/SecurityManager';
import { createSecurityConfig } from '../config/services';

export class SecurityController {
  private securityManager: SecurityManager;

  constructor() {
    const securityConfig = createSecurityConfig();
    this.securityManager = new SecurityManager({
      hsmEndpoint: securityConfig.hsmEndpoint,
      auditLogTable: 'security_events',
      maxTransactionAmount: 100000,
      requireMFAThreshold: 0.7,
      sessionTimeout: securityConfig.sessionTimeout,
      maxFailedAttempts: securityConfig.maxFailedAttempts,
      lockoutDuration: securityConfig.lockoutDuration
    });
  }

  async validateAction(req: Request, res: Response): Promise<void> {
    try {
      const { intent, userContext } = req.body;
      
      if (!intent || !userContext) {
        res.status(400).json({
          success: false,
          error: 'Intent and user context are required'
        });
        return;
      }

      const validation = await this.securityManager.validateFinancialAction(intent, userContext);
      
      res.json({
        success: true,
        data: validation
      });
    } catch (error) {
      console.error('Failed to validate action:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to validate action',
        message: error.message
      });
    }
  }

  async initiateMFA(req: Request, res: Response): Promise<void> {
    try {
      const { userId, type } = req.body;
      
      if (!userId || !type) {
        res.status(400).json({
          success: false,
          error: 'User ID and MFA type are required'
        });
        return;
      }

      const challenge = await this.securityManager.initiateMFAChallenge(userId, type);
      
      res.json({
        success: true,
        data: {
          challengeId: challenge.challengeId,
          type: challenge.type,
          expiresAt: challenge.expiresAt
        }
      });
    } catch (error) {
      console.error('Failed to initiate MFA:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to initiate MFA',
        message: error.message
      });
    }
  }

  async verifyMFA(req: Request, res: Response): Promise<void> {
    try {
      const { challengeId, code } = req.body;
      
      if (!challengeId || !code) {
        res.status(400).json({
          success: false,
          error: 'Challenge ID and code are required'
        });
        return;
      }

      const isValid = await this.securityManager.verifyMFAChallenge(challengeId, code);
      
      res.json({
        success: true,
        data: {
          valid: isValid
        }
      });
    } catch (error) {
      console.error('Failed to verify MFA:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to verify MFA',
        message: error.message
      });
    }
  }
}
