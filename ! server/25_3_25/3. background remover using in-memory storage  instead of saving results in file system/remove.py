from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, validator
from typing import List, Optional, Dict, Union, Tuple, Any, ByteString
import numpy as np
import cv2
import torch
from segment_anything import sam_model_registry, SamPredictor
import base64
from PIL import Image
import io
import os
import uuid
import logging
from datetime import datetime, timedelta
import gc
import time
import diffusers
from diffusers import StableDiffusionInpaintPipeline
# Add rembg imports
from rembg import remove, new_session
from io import BytesIO

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI()

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create in-memory storage for images and results
IMAGE_STORAGE = {}  # image_id -> image bytes
RESULT_STORAGE = {}  # result_id -> result bytes

# Model paths
MODELS_DIR = "D:/1.magic_eraiser/server/app/models"
SAM_MODEL_PATH = os.path.join(MODELS_DIR, "sam_vit_l_0b3195.pth")
INPAINTING_MODELS = {
    "deliberate_v2": os.path.join(MODELS_DIR, "Deliberate_v2-inpainting.safetensors"),
    "realistic_vision_v5": os.path.join(MODELS_DIR, "Realistic_Vision_V5.1-inpainting.safetensors")
}

# Initialize rembg session
rembg_session = new_session("u2net")  # Use u2net model for UNet²

class Point(BaseModel):
    x: int
    y: int

class MaskGenerationRequest(BaseModel):
    image_data: str  # Base64 encoded image
    points: List[Point]

class AutoDetectRequest(BaseModel):
    image_data: str  # Base64 encoded image
    
    # Add a validator to handle different input formats
    @validator('image_data')
    def validate_image_data(cls, v):
        if isinstance(v, list):
            # If it's a list, join the elements or take the first one
            if len(v) == 1:
                return v[0]
            else:
                return ''.join(str(item) for item in v)
        return v

class ProcessRequest(BaseModel):
    image_id: str
    mask_data: str  # Base64 encoded mask
    background_type: str  # "color", "transparent", or "generative"
    background_color: Optional[List[int]] = None
    prompt: Optional[str] = None  # For generative backgrounds
    inpainting_model: Optional[str] = "deliberate_v2"  # Model to use for generative backgrounds

# Global variables to hold models
active_model = None
active_model_type = None

class ObjectDetector:
    def __init__(self, model_type="vit_l"):
        self.model_type = model_type
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        self.sam = None
        self.predictor = None
        
    def load_model(self, checkpoint_path: str) -> bool:
        try:
            if not os.path.exists(checkpoint_path):
                logger.error(f"Model file not found at {checkpoint_path}")
                return False
                
            # Load SAM model
            self.sam = sam_model_registry[self.model_type](checkpoint=checkpoint_path)
            self.sam.to(device=self.device)
            self.predictor = SamPredictor(self.sam)
            return True
        except Exception as e:
            logger.error(f"Error loading model: {e}")
            return False
    
    def unload_model(self):
        if self.sam is not None:
            del self.sam
        if self.predictor is not None:
            del self.predictor
        self.sam = None
        self.predictor = None
        torch.cuda.empty_cache()
        gc.collect()
        logger.info("SAM model unloaded")
    
    def set_image(self, image: np.ndarray) -> bool:
        try:
            max_size = 1024
            h, w = image.shape[:2]
            if max(h, w) > max_size:
                scale = max_size / max(h, w)
                new_size = (int(w * scale), int(h * scale))
                image = cv2.resize(image, new_size)
            
            self.predictor.set_image(image)
            return True
        except Exception as e:
            logger.error(f"Error setting image: {e}")
            return False
    
    def detect_objects(self, point_coords: np.ndarray, point_labels: np.ndarray) -> Tuple[Optional[np.ndarray], Optional[np.ndarray]]:
        try:
            masks, scores, _ = self.predictor.predict(
                point_coords=point_coords,
                point_labels=point_labels,
                multimask_output=True
            )
            return masks, scores
        except Exception as e:
            logger.error(f"Error in object detection: {e}")
            return None, None

