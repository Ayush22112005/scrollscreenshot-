import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;
const app = express();

// Enable CORS so the chrome extension can access the APIs
app.use(cors());

// Support parsing large base64 screenshot uploads
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Paths
const UPLOADS_DIR = path.join(__dirname, '../uploads');
const DB_FILE = path.join(__dirname, '../db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// Initialize folder structure and DB file
async function init() {
  try {
    if (!existsSync(UPLOADS_DIR)) {
      await fs.mkdir(UPLOADS_DIR, { recursive: true });
    }
    if (!existsSync(DB_FILE)) {
      await fs.writeFile(DB_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
  } catch (error) {
    console.error('Initialization error:', error);
  }
}
await init();

// Helper to read database
async function getDb(): Promise<any[]> {
  try {
    const data = await fs.readFile(DB_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    return [];
  }
}

// Helper to write database
async function saveDb(data: any[]): Promise<void> {
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

// Interface for Screenshot Metadata
interface Screenshot {
  id: string;
  filename: string;
  width: number;
  height: number;
  createdAt: string;
  sizeBytes: number;
  title: string;
  url: string;
}

// ─── API Routes ────────────────────────────────────────────────────────────

// 1. Upload screenshot
app.post('/api/screenshots', async (req, res) => {
  try {
    const { imageData, width, height, title } = req.body;

    if (!imageData || typeof imageData !== 'string') {
       res.status(400).json({ error: 'Missing or invalid imageData.' });
       return;
    }

    // Expecting data:image/png;base64,...
    const matches = imageData.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
       res.status(400).json({ error: 'Invalid base64 image data format.' });
       return;
    }

    const imageBuffer = Buffer.from(matches[2], 'base64');
    const id = uuidv4();
    const filename = `${id}.png`;
    const filepath = path.join(UPLOADS_DIR, filename);

    // Save image to files system
    await fs.writeFile(filepath, imageBuffer);

    // Create database entry
    const screenshot: Screenshot = {
      id,
      filename,
      width: Number(width) || 0,
      height: Number(height) || 0,
      createdAt: new Date().toISOString(),
      sizeBytes: imageBuffer.length,
      title: title || 'Untitled Screenshot',
      url: `http://localhost:${PORT}/s/${id}`
    };

    const db = await getDb();
    db.push(screenshot);
    await saveDb(db);

    res.status(201).json(screenshot);
  } catch (err: any) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message || 'Failed to save screenshot.' });
  }
});

// 2. List all screenshots
app.get('/api/screenshots', async (req, res) => {
  try {
    const db = await getDb();
    // Return sorted by creation date desc
    const sorted = [...db].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(sorted);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve screenshots.' });
  }
});

// 3. Get single screenshot metadata
app.get('/api/screenshots/:id', async (req, res) => {
  try {
    const db = await getDb();
    const screenshot = db.find(s => s.id === req.params.id);
    if (!screenshot) {
       res.status(404).json({ error: 'Screenshot not found.' });
       return;
    }
    res.json(screenshot);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve screenshot details.' });
  }
});

// 4. Delete screenshot
app.delete('/api/screenshots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const db = await getDb();
    const itemIndex = db.findIndex(s => s.id === id);

    if (itemIndex === -1) {
       res.status(404).json({ error: 'Screenshot not found.' });
       return;
    }

    const screenshot = db[itemIndex];
    const filepath = path.join(UPLOADS_DIR, screenshot.filename);

    // Delete image file if it exists
    try {
      await fs.unlink(filepath);
    } catch (err) {
      console.warn(`File already deleted or missing: ${filepath}`);
    }

    // Remove from DB
    db.splice(itemIndex, 1);
    await saveDb(db);

    res.json({ success: true, message: 'Screenshot deleted.' });
  } catch (err: any) {
     res.status(500).json({ error: 'Failed to delete screenshot.' });
  }
});

// ─── Static Files & Frontend Routing ───────────────────────────────────────

// Serve raw uploads
app.use('/uploads', express.static(UPLOADS_DIR));

// Serve general static assets
app.use(express.static(PUBLIC_DIR));

// Individual screenshot page route
app.get('/s/:id', async (req, res) => {
  // Direct requests to share.html
  res.sendFile(path.join(PUBLIC_DIR, 'share.html'));
});

// Fallback all other routes to public index.html (SPA Dashboard)
app.get('*', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`================================================`);
  console.log(`Scroll Screenshot Backend running at:`);
  console.log(`👉 http://localhost:${PORT}`);
  console.log(`================================================`);
});
