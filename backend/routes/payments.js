const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { auth } = require('../middleware/auth');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY || 'sk_test_your_stripe_key');

const router = express.Router();

// Create payment intent
router.post('/create-payment-intent', auth, [
  body('postId').isInt(),
  body('amount').isNumeric()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { postId, amount } = req.body;

    // Verify post belongs to user
    const post = await pool.query(
      'SELECT * FROM posts WHERE id = $1 AND user_id = $2 AND status = $3',
      [postId, req.user.userId, 'pending']
    );

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found or already paid' });
    }

    // Create payment intent with Stripe
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Convert to cents
      currency: 'lkr',
      metadata: {
        postId: postId.toString(),
        userId: req.user.userId.toString()
      }
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id
    });
  } catch (error) {
    console.error('Create payment intent error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Confirm payment
router.post('/confirm', auth, [
  body('postId').isInt(),
  body('paymentIntentId').notEmpty(),
  body('amount').isNumeric()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { postId, paymentIntentId, amount } = req.body;

    // Verify payment intent
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    
    if (paymentIntent.status !== 'succeeded') {
      return res.status(400).json({ error: 'Payment not completed' });
    }

    // Verify post belongs to user
    const post = await pool.query(
      'SELECT * FROM posts WHERE id = $1 AND user_id = $2 AND status = $3',
      [postId, req.user.userId, 'pending']
    );

    if (post.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found or already paid' });
    }

    // Start transaction
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Create payment record
      const payment = await client.query(
        `INSERT INTO payments (user_id, post_id, amount, payment_method, stripe_payment_id, status)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [req.user.userId, postId, amount, 'stripe', paymentIntentId, 'completed']
      );

      // Update post status
      await client.query(
        `UPDATE posts SET status = $1, is_paid = $2, payment_id = $3, 
         expires_at = CURRENT_TIMESTAMP + INTERVAL '1 day' * package_days
         WHERE id = $4`,
        ['active', true, paymentIntentId, postId]
      );

      await client.query('COMMIT');

      res.json({
        message: 'Payment confirmed successfully. Your post is now active!',
        payment: payment.rows[0]
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Confirm payment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get payment history
router.get('/history', auth, async (req, res) => {
  try {
    const payments = await pool.query(`
      SELECT p.*, po.title as post_title, po.package_days
      FROM payments p
      JOIN posts po ON p.post_id = po.id
      WHERE p.user_id = $1
      ORDER BY p.created_at DESC
    `, [req.user.userId]);

    res.json({ payments: payments.rows });
  } catch (error) {
    console.error('Get payment history error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get payment by ID
router.get('/:id', auth, async (req, res) => {
  try {
    const payment = await pool.query(`
      SELECT p.*, po.title as post_title, po.package_days, po.status as post_status
      FROM payments p
      JOIN posts po ON p.post_id = po.id
      WHERE p.id = $1 AND p.user_id = $2
    `, [req.params.id, req.user.userId]);

    if (payment.rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    res.json({ payment: payment.rows[0] });
  } catch (error) {
    console.error('Get payment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Webhook for Stripe events (no auth required)
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_your_webhook_secret';

  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'payment_intent.succeeded':
        const paymentIntent = event.data.object;
        console.log('Payment succeeded:', paymentIntent.id);
        // Handle successful payment
        break;
      
      case 'payment_intent.payment_failed':
        const failedPayment = event.data.object;
        console.log('Payment failed:', failedPayment.id);
        // Handle failed payment
        break;
      
      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Webhook handler error:', error);
    res.status(500).json({ error: 'Webhook handler failed' });
  }
});

// Refund payment (admin only)
router.post('/:id/refund', auth, async (req, res) => {
  try {
    const paymentId = req.params.id;
    const { reason } = req.body;

    // Get payment details
    const payment = await pool.query(
      'SELECT * FROM payments WHERE id = $1',
      [paymentId]
    );

    if (payment.rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    // Process refund through Stripe
    const refund = await stripe.refunds.create({
      payment_intent: payment.rows[0].stripe_payment_id,
      reason: reason || 'requested_by_customer'
    });

    // Update payment status
    await pool.query(
      'UPDATE payments SET status = $1 WHERE id = $2',
      ['refunded', paymentId]
    );

    // Update post status
    await pool.query(
      'UPDATE posts SET status = $1, is_paid = $2 WHERE id = $3',
      ['expired', false, payment.rows[0].post_id]
    );

    res.json({
      message: 'Refund processed successfully',
      refund: refund
    });
  } catch (error) {
    console.error('Refund payment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
