const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { auth, agentAuth } = require('../middleware/auth');
const bcrypt = require('bcryptjs');

const router = express.Router();

// Agent registration (no auth required)
router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('firstName').notEmpty().trim(),
  body('lastName').notEmpty().trim(),
  body('phone').notEmpty().trim(),
  body('companyName').notEmpty().trim(),
  body('businessLicense').notEmpty().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { 
      email, 
      password, 
      firstName, 
      lastName, 
      phone, 
      companyName, 
      businessLicense 
    } = req.body;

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

    // Start transaction
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Create user with agent role
      const newUser = await client.query(
        'INSERT INTO users (email, password_hash, first_name, last_name, phone, role) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
        [email, passwordHash, firstName, lastName, phone, 'agent']
      );

      // Create agent record
      await client.query(
        'INSERT INTO agents (user_id, company_name, business_license) VALUES ($1, $2, $3)',
        [newUser.rows[0].id, companyName, businessLicense]
      );

      await client.query('COMMIT');

      res.status(201).json({
        message: 'Agent registration submitted successfully. Please wait for admin approval.',
        userId: newUser.rows[0].id
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Agent registration error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get agent profile (requires agent auth)
router.get('/profile', auth, agentAuth, async (req, res) => {
  try {
    const agent = await pool.query(`
      SELECT a.*, u.email, u.first_name, u.last_name, u.phone, u.profile_image
      FROM agents a
      JOIN users u ON a.user_id = u.id
      WHERE a.user_id = $1
    `, [req.user.userId]);

    if (agent.rows.length === 0) {
      return res.status(404).json({ error: 'Agent profile not found' });
    }

    res.json({ agent: agent.rows[0] });
  } catch (error) {
    console.error('Get agent profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update agent profile
router.patch('/profile', auth, agentAuth, [
  body('companyName').optional().trim(),
  body('businessLicense').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { companyName, businessLicense } = req.body;
    const updateFields = [];
    const values = [];
    let valueIndex = 1;

    if (companyName !== undefined) {
      updateFields.push(`company_name = $${valueIndex}`);
      values.push(companyName);
      valueIndex++;
    }

    if (businessLicense !== undefined) {
      updateFields.push(`business_license = $${valueIndex}`);
      values.push(businessLicense);
      valueIndex++;
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(req.user.userId);

    const agent = await pool.query(
      `UPDATE agents SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
       WHERE user_id = $${valueIndex} RETURNING *`,
      values
    );

    if (agent.rows.length === 0) {
      return res.status(404).json({ error: 'Agent profile not found' });
    }

    res.json({ 
      message: 'Profile updated successfully',
      agent: agent.rows[0]
    });
  } catch (error) {
    console.error('Update agent profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get agent posts
router.get('/posts', auth, agentAuth, async (req, res) => {
  try {
    const posts = await pool.query(`
      SELECT p.*, array_agg(pi.image_url) as images
      FROM posts p
      LEFT JOIN post_images pi ON p.id = pi.post_id
      WHERE p.user_id = $1
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `, [req.user.userId]);

    res.json({ posts: posts.rows });
  } catch (error) {
    console.error('Get agent posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create agent post (no payment required)
router.post('/posts', auth, agentAuth, [
  body('title').notEmpty().trim(),
  body('description').notEmpty().trim(),
  body('category').notEmpty().trim(),
  body('price').optional().isNumeric(),
  body('location').notEmpty().trim(),
  body('contactPhone').notEmpty().trim(),
  body('contactEmail').isEmail().normalizeEmail(),
  body('packageDays').isInt({ min: 1, max: 30 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      title,
      description,
      category,
      price,
      location,
      contactPhone,
      contactEmail,
      packageDays
    } = req.body;

    // Get package price
    const package = await pool.query(
      'SELECT price FROM packages WHERE days = $1 AND is_active = true',
      [packageDays]
    );

    if (package.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid package selected' });
    }

    const packagePrice = package.rows[0].price;

    // Create post
    const post = await pool.query(
      `INSERT INTO posts (user_id, title, description, category, price, location, 
                         contact_phone, contact_email, package_days, package_price, 
                         is_paid, status, expires_at) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 
               CURRENT_TIMESTAMP + INTERVAL '1 day' * $9)
       RETURNING *`,
      [req.user.userId, title, description, category, price, location, 
       contactPhone, contactEmail, packageDays, packagePrice, true, 'active']
    );

    res.status(201).json({
      message: 'Post created successfully',
      post: post.rows[0]
    });
  } catch (error) {
    console.error('Create agent post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Submit sale proof
router.post('/sales-proof', auth, agentAuth, [
  body('postId').isInt(),
  body('saleAmount').isNumeric(),
  body('proofDocument').notEmpty().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { postId, saleAmount, proofDocument } = req.body;

    // Verify post belongs to agent
    const post = await pool.query(
      'SELECT id FROM posts WHERE id = $1 AND user_id = $2',
      [postId, req.user.userId]
    );

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Get agent commission rate
    const agent = await pool.query(
      'SELECT commission_rate FROM agents WHERE user_id = $1',
      [req.user.userId]
    );

    if (agent.rows.length === 0) {
      return res.status(404).json({ error: 'Agent profile not found' });
    }

    const commissionRate = agent.rows[0].commission_rate;
    const commissionAmount = (saleAmount * commissionRate) / 100;

    // Create sale record
    const sale = await pool.query(
      `INSERT INTO agent_sales (agent_id, post_id, sale_amount, commission_amount, proof_document)
       VALUES ((SELECT id FROM agents WHERE user_id = $1), $2, $3, $4, $5)
       RETURNING *`,
      [req.user.userId, postId, saleAmount, commissionAmount, proofDocument]
    );

    res.status(201).json({
      message: 'Sale proof submitted successfully. Awaiting admin verification.',
      sale: sale.rows[0]
    });
  } catch (error) {
    console.error('Submit sale proof error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get agent sales history
router.get('/sales-history', auth, agentAuth, async (req, res) => {
  try {
    const sales = await pool.query(`
      SELECT as.*, p.title as post_title
      FROM agent_sales as
      JOIN posts p ON as.post_id = p.id
      WHERE as.agent_id = (SELECT id FROM agents WHERE user_id = $1)
      ORDER BY as.sale_date DESC
    `, [req.user.userId]);

    res.json({ sales: sales.rows });
  } catch (error) {
    console.error('Get sales history error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Check agent approval status
router.get('/approval-status', async (req, res) => {
  try {
    const { email } = req.query;
    
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const agent = await pool.query(`
      SELECT a.is_approved, u.email, u.first_name, u.last_name
      FROM agents a
      JOIN users u ON a.user_id = u.id
      WHERE u.email = $1
    `, [email]);

    if (agent.rows.length === 0) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    res.json({ 
      isApproved: agent.rows[0].is_approved,
      email: agent.rows[0].email,
      firstName: agent.rows[0].first_name,
      lastName: agent.rows[0].last_name
    });
  } catch (error) {
    console.error('Check approval status error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
