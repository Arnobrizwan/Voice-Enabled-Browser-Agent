# Deployment Guide

This guide covers deploying the Voice-Enabled Browser Agent to production environments.

## 🚀 Quick Start

### Prerequisites

- Docker and Docker Compose
- Kubernetes cluster (for K8s deployment)
- Domain name and SSL certificates
- API keys for external services

### Environment Setup

1. **Copy environment template**
   ```bash
   cp env.example .env.production
   ```

2. **Configure environment variables**
   ```bash
   # Required API Keys
   DEEPGRAM_API_KEY=your_deepgram_key
   OPENAI_API_KEY=your_openai_key
   BROWSERBASE_API_KEY=your_browserbase_key
   ELEVENLABS_API_KEY=your_elevenlabs_key

   # Database Configuration
   REDIS_URL=redis://your-redis-host:6379
   POSTGRES_HOST=your-postgres-host
   POSTGRES_DB=voice_automation
   POSTGRES_USER=postgres
   POSTGRES_PASSWORD=secure_password

   # Security
   JWT_SECRET=your_32_character_secret
   ENCRYPTION_KEY=your_32_character_key
   HSM_ENDPOINT=your_hsm_endpoint

   # Production Settings
   NODE_ENV=production
   CORS_ORIGIN=https://your-domain.com
   ```

## 🐳 Docker Deployment

### Single Container

```bash
# Build the image
docker build -t voice-automation:latest .

# Run the container
docker run -d \
  --name voice-automation \
  -p 3000:3000 \
  -p 8080:8080 \
  -p 8081:8081 \
  --env-file .env.production \
  voice-automation:latest
```

### Docker Compose

```bash
# Start all services
docker-compose -f docker-compose.yml up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f voice-automation
```

### Production Docker Compose

```yaml
# docker-compose.prod.yml
version: '3.8'

services:
  voice-automation:
    build: .
    ports:
      - "80:3000"
      - "443:8080"
    environment:
      - NODE_ENV=production
    env_file:
      - .env.production
    depends_on:
      - redis
      - postgres
    restart: unless-stopped
    deploy:
      resources:
        limits:
          memory: 4G
          cpus: '2.0'
        reservations:
          memory: 2G
          cpus: '1.0'

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis_data:/data
    restart: unless-stopped

  postgres:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=${POSTGRES_DB}
      - POSTGRES_USER=${POSTGRES_USER}
      - POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    restart: unless-stopped

volumes:
  redis_data:
  postgres_data:
```

## ☸️ Kubernetes Deployment

### Prerequisites

- Kubernetes cluster (1.20+)
- kubectl configured
- Helm (optional)

### Deploy to Kubernetes

```bash
# Create namespace
kubectl create namespace voice-automation

# Apply configurations
kubectl apply -f kubernetes/ -n voice-automation

# Check deployment status
kubectl get pods -n voice-automation
kubectl get services -n voice-automation
```

### Production Kubernetes Configuration

```yaml
# kubernetes/production.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: voice-automation-prod
  namespace: voice-automation
spec:
  replicas: 5
  selector:
    matchLabels:
      app: voice-automation
  template:
    metadata:
      labels:
        app: voice-automation
    spec:
      containers:
      - name: voice-automation
        image: voice-automation:latest
        ports:
        - containerPort: 3000
        - containerPort: 8080
        - containerPort: 8081
        resources:
          requests:
            memory: "2Gi"
            cpu: "1000m"
          limits:
            memory: "4Gi"
            cpu: "2000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 8080
          initialDelaySeconds: 10
          periodSeconds: 5
        env:
        - name: NODE_ENV
          value: "production"
        - name: REDIS_URL
          valueFrom:
            configMapKeyRef:
              name: voice-config
              key: redis-url
        volumeMounts:
        - name: logs
          mountPath: /app/logs
      volumes:
      - name: logs
        emptyDir: {}
```

## 🔧 Production Configuration

### Load Balancer Setup

```yaml
# nginx.conf
upstream voice-automation {
    server voice-automation-1:8080;
    server voice-automation-2:8080;
    server voice-automation-3:8080;
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /etc/ssl/certs/your-domain.crt;
    ssl_certificate_key /etc/ssl/private/your-domain.key;

    location / {
        proxy_pass http://voice-automation;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/ {
        proxy_pass http://voice-automation;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /ws/ {
        proxy_pass http://voice-automation;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Database Setup

#### PostgreSQL

```sql
-- Create database
CREATE DATABASE voice_automation;

