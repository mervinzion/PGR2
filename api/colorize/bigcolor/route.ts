import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

const replicate = new Replicate();
const bigColorModelVersion = "cjwbw/bigcolor:9451bfbf652b21a9bccc741e5c7046540faa5586cfa3aa45abc7dbb46151a4f7";

// Helper to fetch an image and convert it to a Base64 Data URL
async function fetchImageAsDataURL(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch image from ${url}. Status: ${response.status}`);
  }
  const contentType = response.headers.get('content-type') || 'image/png';
  const buffer = await response.arrayBuffer();
  const base64 = Buffer.from(buffer).toString('base64');
  return `data:${contentType};base64,${base64}`;
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.REPLICATE_API_TOKEN) {
      throw new Error('Replicate API token is not configured on the server.');
    }

    const body = await req.json();
    const {
      image, // Base64 Data URL from client
      mode,
      classes
    } = body;

    if (!image) {
      throw new Error('Image is required for colorization.');
    }

    const input = { image, mode, classes };
    console.log("Sending to Replicate (BigColor):", { mode, classes });

    const output = await replicate.run(bigColorModelVersion, { input });

    // --- PROXY IMPLEMENTATION FOR MULTIPLE OUTPUTS ---
    // 1. Validate the output from Replicate
    if (!Array.isArray(output) || output.length === 0 || !output[0].image) {
      console.error("Replicate API Error: Expected an array of objects with image URLs, but received:", output);
      throw new Error("Replicate did not return a valid output format.");
    }

    // 2. Extract all the image URLs
    const imageUrls: string[] = output.map(item => item.image);
    console.log(`Received ${imageUrls.length} image URLs from Replicate. Fetching...`);

    // 3. Fetch all images in parallel and convert them to Base64 Data URLs
    const dataUrls = await Promise.all(imageUrls.map(fetchImageAsDataURL));

    // 4. Return a single JSON response containing all the image data
    return NextResponse.json(dataUrls, { status: 200 });

  } catch (error) {
    console.error('API Error (BigColor):', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    
    return NextResponse.json(
      { error: 'Failed to colorize image.', details: errorMessage },
      { status: 500 }
    );
  }
}