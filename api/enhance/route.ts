import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

// Initialize the Replicate client
const replicate = new Replicate();

// Define the specific model and version to use
const gfpganModel = "xinntao/gfpgan:6129309904ce4debfde78de5c209bce0022af40e197e132f08be8ccce3050393";

export async function POST(req: NextRequest) {
  try {
    // 1. Authorization Check
    if (!process.env.REPLICATE_API_TOKEN) {
      throw new Error('The REPLICATE_API_TOKEN environment variable is not set.');
    }

    // 2. Parse Input
    const body = await req.json();
    const {
      image: img,             // The source image as a Base64 data URL
      scale,                  // The desired rescaling factor
      gfpganVersion: version  // Map frontend's 'gfpganVersion' to API's 'version'
    } = body;

    // 3. Validation
    if (!img) {
      return NextResponse.json(
        { error: 'Input image is required.', details: 'The "image" field was missing from the request.' },
        { status: 400 }
      );
    }

    // 4. API Call
    const input = { img, scale, version };
    console.log("Calling Replicate GFPGAN with input:", { scale, version });

    // --- FIX APPLIED HERE ---
    // The 'gfpgan' model returns a direct stream, not a URL.
    // We handle it exactly like the 'imagen' model.
    const imageStream = await replicate.run(gfpganModel, { input });

    if (!imageStream) {
        throw new Error("Replicate did not return a stream for the enhanced image.");
    }
    
    console.log("Received stream from Replicate. Piping to client...");

    // 5. Stream Response directly to the client
    return new NextResponse(imageStream as ReadableStream<any>, {
      status: 200,
      headers: {
        'Content-Type': 'image/png', // GFPGAN outputs PNG images.
      },
    });

  } catch (error) {
    // 6. Error Handling
    console.error('Enhance API Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    
    return NextResponse.json(
      { error: 'Failed to enhance the image.', details: errorMessage },
      { status: 500 }
    );
  }
}