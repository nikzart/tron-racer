import { Router, Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GameConfig } from '../config/GameConfig';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = Router();

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'tron-admin-2024';

// Basic Auth middleware
function basicAuth(req: Request, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;

  if (!auth || !auth.startsWith('Basic ')) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Tron Admin Panel"');
    res.status(401).send('Authentication required');
    return;
  }

  const credentials = Buffer.from(auth.slice(6), 'base64').toString();
  const [username, password] = credentials.split(':');

  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    next();
  } else {
    res.setHeader('WWW-Authenticate', 'Basic realm="Tron Admin Panel"');
    res.status(401).send('Invalid credentials');
  }
}

// Apply auth to all admin routes
router.use(basicAuth);

// Serve admin panel
router.get('/', (_req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '../../public/admin.html'));
});

// Get current config
router.get('/config', (_req: Request, res: Response) => {
  const config = GameConfig.getInstance().getConfig();
  res.json(config);
});

// Get default config
router.get('/config/defaults', (_req: Request, res: Response) => {
  const defaults = GameConfig.getInstance().getDefaults();
  res.json(defaults);
});

// Update config
router.post('/config', (req: Request, res: Response) => {
  const updates = req.body;
  const newConfig = GameConfig.getInstance().updateConfig(updates);
  res.json(newConfig);
});

// Reset to defaults
router.post('/config/reset', (_req: Request, res: Response) => {
  const config = GameConfig.getInstance().resetToDefaults();
  res.json(config);
});

export default router;
