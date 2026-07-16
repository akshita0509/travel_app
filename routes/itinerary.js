const express = require('express');
const db = require('../db/db');
const { authenticateToken } = require('./auth');

const router = express.Router();

// Mock Travel Knowledge Base for curated popular destinations
const curations = {
  tokyo: {
    culture: [
      { time: '09:00 AM', title: 'Sensō-ji Temple', desc: 'Explore Tokyo\'s oldest and most iconic Buddhist temple in Asakusa.', cost: 0 },
      { time: '01:30 PM', title: 'Meiji Jingu Shrine', desc: 'Walk through the tranquil forested pathways leading to this grand Shinto shrine.', cost: 0 },
      { time: '04:00 PM', title: 'Edo-Tokyo Museum', desc: 'Learn about the fascinating history and evolution of Tokyo from the Edo period.', cost: 600 }
    ],
    food: [
      { time: '07:30 AM', title: 'Tsukiji Outer Market', desc: 'Sample fresh sushi, tamagoyaki (sweet omelet), and local seafood street food.', cost: 1500 },
      { time: '12:00 PM', title: 'Ramen Street in Tokyo Station', desc: 'Indulge in a steaming bowl of Michelin-recommended ramen.', cost: 1200 },
      { time: '07:00 PM', title: 'Memory Lane (Omoide Yokocho)', desc: 'Enjoy yakitori skewers in a nostalgic, narrow alleyway in Shinjuku.', cost: 2500 }
    ],
    adventure: [
      { time: '10:00 AM', title: 'Shibuya Crossing & Hachiko', desc: 'Experience the world\'s busiest pedestrian intersection and explore Shibuya.', cost: 0 },
      { time: '02:00 PM', title: 'Shinjuku Gyoen National Garden', desc: 'Walk around the massive park, featuring English, French, and Japanese traditional gardens.', cost: 500 },
      { time: '06:00 PM', title: 'Shibuya Sky Observatory', desc: 'Take in breathtaking 360-degree open-air views of the Tokyo skyline from 229m high.', cost: 2200 }
    ]
  },
  paris: {
    culture: [
      { time: '09:00 AM', title: 'Louvre Museum Tour', desc: 'Behold the Mona Lisa, Venus de Milo, and thousands of masterpiece paintings.', cost: 2200 },
      { time: '02:00 PM', title: 'Cathédrale Notre-Dame', desc: 'View the stunning Gothic architecture from the outside and stroll along the Seine River.', cost: 0 },
      { time: '04:30 PM', title: 'Musée d\'Orsay', desc: 'Explore the world\'s largest collection of impressionist and post-impressionist art.', cost: 1600 }
    ],
    food: [
      { time: '09:00 AM', title: 'Bakery Crawl in Montmartre', desc: 'Pick up fresh croissants, pain au chocolat, and baguettes from artisan boulangeries.', cost: 800 },
      { time: '01:00 PM', title: 'Le Marais Bistro Lunch', desc: 'Enjoy classic French onion soup, beef bourguignon, or savory galettes.', cost: 2500 },
      { time: '07:30 PM', title: 'Seine River Dinner Cruise', desc: 'Savor a multi-course gourmet meal while passing illuminated Parisian monuments.', cost: 8500 }
    ],
    adventure: [
      { time: '10:00 AM', title: 'Eiffel Tower Summit', desc: 'Climb or lift to the top deck of Paris\' landmark for spectacular city views.', cost: 2900 },
      { time: '02:30 PM', title: 'Arc de Triomphe & Champs-Élysées', desc: 'Walk down the famous avenue and climb the Arc for a stellar view of the star-patterned avenues.', cost: 1300 },
      { time: '06:00 PM', title: 'Montmartre Steps Climb', desc: 'Hike up to the Sacré-Cœur Basilica for sunset views overlooking the entire city.', cost: 0 }
    ]
  }
};

const defaultActivities = {
  culture: [
    { name: 'Historical Walking Tour', desc: 'Join a local guide to learn the heritage, legends, and architectural milestones of the city.', costFactor: 15 },
    { name: 'National Arts Gallery', desc: 'Browse the classic and contemporary galleries representing the region\'s finest visual works.', costFactor: 10 },
    { name: 'Old Town Quarter Exploration', desc: 'Meander through cobblestone streets, antique stores, and historic landmarks.', costFactor: 0 },
    { name: 'Traditional Music Performance', desc: 'Attend an evening concert featuring instruments and folklore native to the area.', costFactor: 30 }
  ],
  food: [
    { name: 'Local Food Tasting Market', desc: 'Sample the spices, snacks, and seasonal items curated by resident vendors.', costFactor: 20 },
    { name: 'Hands-on Cooking Masterclass', desc: 'Prepare authentic dishes under the guidance of a professional regional chef.', costFactor: 50 },
    { name: 'Neighborhood Coffee & Bakery Hop', desc: 'Visit historic roasteries and family-run bakeries for pastries and coffee.', costFactor: 8 },
    { name: 'Sunset Dine-out', desc: 'Eat at a rooftop establishment serving traditional food made with organic local produce.', costFactor: 35 }
  ],
  adventure: [
    { name: 'Scenic Viewpoint Hike', desc: 'Trek up a prominent trail leading to panoramic lookouts of the metropolis or landscape.', costFactor: 5 },
    { name: 'Zip-line & Eco-Canopy Excursion', desc: 'Fly through the treetops and experience the wilderness from high above.', costFactor: 45 },
    { name: 'Electric Bike Sightseeing', desc: 'Cover the major points of interest quickly and easily on a guided electric bicycle tour.', costFactor: 25 },
    { name: 'Kayaking or Water Tour', desc: 'Paddle along scenic rivers, coasts, or channels to witness the skyline from the water.', costFactor: 30 }
  ]
};

