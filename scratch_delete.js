const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'trips.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening DB:', err.message);
    process.exit(1);
  }
  console.log('Connected to SQLite.');
  
  db.run('PRAGMA foreign_keys = ON;', (err) => {
    if (err) console.error(err);
    else console.log('Foreign keys enabled.');
    
    // Test selecting
    db.all('SELECT * FROM trips', [], (err, rows) => {
      if (err) {
        console.error(err);
        process.exit(1);
      }
      console.log('Current trips:', rows);
      if (rows.length === 0) {
        console.log('No trips to delete.');
        process.exit(0);
      }
      
      const firstId = rows[0].id.toString(); // convert to string
      console.log(`Attempting to delete trip with ID string: "${firstId}"`);
      
      db.run('DELETE FROM trips WHERE id = ?', [firstId], function(err) {
        if (err) {
          console.error('Delete error:', err.message);
        } else {
          console.log('Delete successful. Changes:', this.changes);
        }
        db.close();
      });
    });
  });
});
