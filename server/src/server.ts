import { app } from './app.js';
import { env } from './config/env.js';

const PORT = env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`🚀 HealthMonitor API Server running on port ${PORT} in ${env.NODE_ENV} mode`);
  console.log(`📡 Health check available at http://localhost:${PORT}/api/health`);
});

// Graceful shutdown handling
const shutdown = () => {
  console.log('🛑 Shutting down server gracefully...');
  server.close(() => {
    console.log('✅ HTTP server closed.');
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
