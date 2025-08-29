# Ad Website - Online Advertisement Platform

A comprehensive online advertisement platform similar to ikman.lk, built with modern web technologies. This platform supports multiple user roles including regular users, agents, admins, and super admins.

## 🚀 Features

### Common Features
- **Homepage**: Display all active ads from users and agents
- **Search & Filter**: Search ads by title/description and filter by category
- **Responsive Design**: Mobile-first approach with modern UI/UX
- **About Us, Contact, Contributors**: Static information pages

### User Features
- **User Registration/Login**: Standard user authentication
- **Post Creation**: Create ads with images (3-5), title, description
- **Payment Integration**: Stripe payment gateway for ad packages
- **Profile Management**: Update profile, change password, manage posts
- **Ad Packages**: Choose from various duration packages (1 day to 7 days)

### Agent Features
- **Agent Registration**: Apply to become an agent (admin approval required)
- **Free Posting**: Agents can post ads without payment
- **Commission System**: Earn commission on successful sales
- **Sales Proof Submission**: Submit proof of sales for commission release
- **Agent Dashboard**: Manage posts and track earnings

### Admin Features
- **User Management**: Manage all users, activate/deactivate accounts
- **Agent Approval**: Approve or reject agent applications
- **Post Moderation**: Review and approve/reject posts
- **Commission Management**: Verify sales and release agent commissions
- **Dashboard Statistics**: View platform metrics and revenue

### Super Admin Features
- **Admin Management**: Create and remove admin accounts
- **Full System Access**: Complete control over the platform
- **User Role Management**: Manage all user roles and permissions

## 🛠️ Technology Stack

### Frontend
- **Next.js 14**: React framework with App Router
- **TypeScript**: Type-safe development
- **Tailwind CSS**: Utility-first CSS framework
- **React Hook Form**: Form handling and validation
- **Axios**: HTTP client for API calls
- **Stripe**: Payment processing
- **Lucide React**: Modern icon library

### Backend
- **Node.js**: JavaScript runtime
- **Express.js**: Web application framework
- **PostgreSQL**: Relational database
- **JWT**: Authentication and authorization
- **Bcrypt**: Password hashing
- **Multer**: File upload handling
- **Express Validator**: Input validation
- **Helmet**: Security middleware

### Database
- **PostgreSQL**: Primary database
- **Connection Pooling**: Efficient database connections
- **Triggers**: Automatic timestamp updates
- **Indexes**: Optimized query performance

## 📋 Prerequisites

Before running this project, make sure you have the following installed:

- **Node.js** (v18 or higher)
- **PostgreSQL** (v12 or higher)
- **npm** or **yarn** package manager

## 🚀 Installation & Setup

### 1. Clone the Repository
```bash
git clone <repository-url>
cd ad-website
```

### 2. Install Dependencies
```bash
# Install root dependencies
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install

# Return to root
cd ..
```

### 3. Database Setup
```bash
# Create PostgreSQL database
createdb ad_website

# Run the database schema
psql -d ad_website -f backend/config/database.sql
```

### 4. Environment Configuration
```bash
# Copy environment file
cp backend/env.example backend/.env

# Edit the .env file with your configuration
nano backend/.env
```

Required environment variables:
```env
# Database Configuration
DB_USER=postgres
DB_HOST=localhost
DB_NAME=ad_website
DB_PASSWORD=your_password
DB_PORT=5432

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_here

# Server Configuration
PORT=5000
FRONTEND_URL=http://localhost:3000

# Stripe Configuration (for payments)
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret
```

### 5. Create Upload Directories
```bash
# Create upload directories for images
mkdir -p backend/uploads/profiles
mkdir -p backend/uploads/posts
```

### 6. Start the Application
```bash
# Start both frontend and backend (from root directory)
npm run dev

# Or start them separately:
# Backend only
npm run server

# Frontend only
npm run client
```

The application will be available at:
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:5000

## 🔐 Default Accounts

### Super Admin
- **Email**: superadmin@adwebsite.com
- **Password**: admin123

## 📱 Usage

### For Regular Users
1. **Register/Login**: Create an account or sign in
2. **Create Post**: Fill in ad details and upload images
3. **Choose Package**: Select duration and pay for ad visibility
4. **Manage Posts**: Edit, delete, or view post performance

### For Agents
1. **Apply**: Submit agent application with business details
2. **Wait Approval**: Admin will review and approve application
3. **Post Ads**: Create ads without payment requirements
4. **Submit Sales**: Provide proof of sales for commission

### For Admins
1. **Login**: Use admin credentials
2. **Manage Users**: Approve/reject agents, manage user accounts
3. **Moderate Posts**: Review and approve/reject advertisements
4. **Handle Commissions**: Verify sales and release agent payments

## 🏗️ Project Structure

```
ad-website/
├── backend/                 # Node.js backend
│   ├── config/             # Database and configuration
│   ├── middleware/          # Authentication middleware
│   ├── routes/             # API route handlers
│   ├── uploads/            # File uploads
│   ├── package.json        # Backend dependencies
│   └── server.js           # Main server file
├── frontend/               # Next.js frontend
│   ├── app/                # App router pages
│   ├── components/         # Reusable components
│   ├── contexts/           # React contexts
│   ├── package.json        # Frontend dependencies
│   └── next.config.js      # Next.js configuration
├── package.json            # Root package.json
└── README.md               # This file
```

## 🔒 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Password Hashing**: Bcrypt password encryption
- **Input Validation**: Server-side validation for all inputs
- **Rate Limiting**: API rate limiting to prevent abuse
- **CORS Protection**: Cross-origin resource sharing security
- **Helmet Security**: Security headers and middleware

## 💳 Payment Integration

The platform integrates with Stripe for secure payment processing:

- **Ad Packages**: Various duration options with different pricing
- **Secure Payments**: Stripe handles all payment processing
- **Webhook Support**: Real-time payment status updates
- **Refund Support**: Admin can process refunds when needed

## 📊 Database Schema

The database includes the following main tables:

- **users**: User accounts and authentication
- **agents**: Agent-specific information and approval status
- **posts**: Advertisement posts and metadata
- **post_images**: Image storage for posts
- **packages**: Available ad packages and pricing
- **payments**: Payment records and status
- **agent_sales**: Sales records for commission tracking

## 🚀 Deployment

### Backend Deployment
1. Set production environment variables
2. Use PM2 or similar process manager
3. Configure reverse proxy (Nginx/Apache)
4. Set up SSL certificates

### Frontend Deployment
1. Build the application: `npm run build`
2. Deploy to Vercel, Netlify, or similar platforms
3. Configure environment variables
4. Set up custom domain if needed

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Contact: info@adwebsite.com
- Documentation: [Add documentation link]

## 🔄 Updates & Maintenance

- **Regular Updates**: Keep dependencies updated
- **Security Patches**: Monitor security advisories
- **Performance Monitoring**: Monitor application performance
- **Backup Strategy**: Regular database backups
- **Logging**: Comprehensive logging for debugging

---

**Note**: This is a comprehensive ad posting platform. Make sure to customize the configuration, styling, and features according to your specific requirements before deploying to production.
