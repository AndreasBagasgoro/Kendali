// Dijalankan oleh Vercel (lihat vercel.json). Isinya ada di src/vercel.ts.
// Ditetapkan di sini supaya server online tidak pernah berjalan dalam mode pengembangan.
process.env.NODE_ENV = 'production';

module.exports = require('../dist/vercel.js').default;