// POST /api/itinerary/generate - Generates detailed itinerary
router.post('/generate', authenticateToken, async (req, res) => {
  const { tripId, destination, days, budgetLevel, style } = req.body;
  
  if (!destination || !days) {
    return res.status(400).json({ error: 'Destination and duration (days) are required.' });
  }
  
  try {
    const totalDays = parseInt(days) || 3;
    const destClean = destination.toLowerCase().trim();
    const activeStyle = style || 'culture'; // culture, food, adventure
    const multiplier = budgetLevel === 'luxury' ? 2.5 : budgetLevel === 'mid' ? 1.2 : 0.6;
    
    let matchedCityKey = null;
    if (destClean.includes('tokyo') || destClean.includes('japan')) matchedCityKey = 'tokyo';
    else if (destClean.includes('paris') || destClean.includes('france')) matchedCityKey = 'paris';
    
    const itineraryDays = [];
    
    for (let day = 1; day <= totalDays; day++) {
      let dayActivities = [];
      
      if (matchedCityKey && curations[matchedCityKey] && curations[matchedCityKey][activeStyle]) {
        // Use curated activities for this day (cycle if days exceed curation length)
        const styleList = curations[matchedCityKey][activeStyle];
        dayActivities = styleList.map((act, index) => {
          // Add variations for different days
          const actIndex = (index + (day - 1)) % styleList.length;
          const original = styleList[actIndex];
          return {
            time: original.time,
            title: `Day ${day}: ${original.title}`,
            desc: original.desc,
            cost: Math.round(original.cost * multiplier)
          };
        });
      } else {
        // Generate dynamic itinerary using general templates
        const actsPool = defaultActivities[activeStyle] || defaultActivities.culture;
        
        // Pick 3 activities for the day
        const times = ['09:30 AM', '02:00 PM', '07:30 PM'];
        for (let i = 0; i < 3; i++) {
          const poolIndex = (i + (day - 1) * 3) % actsPool.length;
          const template = actsPool[poolIndex];
          dayActivities.push({
            time: times[i],
            title: `${template.name} in ${destination}`,
            desc: template.desc,
            cost: Math.round(template.costFactor * multiplier * (i + 1) * 10)
          });
        }
      }
      
      itineraryDays.push({
        dayNumber: day,
        activities: dayActivities,
        notes: `Enjoy your ${activeStyle} day in ${destination}! Keep hydrated and check local transit schedules.`
      });
    }
    
    // Save to database if tripId is provided
    if (tripId) {
      // First, remove existing itinerary days for this trip to avoid duplication
      await db.query('DELETE FROM itineraries WHERE trip_id = $1', [tripId]);
      
      // Save new ones
      for (const dayData of itineraryDays) {
        await db.query(
          'INSERT INTO itineraries (trip_id, day_number, activities, notes) VALUES ($1, $2, $3, $4)',
          [tripId, dayData.dayNumber, JSON.stringify(dayData.activities), dayData.notes]
        );
      }
    }
    
    res.json({
      destination,
      days: totalDays,
      budgetLevel,
      style: activeStyle,
      itineraries: itineraryDays
    });
  } catch (err) {
    console.error('Itinerary generation error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/itinerary/:id - Update specific itinerary day activities
router.put('/:id', authenticateToken, async (req, res) => {
  const { activities, notes } = req.body;
  if (!activities) return res.status(400).json({ error: 'activities array is required' });

  try {
    // Verify ownership of the trip connected to this itinerary day
    const check = await db.query(
      'SELECT i.* FROM itineraries i JOIN trips t ON i.trip_id = t.id WHERE i.id = $1 AND t.user_id = $2',
      [req.params.id, req.user.id]
    );
    if (check.rows.length === 0) return res.status(404).json({ error: 'Itinerary day not found' });

    const newActivities = typeof activities === 'string' ? activities : JSON.stringify(activities);
    const newNotes = notes !== undefined ? notes : check.rows[0].notes;

    const result = await db.query(
      'UPDATE itineraries SET activities = $1, notes = $2 WHERE id = $3 RETURNING *',
      [newActivities, newNotes, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Update itinerary error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
