from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import numpy as np
import cv2
from PIL import Image
import io
import torch
import gc
from segment_anything import sam_model_registry, SamPredictor
from typing import List, Optional
from pydantic import BaseModel
import logging
import base64
from io import BytesIO
from rembg import remove, new_session  # Import rembg functionality

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Background Blur API")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class Point(BaseModel):
    left: int
    top: int

class MaskRequest(BaseModel):
    points: List[Point]
    image_data: str  # Base64 encoded image

class AutoDetectRequest(BaseModel):
    image_data: str  # Base64 encoded image

class BlurRequest(BaseModel):
    mask: str  # Base64 encoded mask
    image_data: str  # Base64 encoded image
    blur_strength: int

class AutoBlurRequest(BaseModel):
    image_data: str  # Base64 encoded image
    blur_strength: int

def decode_base64_image(base64_string: str) -> np.ndarray:
    """Decode base64 image to numpy array"""
    try:
        # Remove data URL prefix if present
        if 'base64,' in base64_string:
            base64_string = base64_string.split('base64,')[1]
        
        # Decode base64 string
        img_data = base64.b64decode(base64_string)
        
        # Convert to numpy array
        nparr = np.frombuffer(img_data, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            raise ValueError("Failed to decode image")
            
        return img
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")

def encode_image_to_base64(image: np.ndarray) -> str:
    """Encode numpy array image to base64 string"""
    try:
        # Ensure image is in BGR format for OpenCV
        if len(image.shape) == 2:  # If grayscale
            image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
        
        # Encode image
        success, buffer = cv2.imencode('.png', image)
        if not success:
            raise ValueError("Failed to encode image")
        
        # Convert to base64
        base64_string = base64.b64encode(buffer).decode('utf-8')
        return f"data:image/png;base64,{base64_string}"
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to encode image: {str(e)}")

class ObjectDetector:
    def __init__(self, model_type="vit_l"):
        self.model_type = model_type
        self.device = torch.device('cpu')
        self.sam = None
        self.predictor = None
        
    def load_model(self, checkpoint_path: str) -> bool:
        try:
            self.sam = sam_model_registry[self.model_type](checkpoint=checkpoint_path)
            self.sam.to(device=self.device)
            self.predictor = SamPredictor(self.sam)
            return True
        except Exception as e:
            logger.error(f"Error loading model: {e}")
            return False
    
    def set_image(self, image: np.ndarray) -> bool:
        try:
            max_size = 1024
            h, w = image.shape[:2]
            if max(h, w) > max_size:
                scale = max_size / max(h, w)
                new_size = (int(w * scale), int(h * scale))
                image = cv2.resize(image, new_size)
            
            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            self.predictor.set_image(rgb_image)
            return True
        except Exception as e:
            logger.error(f"Error setting image: {e}")
            return False

    def detect_objects(self, point_coords, point_labels):
        try:
            with torch.no_grad():
                masks, scores, _ = self.predictor.predict(
                    point_coords=point_coords,
                    point_labels=point_labels,
                    multimask_output=True
                )
            return masks, scores
        except Exception as e:
            logger.error(f"Error in object detection: {e}")
            return None, None

# Initialize rembg model
rembg_session = new_session("u2net")  # Use u2net model for UNet^2

def auto_detect_with_rembg(image: np.ndarray) -> np.ndarray:
    """Automatically detect foreground using rembg's UNet^2 model"""
    try:
        # Convert from BGR to RGB for rembg
        rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        
        # Convert to PIL Image for rembg
        pil_image = Image.fromarray(rgb_image)
        
        # Remove background using rembg
        output = remove(pil_image, session=rembg_session, alpha_matting=True)
        
        # Extract alpha channel and convert to binary mask
        alpha = np.array(output)[:, :, 3]
        mask = (alpha > 0).astype(np.uint8) * 255
        
        return mask
    except Exception as e:
        logger.error(f"Error in auto_detect_with_rembg: {str(e)}")
        raise

def apply_blur(image: np.ndarray, mask: np.ndarray, blur_strength: int) -> np.ndarray:
    """Apply background blur using a binary mask"""
    try:
        # Ensure mask is binary and single channel
        if len(mask.shape) == 3:
            mask = cv2.cvtColor(mask, cv2.COLOR_BGR2GRAY)
        mask = (mask > 127).astype(np.uint8) * 255

        # Ensure mask matches image size
        if mask.shape[:2] != image.shape[:2]:
            mask = cv2.resize(mask, (image.shape[1], image.shape[0]), 
                            interpolation=cv2.INTER_NEAREST)

        # Create a 3-channel mask
        mask_3ch = cv2.cvtColor(mask, cv2.COLOR_GRAY2BGR)

        # Ensure odd kernel size for Gaussian blur
        kernel_size = blur_strength * 2 + 1
        if kernel_size % 2 == 0:
            kernel_size += 1

        # Apply Gaussian blur to the background
        blurred = cv2.GaussianBlur(image, (kernel_size, kernel_size), 0)

        # Create inverted mask for background
        mask_inv = cv2.bitwise_not(mask_3ch)

        # Combine foreground and blurred background
        fg = cv2.bitwise_and(image, mask_3ch)
        bg = cv2.bitwise_and(blurred, mask_inv)
        result = cv2.add(fg, bg)

        return result
    except Exception as e:
        logger.error(f"Error in apply_blur: {str(e)}")
        raise

# Initialize SAM detector
sam_detector = ObjectDetector(model_type="vit_l")
MODEL_PATH = "D:/1.magic_eraiser/server/app/models/sam_vit_l_0b3195.pth"
if not sam_detector.load_model(MODEL_PATH):
    logger.error("Failed to load SAM model")

@app.post("/api/generate-mask")
async def generate_mask(request: MaskRequest):
    try:
        # Decode image
        image = decode_base64_image(request.image_data)
        
        # Convert points to numpy array
        point_coords = np.array([[p.left, p.top] for p in request.points])
        point_labels = np.ones(len(request.points))
        
        # Generate mask
        sam_detector.set_image(image)
        masks, scores = sam_detector.detect_objects(point_coords, point_labels)
        
        if masks is None or len(masks) == 0:
            raise HTTPException(status_code=400, detail="Failed to generate mask")
        
        # Get best mask
        best_mask = masks[np.argmax(scores)]
        mask = (best_mask * 255).astype(np.uint8)
        
        # Ensure mask matches image size
        if mask.shape[:2] != image.shape[:2]:
            mask = cv2.resize(mask, (image.shape[1], image.shape[0]), 
                            interpolation=cv2.INTER_NEAREST)
        
        # Return mask as base64
        return {"mask": encode_image_to_base64(mask)}
        
    except Exception as e:
        logger.error(f"Error generating mask: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/auto-detect")
async def auto_detect(request: AutoDetectRequest):
    try:
        # Decode image
        image = decode_base64_image(request.image_data)
        
        # Generate mask using rembg's UNet^2
        mask = auto_detect_with_rembg(image)
        
        # Return mask as base64
        return {"mask": encode_image_to_base64(mask)}
        
    except Exception as e:
        logger.error(f"Error in auto detection: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/apply-blur")
async def apply_blur_endpoint(request: BlurRequest):
    try:
        # Decode image and mask
        image = decode_base64_image(request.image_data)
        mask = decode_base64_image(request.mask)
        
        # Apply blur effect
        result = apply_blur(image, mask, request.blur_strength)
        
        # Return result
        return {"blurred_image": encode_image_to_base64(result)}
        
    except Exception as e:
        logger.error(f"Error applying blur: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/auto-blur")
async def auto_blur(request_data: dict):
    """Endpoint that combines auto-detection and blur in one step"""
    try:
        # Extract parameters
        image_data = request_data.get("image_data")
        blur_strength = request_data.get("blur_strength", 45)
        
        if not image_data:
            raise HTTPException(status_code=400, detail="Missing image_data")
        
        # Print debug information
        logger.info(f"Image data type: {type(image_data)}")
        
        # Handle list type (sometimes frontend libraries serialize differently)
        if isinstance(image_data, list):
            logger.info("Converting image_data from list to string")
            # If it's a list with just one item, use that item
            if len(image_data) == 1:
                image_data = image_data[0]
            else:
                # Try joining list elements if there are multiple
                image_data = ''.join(str(item) for item in image_data)
        
        if not isinstance(image_data, str):
            raise HTTPException(status_code=400, detail=f"Image data must be a string, got {type(image_data)}")
        
        # Decode image
        image = decode_base64_image(image_data)
        
        # Generate mask using rembg's UNet^2
        mask = auto_detect_with_rembg(image)
        
        # Apply blur effect
        result = apply_blur(image, mask, blur_strength)
        
        # Return result with mask for reference
        return {
            "blurred_image": encode_image_to_base64(result),
            "mask": encode_image_to_base64(mask)
        }
    except Exception as e:
        logger.error(f"Error in auto blur: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/health")
async def health_check():
    return {"status": "healthy", "models": ["SAM", "UNet^2"]}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)