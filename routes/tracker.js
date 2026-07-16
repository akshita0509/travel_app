const express = require('express');
const db = require('../db/db');
const { authenticateToken } = require('./auth');

const router = express.Router();

// GET /trips/:id/expenses - Fetch expenses for trip
router.get('/:id/expenses', authenticateToken, async (req, res) => {
  try {
    // Verify ownership of the trip
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    
    const result = await db.query('SELECT * FROM expenses WHERE trip_id = $1 ORDER BY date DESC', [req.params.id]);
    res.json(result.rows);
  } catch (err) {
    console.error('Fetch expenses error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /trips/:id/expenses - Add an expense to trip
router.post('/:id/expenses', authenticateToken, async (req, res) => {
  const { description, amount, currency, category, date } = req.body;
  if (!description || !amount || !currency || !category || !date) {
    return res.status(400).json({ error: 'Description, amount, currency, category, and date are required' });
  }
  
  try {
    // Verify ownership of the trip
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    
    const result = await db.query(
      'INSERT INTO expenses (trip_id, description, amount, currency, category, date) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [req.params.id, description, parseFloat(amount), currency, category, date]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Add expense error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /trips/:id/expenses/:expenseId - Remove expense
router.delete('/:id/expenses/:expenseId', authenticateToken, async (req, res) => {
  try {
    // Verify ownership via trip
    const check = await db.query(
      'SELECT e.* FROM expenses e JOIN trips t ON e.trip_id = t.id WHERE e.id = $1 AND t.user_id = $2',
      [req.params.expenseId, req.user.id]
    );
    if (check.rows.length === 0) return res.status(404).json({ error: 'Expense not found' });
    
    await db.query('DELETE FROM expenses WHERE id = $1', [req.params.expenseId]);
    res.json({ message: 'Expense deleted successfully' });
  } catch (err) {
    console.error('Delete expense error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /trips/:id/budget-summary - Fetch aggregated expense charts data
router.get('/:id/budget-summary', authenticateToken, async (req, res) => {
  try {
    // Verify ownership
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    
    const trip = check.rows[0];
    
    // Fetch sum per category
    const categoryResult = await db.query(
      'SELECT category, SUM(amount) as total FROM expenses WHERE trip_id = $1 GROUP BY category',
      [req.params.id]
    );
    
    // Fetch total sum
    const totalResult = await db.query(
      'SELECT SUM(amount) as total FROM expenses WHERE trip_id = $1',
      [req.params.id]
    );
    
    const totalSpent = totalResult.rows[0].total || 0;
    
    res.json({
      tripId: trip.id,
      totalSpent,
      categories: categoryResult.rows
    });
  } catch (err) {
    console.error('Budget summary error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
