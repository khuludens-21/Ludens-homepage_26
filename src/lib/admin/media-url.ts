export function adminImageURL(value: string) {
  const image = "/" + value.replace(/^\//, "");
  return image.startsWith("/assets/admin/")
    ? `/api/admin/media?path=${encodeURIComponent(image)}`
    : image;
}
