import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

// Initialize the Replicate client
const replicate = new Replicate();

// --- FIX APPLIED HERE ---
// Remove the specific version hash. Replicate will now use the latest default version.
const modelName = "flux-kontext-apps/restore-image";

export async function POST(req: NextRequest) {
  try {
    // 1. Authorization Check
    if (!process.env.REPLICATE_API_TOKEN) {
      throw new Error('The REPLICATE_API_TOKEN environment variable is not set.');
    }

    // 2. Parse Input from the client request
    const body = await req.json();
    const {
      image: input_image,        // The source image as a Base64 data URL
      outputFormat: output_format,
      safetyTolerance: safety_tolerance,
      seed
    } = body;

    // 3. Validation
    if (!input_image) {
      return NextResponse.json(
        { error: 'Input image is required.', details: 'The "image" field was missing from the request.' },
        { status: 400 }
      );
    }
    
    // 4. Prepare API Payload
    const seedInt = seed && /^\d+$/.test(seed) ? parseInt(seed, 10) : undefined;

    const input = {
      input_image,
      output_format,
      safety_tolerance,
      seed: seedInt
    };
    
    console.log("Calling Replicate Flux Restore with input:", { output_format, safety_tolerance, seed: seedInt });

    // 5. API Call - This model returns a direct stream of the image data
    const imageStream = await replicate.run(modelName, { input });

    if (!imageStream) {
        throw new Error("Replicate did not return a stream for the restored image.");
    }
    
    console.log("Received stream from Replicate. Piping to client...");

    // 6. Stream Response directly to the client
    const contentType = output_format === 'png' ? 'image/png' : 'image/jpeg';
    
    return new NextResponse(imageStream as ReadableStream<any>, {
      status: 200,
      headers: {
        'Content-Type': contentType,
      },
    });

  } catch (error) {
    // 7. Error Handling
    console.error('Flux Restore API Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    
    return NextResponse.json(
      { error: 'Failed to restore the image.', details: errorMessage },
      { status: 500 }
    );
  }
}