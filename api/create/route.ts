import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

const replicate = new Replicate();
const modelName = "google/imagen-4-ultra";

export async function POST(req: NextRequest) {
  try {
    if (!process.env.REPLICATE_API_TOKEN) {
      // This error will be caught by the catch block and returned as JSON
      throw new Error('Replicate API token is not configured on the server.');
    }

    const body = await req.json();
    const {
      prompt,
      imagenAspectRatio: aspect_ratio,
      imagenOutputFormat: output_format = 'jpg', // Default to jpg
      imagenSafety: safety_filter_level
    } = body;

    if (!prompt) {
      throw new Error('Prompt is required');
    }

    const input = { prompt, aspect_ratio, output_format, safety_filter_level };
    console.log("Sending to Replicate:", input);

    // This returns a ReadableStream of the image data
    const imageStream = await replicate.run(modelName, { input });
    
    if (!imageStream) {
      throw new Error("Replicate did not return a stream.");
    }

    console.log("Received stream from Replicate. Piping to client...");

    // Determine the content type for the response header
    const contentType = output_format === 'png' ? 'image/png' : 'image/jpeg';

    // --- FIX IS APPLIED HERE ---
    // We cast the stream to satisfy the NextResponse constructor's type requirements.
    // This is safe because ReadableStream is a valid body type.
    return new NextResponse(imageStream as ReadableStream<any>, {
      status: 200,
      headers: {
        'Content-Type': contentType,
      },
    });

  } catch (error) {
    console.error('API Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    
    // If an error occurs, we must return a JSON response so the frontend can handle it
    return NextResponse.json(
      { error: 'Failed to generate image.', details: errorMessage },
      { status: 500 }
    );
  }
}