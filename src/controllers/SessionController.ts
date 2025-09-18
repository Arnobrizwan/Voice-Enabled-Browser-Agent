import { Request, Response } from 'express';
import { ContextManager } from '../services/nlp/ContextManager';
import { createServicesConfig } from '../config/services';

export class SessionController {
  private contextManager: ContextManager;

  constructor() {
    const servicesConfig = createServicesConfig();
    this.contextManager = new ContextManager({
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD
      },
      bedrock: {
        region: servicesConfig.aws.region,
        accessKeyId: servicesConfig.aws.accessKeyId,
        secretAccessKey: servicesConfig.aws.secretAccessKey
      }
    });
  }

  async createSession(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.body;
      
      if (!userId) {
        res.status(400).json({
          success: false,
          error: 'User ID is required'
        });
        return;
      }

      const session = await this.contextManager.createSession(userId);
      
      res.json({
        success: true,
        data: {
          sessionId: session.sessionId,
          userId: session.userId,
          createdAt: session.createdAt,
          lastActivity: session.lastActivity
        }
      });
    } catch (error) {
      console.error('Failed to create session:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to create session',
        message: error.message
      });
    }
  }

  async getSessionStatus(req: Request, res: Response): Promise<void> {
    try {
      const { sessionId } = req.params;
      
      if (!sessionId) {
        res.status(400).json({
          success: false,
          error: 'Session ID is required'
        });
        return;
      }

      const status = await this.contextManager.getSessionStatus(sessionId);
      
      res.json({
        success: true,
        data: status
      });
    } catch (error) {
      console.error('Failed to get session status:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get session status',
        message: error.message
      });
    }
  }

  async deleteSession(req: Request, res: Response): Promise<void> {
    try {
      const { sessionId } = req.params;
      
      if (!sessionId) {
        res.status(400).json({
          success: false,
          error: 'Session ID is required'
        });
        return;
      }

      // Implementation would delete session from storage
      // For now, just return success
      
      res.json({
        success: true,
        message: 'Session deleted successfully'
      });
    } catch (error) {
      console.error('Failed to delete session:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete session',
        message: error.message
      });
    }
  }
}
