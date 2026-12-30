"use client";

import { useState } from "react";
import { MAX_DIGITAL_BYTES } from "@/lib/upload-types";

/**
 * Upload field for the downloadable file of a digital product. Files go to
 * private storage (not publicly reachable); customers get them through a
 * signed link once their order is paid.
 */
export function FileUploadField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const isPending = progress !== null;
  const isPrivate = value.startsWith("private:");
  const isExternal = /^https?:\/\//i.test(value);

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);

    if (file.size > MAX_DIGITAL_BYTES) {
      setError("File is too large (max 500 MB).");
      return;
    }

    const formData = new FormData();
    formData.set("file", file);

    // XHR rather than fetch so we can show upload progress for big files.
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload-digital");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) setProgress(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = () => {
      setProgress(null);
      try {
        const res = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && res.url) {
          onChange(res.url);
          setFileName(file.name);
        } else {
          setError(res.error ?? "Upload failed — please try again.");
        }
      } catch {
        setError(
          xhr.status === 413
            ? "File is too large for the server. Ask your host to raise the upload limit."
            : "Upload failed — please try again."
        );
      }
    };
    xhr.onerror = () => {
      setProgress(null);
      setError("Upload failed — check your connection and try again.");
    };
    setProgress(0);
    xhr.send(formData);
  }

  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-navy-900">{label}</label>
      <div className="flex flex-wrap items-center gap-2">
        <label className="shrink-0 cursor-pointer rounded-full bg-navy-900 px-3 py-1.5 text-xs font-semibold text-cream-50">
          {isPending ? `Uploading… ${progress}%` : value ? "Replace file" : "Upload file"}
          <input type="file" onChange={onFileChange} disabled={isPending} className="hidden" />
        </label>
        {value && !isPending && (
          <span className="text-xs text-navy-800/70">
            {isPrivate || value.startsWith("/uploads/")
              ? `✓ ${fileName ?? "File uploaded"} — customers can download it after payment`
              : isExternal
                ? `External link: ${value}`
                : value}
          </span>
        )}
        {value && !isPending && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setFileName(null);
            }}
            className="text-xs font-semibold text-red-500 hover:text-red-600"
          >
            Remove
          </button>
        )}
      </div>
      {!value && !isPending && (
        <p className="mt-1 text-xs text-navy-800/50">
          PDF, EPUB, ZIP, audio, etc. Or{" "}
          <button
            type="button"
            onClick={() => {
              const link = window.prompt("Paste an external download link (https://…)");
              if (link && /^https?:\/\//i.test(link.trim())) onChange(link.trim());
            }}
            className="font-semibold text-gold-600 hover:underline"
          >
            use an external link
          </button>
          .
        </p>
      )}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}
