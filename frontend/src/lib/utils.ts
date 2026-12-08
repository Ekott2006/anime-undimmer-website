import videoImg from "~/assets/video.jpg"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function localPathToUrl(
  localPath: string,
  origin: string = typeof window !== "undefined" ? window.location.origin : "",
) {

  if (/^https?:\/\//i.test(localPath)) {
    return localPath;
  }

  const normalized = localPath
    .replace(/^file:\/\/\/+/i, "")
    .replace(/\\/g, "/");

  const parts = normalized.split(/\/backend\//i);
  if (parts.length < 2) {
    return videoImg;
  }

  // Take the path after "backend/" (e.g. "output/foo.jpg" or "uploads/bar.mkv")
  const subPath = parts.slice(1).join("/backend/").replace(/^\/+/, "");
  if (!subPath) {
    return videoImg;
  }

  const encodedSubPath = subPath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  const cleanOrigin = origin.replace(/\/+$/, "");
  return cleanOrigin ? `${cleanOrigin}/${encodedSubPath}` : `/${encodedSubPath}`;
}