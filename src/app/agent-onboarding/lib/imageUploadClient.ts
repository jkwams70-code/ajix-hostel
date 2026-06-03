'use client';

const uploadCache = new Map<string, Promise<string>>();

function isDataImageUrl(value: string): boolean {
  return /^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(value);
}

export async function uploadImageIfNeeded(image: string, category: string): Promise<string> {
  const value = image.trim();
  if (!value || !isDataImageUrl(value)) {
    return value;
  }

  const cached = uploadCache.get(value);
  if (cached) {
    return cached;
  }

  const pending = (async () => {
    const response = await fetch('/api/uploads/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: value, category }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok || typeof payload?.data?.url !== 'string') {
      throw new Error(payload?.error || 'Unable to upload image');
    }
    return payload.data.url as string;
  })();

  uploadCache.set(value, pending);
  try {
    return await pending;
  } catch (error) {
    uploadCache.delete(value);
    throw error;
  }
}

export async function uploadImageListIfNeeded(images: string[], category: string): Promise<string[]> {
  if (!Array.isArray(images) || images.length === 0) {
    return [];
  }

  const uploaded = await Promise.all(
    images.map((image) => uploadImageIfNeeded(image, category))
  );
  return Array.from(new Set(uploaded.filter(Boolean)));
}
