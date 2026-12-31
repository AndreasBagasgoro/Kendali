export type Envelope =
  | { success: true; data: unknown }
  | { success: false; error: { code: string; message: string } };

/** `null` bila bukan balasan dari API kita, misalnya halaman dari server perantara. */
export function parseEnvelope(text: string): Envelope | null {
  try {
    const value = JSON.parse(text);
    return typeof value?.success === 'boolean' ? value : null;
  } catch {
    return null;
  }
}
