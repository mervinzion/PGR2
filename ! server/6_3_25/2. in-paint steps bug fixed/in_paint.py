from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict
import torch
import numpy as np
import cv2
from PIL import Image, ImageOps
import base64
import io
import os
import gc
import sys
import math
from loguru import logger
from enum import Enum
from pathlib import Path

# Import diffusers components with expanded scheduler options
from diffusers import (
    StableDiffusionInpaintPipeline,
    StableDiffusionXLInpaintPipeline,
    UniPCMultistepScheduler,
    PNDMScheduler,
    DDIMScheduler,
)
from segment_anything import sam_model_registry, SamPredictor

# Define base paths
BASE_PATH = Path("D:/1.magic_eraiser/server/app/models")
SDXL_PATH = os.path.join(BASE_PATH, "models--stabilityai--stable-diffusion-xl-base-1.0/snapshots/462165984030d82259a11f4367a4eed129e94a7b")

# Enhanced model configurations with local paths and optimized strength values
MODEL_CONFIGS = {
    "sdxl": {
        "model_path": SDXL_PATH,
        "pipeline": StableDiffusionXLInpaintPipeline,
        "params": {
            "guidance_scale": 8.5,
            "num_inference_steps": 30,
            "strength": 0.7,  # Optimized for localized editing
        },
    },
    "realistic_vision": {
        "model_path": str(BASE_PATH / "Realistic_Vision_V5.1-inpainting.safetensors"),
        "pipeline": StableDiffusionInpaintPipeline,
        "params": {
            "guidance_scale": 9.0,
            "num_inference_steps": 30,
            "strength": 0.65,  # Optimized for localized editing
        },
    },
    "deliberate": {
        "model_path": str(BASE_PATH / "Deliberate_v2-inpainting.safetensors"),
        "pipeline": StableDiffusionInpaintPipeline,
        "params": {
            "guidance_scale": 9.0,
            "num_inference_steps": 30,
            "strength": 0.65,  # Optimized for localized editing
        },
    },
}

class ModelType(str, Enum):
    SDXL = "sdxl"
    REALISTIC_VISION = "realistic_vision"
    DELIBERATE = "deliberate"
    SAM = "sam"

# Global model storage
models = {model_type: None for model_type in ModelType}

# Configure logging
logger.remove()
logger.add(
    sys.stdout,
    colorize=True,
    format=" {time:YYYY-MM-DD HH:mm:ss}  |  {level}  |  {name} : {function} : {line}  -  {message} ",
    level="DEBUG",
)
logger.add("inpaint_debug.log", rotation="500 MB", level="DEBUG")

