import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { sessionRouter } from './routes/sessionRoutes';
import { spatialRouter } from './routes/spatialRoutes';
import { worldRouter } from './routes/worldRoutes';
import { presetRouter } from './routes/presetRoutes';
import { registerDialecticSockets } from './sockets/dialecticHandler';
import { AiWorkerClient } from './services/aiWorkerClient';
import { WorldEngine } from './services/worldEngine';

const app = express();
const server = http.createServer(app);

const PORT = parseInt(process.env.PORT || '5000', 10);
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/synthetica';
const ALLOWED_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// Middleware
app.use(cors({ origin: ALLOWED_ORIGINS, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health Endpoint
app.get('/api/health', async (_req, res) => {
  const mongoStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  const aiWorkerHealthy = await AiWorkerClient.checkHealth();
  const isHealthy = mongoStatus === 'connected' && aiWorkerHealthy;

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'healthy' : 'degraded',
    service: 'Synthetica Express Gateway Orchestrator',
    mongodb: {
      status: mongoStatus,
      database: mongoose.connection.name || 'none',
    },
    ai_worker: {
      status: aiWorkerHealthy ? 'connected' : 'offline',
      url: process.env.AI_WORKER_URL || 'http://localhost:8000',
    },
  });
});

// REST Routes
app.use('/api/sessions', sessionRouter);
app.use('/api/spatial', spatialRouter);
app.use('/api/worlds', worldRouter);
app.use('/api/presets', presetRouter);

// Socket.IO Setup
const io = new SocketIOServer(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
  },
});

registerDialecticSockets(io);
WorldEngine.attachIO(io);
app.set('io', io);

// Connect to MongoDB
async function startServer() {
  try {
    console.log(`[Database] Connecting to MongoDB...`);
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[Database] MongoDB connected successfully to database: ${mongoose.connection.name}`);
  } catch (err: any) {
    console.warn(`[Database] Warning: MongoDB connection failed (${err.message}).`);
    console.warn(`[Database] Running in disconnected state until MongoDB is available or configured in .env.`);
  }

  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 Synthetica Gateway Orchestrator running on port ${PORT}`);
    console.log(`📡 WebSocket endpoint: ws://localhost:${PORT}`);
    console.log(`🌐 Health API: http://localhost:${PORT}/api/health`);
    console.log(`=======================================================`);
  });
}

// Process safety & graceful shutdown on fatal errors
process.on('unhandledRejection', (reason, promise) => {
  console.warn('[Server] Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', async (err) => {
  console.error('[Server] Fatal Uncaught Exception — shutting down:', err);
  const forceExitTimer = setTimeout(() => {
    process.exit(1);
  }, 5000);
  forceExitTimer.unref();

  try {
    server.close();
    await mongoose.disconnect();
  } catch (closeErr) {
    console.error('[Server] Error during graceful shutdown:', closeErr);
  } finally {
    process.exit(1);
  }
});

startServer();
