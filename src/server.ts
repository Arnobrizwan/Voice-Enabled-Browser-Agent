import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import WebSocket from 'ws';
import dotenv from 'dotenv';

import { VoiceController } from './controllers/VoiceController';
import { SessionController } from './controllers/SessionController';
import { SecurityController } from './controllers/SecurityController';
import { createRateLimitConfig, createSecurityConfig } from './config/services';
import { DatabaseManager } from './config/database';

// Load environment variables
dotenv.config();

class VoiceAutomationServer {
  private app: express.Application;
  private server: any;
  private io: SocketIOServer;
  private voiceController: VoiceController;
  private sessionController: SessionController;
  private securityController: SecurityController;
  private databaseManager: DatabaseManager;

  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.initializeControllers();
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'", "wss:", "ws:"],
          mediaSrc: ["'self'", "blob:"],
        },
      },
    }));

    // CORS configuration
    const corsOptions = {
      origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
      credentials: true,
      optionsSuccessStatus: 200
    };
    this.app.use(cors(corsOptions));

    // Rate limiting
    const rateLimitConfig = createRateLimitConfig();
    this.app.use(rateLimit(rateLimitConfig));

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Request logging
    this.app.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
      next();
    });
  }

  private setupRoutes(): void {
    // Health check endpoints
    this.app.get('/health', (req, res) => {
      res.json({ 
        status: 'healthy', 
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
      });
    });

    this.app.get('/ready', async (req, res) => {
      try {
        const dbHealth = await this.databaseManager.testConnections();
        if (dbHealth.redis && dbHealth.postgres) {
          res.json({ status: 'ready' });
        } else {
          res.status(503).json({ status: 'not ready', database: dbHealth });
        }
      } catch (error) {
        res.status(503).json({ status: 'not ready', error: error.message });
      }
    });

    // API routes
    this.app.use('/api/voice', this.getVoiceRoutes());
    this.app.use('/api/session', this.getSessionRoutes());
    this.app.use('/api/security', this.getSecurityRoutes());

    // Metrics endpoint
    this.app.get('/metrics', (req, res) => {
      res.set('Content-Type', 'text/plain');
      res.send(this.voiceController.getPrometheusMetrics());
    });

    // Error handling middleware
    this.app.use((error: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      console.error('Unhandled error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
      });
    });

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        success: false,
        error: 'Not found',
        message: `Route ${req.originalUrl} not found`
      });
    });
  }

  private getVoiceRoutes(): express.Router {
    const router = express.Router();
    
    router.post('/process', (req, res) => {
      this.voiceController.processVoiceCommand(req, res);
    });

    router.post('/transcribe', async (req, res) => {
      try {
        const { audioData } = req.body;
        // Implementation for direct transcription
        res.json({ success: true, transcript: 'Mock transcript' });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    });

    return router;
  }

  private getSessionRoutes(): express.Router {
    const router = express.Router();
    
    router.post('/create', (req, res) => {
      this.sessionController.createSession(req, res);
    });

    router.get('/:sessionId/status', (req, res) => {
      this.sessionController.getSessionStatus(req, res);
    });

    router.delete('/:sessionId', (req, res) => {
      this.sessionController.deleteSession(req, res);
    });

    return router;
  }

  private getSecurityRoutes(): express.Router {
    const router = express.Router();
    
    router.post('/validate', (req, res) => {
      this.securityController.validateAction(req, res);
    });

    router.post('/mfa/initiate', (req, res) => {
      this.securityController.initiateMFA(req, res);
    });

    router.post('/mfa/verify', (req, res) => {
      this.securityController.verifyMFA(req, res);
    });

    return router;
  }

  private initializeControllers(): void {
    this.voiceController = new VoiceController();
    this.sessionController = new SessionController();
    this.securityController = new SecurityController();
    this.databaseManager = new DatabaseManager(require('./config/database').createDatabaseConfig());
  }

  async start(): Promise<void> {
    try {
      const port = process.env.PORT || 8080;
      
      // Create HTTP server
      this.server = createServer(this.app);
      
      // Initialize Socket.IO
      this.io = new SocketIOServer(this.server, {
        cors: {
          origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
          methods: ['GET', 'POST']
        }
      });

      // Setup WebSocket connections
      this.setupWebSocketHandlers();

      // Start server
      this.server.listen(port, () => {
        console.log(`🚀 Voice Automation Server running on port ${port}`);
        console.log(`📊 Health check: http://localhost:${port}/health`);
        console.log(`📈 Metrics: http://localhost:${port}/metrics`);
      });

    } catch (error) {
      console.error('Failed to start server:', error);
      process.exit(1);
    }
  }

  private setupWebSocketHandlers(): void {
    // Socket.IO for real-time communication
    this.io.on('connection', (socket) => {
      console.log('Client connected:', socket.id);
      
      socket.on('voice_command', async (data) => {
        try {
          const { userId, audioData } = data;
          // Process voice command
          socket.emit('voice_response', { success: true, message: 'Command processed' });
        } catch (error) {
          socket.emit('voice_error', { error: error.message });
        }
      });

      socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
      });
    });

    // WebSocket for voice streaming
    const wss = new WebSocket.Server({ 
      port: 8081,
      path: '/voice-stream'
    });

    wss.on('connection', (ws, req) => {
      console.log('Voice stream client connected');
      
      // Extract userId from query params or headers
      const userId = req.url?.split('userId=')[1] || 'anonymous';
      
      this.voiceController.handleWebSocketConnection(ws, userId);
    });
  }

  async stop(): Promise<void> {
    try {
      if (this.server) {
        this.server.close();
      }
      if (this.databaseManager) {
        await this.databaseManager.close();
      }
      console.log('Server stopped gracefully');
    } catch (error) {
      console.error('Error stopping server:', error);
    }
  }
}

// Start server
const server = new VoiceAutomationServer();

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  await server.stop();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully');
  await server.stop();
  process.exit(0);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Start the server
server.start().catch(console.error);

export default server;
