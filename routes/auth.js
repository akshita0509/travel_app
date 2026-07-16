const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'trip-planner-super-secret-key-12345';

// Authenticate middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.status(401).json({ error: 'Access denied. No token provided.' });
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token.' });
    req.user = user;
    next();
  });
};

// POST /register
router.post('/register', async (req, res) => {
  const { email, password, fullName } = req.body;
  
  if (!email || !password || !fullName) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  
  try {
    // Check if user exists
    const userCheck = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userCheck.rows.length > 0) {
      return res.status(400).json({ error: 'Email already registered' });
    }
    
    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);
    
    // Default preferences
    const defaultPreferences = JSON.stringify({
      currency: 'USD',
      theme: 'dark'
    });
    
    const defaultAvatar = `https://images.unsplash.com/photo-${1500000000000 + Math.floor(Math.random() * 999999)}?auto=format&fit=crop&w=150&h=150`;
    
    // Insert user
    const insertResult = await db.query(
      'INSERT INTO users (email, password_hash, full_name, avatar_url, preferences) VALUES ($1, $2, $3, $4, $5) RETURNING id, email, full_name',
      [email, hash, fullName, defaultAvatar, defaultPreferences]
    );
    
    const newUser = insertResult.rows[0];
    
    // Generate JWT
    const token = jwt.sign({ id: newUser.id, email: newUser.email }, JWT_SECRET, { expiresIn: '7d' });
    
    res.status(201).json({
      token,
      user: {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.full_name || fullName,
        avatarUrl: defaultAvatar
      }
    });
  } catch (err) {
    console.error('Registration error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  
  try {
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }
    
    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }
    
    // Generate JWT
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    
    let preferences = {};
    try {
      preferences = JSON.parse(user.preferences || '{}');
    } catch (e) {
      preferences = { currency: 'USD', theme: 'dark' };
    }
    
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        avatarUrl: user.avatar_url,
        preferences
      }
    });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /me
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const result = await db.query('SELECT id, email, full_name, avatar_url, preferences FROM users WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const user = result.rows[0];
    let preferences = {};
    try {
      preferences = JSON.parse(user.preferences || '{}');
    } catch (e) {
      preferences = { currency: 'USD', theme: 'dark' };
    }
    
    res.json({
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      avatarUrl: user.avatar_url,
      preferences
    });
  } catch (err) {
    console.error('Profile fetch error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /me/preferences
router.put('/me/preferences', authenticateToken, async (req, res) => {
  const { preferences } = req.body;
  
  if (!preferences) {
    return res.status(400).json({ error: 'Preferences are required' });
  }
  
  try {
    const prefStr = JSON.stringify(preferences);
    await db.query('UPDATE users SET preferences = $1 WHERE id = $2', [prefStr, req.user.id]);
    res.json({ message: 'Preferences updated successfully', preferences });
  } catch (err) {
    console.error('Preferences update error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = {
  router,
  authenticateToken
};
