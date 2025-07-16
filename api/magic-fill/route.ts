import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

const replicate = new Replicate();
const modelName = "black-forest-labs/flux-kontext-pro";

export async function POST(req: NextRequest) {
  try {
    if (!process.env.REPLICATE_API_TOKEN) {
      throw new Error('Replicate API token is not configured on the server.');
    }

    const body = await req.json();
    const {
      prompt,
      image: input_image, // Frontend sends 'image', model expects 'input_image'
      aspectRatio: aspect_ratio,
      outputFormat: output_format,
      seed,
      promptUpsampling: prompt_upsampling,
      safetyTolerance: safety_tolerance
    } = body;

    if (!prompt) {
      throw new Error('Prompt is required.');
    }
    if (!input_image) {
      throw new Error('Input image is required.');
    }

    // Construct the input object for Replicate, handling the optional seed
    const input: any = {
      prompt,
      input_image,
      aspect_ratio,
      output_format,
      prompt_upsampling,
      safety_tolerance,
    };
    
    // Replicate expects the seed to be a number, not an empty string
    const parsedSeed = parseInt(seed, 10);
    if (!isNaN(parsedSeed)) {
      input.seed = parsedSeed;
    }

    console.log("Sending to Replicate (Magic Fill):", { ...input, input_image: '...data_url...' });

    // This model's output is a URI, but the replicate.run() helper resolves it to a ReadableStream
    const imageStream = await replicate.run(modelName, { input });
    
    if (!imageStream) {
      throw new Error("Replicate did not return a stream for Magic Fill.");
    }

    console.log("Received stream from Replicate. Piping to client...");

    const contentType = output_format === 'png' ? 'image/png' : 'image/jpeg';

    // Pipe the image data stream directly to the client
    return new NextResponse(imageStream as ReadableStream<any>, {
      status: 200,
      headers: {
        'Content-Type': contentType,
      },
    });

  } catch (error) {
    console.error('API Error (Magic Fill):', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    
    return NextResponse.json(
      { error: 'Failed to apply Magic Fill.', details: errorMessage },
      { status: 500 }
    );
  }
}