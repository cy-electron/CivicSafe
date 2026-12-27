import "server-only";
import sharp from "sharp";
export async function prepare(file: File) {
  const input = Buffer.from(await file.arrayBuffer());
  if (file.type === "video/mp4") {
    if (
      input.toString("ascii", 4, 8) !== "ftyp" ||
      !input.includes(Buffer.from("moov")) ||
      !input.includes(Buffer.from("mdat")) ||
      !input.includes(Buffer.from("vide"))
    )
      throw Error();
    return { bytes: input, type: "video/mp4", ext: "mp4" };
  }
  const image = sharp(input, { limitInputPixels: 40000000 });
  const { format } = await image.metadata();
  if (
    !["jpeg", "png", "webp"].includes(format ?? "") ||
    !file.type.startsWith("image/")
  )
    throw Error();
  return {
    bytes: await image
      .rotate()
      .resize({
        width: 2000,
        height: 2000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85 })
      .toBuffer(),
    type: "image/jpeg",
    ext: "jpg",
  };
}
