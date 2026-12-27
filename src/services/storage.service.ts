export const storageService = {
  // Uploads go through the server, which holds the storage key.
  async uploadImage(file: File): Promise<string> {
    const body = new FormData();
    body.append("file", file);

    const res = await fetch("/api/admin/uploads", { method: "POST", body });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new Error(json?.message || "Failed to upload image");
    }

    return json.data.url;
  },
};