-- Create user
CREATE USER voice_user WITH PASSWORD 'secure_password';

-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE voice_automation TO voice_user;

-- Create tables
\c voice_automation;

CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    data JSONB
);

CREATE TABLE audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(100) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    session_id UUID REFERENCES sessions(id),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ip_address INET,
    user_agent TEXT,
    action VARCHAR(255),
    result VARCHAR(50),
    additional_data JSONB
);

CREATE INDEX idx_sessions_user_id ON sessions(user_id);
CREATE INDEX idx_audit_events_user_id ON audit_events(user_id);
CREATE INDEX idx_audit_events_timestamp ON audit_events(timestamp);
```

#### Redis Configuration

```conf
# redis.conf
maxmemory 2gb
maxmemory-policy allkeys-lru
save 900 1
save 300 10
save 60 10000
appendonly yes
appendfsync everysec
```

## 📊 Monitoring Setup

### Prometheus Configuration

```yaml
# prometheus.yml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

rule_files:
  - "voice_automation_rules.yml"

scrape_configs:
  - job_name: 'voice-automation'
    static_configs:
      - targets: ['voice-automation:8080']
    metrics_path: /metrics
    scrape_interval: 5s

  - job_name: 'redis'
    static_configs:
      - targets: ['redis:6379']

  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres:5432']
```

### Grafana Dashboards

Import the following dashboards:
- Voice Automation Overview
- System Performance
- Security Events
- User Activity

## 🔒 Security Configuration

### SSL/TLS Setup

```bash
# Generate SSL certificate
openssl req -x509 -newkey rsa:4096 -keyout key.pem -out cert.pem -days 365 -nodes

# Or use Let's Encrypt
certbot --nginx -d your-domain.com
```

### Firewall Rules

```bash
# Allow only necessary ports
ufw allow 22    # SSH
ufw allow 80    # HTTP
ufw allow 443   # HTTPS
ufw enable
```

### Security Headers

```javascript
// helmet configuration
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", "wss:", "ws:"],
      mediaSrc: ["'self'", "blob:"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
}));
```

## 🚨 Troubleshooting

### Common Issues

1. **Service won't start**
   ```bash
   # Check logs
   docker logs voice-automation
   
   # Check environment variables
   docker exec voice-automation env
   ```

2. **Database connection issues**
   ```bash
   # Test database connectivity
   docker exec voice-automation npm run test:db
   ```

3. **Memory issues**
   ```bash
   # Check memory usage
   docker stats voice-automation
   
   # Increase memory limits
   docker run --memory=4g voice-automation
   ```

### Health Checks

```bash
# Application health
curl http://localhost:8080/health

# Readiness check
curl http://localhost:8080/ready

# Metrics
curl http://localhost:8080/metrics
```

## 📈 Performance Optimization

### Resource Limits

```yaml
resources:
  requests:
    memory: "2Gi"
    cpu: "1000m"
  limits:
    memory: "4Gi"
    cpu: "2000m"
```

### Scaling

```bash
# Horizontal scaling
kubectl scale deployment voice-automation --replicas=5

# Vertical scaling
kubectl patch deployment voice-automation -p '{"spec":{"template":{"spec":{"containers":[{"name":"voice-automation","resources":{"limits":{"memory":"4Gi","cpu":"2000m"}}}]}}}}'
```

## 🔄 Backup and Recovery

### Database Backup

```bash
# PostgreSQL backup
pg_dump -h localhost -U postgres voice_automation > backup.sql

# Redis backup
redis-cli --rdb backup.rdb
```

### Application Backup

```bash
# Docker image backup
docker save voice-automation:latest | gzip > voice-automation.tar.gz

# Configuration backup
tar -czf config-backup.tar.gz kubernetes/ docker-compose.yml .env.production
```

## 📋 Maintenance

### Regular Tasks

1. **Update dependencies**
   ```bash
   npm update
   npm audit fix
   ```

2. **Clean up old containers**
   ```bash
   docker system prune -a
   ```

3. **Monitor logs**
   ```bash
   tail -f logs/application.log
   ```

4. **Check metrics**
   ```bash
   curl http://localhost:9090/api/v1/query?query=up
   ```

This deployment guide provides comprehensive instructions for deploying the Voice-Enabled Browser Agent in production environments. Follow the steps carefully and adapt them to your specific infrastructure requirements.
