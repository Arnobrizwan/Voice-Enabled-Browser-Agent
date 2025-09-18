import { register, collectDefaultMetrics, Counter, Histogram, Gauge } from 'prom-client';
import { MonitoringMetrics, SystemHealth, ComponentHealth, AlertConfig } from '../../types/common';

export class MonitoringService {
  private metrics: {
    voiceProcessingLatency: Histogram<string>;
    browserActionSuccess: Counter<string>;
    securityEvents: Counter<string>;
    activeSessions: Gauge<string>;
    errorRate: Counter<string>;
    memoryUsage: Gauge<string>;
    cpuUsage: Gauge<string>;
  };
  private isInitialized = false;
  private healthChecks: Map<string, () => Promise<ComponentHealth>> = new Map();

  constructor() {
    this.initializeMetrics();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Collect default metrics
      collectDefaultMetrics({ register });

      // Set up health checks
      this.setupHealthChecks();

      // Start periodic metric collection
      this.startMetricCollection();

      this.isInitialized = true;
      console.log('Monitoring service initialized successfully');
    } catch (error) {
      console.error('Failed to initialize monitoring service:', error);
      throw error;
    }
  }

  private initializeMetrics(): void {
    this.metrics = {
      voiceProcessingLatency: new Histogram({
        name: 'voice_processing_latency_seconds',
        help: 'Voice command processing latency',
        labelNames: ['stage', 'success'],
        buckets: [0.1, 0.5, 1, 2, 5, 10, 30]
      }),

      browserActionSuccess: new Counter({
        name: 'browser_actions_total',
        help: 'Browser actions executed',
        labelNames: ['type', 'result']
      }),

      securityEvents: new Counter({
        name: 'security_events_total',
        help: 'Security events detected',
        labelNames: ['type', 'severity']
      }),

      activeSessions: new Gauge({
        name: 'active_sessions_total',
        help: 'Number of active user sessions'
      }),

      errorRate: new Counter({
        name: 'errors_total',
        help: 'Total number of errors',
        labelNames: ['type', 'component']
      }),

      memoryUsage: new Gauge({
        name: 'memory_usage_bytes',
        help: 'Memory usage in bytes',
        labelNames: ['type']
      }),

      cpuUsage: new Gauge({
        name: 'cpu_usage_percent',
        help: 'CPU usage percentage'
      })
    };

    // Register metrics
    Object.values(this.metrics).forEach(metric => {
      register.registerMetric(metric);
    });
  }

  private setupHealthChecks(): void {
    this.healthChecks.set('database', async () => {
      try {
        // Check database connectivity
        const start = Date.now();
        // Mock database check
        await new Promise(resolve => setTimeout(resolve, 10));
        return {
          name: 'database',
          status: 'healthy',
          responseTime: Date.now() - start,
          lastChecked: new Date()
        };
      } catch (error) {
        return {
          name: 'database',
          status: 'unhealthy',
          lastChecked: new Date(),
          error: error.message
        };
      }
    });

    this.healthChecks.set('redis', async () => {
      try {
        // Check Redis connectivity
        const start = Date.now();
        // Mock Redis check
        await new Promise(resolve => setTimeout(resolve, 5));
        return {
          name: 'redis',
          status: 'healthy',
          responseTime: Date.now() - start,
          lastChecked: new Date()
        };
      } catch (error) {
        return {
          name: 'redis',
          status: 'unhealthy',
          lastChecked: new Date(),
          error: error.message
        };
      }
    });

    this.healthChecks.set('external_apis', async () => {
      try {
        // Check external API connectivity
        const start = Date.now();
        // Mock API check
        await new Promise(resolve => setTimeout(resolve, 20));
        return {
          name: 'external_apis',
          status: 'healthy',
          responseTime: Date.now() - start,
          lastChecked: new Date()
        };
      } catch (error) {
        return {
          name: 'external_apis',
          status: 'unhealthy',
          lastChecked: new Date(),
          error: error.message
        };
      }
    });
  }

  private startMetricCollection(): void {
    // Update system metrics every 30 seconds
    setInterval(() => {
      this.updateSystemMetrics();
    }, 30000);

    // Update session metrics every 10 seconds
    setInterval(() => {
      this.updateSessionMetrics();
    }, 10000);
  }

  private updateSystemMetrics(): void {
    try {
      const memUsage = process.memoryUsage();
      
      this.metrics.memoryUsage.set({ type: 'rss' }, memUsage.rss);
      this.metrics.memoryUsage.set({ type: 'heapUsed' }, memUsage.heapUsed);
      this.metrics.memoryUsage.set({ type: 'heapTotal' }, memUsage.heapTotal);
      this.metrics.memoryUsage.set({ type: 'external' }, memUsage.external);

      // CPU usage would require additional monitoring
      // For now, set a mock value
      this.metrics.cpuUsage.set(process.cpuUsage().user / 1000000);
    } catch (error) {
      console.error('Failed to update system metrics:', error);
    }
  }

  private updateSessionMetrics(): void {
    try {
      // Mock active sessions count
      const activeSessions = Math.floor(Math.random() * 100) + 50;
      this.metrics.activeSessions.set(activeSessions);
    } catch (error) {
      console.error('Failed to update session metrics:', error);
    }
  }

  async trackOperation<T>(
    operationName: string, 
    operation: () => Promise<T>
  ): Promise<T> {
    const startTime = Date.now();
    let success = false;

    try {
      const result = await operation();
      success = true;
      return result;
    } catch (error) {
      this.recordError(operationName, error);
      throw error;
    } finally {
      const duration = (Date.now() - startTime) / 1000;
      this.metrics.voiceProcessingLatency
        .labels(operationName, success.toString())
        .observe(duration);
    }
  }

  recordBrowserAction(type: string, success: boolean): void {
    this.metrics.browserActionSuccess
      .labels(type, success ? 'success' : 'failure')
      .inc();
  }

  recordSecurityEvent(type: string, severity: string): void {
    this.metrics.securityEvents
      .labels(type, severity)
      .inc();
  }

  recordError(component: string, error: Error): void {
    this.metrics.errorRate
      .labels(error.constructor.name, component)
      .inc();
  }

  async getSystemHealth(): Promise<SystemHealth> {
    const components: ComponentHealth[] = [];
    
    for (const [name, check] of this.healthChecks) {
      try {
        const health = await check();
        components.push(health);
      } catch (error) {
        components.push({
          name,
          status: 'unhealthy',
          lastChecked: new Date(),
          error: error.message
        });
      }
    }

    const overallStatus = components.every(c => c.status === 'healthy') 
      ? 'healthy' 
      : components.some(c => c.status === 'unhealthy') 
        ? 'unhealthy' 
        : 'degraded';

    return {
      status: overallStatus,
      components,
      lastChecked: new Date(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0'
    };
  }

  async getMetrics(): Promise<MonitoringMetrics> {
    const health = await this.getSystemHealth();
    
    return {
      voiceProcessingLatency: 0, // Would be calculated from histogram
      browserActionSuccessRate: 0, // Would be calculated from counters
      securityEventCount: 0, // Would be calculated from counters
      systemUptime: health.uptime,
      errorRate: 0, // Would be calculated from error counters
      activeSessions: 0, // Would be from gauge
      memoryUsage: process.memoryUsage().rss,
      cpuUsage: 0 // Would be from gauge
    };
  }

  getPrometheusMetrics(): string {
    return register.metrics();
  }

  async checkAlertConditions(): Promise<AlertConfig[]> {
    const alerts: AlertConfig[] = [];
    
    try {
      const health = await this.getSystemHealth();
      
      // Check system health
      if (health.status === 'unhealthy') {
        alerts.push({
          type: 'error',
          threshold: 0,
          duration: 0,
          enabled: true,
          channels: ['email', 'slack'],
          severity: 'critical'
        });
      }

      // Check memory usage
      const memUsage = process.memoryUsage();
      const memUsagePercent = (memUsage.heapUsed / memUsage.heapTotal) * 100;
      
      if (memUsagePercent > 90) {
        alerts.push({
          type: 'capacity',
          threshold: 90,
          duration: 300, // 5 minutes
          enabled: true,
          channels: ['email'],
          severity: 'high'
        });
      }

      // Check error rate
      // This would check actual error rates from metrics
      
    } catch (error) {
      console.error('Failed to check alert conditions:', error);
    }

    return alerts;
  }

  async cleanup(): Promise<void> {
    // Cleanup monitoring resources
    this.isInitialized = false;
  }
}
