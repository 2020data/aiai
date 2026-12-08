// modules/media.module.js
import { APP_CONFIG } from '../config/app.config.js';
import { uploadFileToStorage } from './db.module.js';

export const CURATED_GALLERY_IMAGES = [
  {
    label: '當代建築光影',
    url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80'
  },
  {
    label: '極簡美術館長廊',
    url: 'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1200&q=80'
  },
  {
    label: '古典書架與紙頁',
    url: 'https://images.unsplash.com/photo-1481627834876-b7833e8f5570?auto=format&fit=crop&w=1200&q=80'
  },
  {
    label: '幾何混凝土結構',
    url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80'
  },
  {
    label: '演講廳與舞台光束',
    url: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80'
  },
  {
    label: '溫潤紙張肌理',
    url: 'https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=1200&q=80'
  }
];

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export async function compressImageIfNeeded(
  file,
  { maxWidth = 1600, maxHeight = 1600, quality = 0.82, maxBytes = 800 * 1024 } = {}
) {
  // 非圖片或 GIF 動圖直接回傳原檔
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return { file, resized: false, originalSize: file.size, finalSize: file.size };
  }

  const img = await loadImageElement(file);
  const needsResize = img.width > maxWidth || img.height > maxHeight || file.size > maxBytes;
  if (!needsResize) {
    return { file, resized: false, originalSize: file.size, finalSize: file.size };
  }

  const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
  const targetW = Math.round(img.width * ratio);
  const targetH = Math.round(img.height * ratio);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const outputType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
  const ext = outputType === 'image/webp' ? 'webp' : 'jpg';

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, outputType, quality));
  if (!blob || blob.size >= file.size) {
    return { file, resized: false, originalSize: file.size, finalSize: file.size };
  }

  const baseName = file.name.replace(/\.[^.]+$/, '');
  const compressedFile = new File([blob], `${baseName}.${ext}`, { type: outputType });

  return {
    file: compressedFile,
    resized: true,
    originalSize: file.size,
    finalSize: compressedFile.size,
    dimensions: `${targetW}×${targetH}`
  };
}

export async function uploadImageWithInfo(file, options = {}) {
  const result = await compressImageIfNeeded(file, options);
  const targetFile = result.file;
  let url = '';

  if (APP_CONFIG.IMGBB_API_KEY && APP_CONFIG.IMGBB_API_KEY.trim()) {
    const formData = new FormData();
    formData.append('image', targetFile);
    const res = await fetch(
      `https://api.imgbb.com/1/upload?key=${encodeURIComponent(APP_CONFIG.IMGBB_API_KEY.trim())}`,
      { method: 'POST', body: formData }
    );
    const json = await res.json();
    if (json?.success && json?.data?.url) {
      url = json.data.url;
    } else {
      throw new Error('ImgBB 圖片上傳失敗');
    }
  } else {
    const { publicUrl } = await uploadFileToStorage(targetFile, 'images');
    url = publicUrl;
  }

  return {
    url,
    resized: result.resized,
    originalKB: Math.round(result.originalSize / 1024),
    finalKB: Math.round(result.finalSize / 1024),
    dimensions: result.dimensions || ''
  };
}

export async function uploadImage(file) {
  const { url } = await uploadImageWithInfo(file);
  return url;
}
