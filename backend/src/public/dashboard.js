// Dashboard client script
let allScreenshots = [];

// Helper: Format file size
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Helper: Relative time formatting
function formatRelativeTime(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Toast helper
function showToast(message) {
  const existing = document.querySelector('.toast-notification');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = 'toast-notification';
  toast.innerHTML = `
    <svg class="meta-icon" style="stroke: var(--accent-color)" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
    <span>${message}</span>
  `;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(20px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// Load and render screenshots
async function fetchScreenshots() {
  const container = document.getElementById('screenshots-container');
  const countBadge = document.getElementById('capture-count');
  const emptyState = document.getElementById('empty-state');
  const loadingState = document.getElementById('loading-state');

  try {
    const res = await fetch('/api/screenshots');
    if (!res.ok) throw new Error('Failed to fetch list.');
    
    allScreenshots = await res.json();
    
    // Hide loading
    if (loadingState) loadingState.remove();

    countBadge.textContent = allScreenshots.length;

    renderGrid(allScreenshots);
  } catch (err) {
    console.error(err);
    if (loadingState) {
      loadingState.innerHTML = `<p style="color: var(--danger-grad)">Failed to load screenshots. Make sure the backend is running.</p>`;
    }
  }
}

function renderGrid(items) {
  const container = document.getElementById('screenshots-container');
  const emptyState = document.getElementById('empty-state');

  // Remove existing cards
  const cards = container.querySelectorAll('.screenshot-card');
  cards.forEach(card => card.remove());

  if (items.length === 0) {
    emptyState.style.display = 'flex';
    return;
  }
  
  emptyState.style.display = 'none';

  items.forEach(shot => {
    const card = document.createElement('div');
    card.className = 'screenshot-card';
    card.id = `card-${shot.id}`;
    
    card.innerHTML = `
      <a href="/s/${shot.id}" class="card-preview-container">
        <img class="card-preview" src="/uploads/${shot.filename}" alt="${shot.title}" loading="lazy">
      </a>
      <div class="card-content">
        <h3 class="card-title" title="${shot.title}">${shot.title}</h3>
        <div class="card-meta">
          <div class="meta-row">
            <svg class="meta-icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            <span>${formatRelativeTime(shot.createdAt)}</span>
          </div>
          <div class="meta-row">
            <svg class="meta-icon" viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
            <span>${shot.width} × ${shot.height} px</span>
          </div>
          <div class="meta-row">
            <svg class="meta-icon" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span>${formatBytes(shot.sizeBytes)}</span>
          </div>
        </div>
        <div class="card-actions">
          <a href="/s/${shot.id}" class="btn btn-secondary">Open</a>
          <button class="btn btn-danger btn-icon" onclick="deleteScreenshot('${shot.id}')" title="Delete">
            <svg class="meta-icon" style="stroke: currentColor" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `;

    container.appendChild(card);
  });
}

// Delete screenshot
async function deleteScreenshot(id) {
  if (!confirm('Are you sure you want to delete this screenshot?')) return;

  try {
    const res = await fetch(`/api/screenshots/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Delete failed.');

    // Remove from UI array
    allScreenshots = allScreenshots.filter(shot => shot.id !== id);
    
    // Update counter
    document.getElementById('capture-count').textContent = allScreenshots.length;
    
    // Animate removal
    const card = document.getElementById(`card-${id}`);
    if (card) {
      card.style.transform = 'scale(0.8)';
      card.style.opacity = '0';
      card.style.transition = 'all 0.3s ease';
      setTimeout(() => {
        card.remove();
        if (allScreenshots.length === 0) {
          document.getElementById('empty-state').style.display = 'flex';
        }
      }, 300);
    }
    
    showToast('Screenshot deleted successfully');
  } catch (err) {
    alert('Failed to delete screenshot: ' + err.message);
  }
}

// Client-side search filter
document.getElementById('search-input').addEventListener('input', (e) => {
  const query = e.target.value.toLowerCase().trim();
  const filtered = allScreenshots.filter(shot => 
    shot.title.toLowerCase().includes(query)
  );
  renderGrid(filtered);
});

// Init
window.addEventListener('DOMContentLoaded', fetchScreenshots);
