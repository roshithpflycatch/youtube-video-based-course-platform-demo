// Dev-server proxy: the Angular app calls /api/... and we forward to the Spring Boot API.
// Point it elsewhere with API_URL=http://host:port npm start
module.exports = {
  '/api': {
    target: process.env.API_URL || 'http://localhost:8081',
    secure: false,
  },
};
