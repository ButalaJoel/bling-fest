import multer from "multer";
import { PHOTO } from "./constants.js";
import { sniffImage } from "./storage.js";
import { ValidationError } from "./validation.js";

// Shared image upload rules (from the vendor application form): memory storage, size/count limits,
// declared type checked first, then the real type from the file's bytes.
export function imageUpload(maxFiles: number, field = "photos") {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: PHOTO.maxBytes, files: maxFiles, fields: 30, fieldSize: 4000, parts: 40 },
    fileFilter: (_req, file, cb) => {
      if (file.fieldname !== field || !(PHOTO.types as readonly string[]).includes(file.mimetype)) return cb(new Error("BAD_FILE_TYPE"));
      cb(null, true);
    },
  });
}

export function assertRealImages(files: Express.Multer.File[], field = "photos") {
  for (const f of files) {
    const real = sniffImage(f.buffer);
    if (!real || real !== f.mimetype) throw new ValidationError(`${f.originalname.slice(0, 60)} isn't a valid JPG, PNG or WebP image.`, field);
  }
}
