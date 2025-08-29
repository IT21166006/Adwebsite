const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { auth } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');

const router = express.Router();

// Configure multer for profile image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/profiles/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'profile-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Get user profile
router.get('/profile', auth, async (req, res) => {
  try {
    const user = await pool.query(
      'SELECT id, email, first_name, last_name, phone, role, is_verified, profile_image, created_at FROM users WHERE id = $1',
      [req.user.userId]
    );

    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user: user.rows[0] });
  } catch (error) {
    console.error('Get user profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update user profile
router.patch('/profile', auth, [
  body('firstName').optional().trim(),
  body('lastName').optional().trim(),
  body('phone').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { firstName, lastName, phone } = req.body;
    const updateFields = [];
    const values = [];
    let valueIndex = 1;

    if (firstName !== undefined) {
      updateFields.push(`first_name = $${valueIndex}`);
      values.push(firstName);
      valueIndex++;
    }

    if (lastName !== undefined) {
      updateFields.push(`last_name = $${valueIndex}`);
      values.push(lastName);
      valueIndex++;
    }

    if (phone !== undefined) {
      updateFields.push(`phone = $${valueIndex}`);
      values.push(phone);
      valueIndex++;
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(req.user.userId);

    const user = await pool.query(
      `UPDATE users SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $${valueIndex} RETURNING id, email, first_name, last_name, phone, profile_image, created_at`,
      values
    );

    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ 
      message: 'Profile updated successfully',
      user: user.rows[0]
    });
  } catch (error) {
    console.error('Update user profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Upload profile image
router.post('/profile/image', auth, upload.single('profileImage'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image uploaded' });
    }

    const imageUrl = `/uploads/profiles/${req.file.filename}`;

    // Update user profile with new image
    const user = await pool.query(
      'UPDATE users SET profile_image = $1 WHERE id = $2 RETURNING id, profile_image',
      [imageUrl, req.user.userId]
    );

    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      message: 'Profile image updated successfully',
      profileImage: user.rows[0].profile_image
    });
  } catch (error) {
    console.error('Upload profile image error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Change password
router.patch('/change-password', auth, [
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 6 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { currentPassword, newPassword } = req.body;

    // Get current user with password
    const user = await pool.query(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.user.userId]
    );

    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Verify current password
    const bcrypt = require('bcryptjs');
    const isMatch = await bcrypt.compare(currentPassword, user.rows[0].password_hash);
    
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const newPasswordHash = await bcrypt.hash(newPassword, salt);

    // Update password
    await pool.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [newPasswordHash, req.user.userId]
    );

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get user statistics
router.get('/stats', auth, async (req, res) => {
  try {
    const stats = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM posts WHERE user_id = $1) as total_posts,
        (SELECT COUNT(*) FROM posts WHERE user_id = $1 AND status = 'active') as active_posts,
        (SELECT COUNT(*) FROM posts WHERE user_id = $1 AND status = 'pending') as pending_posts,
        (SELECT COUNT(*) FROM posts WHERE user_id = $1 AND status = 'expired') as expired_posts,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE user_id = $1 AND status = 'completed') as total_spent
    `, [req.user.userId]);

    res.json({ stats: stats.rows[0] });
  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete user account
router.delete('/account', auth, async (req, res) => {
  try {
    // Delete user (this will cascade to related records)
    const user = await pool.query(
      'DELETE FROM users WHERE id = $1 RETURNING id',
      [req.user.userId]
    );

    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get user's favorite posts (if implementing favorites feature)
router.get('/favorites', auth, async (req, res) => {
  try {
    // This would require a favorites table to be implemented
    res.json({ message: 'Favorites feature not implemented yet' });
  } catch (error) {
    console.error('Get favorites error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get user's recent activity
router.get('/activity', auth, async (req, res) => {
  try {
    const { limit = 10 } = req.query;

    const activity = await pool.query(`
      SELECT 'post_created' as type, p.title, p.created_at, p.id as post_id
      FROM posts p
      WHERE p.user_id = $1
      UNION ALL
      SELECT 'payment_made' as type, po.title, py.created_at, po.id as post_id
      FROM payments py
      JOIN posts po ON py.post_id = po.id
      WHERE py.user_id = $1
      ORDER BY created_at DESC
      LIMIT $2
    `, [req.user.userId, limit]);

    res.json({ activity: activity.rows });
  } catch (error) {
    console.error('Get user activity error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
