// Share page client script
const pathParts = window.location.pathname.split('/');
const screenshotId = pathParts[pathParts.length - 1];

// Helper: Format file size
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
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

async function loadScreenshotDetails() {
  const imgElement = document.getElementById('screenshot-img');
  const loader = document.getElementById('loading-image');
  const titleElement = document.getElementById('screenshot-title');
  const dateElement = document.getElementById('meta-date');
  const dimsElement = document.getElementById('meta-dims');
  const sizeElement = document.getElementById('meta-size');
  const shareUrlInput = document.getElementById('share-url');
  const downloadBtn = document.getElementById('download-btn');

  try {
    const res = await fetch(`/api/screenshots/${screenshotId}`);
    if (!res.ok) {
      if (res.status === 404) throw new Error('Screenshot not found.');
      throw new Error('Failed to retrieve screenshot.');
    }

    const data = await res.json();
    
    // Set title
    titleElement.textContent = data.title;
    document.title = `${data.title} - ScrollShot`;

    // Metadata
    const formattedDate = new Date(data.createdAt).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
    dateElement.textContent = formattedDate;
    dimsElement.textContent = `${data.width} × ${data.height} px`;
    sizeElement.textContent = formatBytes(data.sizeBytes);

    // Share URL
    shareUrlInput.value = window.location.href;

    // Download button href
    downloadBtn.href = `/uploads/${data.filename}`;

    // Load Image
    imgElement.src = `/uploads/${data.filename}`;
    imgElement.onload = () => {
      loader.style.display = 'none';
      imgElement.style.display = 'block';
    };

  } catch (err) {
    console.error(err);
    titleElement.textContent = 'Capture Not Found';
    if (loader) {
      loader.innerHTML = `
        <p style="color: var(--danger-grad); font-weight: 600;">${err.message}</p>
        <p style="margin-top: 1rem; font-size: 0.875rem;">This screenshot may have been deleted or the ID is invalid.</p>
        <a href="/" class="btn btn-primary" style="margin-top: 1.5rem;">Return to Dashboard</a>
      `;
    }
  }
}

// Copy to clipboard
document.getElementById('copy-btn').addEventListener('click', async () => {
  const shareUrlInput = document.getElementById('share-url');
  try {
    await navigator.clipboard.writeText(shareUrlInput.value);
    showToast('Share link copied to clipboard!');
  } catch (err) {
    // Fallback selection copy
    shareUrlInput.select();
    document.execCommand('copy');
    showToast('Share link copied!');
  }
});

// Delete screenshot
document.getElementById('delete-btn').addEventListener('click', async () => {
  if (!confirm('Are you sure you want to delete this screenshot permanently?')) return;

  try {
    const res = await fetch(`/api/screenshots/${screenshotId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete screenshot.');

    showToast('Screenshot deleted. Redirecting...');
    setTimeout(() => {
      window.location.href = '/';
    }, 1000);
  } catch (err) {
    alert(err.message);
  }
});

// Init
window.addEventListener('DOMContentLoaded', loadScreenshotDetails);
