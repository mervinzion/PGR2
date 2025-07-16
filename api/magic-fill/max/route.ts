import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

const replicate = new Replicate();
// Use the 'max' model for the 'fast' version of Magic Fill
const modelName = "black-forest-labs/flux-kontext-max";

export async function POST(req: NextRequest) {
  try {
    if (!process.env.REPLICATE_API_TOKEN) {
      throw new Error('Replicate API token is not configured on the server.');
    }

    const body = await req.json();
    const {
      prompt,
      image: input_image,
      aspectRatio: aspect_ratio,
      outputFormat: output_format,
      seed,
      promptUpsampling: prompt_upsampling,
      safetyTolerance: safety_tolerance
    } = body;

    if (!prompt) throw new Error('Prompt is required.');
    if (!input_image) throw new Error('Input image is required.');

    const input: any = {
      prompt,
      input_image,
      aspect_ratio,
      output_format,
      prompt_upsampling,
      safety_tolerance,
    };
    
    const parsedSeed = parseInt(seed, 10);
    if (!isNaN(parsedSeed)) {
      input.seed = parsedSeed;
    }

    console.log("Sending to Replicate (Magic Fill - Fast):", { ...input, input_image: '...data_url...' });

    const imageStream = await replicate.run(modelName, { input });
    
    if (!imageStream) {
      throw new Error("Replicate did not return a stream for Magic Fill (Fast).");
    }

    console.log("Received stream from Replicate. Piping to client...");

    const contentType = output_format === 'png' ? 'image/png' : 'image/jpeg';

    return new NextResponse(imageStream as ReadableStream<any>, {
      status: 200,
      headers: {
        'Content-Type': contentType,
      },
    });

  } catch (error) {
    console.error('API Error (Magic Fill - Fast):', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    
    return NextResponse.json(
      { error: 'Failed to apply Magic Fill (Fast).', details: errorMessage },
      { status: 500 }
    );
  }
}