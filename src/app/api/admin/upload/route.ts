import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { processUploadedImage } from "@/lib/image-processing";

export async function POST(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const formData = await request.formData();
    const files = formData.getAll("files");

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: "No image files provided. Expected form field 'files' (multiple)." },
        { status: 400 }
      );
    }

    const uploadedImages: { galleryUrl: string; thumbnailUrl: string; fullUrl: string }[] = [];

    for (const file of files) {
      if (!(file instanceof File)) {
        continue;
      }

      console.log("=== MULTI IMAGE UPLOAD START ===");
      console.log("File name:", file.name);
      console.log("File size:", file.size);
      console.log("File type:", file.type);

      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        return NextResponse.json(
          { error: `File ${file.name} is too large. Maximum size is 5MB` },
          { status: 400 }
        );
      }

      const { galleryUrl, thumbnailUrl } = await processUploadedImage(file);

      uploadedImages.push({
        galleryUrl,
        thumbnailUrl,
        fullUrl: galleryUrl, // Use gallery URL as the main image URL
      });

      console.log("Gallery URL:", galleryUrl);
      console.log("Thumbnail URL:", thumbnailUrl);
    }

    console.log("=== MULTI IMAGE UPLOAD SUCCESS ===");
    console.log("Uploaded", uploadedImages.length, "images");

    return NextResponse.json(
      { images: uploadedImages },
      { status: 201 }
    );
  } catch (err) {
    console.error("================================");
    console.error("MULTI IMAGE UPLOAD ERROR");
    console.error(err);
    console.error(
      err instanceof Error ? err.stack : "No stack trace available"
    );
    console.error("================================");

    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}

// Enable multipart form data for file uploads
export const config = {
  api: {
    bodyParser: false,
  },
};