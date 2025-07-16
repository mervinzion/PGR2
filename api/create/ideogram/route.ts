import { NextRequest, NextResponse } from 'next/server';
import Replicate from 'replicate';

const replicate = new Replicate();
const modelName = "ideogram-ai/ideogram-v3-balanced";

export async function POST(req: NextRequest) {
  try {
    if (!process.env.REPLICATE_API_TOKEN) {
      throw new Error('Replicate API token is not configured on the server.');
    }

    const body = await req.json();
    const {
      prompt,
      ideogramAspectRatio: aspect_ratio,
      resolution,
      styleType: style_type,
      magicPrompt: magic_prompt_option,
      seed,
      styleReferenceImages: style_reference_images,
    } = body;

    if (!prompt) {
      throw new Error('Prompt is required');
    }

    const input: any = {
      prompt,
      aspect_ratio,
      style_type,
      magic_prompt_option,
      style_reference_images
    };

    if (resolution && resolution !== "None") {
      input.resolution = resolution;
    }
    if (seed) {
      const parsedSeed = parseInt(seed, 10);
      if (!isNaN(parsedSeed)) {
        input.seed = parsedSeed;
      }
    }

    console.log("Sending to Replicate (Ideogram):", input);

    // --- NEW, SIMPLIFIED STREAMING LOGIC ---
    // The output is the image data stream itself, just like with Imagen-4
    const imageStream = await replicate.run(modelName, { input });

    if (!imageStream) {
      throw new Error("Replicate (Ideogram) did not return a stream.");
    }

    console.log("Received stream from Replicate (Ideogram). Piping to client...");

    // The Ideogram model primarily outputs PNGs
    const contentType = 'image/png';

    // Return a new response, streaming the body directly from Replicate's response
    // Cast to ReadableStream<any> to satisfy TypeScript
    return new NextResponse(imageStream as ReadableStream<any>, {
      status: 200,
      headers: {
        'Content-Type': contentType,
      },
    });

  } catch (error) {
    console.error('API Error (Ideogram):', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    return NextResponse.json(
      { error: 'Failed to generate image.', details: errorMessage },
      { status: 500 }
    );
  }
}