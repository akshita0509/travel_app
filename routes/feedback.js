const express = require('express');
const db = require('../db/db');
const { authenticateToken } = require('./auth');

const router = express.Router();

// GET /api/feedback - List all feedbacks for current user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM feedback WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Fetch feedback error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/feedback - Submit new feedback
router.post('/', authenticateToken, async (req, res) => {
  const { rating, category, comment } = req.body;
  if (rating === undefined || !category || !comment) {
    return res.status(400).json({ error: 'Rating, category, and comment are required' });
  }

  try {
    const result = await db.query(
      'INSERT INTO feedback (user_id, rating, category, comment) VALUES ($1, $2, $3, $4) RETURNING *',
      [req.user.id, parseInt(rating), category, comment]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Submit feedback error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
