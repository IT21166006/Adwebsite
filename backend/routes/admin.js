const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { auth, adminAuth, superAdminAuth } = require('../middleware/auth');
const bcrypt = require('bcryptjs');

const router = express.Router();

// Apply admin authentication to all routes
router.use(auth, adminAuth);

// Get all users (admin and super admin)
router.get('/users', async (req, res) => {
  try {
    const users = await pool.query(
      'SELECT id, email, first_name, last_name, role, is_verified, is_active, created_at FROM users ORDER BY created_at DESC'
    );
    res.json({ users: users.rows });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get user by ID
router.get('/users/:id', async (req, res) => {
  try {
    const user = await pool.query(
      'SELECT id, email, first_name, last_name, role, is_verified, is_active, phone, profile_image, created_at FROM users WHERE id = $1',
      [req.params.id]
    );

    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user: user.rows[0] });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update user status (activate/deactivate)
router.patch('/users/:id/status', async (req, res) => {
  try {
    const { isActive } = req.body;
    
    const user = await pool.query(
      'UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, email, first_name, last_name, is_active',
      [isActive, req.params.id]
    );

    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ 
      message: 'User status updated successfully',
      user: user.rows[0]
    });
  } catch (error) {
    console.error('Update user status error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create admin (super admin only)
router.post('/create-admin', superAdminAuth, [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('firstName').notEmpty().trim(),
  body('lastName').notEmpty().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password, firstName, lastName } = req.body;

    // Check if user already exists
    const userExists = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (userExists.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create admin user
    const newAdmin = await pool.query(
      'INSERT INTO users (email, password_hash, first_name, last_name, role, is_verified, is_active) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, email, first_name, last_name, role, created_at',
      [email, passwordHash, firstName, lastName, 'admin', true, true]
    );

    res.status(201).json({
      message: 'Admin created successfully',
      admin: newAdmin.rows[0]
    });
  } catch (error) {
    console.error('Create admin error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Remove admin (super admin only)
router.delete('/remove-admin/:id', superAdminAuth, async (req, res) => {
  try {
    const admin = await pool.query(
      'UPDATE users SET role = $1 WHERE id = $2 AND role = $3 RETURNING id, email, first_name, last_name',
      ['user', req.params.id, 'admin']
    );

    if (admin.rows.length === 0) {
      return res.status(404).json({ error: 'Admin not found' });
    }

    res.json({ 
      message: 'Admin removed successfully',
      user: admin.rows[0]
    });
  } catch (error) {
    console.error('Remove admin error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all agents
router.get('/agents', async (req, res) => {
  try {
    const agents = await pool.query(`
      SELECT a.*, u.email, u.first_name, u.last_name, u.phone, u.is_active
      FROM agents a
      JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
    `);
    res.json({ agents: agents.rows });
  } catch (error) {
    console.error('Get agents error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Approve/reject agent
router.patch('/agents/:id/approval', async (req, res) => {
  try {
    const { isApproved } = req.body;
    
    const agent = await pool.query(
      'UPDATE agents SET is_approved = $1, approved_by = $2, approved_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *',
      [isApproved, req.user.userId, req.params.id]
    );

    if (agent.rows.length === 0) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    res.json({ 
      message: `Agent ${isApproved ? 'approved' : 'rejected'} successfully`,
      agent: agent.rows[0]
    });
  } catch (error) {
    console.error('Update agent approval error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all posts
router.get('/posts', async (req, res) => {
  try {
    const posts = await pool.query(`
      SELECT p.*, u.email, u.first_name, u.last_name, u.role,
             array_agg(pi.image_url) as images
      FROM posts p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN post_images pi ON p.id = pi.post_id
      GROUP BY p.id, u.email, u.first_name, u.last_name, u.role
      ORDER BY p.created_at DESC
    `);
    res.json({ posts: posts.rows });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update post status
router.patch('/posts/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    
    const post = await pool.query(
      'UPDATE posts SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found' });
    }

    res.json({ 
      message: 'Post status updated successfully',
      post: post.rows[0]
    });
  } catch (error) {
    console.error('Update post status error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get agent sales for commission handling
router.get('/agent-sales', async (req, res) => {
  try {
    const sales = await pool.query(`
      SELECT as.*, a.company_name, u.email, u.first_name, u.last_name,
             p.title as post_title
      FROM agent_sales as
      JOIN agents a ON as.agent_id = a.id
      JOIN users u ON a.user_id = u.id
      JOIN posts p ON as.post_id = p.id
      ORDER BY as.sale_date DESC
    `);
    res.json({ sales: sales.rows });
  } catch (error) {
    console.error('Get agent sales error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Verify agent sale and release commission
router.patch('/agent-sales/:id/verify', async (req, res) => {
  try {
    const { isVerified } = req.body;
    
    const sale = await pool.query(
      'UPDATE agent_sales SET is_verified = $1, verified_by = $2, verified_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *',
      [isVerified, req.user.userId, req.params.id]
    );

    if (sale.rows.length === 0) {
      return res.status(404).json({ error: 'Sale not found' });
    }

    // If verified, update agent's total earnings
    if (isVerified) {
      await pool.query(
        'UPDATE agents SET total_earnings = total_earnings + $1 WHERE id = $2',
        [sale.rows[0].commission_amount, sale.rows[0].agent_id]
      );
    }

    res.json({ 
      message: `Sale ${isVerified ? 'verified' : 'unverified'} successfully`,
      sale: sale.rows[0]
    });
  } catch (error) {
    console.error('Verify sale error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get dashboard statistics
router.get('/dashboard', async (req, res) => {
  try {
    const stats = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM users WHERE role = 'user') as total_users,
        (SELECT COUNT(*) FROM users WHERE role = 'agent') as total_agents,
        (SELECT COUNT(*) FROM posts WHERE status = 'active') as active_posts,
        (SELECT COUNT(*) FROM posts WHERE status = 'pending') as pending_posts,
        (SELECT COUNT(*) FROM agents WHERE is_approved = false) as pending_agents,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'completed') as total_revenue
    `);
    
    res.json({ stats: stats.rows[0] });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
