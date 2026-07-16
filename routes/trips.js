const express = require('express');
const db = require('../db/db');
const { authenticateToken } = require('./auth');

const router = express.Router();

// GET /trips - Fetch all trips of user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM trips WHERE user_id = $1 ORDER BY start_date ASC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Fetch trips error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /trips - Create new trip
router.post('/', authenticateToken, async (req, res) => {
  const { title, destination, startDate, endDate, coverImage } = req.body;
  
  if (!title || !destination || !startDate || !endDate) {
    return res.status(400).json({ error: 'Title, destination, startDate, and endDate are required' });
  }
  
  try {
    const defaultImage = coverImage || 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=80';
    
    const result = await db.query(
      'INSERT INTO trips (user_id, title, destination, start_date, end_date, cover_image, status) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [req.user.id, title, destination, startDate, endDate, defaultImage, 'upcoming']
    );
    
    const newTrip = result.rows[0];
    
    // Auto-create some default packing items
    const defaultItems = [
      ['Passport', 'Documents'],
      ['Flight Ticket', 'Documents'],
      ['Toothbrush', 'Toiletries'],
      ['Phone Charger', 'Electronics'],
      ['Underwear', 'Clothing'],
      ['Socks', 'Clothing']
    ];
    
    for (const item of defaultItems) {
      await db.query(
        'INSERT INTO packing_list (trip_id, item_name, category, packed) VALUES ($1, $2, $3, $4)',
        [newTrip.id, item[0], item[1], 0]
      );
    }
    
    res.status(201).json(newTrip);
  } catch (err) {
    console.error('Create trip error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /trips/:id - Fetch details of specific trip
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const tripResult = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (tripResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trip not found' });
    }
    
    const trip = tripResult.rows[0];
    
    // Fetch related itineraries
    const itineraryResult = await db.query('SELECT * FROM itineraries WHERE trip_id = $1 ORDER BY day_number ASC', [trip.id]);
    
    // Fetch related packing checklist
    const packingResult = await db.query('SELECT * FROM packing_list WHERE trip_id = $1 ORDER BY id ASC', [trip.id]);
    
    // Fetch related documents
    const docResult = await db.query('SELECT * FROM documents WHERE trip_id = $1 ORDER BY uploaded_at DESC', [trip.id]);
    
    // Fetch related expenses
    const expenseResult = await db.query('SELECT * FROM expenses WHERE trip_id = $1 ORDER BY date DESC', [trip.id]);

    // Fetch related bookings
    const bookingResult = await db.query('SELECT * FROM bookings WHERE trip_id = $1 ORDER BY date ASC', [trip.id]);
    
    res.json({
      ...trip,
      itineraries: itineraryResult.rows,
      packingList: packingResult.rows.map(item => ({
        ...item,
        packed: !!item.packed // SQLite returns 0/1, convert to boolean
      })),
      documents: docResult.rows,
      expenses: expenseResult.rows,
      bookings: bookingResult.rows
    });
  } catch (err) {
    console.error('Fetch trip details error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /trips/:id - Update trip status or information
router.put('/:id', authenticateToken, async (req, res) => {
  const { title, destination, startDate, endDate, coverImage, status } = req.body;
  try {
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    
    const current = check.rows[0];
    const newTitle = title !== undefined ? title : current.title;
    const newDest = destination !== undefined ? destination : current.destination;
    const newStart = startDate !== undefined ? startDate : current.start_date;
    const newEnd = endDate !== undefined ? endDate : current.end_date;
    const newCover = coverImage !== undefined ? coverImage : current.cover_image;
    const newStatus = status !== undefined ? status : current.status;
    
    const result = await db.query(
      'UPDATE trips SET title = $1, destination = $2, start_date = $3, end_date = $4, cover_image = $5, status = $6 WHERE id = $7 RETURNING *',
      [newTitle, newDest, newStart, newEnd, newCover, newStatus, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Update trip error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /trips/:id - Delete trip
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    
    await db.query('DELETE FROM trips WHERE id = $1', [req.params.id]);
    res.json({ message: 'Trip deleted successfully' });
  } catch (err) {
    console.error('Delete trip error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /trips/:id/packing - Add packing list item
router.post('/:id/packing', authenticateToken, async (req, res) => {
  const { itemName, category } = req.body;
  if (!itemName || !category) return res.status(400).json({ error: 'itemName and category are required' });
  
  try {
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    
    const result = await db.query(
      'INSERT INTO packing_list (trip_id, item_name, category, packed) VALUES ($1, $2, $3, $4) RETURNING *',
      [req.params.id, itemName, category, 0]
    );
    res.status(201).json({
      ...result.rows[0],
      packed: false
    });
  } catch (err) {
    console.error('Add packing item error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /trips/:id/packing/:itemId - Check/Uncheck item
router.put('/:id/packing/:itemId', authenticateToken, async (req, res) => {
  const { packed } = req.body;
  if (packed === undefined) return res.status(400).json({ error: 'packed is required' });
  
  try {
    // Verify ownership
    const check = await db.query(
      'SELECT p.* FROM packing_list p JOIN trips t ON p.trip_id = t.id WHERE p.id = $1 AND t.user_id = $2',
      [req.params.itemId, req.user.id]
    );
    if (check.rows.length === 0) return res.status(404).json({ error: 'Packing item not found' });
    
    const val = packed ? 1 : 0;
    const result = await db.query(
      'UPDATE packing_list SET packed = $1 WHERE id = $2 RETURNING *',
      [val, req.params.itemId]
    );
    res.json({
      ...result.rows[0],
      packed: !!result.rows[0].packed
    });
  } catch (err) {
    console.error('Update packing item error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /trips/:id/packing/:itemId - Delete packing item
router.delete('/:id/packing/:itemId', authenticateToken, async (req, res) => {
  try {
    const check = await db.query(
      'SELECT p.* FROM packing_list p JOIN trips t ON p.trip_id = t.id WHERE p.id = $1 AND t.user_id = $2',
      [req.params.itemId, req.user.id]
    );
    if (check.rows.length === 0) return res.status(404).json({ error: 'Packing item not found' });
    
    await db.query('DELETE FROM packing_list WHERE id = $1', [req.params.itemId]);
    res.json({ message: 'Packing item deleted successfully' });
  } catch (err) {
    console.error('Delete packing item error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /trips/:id/documents - Add document metadata
router.post('/:id/documents', authenticateToken, async (req, res) => {
  const { name, type, filePath } = req.body;
  if (!name || !type || !filePath) return res.status(400).json({ error: 'name, type, and filePath are required' });
  
  try {
    const check = await db.query('SELECT * FROM trips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    
    const result = await db.query(
      'INSERT INTO documents (trip_id, name, type, file_path) VALUES ($1, $2, $3, $4) RETURNING *',
      [req.params.id, name, type, filePath]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Add document error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /trips/:id/documents/:docId - Delete document metadata
router.delete('/:id/documents/:docId', authenticateToken, async (req, res) => {
  try {
    const check = await db.query(
      'SELECT d.* FROM documents d JOIN trips t ON d.trip_id = t.id WHERE d.id = $1 AND t.user_id = $2',
      [req.params.docId, req.user.id]
    );
    if (check.rows.length === 0) return res.status(404).json({ error: 'Document not found' });
    
    await db.query('DELETE FROM documents WHERE id = $1', [req.params.docId]);
    res.json({ message: 'Document deleted successfully' });
  } catch (err) {
    console.error('Delete document error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
