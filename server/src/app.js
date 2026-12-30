const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const pinoHttp = require('pino-http');
const prisma = require('../config/prisma');

const app = express();

// Trust the single Nginx reverse proxy hop (accurate client IP & HTTPS cookies)
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost',
    credentials: true,
  })
);
app.use(cookieParser());
app.use(pinoHttp());
app.use(express.json({ limit: '1mb' }));

// Health check for Docker, Nginx, CI/CD, and Prometheus
app.get('/api/v1/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      success: true,
      status: 'ok',
      database: 'connected',
    });
  } catch (_err) {
    return res.status(503).json({
      success: false,
      status: 'error',
      database: 'disconnected',
    });
  }
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Centralized error handler (never leaks stack traces in production)
app.use((err, _req, res, _next) => {
  const status = Number.isInteger(err.statusCode || err.status)
    ? err.statusCode || err.status
    : 500;
  const isDevOrTest =
    process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

  res.status(status).json({
    success: false,
    message: status >= 500 && !isDevOrTest ? 'Internal server error' : err.message || 'Request failed',
  });
});

module.exports = app;
