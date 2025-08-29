const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { auth } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');

const router = express.Router();

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Get all active posts (public)
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 12, category, search } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT p.*, u.first_name, u.last_name, u.role,
             array_agg(pi.image_url) as images
      FROM posts p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN post_images pi ON p.id = pi.post_id
      WHERE p.status = 'active' AND p.expires_at > CURRENT_TIMESTAMP
    `;
    
    const queryParams = [];
    let paramIndex = 1;

    if (category) {
      query += ` AND p.category = $${paramIndex}`;
      queryParams.push(category);
      paramIndex++;
    }

    if (search) {
      query += ` AND (p.title ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`;
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    query += ` GROUP BY p.id, u.first_name, u.last_name, u.role
               ORDER BY p.created_at DESC
               LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    
    queryParams.push(limit, offset);

    const posts = await pool.query(query, queryParams);

    // Get total count for pagination
    let countQuery = `
      SELECT COUNT(DISTINCT p.id)
      FROM posts p
      WHERE p.status = 'active' AND p.expires_at > CURRENT_TIMESTAMP
    `;
    
    const countParams = [];
    paramIndex = 1;

    if (category) {
      countQuery += ` AND p.category = $${paramIndex}`;
      countParams.push(category);
      paramIndex++;
    }

    if (search) {
      countQuery += ` AND (p.title ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`;
      countParams.push(`%${search}%`);
    }

    const totalCount = await pool.query(countQuery, countParams);

    res.json({
      posts: posts.rows,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalCount.rows[0].count / limit),
        totalPosts: parseInt(totalCount.rows[0].count),
        hasNext: offset + posts.rows.length < totalCount.rows[0].count,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get post by ID (public)
router.get('/:id', async (req, res) => {
  try {
    const post = await pool.query(`
      SELECT p.*, u.first_name, u.last_name, u.role, u.phone,
             array_agg(pi.image_url) as images
      FROM posts p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN post_images pi ON p.id = pi.post_id
      WHERE p.id = $1 AND p.status = 'active' AND p.expires_at > CURRENT_TIMESTAMP
      GROUP BY p.id, u.first_name, u.last_name, u.role, u.phone
    `, [req.params.id]);

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found or expired' });
    }

    res.json({ post: post.rows[0] });
  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get available packages
router.get('/packages', async (req, res) => {
  try {
    const packages = await pool.query(
      'SELECT * FROM packages WHERE is_active = true ORDER BY days ASC'
    );
    res.json({ packages: packages.rows });
  } catch (error) {
    console.error('Get packages error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create post (requires user auth)
router.post('/', auth, [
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
                         expires_at) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 
               CURRENT_TIMESTAMP + INTERVAL '1 day' * $9)
       RETURNING *`,
      [req.user.userId, title, description, category, price, location, 
       contactPhone, contactEmail, packageDays, packagePrice]
    );

    res.status(201).json({
      message: 'Post created successfully. Please complete payment to activate.',
      post: post.rows[0],
      packagePrice
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Upload post images
router.post('/:id/images', auth, upload.array('images', 5), async (req, res) => {
  try {
    const postId = req.params.id;
    const files = req.files;

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No images uploaded' });
    }

    if (files.length > 5) {
      return res.status(400).json({ error: 'Maximum 5 images allowed' });
    }

    // Verify post belongs to user
    const post = await pool.query(
      'SELECT id FROM posts WHERE id = $1 AND user_id = $2',
      [postId, req.user.userId]
    );

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Save image URLs to database
    const imageUrls = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const imageUrl = `/uploads/${file.filename}`;
      
      const image = await pool.query(
        'INSERT INTO post_images (post_id, image_url, is_primary) VALUES ($1, $2, $3) RETURNING *',
        [postId, imageUrl, i === 0] // First image is primary
      );
      
      imageUrls.push(image.rows[0]);
    }

    res.json({
      message: 'Images uploaded successfully',
      images: imageUrls
    });
  } catch (error) {
    console.error('Upload images error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get user's posts
router.get('/user/posts', auth, async (req, res) => {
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
    console.error('Get user posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update post
router.patch('/:id', auth, [
  body('title').optional().trim(),
  body('description').optional().trim(),
  body('category').optional().trim(),
  body('price').optional().isNumeric(),
  body('location').optional().trim(),
  body('contactPhone').optional().trim(),
  body('contactEmail').optional().isEmail().normalizeEmail()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const postId = req.params.id;
    const updateFields = [];
    const values = [];
    let valueIndex = 1;

    // Build dynamic update query
    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined) {
        const dbField = key === 'contactPhone' ? 'contact_phone' : 
                       key === 'contactEmail' ? 'contact_email' : key;
        updateFields.push(`${dbField} = $${valueIndex}`);
        values.push(req.body[key]);
        valueIndex++;
      }
    });

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(postId, req.user.userId);

    const post = await pool.query(
      `UPDATE posts SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $${valueIndex} AND user_id = $${valueIndex + 1} RETURNING *`,
      values
    );

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found or not authorized' });
    }

    res.json({ 
      message: 'Post updated successfully',
      post: post.rows[0]
    });
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete post
router.delete('/:id', auth, async (req, res) => {
  try {
    const postId = req.params.id;

    const post = await pool.query(
      'DELETE FROM posts WHERE id = $1 AND user_id = $2 RETURNING id',
      [postId, req.user.userId]
    );

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found or not authorized' });
    }

    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get categories
router.get('/categories', async (req, res) => {
  try {
    const categories = await pool.query(
      'SELECT DISTINCT category FROM posts WHERE status = \'active\' ORDER BY category'
    );
    res.json({ categories: categories.rows.map(row => row.category) });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
