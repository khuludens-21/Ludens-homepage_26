import sharp from "sharp";
import { AdminError } from "./admin-model.mjs";

export async function prepareAdminImage(buffer) {
  if (buffer.length > 3 * 1024 * 1024)
    throw new AdminError("이미지는 3MB 이하로 올려주세요.", 413);
  const jpeg = buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const png = buffer
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp =
    buffer.subarray(0, 4).toString() === "RIFF" &&
    buffer.subarray(8, 12).toString() === "WEBP";
  if (!jpeg && !png && !webp)
    throw new AdminError("실제 JPG, PNG, WebP 이미지 파일만 올릴 수 있습니다.");
  let result;
  try {
    result = await sharp(buffer, {
      limitInputPixels: 24000000,
      animated: false,
    })
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new AdminError(
      "이미지를 읽지 못했습니다. 해상도가 2,400만 화소 이하인지 확인하세요.",
    );
  }
  if (result.data.length > 900000)
    throw new AdminError("이미지를 조금 줄여서 다시 올려주세요.", 413);
  return result;
}

// Publish derivatives together with the original and the responsive manifest.
// UUID source paths make these immutable, including when a photo is replaced.
export async function prepareAdminVariants(buffer, image) {
  const { width, height } = await sharp(buffer).metadata();
  const variants = [];
  const files = {};
  for (const targetWidth of [400, 800]) {
    if (width <= targetWidth) continue;
    const result = await sharp(buffer)
      .resize({ width: targetWidth, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer({ resolveWithObject: true });
    const src = image.replace(/\.webp$/, `-${targetWidth}.webp`);
    variants.push({
      src,
      width: result.info.width,
      height: result.info.height,
    });
    files["public" + src] = {
      content: result.data.toString("base64"),
      encoding: "base64",
    };
  }
  variants.push({ src: image, width, height });
  return { variants, files };
}
