import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

// Initialize the Replicate client
const replicate = new Replicate();

// The specific version of the DDColor model we'll be using
const ddColorModelVersion = "piddnad/ddcolor:ca494ba129e44e45f661d6ece83c4c98a9a7c774309beca01429b58fce8aa695";

export async function POST(req: NextRequest) {
  try {
    // Check for the Replicate API token on the server
    if (!process.env.REPLICATE_API_TOKEN) {
      throw new Error('Replicate API token is not configured on the server.');
    }

    // Parse the incoming request body
    const body = await req.json();
    const { 
      image, // This will be a Base64 Data URL from the client
      model_size = 'large' // Default to 'large' if not provided
    } = body;

    // Validate that an image was provided
    if (!image) {
      throw new Error('Image is required for colorization.');
    }

    // Prepare the input for the Replicate model
    const input = {
      image,
      model_size,
    };

    console.log("Sending to Replicate (DDColor):", { model_size });

    // --- FIX APPLIED HERE ---
    // This model directly returns the image data as a stream, not a URL.
    // We get the stream directly from the replicate.run() call.
    const imageStream = await replicate.run(ddColorModelVersion, { input });

    // Validate that the output is a ReadableStream, as now expected.
    if (!(imageStream instanceof ReadableStream)) {
      console.error("Replicate API Error: Expected a ReadableStream but received:", imageStream);
      throw new Error("Replicate did not return a valid image stream.");
    }
    
    console.log("Received stream from Replicate. Piping to client...");

    // Stream the raw image data directly back to the client.
    // This perfectly fits the proxy pattern, abstracting the backend behavior.
    return new NextResponse(imageStream, {
      status: 200,
      headers: {
        'Content-Type': 'image/png', // DDColor outputs PNG
      },
    });

  } catch (error) {
    console.error('API Error (Colorize):', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    
    // Return a JSON error response to the client
    return NextResponse.json(
      { error: 'Failed to colorize image.', details: errorMessage },
      { status: 500 }
    );
  }
}