# FastAPI app
app = FastAPI(title="Enhanced Inpainting API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

class Point(BaseModel):
    x: float
    y: float

class SamRequest(BaseModel):
    points: List[Dict[str, float]]
    image: str

class InpaintRequest(BaseModel):
    model_type: str
    prompt: str
    negative_prompt: Optional[str] = ""
    steps: Optional[int] = None
    guidance_scale: Optional[float] = None
    # Note: strength is no longer accepted from frontend, using model-specific values
    seed: Optional[int] = None
    image: str
    mask: str

def improve_mask_for_inpainting(mask_array, model_type="standard", dilate_kernel_size=5):
    """
    Improves mask quality for better inpainting results.
    Minimal dilation to keep changes strictly within the masked area.
    """
    # Much smaller dilation to keep changes confined
    if model_type == "realistic_vision":
        dilate_kernel_size = 3  # Minimal dilation
    elif model_type == "sdxl": 
        dilate_kernel_size = 3  # Minimal dilation
    else:
        dilate_kernel_size = 2  # Minimal dilation

    # Convert to proper format if needed
    if isinstance(mask_array, Image.Image):
        mask_array = np.array(mask_array)

    # Handle different channel formats
    if len(mask_array.shape) > 2:
        if mask_array.shape[2] == 4:
            mask_array = mask_array[:, :, -1]
        elif mask_array.shape[2] == 3:
            mask_array = np.mean(mask_array, axis=2)

    # Lower threshold (100 instead of 180) to ensure masked areas are included
    mask_array = (mask_array > 100).astype(np.uint8) * 255
    
    # Log mask coverage
    coverage = np.sum(mask_array > 0) / (mask_array.shape[0] * mask_array.shape[1])
    logger.info(f"Mask coverage before dilation: {coverage * 100:.2f}%")
    
    # Apply minimal dilation
    kernel = np.ones((dilate_kernel_size, dilate_kernel_size), np.uint8)
    dilated_mask = cv2.dilate(mask_array, kernel)
    
    # Skip Gaussian blur to maintain crisp mask edges
    refined_mask = dilated_mask
    
    # Log final coverage
    final_coverage = np.sum(refined_mask > 0) / (refined_mask.shape[0] * refined_mask.shape[1])
    logger.info(f"Mask coverage after processing: {final_coverage * 100:.2f}%")

    return Image.fromarray(refined_mask)

def load_sam_model():
    """Load SAM model with memory optimization"""
    try:
        device = "cuda" if torch.cuda.is_available() else "cpu"
        sam_checkpoint = str(BASE_PATH / "sam_vit_l_0b3195.pth")
        model_type = "vit_l"
        
        sam = sam_model_registry[model_type](checkpoint=sam_checkpoint)
        sam.to(device=device)
        if device == "cuda":
            sam = sam.half()  # Use half precision for GPU
        predictor = SamPredictor(sam)
        logger.info("SAM model loaded successfully")
        return predictor
    except Exception as e:
        logger.error(f"Error loading SAM model: {e}")
        return None

def load_model(model_type: str):
    """Load inpainting model with optimized settings"""
    try:
        if model_type == "sam":
            return load_sam_model()

        if model_type not in MODEL_CONFIGS:
            logger.error(f"Model type {model_type} not found. Available models: {list(MODEL_CONFIGS.keys())}")
            raise ValueError(f"Model type {model_type} not found in MODEL_CONFIGS. Available models: {list(MODEL_CONFIGS.keys())}")

        config = MODEL_CONFIGS[model_type]
        device = "cuda" if torch.cuda.is_available() else "cpu"
        dtype = torch.float16 if device == "cuda" else torch.float32

        # Load model based on type
        if model_type in ["deliberate", "realistic_vision"]:
            # Get model path from config
            model_path = config["model_path"]
            logger.info(f"Loading {model_type} model from {model_path}")
            
            # Check if file exists
            if not Path(model_path).exists():
                logger.error(f"Model file not found: {model_path}")
                # List available files for debugging
                files = list(BASE_PATH.glob("*.safetensors"))
                file_names = [f.name for f in files]
                logger.error(f"Available safetensors files: {file_names}")
                raise FileNotFoundError(f"Model file not found: {model_path}. Available files: {file_names}")
            
            try:
                pipe = StableDiffusionInpaintPipeline.from_single_file(
                    pretrained_model_link_or_path=model_path,
                    torch_dtype=dtype,
                    load_safety_checker=False
                )
                logger.info(f"Successfully loaded {model_type} model from single file")
            except Exception as e:
                logger.error(f"Error loading {model_type} from single file: {str(e)}")
                raise ValueError(f"Failed to load {model_type} model: {str(e)}")
            
        elif model_type == "sdxl":
            logger.info(f"Loading SDXL from {config['model_path']}")
            pipe = StableDiffusionXLInpaintPipeline.from_pretrained(
                config['model_path'],
                torch_dtype=dtype,
                safety_checker=None,
                use_safetensors=True,
            )

        # Use PNDM scheduler which respects step count more reliably
        if hasattr(pipe, "scheduler"):
            # Save original scheduler class for reference
            original_scheduler_class = pipe.scheduler.__class__
            logger.info(f"Original scheduler: {original_scheduler_class.__name__}")
            
            try:
                # Try to use PNDM scheduler which respects step counts
                pipe.scheduler = PNDMScheduler.from_config(
                    pipe.scheduler.config,
                    skip_prk_steps=True,
                    set_alpha_to_one=False
                )
                logger.info("Using PNDM scheduler")
            except Exception as e:
                logger.warning(f"Failed to use PNDM scheduler: {e}, falling back to DDIM")
                try:
                    # If PNDM fails, try DDIM as a fallback
                    pipe.scheduler = DDIMScheduler.from_config(pipe.scheduler.config)
                    logger.info("Using DDIM scheduler")
                except Exception as e2:
                    logger.error(f"Failed to use DDIM scheduler: {e2}, keeping original")
                    # Keep original if both fail

        if device == "cuda":
            pipe = pipe.to(device)
            pipe.enable_model_cpu_offload()
            pipe.enable_vae_slicing()

            if hasattr(pipe, "enable_xformers_memory_efficient_attention"):
                pipe.enable_xformers_memory_efficient_attention()

        logger.info(f"{model_type} model loaded successfully with scheduler {pipe.scheduler.__class__.__name__}")
        return pipe

    except Exception as e:
        logger.error(f"Error loading {model_type} model: {e}")
        logger.exception("Full traceback:")
        return None

def unload_all_models():
    """Unload all models and clear GPU memory"""
    for model_name, model in models.items():
        if model is not None:
            if hasattr(model, "to"):
                model.to("cpu")
            del model
            models[model_name] = None

    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.ipc_collect()

    gc.collect()
    logger.info("All models unloaded")

def ensure_model_loaded(model_type: str):
    """Ensure only the requested model is loaded"""
    if models[model_type] is not None:
        return True

    logger.info(f"Loading {model_type} model")
    unload_all_models()
    models[model_type] = load_model(model_type)
    return models[model_type] is not None

def base64_to_image(base64_str: str) -> Image.Image:
    """Convert base64 string to PIL Image"""
    try:
        if "base64," in base64_str:
            base64_str = base64_str.split("base64,")[1]
        image_bytes = base64.b64decode(base64_str)
        image = Image.open(io.BytesIO(image_bytes))
        if image.mode in ['RGBA', 'LA']:
            background = Image.new('RGB', image.size, 'WHITE')
            background.paste(image, mask=image.split()[-1])
            image = background
        elif image.mode != 'RGB':
            image = image.convert('RGB')
        return image
    except Exception as e:
        logger.error(f"Error decoding base64 image: {e}")
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")

def image_to_base64(image: Image.Image) -> str:
    """Convert PIL Image to base64 string"""
    buffered = io.BytesIO()
    image.save(buffered, format="PNG")
    return base64.b64encode(buffered.getvalue()).decode()

def invert_mask(mask_image: Image.Image) -> Image.Image:
    """Invert a mask image (black becomes white and vice versa)"""
    if mask_image.mode != 'L':
        mask_image = mask_image.convert('L')
    return ImageOps.invert(mask_image)

def preprocess_image(image: np.ndarray, max_size: int = 1024) -> np.ndarray:
    """Preprocess image for SAM"""
    if len(image.shape) == 3 and image.shape[2] == 4:
        image = image[..., :3]
    
    if len(image.shape) == 3 and image.shape[2] == 3:
        image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    
    h, w = image.shape[:2]
    scale = min(max_size / max(h, w), 1.0)
    
    if scale < 1.0:
        new_h = int(h * scale)
        new_w = int(w * scale)
        image = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_LINEAR)
    
    if image.dtype != np.uint8:
        image = (image * 255).clip(0, 255).astype(np.uint8)
    
    return image

