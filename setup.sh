#!/bin/bash

echo "🚀 Setting up Ad Website Project..."
echo "=================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js v18 or higher first."
    exit 1
fi

# Check if PostgreSQL is installed
if ! command -v psql &> /dev/null; then
    echo "❌ PostgreSQL is not installed. Please install PostgreSQL first."
    exit 1
fi

echo "✅ Node.js and PostgreSQL are installed"

# Create upload directories
echo "📁 Creating upload directories..."
mkdir -p backend/uploads/profiles
mkdir -p backend/uploads/posts
echo "✅ Upload directories created"

# Install dependencies
echo "📦 Installing dependencies..."
echo "Installing root dependencies..."
npm install

echo "Installing backend dependencies..."
cd backend
npm install

echo "Installing frontend dependencies..."
cd ../frontend
npm install

cd ..

echo "✅ All dependencies installed"

# Database setup
echo "🗄️ Setting up database..."
echo "Please make sure PostgreSQL is running and you have created the database 'ad_website'"
echo "You can create it with: createdb ad_website"
echo ""
echo "After creating the database, run: psql -d ad_website -f backend/config/database.sql"
echo ""

# Environment setup
echo "⚙️ Setting up environment..."
if [ ! -f "backend/.env" ]; then
    cp backend/env.example backend/.env
    echo "✅ Environment file created at backend/.env"
    echo "⚠️  Please edit backend/.env with your configuration"
else
    echo "✅ Environment file already exists"
fi

echo ""
echo "🎉 Setup complete!"
echo ""
echo "Next steps:"
echo "1. Edit backend/.env with your database and API keys"
echo "2. Create PostgreSQL database: createdb ad_website"
echo "3. Run database schema: psql -d ad_website -f backend/config/database.sql"
echo "4. Start the application: npm run dev"
echo ""
echo "The application will be available at:"
echo "- Frontend: http://localhost:3000"
echo "- Backend: http://localhost:5000"
echo ""
echo "Default super admin account:"
echo "- Email: superadmin@adwebsite.com"
echo "- Password: admin123"
