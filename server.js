const express = require('express');
const path = require('path');
require('./db');

const app = express();
const port = 3000;

app.use(express.static(path.join(__dirname, 'public')));

app.listen(port, '127.0.0.1', () => {
  console.log(`Invoice Payment Tracker is running at http://127.0.0.1:${port}`);
});
