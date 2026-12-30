import React, { useState } from "react";

const TYPES = ["image/png", "image/jpeg", "image/webp"];

export default function ImageUpload({ files, onChange }) {
  const [error, setError] = useState("");

  const read = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, data: reader.result });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  async function handlePick(e) {
    const picked = Array.from(e.target.files);
    e.target.value = "";
    if (files.length + picked.length > 3) return setError("You can upload up to 3 images.");
    if (picked.some((f) => !TYPES.includes(f.type) || f.size > 2 * 1024 * 1024))
      return setError("Use PNG, JPG or WEBP, up to 2 MB each.");
    setError("");
    try {
      onChange([...files, ...(await Promise.all(picked.map(read)))]);
    } catch {
      setError("Could not read that image.");
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-navy-900">
        Upload your brand logo or design references (optional)
        <input type="file" multiple accept={TYPES.join(",")} onChange={handlePick} className="mt-1 block text-xs" />
      </label>
      {error && <p className="text-xs text-coralbrand-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {files.map((f, i) => (
          <div key={i} className="text-center">
            <img src={f.data} alt={f.name} className="h-20 w-20 object-contain rounded-lg border border-slate-200" />
            <button type="button" className="text-xs underline" onClick={() => onChange(files.filter((_, n) => n !== i))}>
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
