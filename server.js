const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const { router: authRouter } = require('./routes/auth');
const tripsRouter = require('./routes/trips');
const itineraryRouter = require('./routes/itinerary');
const trackerRouter = require('./routes/tracker');
const bookingsRouter = require('./routes/bookings');
const feedbackRouter = require('./routes/feedback');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS
app.use(cors({
  origin: '*', // Allow all origins for local deployment ease
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static assets from uploads if they exist
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth', authRouter);
app.use('/api/trips', tripsRouter);
app.use('/api/itinerary', itineraryRouter);
app.use('/api/tracker', trackerRouter);
app.use('/api/bookings', bookingsRouter);
app.use('/api/feedback', feedbackRouter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    database: require('./db/db').getDbType()
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err.stack);
  res.status(500).json({ error: 'Internal server error occurred.' });
});

// Start listening
app.listen(PORT, () => {
  console.log(`==================================================`);
  console.log(`Trip Planner Backend running on port ${PORT}`);
  console.log(`API URL: http://localhost:${PORT}`);
  console.log(`==================================================`);
});
