#!/bin/bash

echo "🚀 Setting up Voice-Enabled Browser Agent..."

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Install additional TypeScript types
echo "🔧 Installing TypeScript types..."
npm install --save-dev @types/react @types/react-dom @types/node @types/ws @types/express @types/cors @types/jsonwebtoken @types/bcryptjs @types/uuid @types/lodash

# Install missing dependencies
echo "📚 Installing missing dependencies..."
npm install @tailwindcss/forms @tailwindcss/typography

# Create necessary directories
echo "📁 Creating directories..."
mkdir -p logs
mkdir -p public/audio-worklet
mkdir -p public/models

# Set up environment file
echo "⚙️ Setting up environment..."
if [ ! -f .env ]; then
    cp env.example .env
    echo "✅ Created .env file from template"
    echo "⚠️  Please update .env with your actual API keys"
else
    echo "✅ .env file already exists"
fi

# Build the project
echo "🔨 Building the project..."
npm run build

echo "✅ Setup complete!"
echo ""
echo "Next steps:"
echo "1. Update .env with your API keys"
echo "2. Start the development server: npm run dev"
echo "3. Or start with Docker: docker-compose up -d"
echo ""
echo "For production deployment, see DEPLOYMENT.md"
