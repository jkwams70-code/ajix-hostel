import { isImageDataUrl, saveImageDataUrl } from './uploadStore';

export async function normalizeImageValue(
  value: string,
  category: string
): Promise<string> {
  const normalized = value.trim();
  if (!normalized || !isImageDataUrl(normalized)) {
    return normalized;
  }

  const saved = await saveImageDataUrl({
    dataUrl: normalized,
    category,
  });
  return saved?.urlPath || normalized;
}

export async function normalizeImageArray(
  values: string[],
  category: string
): Promise<string[]> {
  if (!Array.isArray(values) || values.length === 0) {
    return [];
  }

  const normalized = await Promise.all(
    values.map((value) => normalizeImageValue(value, category))
  );
  return Array.from(new Set(normalized.filter(Boolean)));
}