@app.post("/api/sam")
async def generate_sam_mask(request: SamRequest):
    """Generate mask using SAM with improved processing"""
    try:
        # Normalize SAM to lowercase for consistency
        sam_type = ModelType.SAM.lower()
        
        if not ensure_model_loaded(sam_type):
            raise HTTPException(status_code=500, detail="Failed to load SAM model")
        
        # Process image
        image = base64_to_image(request.image)
        image_np = np.array(image)
        processed_image = preprocess_image(image_np)
        
        # Set image in predictor
        try:
            models[sam_type].set_image(processed_image)
        except Exception as e:
            logger.error(f"Error setting image in SAM: {e}")
            raise HTTPException(status_code=500, detail=str(e))
        
        # Process points
        h, w = processed_image.shape[:2]
        point_coords = []
        for p in request.points:
            x = p["x"] * w
            y = p["y"] * h
            point_coords.append([x, y])
        
        point_coords = np.array(point_coords)
        point_labels = np.ones(len(point_coords))
        
        # Generate mask with improved processing
        masks, scores, _ = models[sam_type].predict(
            point_coords=point_coords,
            point_labels=point_labels,
            multimask_output=True
        )
        
        if masks is None or len(masks) == 0:
            raise HTTPException(status_code=500, detail="No mask generated")
        
        # Get best mask and improve it
        best_mask = masks[np.argmax(scores)]
        mask_image = Image.fromarray((best_mask * 255).astype(np.uint8))
        
        if mask_image.size != image.size:
            mask_image = mask_image.resize(image.size, Image.NEAREST)
        
        # Return mask without inversion - client will handle this
        return {"mask": image_to_base64(mask_image)}
        
    except Exception as e:
        logger.error(f"Error in SAM mask generation: {e}")
        logger.exception("Full traceback:")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/inpaint")
