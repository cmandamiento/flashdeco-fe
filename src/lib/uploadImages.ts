import { API_BASE_URL } from "@/lib/config";
import { getAuthHeaders } from "@/lib/auth";

/** Sube imágenes (o PDF) al backend y devuelve sus URLs públicas en el mismo orden. */
export async function uploadImageFiles(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    const formData = new FormData();
    formData.append("file", file);
    const uploadRes = await fetch(`${API_BASE_URL}/upload`, {
      method: "POST",
      headers: getAuthHeaders(),
      credentials: "omit",
      body: formData,
    });
    if (!uploadRes.ok) {
      const data = await uploadRes.json().catch(() => null);
      throw new Error(data?.detail || "No se pudo subir un archivo.");
    }
    const { url } = await uploadRes.json();
    urls.push(url);
  }
  return urls;
}