class InpaintingModel:
    def __init__(self, model_name="deliberate_v2"):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        self.pipe = None
        self.model_name = model_name
        
    def load_model(self):
        try:
            if self.model_name in INPAINTING_MODELS:
                model_path = INPAINTING_MODELS[self.model_name]
                if not os.path.exists(model_path):
                    logger.error(f"Model file not found at {model_path}")
                    return False
                    
                # Load from local safetensors file
                self.pipe = StableDiffusionInpaintPipeline.from_single_file(
                    model_path,
                    torch_dtype=torch.float16 if torch.cuda.is_available() else torch.float32
                )
            else:
                # Fallback to default model
                logger.warning(f"Model {self.model_name} not found, using default inpainting model")
                self.pipe = StableDiffusionInpaintPipeline.from_pretrained(
                    "runwayml/stable-diffusion-inpainting",
                    torch_dtype=torch.float16 if torch.cuda.is_available() else torch.float32
                )
                
            self.pipe.to(self.device)
            self.pipe.enable_attention_slicing()
            
            # Try to enable memory efficient attention if available
            if hasattr(self.pipe, 'enable_xformers_memory_efficient_attention'):
                try:
                    self.pipe.enable_xformers_memory_efficient_attention()
                    logger.info("Enabled xformers memory efficient attention")
                except Exception as e:
                    logger.warning(f"Failed to enable xformers: {e}")
                    
            return True
        except Exception as e:
            logger.error(f"Error loading inpainting model: {e}")
            return False
    
    def unload_model(self):
        if self.pipe is not None:
            del self.pipe
        self.pipe = None
        torch.cuda.empty_cache()
        gc.collect()
        logger.info("Inpainting model unloaded")
    
    def generate_background(self, image: np.ndarray, mask: np.ndarray, prompt: str = "beautiful natural background") -> np.ndarray:
        try:
            # Convert numpy arrays to PIL Images
            image_pil = Image.fromarray(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))
            mask_pil = Image.fromarray(mask)
            
            # Resize if needed (SD requires specific sizes)
            width, height = image_pil.size
            if width % 8 != 0 or height % 8 != 0:
                # Resize to nearest multiple of 8
                new_width = ((width // 8) + (1 if width % 8 != 0 else 0)) * 8
                new_height = ((height // 8) + (1 if height % 8 != 0 else 0)) * 8
                image_pil = image_pil.resize((new_width, new_height))
                mask_pil = mask_pil.resize((new_width, new_height))

            # Generate image
            output = self.pipe(
                prompt=prompt,
                image=image_pil,
                mask_image=mask_pil,
                guidance_scale=7.5,
                num_inference_steps=20
            ).images[0]
            
            # Convert back to numpy array
            result = cv2.cvtColor(np.array(output), cv2.COLOR_RGB2BGR)
            return result
            
        except Exception as e:
            logger.error(f"Error generating background: {e}")
            raise RuntimeError(f"Error in background generation: {str(e)}")

class ImageProcessor:
    @staticmethod
    def base64_to_image(base64_str: str) -> np.ndarray:
        try:
            # Remove data URL prefix if present
            if ',' in base64_str:
                base64_str = base64_str.split(',')[1]
            
            # Decode base64 string
            img_data = base64.b64decode(base64_str)
            
            # Convert to numpy array
            nparr = np.frombuffer(img_data, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                raise ValueError("Failed to decode image data")
                
            return img
        except Exception as e:
            logger.error(f"Error converting base64 to image: {e}")
            raise ValueError(f"Invalid image data: {str(e)}")
    
    @staticmethod
    def image_to_base64(image: np.ndarray, format: str = ".png") -> str:
        """Convert an image to base64 string"""
        try:
            _, buffer = cv2.imencode(format, image)
            img_base64 = base64.b64encode(buffer).decode('utf-8')
            return f"data:image/png;base64,{img_base64}"
        except Exception as e:
            logger.error(f"Error converting image to base64: {e}")
            raise ValueError("Failed to convert image to base64")

    @staticmethod
    def image_to_bytes(image: np.ndarray, format: str = ".png") -> bytes:
        """Convert an image to bytes"""
        try:
            _, buffer = cv2.imencode(format, image)
            return buffer.tobytes()
        except Exception as e:
            logger.error(f"Error converting image to bytes: {e}")
            raise ValueError("Failed to convert image to bytes")

    @staticmethod
    def bytes_to_image(image_bytes: bytes) -> np.ndarray:
        """Convert bytes to image"""
        try:
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_UNCHANGED)
            
            if img is None:
                raise ValueError("Failed to decode image bytes")
                
            return img
        except Exception as e:
            logger.error(f"Error converting bytes to image: {e}")
            raise ValueError(f"Invalid image bytes: {str(e)}")

    @staticmethod
    def auto_detect_with_rembg(image: np.ndarray) -> np.ndarray:
        """Automatically detect foreground using rembg's UNet^2 model"""
        try:
            logger.info("Starting auto-detection with rembg")
            # Convert from BGR to RGB for rembg
            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            # Convert to PIL Image for rembg
            pil_image = Image.fromarray(rgb_image)
            # Remove background using rembg
            logger.info("Calling rembg.remove")
            output = remove(pil_image, session=rembg_session, alpha_matting=True)
            logger.info("rembg processing complete")
            # Extract alpha channel and convert to binary mask
            alpha = np.array(output)[:, :, 3]
            mask = (alpha > 0).astype(np.uint8) * 255
            logger.info(f"Generated mask shape: {mask.shape}")
            return mask
        except Exception as e:
            logger.error(f"Error in auto_detect_with_rembg: {str(e)}")
            raise RuntimeError(f"Error in auto detection: {str(e)}")

    @staticmethod
    def remove_background(image: np.ndarray, mask: np.ndarray, background_type: str, 
                         background_color: Optional[List[int]] = None,
                         inpainting_model: Optional[InpaintingModel] = None,
                         prompt: Optional[str] = None) -> np.ndarray:
        """Remove background and replace with color, transparency, or generative content"""
        try:
            # Convert mask to binary (0 or 255)
            mask_binary = cv2.resize(mask, (image.shape[1], image.shape[0]), 
                                   interpolation=cv2.INTER_NEAREST)
            if len(mask_binary.shape) == 3:
                mask_binary = cv2.cvtColor(mask_binary, cv2.COLOR_BGR2GRAY)
            mask_binary = (mask_binary > 127).astype(np.uint8) * 255
            
            # Invert mask for inpainting (where 255 means "inpaint this area")
            mask_for_inpainting = 255 - mask_binary
            
            if background_type == "generative" and inpainting_model is not None:
                # Use the inpainting model to generate a background
                return inpainting_model.generate_background(
                    image, 
                    mask_for_inpainting,
                    prompt or "beautiful natural background"
                )
            elif background_type == "color" and background_color is not None:
                # Create a copy to avoid modifying the original image
                result = image.copy()
                
                # Create background with specified color
                bg_color = background_color
                
                # Apply mask to create the effect
                mask_3d = np.stack([mask_binary] * 3, axis=2) / 255.0
                bg = np.full_like(image, bg_color)
                result = image * mask_3d + bg * (1 - mask_3d)
                result = result.astype(np.uint8)
                
                return result
            else:  # background_type == "transparent"
                # Create alpha channel
                if len(image.shape) == 2:
                    # Convert grayscale to BGR
                    image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
                
                # Convert BGR to BGRA
                rgba = cv2.cvtColor(image, cv2.COLOR_BGR2BGRA)
                rgba[:, :, 3] = mask_binary  # Set alpha channel
                
                return rgba
            
        except Exception as e:
            logger.error(f"Error processing image: {str(e)}")
            raise RuntimeError(f"Error in image processing: {str(e)}")

def get_active_model(model_type: str, inpainting_model_name: str = "deliberate_v2"):
    global active_model, active_model_type
    
    # For inpainting models, check if the requested model is already active
    if model_type == "inpainting" and active_model_type == "inpainting" and active_model is not None:
        if hasattr(active_model, 'model_name') and active_model.model_name == inpainting_model_name:
            return active_model
    # For other model types, check if the requested type is already active
    elif model_type != "inpainting" and active_model_type == model_type and active_model is not None:
        return active_model
    
    # Unload any currently active model
    if active_model is not None:
        if active_model_type == "sam":
            active_model.unload_model()
        elif active_model_type == "inpainting":
            active_model.unload_model()
        active_model = None
        active_model_type = None
        
    # Load the requested model
    if model_type == "sam":
        detector = ObjectDetector(model_type="vit_l")
        if detector.load_model(SAM_MODEL_PATH):
            active_model = detector
            active_model_type = "sam"
            return active_model
    elif model_type == "inpainting":
        inpainter = InpaintingModel(model_name=inpainting_model_name)
        if inpainter.load_model():
            active_model = inpainter
            active_model_type = "inpainting"
            return active_model
            
    return None

@app.post("/api/generate-mask")
async def generate_mask(request_data: dict):
    try:
        logger.info("Generate mask endpoint called")
        
        # Extract data with validation
        if 'image_data' not in request_data:
            logger.error("Missing image_data field in request")
            raise HTTPException(status_code=400, detail="Missing image_data field")
            
        if 'points' not in request_data:
            logger.error("Missing points field in request")
            raise HTTPException(status_code=400, detail="Missing points field")
            
        image_data = request_data['image_data']
        points = request_data['points']
        
        # Handle different types of image_data
        if isinstance(image_data, list):
            logger.info(f"Converting image_data from list to string")
            if len(image_data) == 1:
                image_data = image_data[0]
            else:
                image_data = ''.join(str(item) for item in image_data)
        
        # Get SAM model
        detector = get_active_model("sam")
        if detector is None:
            raise HTTPException(status_code=500, detail="Failed to load object detection model")
        
        # Convert base64 image to numpy array
        try:
            image = ImageProcessor.base64_to_image(image_data)
        except ValueError as e:
            logger.error(f"Invalid image data: {e}")
            raise HTTPException(status_code=400, detail=f"Invalid image data format: {str(e)}")
        
        # Prepare points for SAM
        try:
            point_list = [(p['x'], p['y']) for p in points]
            point_coords = np.array(point_list)
            point_labels = np.ones(len(point_list))
        except (KeyError, TypeError) as e:
            logger.error(f"Invalid points format: {e}")
            raise HTTPException(status_code=400, detail=f"Invalid points format: {str(e)}")
        
        # Generate mask
        detector.set_image(image)
        masks, scores = detector.detect_objects(point_coords, point_labels)
        
        if masks is None or len(masks) == 0:
            raise HTTPException(status_code=400, detail="Failed to generate mask")
        
        # Get best mask
        best_mask = masks[np.argmax(scores)]
        mask = (best_mask * 255).astype(np.uint8)
        
        # Convert mask to base64
        _, buffer = cv2.imencode('.png', mask)
        mask_base64 = base64.b64encode(buffer).decode('utf-8')
        
        return {"mask": f"data:image/png;base64,{mask_base64}"}
    
    except Exception as e:
        logger.exception(f"Error in mask generation: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/auto-detect")
async def auto_detect(request_data: dict):
    try:
        logger.info("Auto-detect endpoint called")
        # Extract image_data with validation
        if 'image_data' not in request_data:
            logger.error("Missing image_data field in request")
            raise HTTPException(status_code=400, detail="Missing image_data field")
            
        image_data = request_data['image_data']
        
        # Log information about the received data for debugging
        logger.info(f"Received image_data type: {type(image_data)}")
        if isinstance(image_data, str):
            logger.info(f"Image data length: {len(image_data)}")
            logger.info(f"Image data starts with: {image_data[:50]}...")
        
        # Handle different types of image_data
        if isinstance(image_data, list):
            logger.info(f"Converting image_data from list (length: {len(image_data)}) to string")
            if len(image_data) == 1:
                image_data = image_data[0]
            else:
                image_data = ''.join(str(item) for item in image_data)
        elif not isinstance(image_data, str):
            logger.error(f"Unexpected image_data type: {type(image_data)}")
            raise HTTPException(status_code=400, detail=f"Invalid image data type: {type(image_data)}")
        
        # Convert base64 image to numpy array
        try:
            logger.info("Decoding image data")
            image = ImageProcessor.base64_to_image(image_data)
        except ValueError as e:
            logger.error(f"Invalid image data: {e}")
            raise HTTPException(status_code=400, detail=f"Invalid image data format: {str(e)}")
        
        # Use rembg's UNet² model to automatically detect foreground
        logger.info("Calling auto_detect_with_rembg")
        mask = ImageProcessor.auto_detect_with_rembg(image)
        
        # Convert mask to base64
        logger.info("Converting mask to base64")
        _, buffer = cv2.imencode('.png', mask)
        mask_base64 = base64.b64encode(buffer).decode('utf-8')
        
        return {"mask": f"data:image/png;base64,{mask_base64}"}
    
    except Exception as e:
        logger.exception(f"Error in auto detection: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    try:
        # Generate unique ID for the image
        image_id = str(uuid.uuid4())
        
        # Read file content into memory
        content = await file.read()
        
        # Store in memory dictionary
        IMAGE_STORAGE[image_id] = content
        
        logger.info(f"Uploaded image stored in memory with ID: {image_id}")
        
        return {"image_id": image_id}
    
    except Exception as e:
        logger.exception("Error in image upload")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/process")
async def process_image(request: ProcessRequest, background_tasks: BackgroundTasks):
    try:
        # Check if image exists in memory
        if request.image_id not in IMAGE_STORAGE:
            raise HTTPException(status_code=404, detail="Image not found")
        
        # Get image from memory
        image_bytes = IMAGE_STORAGE[request.image_id]
        image = ImageProcessor.bytes_to_image(image_bytes)
        
        # Convert mask from base64
        mask = ImageProcessor.base64_to_image(request.mask_data)
        
        inpainting_model = None
        if request.background_type == "generative":
            # Load the specified inpainting model
            inpainting_model_name = request.inpainting_model if request.inpainting_model else "deliberate_v2"
            
            # Log which model is being loaded
            logger.info(f"Loading inpainting model: {inpainting_model_name}")
            
            # Load inpainting model
            inpainting_model = get_active_model("inpainting", inpainting_model_name)
            if inpainting_model is None:
                raise HTTPException(status_code=500, detail=f"Failed to load inpainting model: {inpainting_model_name}")
        
        # Process image
        result = ImageProcessor.remove_background(
            image,
            mask,
            request.background_type,
            request.background_color if request.background_type == "color" else None,
            inpainting_model,
            request.prompt if request.background_type == "generative" else None
        )
        
        # Generate result ID and store in memory
        result_id = str(uuid.uuid4())
        result_bytes = ImageProcessor.image_to_bytes(result)
        RESULT_STORAGE[result_id] = result_bytes
        
        logger.info(f"Processed result stored in memory with ID: {result_id}")
        
        # Schedule cleanup of models in the background
        def cleanup_models():
            if active_model is not None:
                if active_model_type == "sam":
                    active_model.unload_model()
                elif active_model_type == "inpainting":
                    active_model.unload_model()
            
        background_tasks.add_task(cleanup_models)
        
        return {"result_id": result_id}
    
    except Exception as e:
        logger.exception("Error in image processing")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/result/{result_id}")
async def get_result(result_id: str):
    try:
        # Check if result exists in memory
        if result_id not in RESULT_STORAGE:
            raise HTTPException(status_code=404, detail="Result not found")
        
        # Get result bytes from memory
        result_bytes = RESULT_STORAGE[result_id]
        
        # Return as response with appropriate content type
        return Response(content=result_bytes, media_type="image/png")
    
    except Exception as e:
        logger.exception("Error retrieving result")
        raise HTTPException(status_code=500, detail=str(e))

# Schedule cleanup of in-memory storage
def cleanup_storage(storage_dict: Dict[str, bytes], max_age_minutes: int = 30):
    """Clean up old entries from in-memory storage"""
    try:
        current_time = time.time()
        # We'll need to track when items were added to storage
        to_remove = []
        
        # For now, just limit the total size
        max_items = 100
        if len(storage_dict) > max_items:
            # Get the oldest N items to remove
            items_to_remove = len(storage_dict) - max_items
            to_remove = list(storage_dict.keys())[:items_to_remove]
            
        # Remove the identified items
        for key in to_remove:
            if key in storage_dict:
                del storage_dict[key]
                logger.info(f"Removed item {key} from storage")
    except Exception as e:
        logger.error(f"Error in cleanup routine: {e}")

def schedule_cleanup(background_tasks: BackgroundTasks):
    background_tasks.add_task(cleanup_storage, IMAGE_STORAGE)
    background_tasks.add_task(cleanup_storage, RESULT_STORAGE)

@app.on_event("startup")
async def startup_event():
    logger.info("Server started with in-memory storage")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)