async def inpaint_image(request: InpaintRequest):
    """Inpaint image with enhanced processing for localized editing"""
    try:
        # Normalize model type to lowercase for consistent matching
        model_type = request.model_type.lower()
        
        logger.info(f"Inpainting request received: model={model_type}, steps={request.steps}, guidance_scale={request.guidance_scale}")
        
        if not ensure_model_loaded(model_type):
            raise HTTPException(status_code=500, detail=f"Failed to load {model_type} model")
        
        # Process input images
        image = base64_to_image(request.image)
        mask = base64_to_image(request.mask)
        
        # Improve mask quality
        improved_mask = improve_mask_for_inpainting(
            mask, 
            model_type=model_type
        )
        
        # Set up parameters based on model type with optimized strength values
        if model_type == "realistic_vision":
            strength_value = MODEL_CONFIGS["realistic_vision"]["params"]["strength"]
            base_params = {
                "num_inference_steps": 30,
                "guidance_scale": 9.0,
                "strength": strength_value
            }
        elif model_type == "sdxl":
            strength_value = MODEL_CONFIGS["sdxl"]["params"]["strength"]
            base_params = {
                "num_inference_steps": 30,
                "guidance_scale": 8.5,
                "strength": strength_value
            }
        else:  # deliberate or other models
            strength_value = MODEL_CONFIGS["deliberate"]["params"]["strength"]
            base_params = {
                "num_inference_steps": 30,
                "guidance_scale": 9.0,
                "strength": strength_value
            }
        
        logger.info(f"Default parameters: {base_params}")
            
        # Override with user params if provided
        requested_steps = 30  # Default
        if request.steps is not None:
            try:
                requested_steps = int(request.steps)  # Ensure it's an integer
                if requested_steps <= 0:
                    logger.warning(f"Invalid steps value: {requested_steps}, using default")
                    requested_steps = 30
            except (ValueError, TypeError) as e:
                logger.error(f"Error processing steps parameter: {e}")
                requested_steps = 30
                
        # Compensate for strength to get the actual number of steps requested
        # Formula: actual_steps = num_inference_steps * strength
        # So to get requested_steps, we need: num_inference_steps = requested_steps / strength
        # Add a safety cap to prevent too many steps
        # Use ceiling to ensure we get at least the requested number of steps
        compensated_steps = min(int(math.ceil(requested_steps / strength_value)), 100)
        base_params["num_inference_steps"] = compensated_steps
        
        logger.info(f"Compensating for strength {strength_value}: Requested steps={requested_steps}, Setting steps={compensated_steps}")
                
        if request.guidance_scale is not None:
            try:
                guidance_value = float(request.guidance_scale)
                if 1.0 <= guidance_value <= 20.0:
                    base_params["guidance_scale"] = guidance_value
                else:
                    logger.warning(f"Invalid guidance_scale value: {guidance_value}, using default")
            except (ValueError, TypeError) as e:
                logger.error(f"Error processing guidance_scale parameter: {e}")

        # Enhanced prompting
        quality_tags = "8k uhd, ultra realistic, highly detailed, sharp focus, professional photo, masterpiece, best quality, centered"
        full_prompt = f"{request.prompt}, {quality_tags}".strip(", ")
        full_negative_prompt = f"{request.negative_prompt}, blurry, low quality, low resolution, ugly, duplicate, deformed, distorted, disfigured, poor quality, bad anatomy"
        
        # Set up generator for reproducibility
        generator = None
        if request.seed is not None:
            generator = torch.manual_seed(request.seed)
        
        # Log scheduler info
        scheduler = models[model_type].scheduler
        scheduler_class_name = scheduler.__class__.__name__
        logger.info(f"Scheduler class: {scheduler_class_name}")
        
        # Generate image with compensated steps
        logger.info(f"Starting inpainting with final parameters: model={model_type}, compensated_steps={base_params['num_inference_steps']}, target_steps={requested_steps}, strength={base_params['strength']}, guidance={base_params['guidance_scale']}")
        
        output = models[model_type](
            prompt=full_prompt,
            negative_prompt=full_negative_prompt,
            image=image,
            mask_image=improved_mask,
            generator=generator,
            **base_params
        ).images[0]
        
        logger.info(f"Inpainting completed successfully with {model_type} model")
        return {"processed_image": image_to_base64(output)}
        
    except Exception as e:
        logger.error(f"Error in image inpainting: {str(e)}")
        logger.exception("Full traceback:")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    device = "cuda" if torch.cuda.is_available() else "cpu"
    return {
        "status": "healthy",
        "device": device,
        "models_loaded": {name: model is not None for name, model in models.items()},
        "gpu_memory": torch.cuda.get_device_properties(0).total_memory if torch.cuda.is_available() else None,
    }

@app.on_event("startup")
async def startup_event():
    """Initialize logging and check GPU availability"""
    logger.info(f"Starting inpainting service on device: {'cuda' if torch.cuda.is_available() else 'cpu'}")
    if torch.cuda.is_available():
        logger.info(f"GPU Memory: {torch.cuda.get_device_properties(0).total_memory / 1024**3:.2f} GB")

@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown"""
    logger.info("Shutting down inpainting service")
    unload_all_models()

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8000,
        log_level="info",
        workers=1,  # Important: Keep single worker for model management
    )