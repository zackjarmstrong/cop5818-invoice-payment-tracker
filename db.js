const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const filename = process.env.DB_FILE || path.join(__dirname, 'invoice-payment-tracker.db');
const db = new Database(filename);

db.pragma('foreign_keys = ON');
db.transaction(() => {
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
})();

module.exports = db;
