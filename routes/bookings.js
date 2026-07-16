const express = require('express');
const db = require('../db/db');
const { authenticateToken } = require('./auth');

const router = express.Router();

// GET /api/bookings/:tripId - Get bookings for a trip
router.get('/:tripId', authenticateToken, async (req, res) => {
  try {
    // Verify ownership of the trip
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.tripId, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });

    const result = await db.query('SELECT * FROM bookings WHERE trip_id = $1 ORDER BY date ASC', [req.params.tripId]);
    res.json(result.rows);
  } catch (err) {
    console.error('Fetch bookings error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/bookings/:tripId - Add a booking
router.post('/:tripId', authenticateToken, async (req, res) => {
  const { type, provider, details, price, date, status, confirmationNumber } = req.body;
  if (!type || !provider || price === undefined || !date) {
    return res.status(400).json({ error: 'Type, provider, price, and date are required' });
  }

  try {
    // Verify ownership of the trip
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.tripId, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });

    const result = await db.query(
      'INSERT INTO bookings (trip_id, type, provider, details, price, date, status, confirmation_number) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
      [
        req.params.tripId,
        type,
        provider,
        details || '',
        parseFloat(price),
        date,
        status || 'Pending',
        confirmationNumber || ''
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Add booking error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/bookings/:tripId/:bookingId - Update booking
router.put('/:tripId/:bookingId', authenticateToken, async (req, res) => {
  const { type, provider, details, price, date, status, confirmationNumber } = req.body;

  try {
    // Verify ownership of the trip
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.tripId, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });

    // Fetch existing booking
    const bookingCheck = await db.query('SELECT * FROM bookings WHERE id = $1 AND trip_id = $2', [req.params.bookingId, req.params.tripId]);
    if (bookingCheck.rows.length === 0) return res.status(404).json({ error: 'Booking not found' });

    const curr = bookingCheck.rows[0];
    const finalType = type !== undefined ? type : curr.type;
    const finalProvider = provider !== undefined ? provider : curr.provider;
    const finalDetails = details !== undefined ? details : curr.details;
    const finalPrice = price !== undefined ? parseFloat(price) : curr.price;
    const finalDate = date !== undefined ? date : curr.date;
    const finalStatus = status !== undefined ? status : curr.status;
    const finalConf = confirmationNumber !== undefined ? confirmationNumber : curr.confirmation_number;

    const result = await db.query(
      'UPDATE bookings SET type = $1, provider = $2, details = $3, price = $4, date = $5, status = $6, confirmation_number = $7 WHERE id = $8 RETURNING *',
      [finalType, finalProvider, finalDetails, finalPrice, finalDate, finalStatus, finalConf, req.params.bookingId]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Update booking error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/bookings/:tripId/:bookingId - Delete booking
router.delete('/:tripId/:bookingId', authenticateToken, async (req, res) => {
  try {
    // Verify ownership of the trip
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.tripId, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });

    const bookingCheck = await db.query('SELECT * FROM bookings WHERE id = $1 AND trip_id = $2', [req.params.bookingId, req.params.tripId]);
    if (bookingCheck.rows.length === 0) return res.status(404).json({ error: 'Booking not found' });

    await db.query('DELETE FROM bookings WHERE id = $1', [req.params.bookingId]);
    res.json({ message: 'Booking deleted successfully' });
  } catch (err) {
    console.error('Delete booking error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
