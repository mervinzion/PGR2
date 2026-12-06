import React, { useState, useRef, useEffect } from 'react';
import { Download, ArrowLeft, Settings, RotateCcw, Wand2 } from 'lucide-react';

const BackgroundRemovalEditor = ({ initialImage, onReset }) => {
    const [loadingStates, setLoadingStates] = useState({
        maskGeneration: false,
        backgroundRemoval: false
    });
    const [currentImage, setCurrentImage] = useState(null);
    const [processedImage, setProcessedImage] = useState(null);
    const [points, setPoints] = useState([]);
    const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
    const [showSettings, setShowSettings] = useState(false);
    const [error, setError] = useState(null);
    const [backgroundType, setBackgroundType] = useState('transparent');
    const [backgroundColor, setBackgroundColor] = useState('#FFFFFF');
    const [backgroundPrompt, setBackgroundPrompt] = useState('');
    const [inpaintingModel, setInpaintingModel] = useState('deliberate_v2');
    const [mask, setMask] = useState(null);
    const overlayCanvasRef = useRef(null);
    const containerRef = useRef(null);

    useEffect(() => {
        if (initialImage) {
            const img = new Image();
            img.onload = () => {
                setCurrentImage(initialImage);
                setImageSize({
                    width: img.naturalWidth,
                    height: img.naturalHeight
                });

                // Initialize overlay canvas
                if (overlayCanvasRef.current) {
                    overlayCanvasRef.current.width = img.naturalWidth;
                    overlayCanvasRef.current.height = img.naturalHeight;
                    const ctx = overlayCanvasRef.current.getContext('2d');
                    ctx.clearRect(0, 0, img.naturalWidth, img.naturalHeight);
                }
            };
            img.src = initialImage;
        }
    }, [initialImage]);

    const handleImageClick = (e) => {
        if (loadingStates.maskGeneration || loadingStates.backgroundRemoval) return;

        const image = e.target;
        const rect = image.getBoundingClientRect();
        
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const relativeX = Math.round((x / rect.width) * imageSize.width);
        const relativeY = Math.round((y / rect.height) * imageSize.height);

        const newPoints = [...points, { x: relativeX, y: relativeY }];
        setPoints(newPoints);
    };

    const handleGenerateMask = async () => {
        if (points.length === 0) return;

        try {
            setLoadingStates(prev => ({ ...prev, maskGeneration: true }));
            setError(null);

            const response = await fetch('http://localhost:8000/api/generate-mask', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    image_data: currentImage,
                    points: points
                })
            });

            if (!response.ok) {
                throw new Error('Failed to generate mask');
            }

            const data = await response.json();
            setMask(data.mask);

            // Draw the overlay
            if (overlayCanvasRef.current) {
                const img = new Image();
                img.onload = () => {
                    const ctx = overlayCanvasRef.current.getContext('2d');
                    ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
                    ctx.globalAlpha = 0.3;
                    ctx.fillStyle = '#abf134';
                    
                    // Draw the mask
                    ctx.drawImage(img, 0, 0);
                    ctx.globalCompositeOperation = 'source-in';
                    ctx.fillRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
                    
                    // Reset composite operation
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.globalAlpha = 1;
                };
                img.src = data.mask;
            }

        } catch (err) {
            console.error('Error generating mask:', err);
            setError(err.message);
        } finally {
            setLoadingStates(prev => ({ ...prev, maskGeneration: false }));
        }
    };

    const handleRemoveBackground = async () => {
        if (!mask) return;

        try {
            setLoadingStates(prev => ({ ...prev, backgroundRemoval: true }));
            setError(null);

            // First, upload the image
            const response = await fetch('http://localhost:8000/upload', {
                method: 'POST',
                body: createFormData(currentImage),
            });

            if (!response.ok) {
                throw new Error('Failed to upload image');
            }

            const { image_id } = await response.json();

            // Prepare the request body based on background type
            const requestBody = {
                image_id,
                mask_data: mask,
                background_type: backgroundType,
            };

            // Add the appropriate background details based on type
            if (backgroundType === 'color') {
                requestBody.background_color = hexToRgb(backgroundColor);
            } else if (backgroundType === 'generative') {
                requestBody.prompt = backgroundPrompt || "beautiful natural background";
                requestBody.inpainting_model = inpaintingModel;
            }

            // Then process the image with the mask
            const processResponse = await fetch('http://localhost:8000/process', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(requestBody),
            });

            if (!processResponse.ok) {
                throw new Error('Failed to process image');
            }

            const { result_id } = await processResponse.json();

            // Finally, get the result
            const resultResponse = await fetch(`http://localhost:8000/result/${result_id}`);
            if (!resultResponse.ok) {
                throw new Error('Failed to get result');
            }

            const resultBlob = await resultResponse.blob();
            const resultUrl = URL.createObjectURL(resultBlob);
            setProcessedImage(resultUrl);

        } catch (err) {
            setError(err.message);
            console.error('Error removing background:', err);
        } finally {
            setLoadingStates(prev => ({ ...prev, backgroundRemoval: false }));
        }
    };

    const createFormData = (dataUrl) => {
        const formData = new FormData();
        const blob = dataURLtoBlob(dataUrl);
        formData.append('file', blob, 'image.png');
        return formData;
    };

    const dataURLtoBlob = (dataUrl) => {
        const arr = dataUrl.split(',');
        const mime = arr[0].match(/:(.*?);/)[1];
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], { type: mime });
    };

    const hexToRgb = (hex) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? [
            parseInt(result[1], 16),
            parseInt(result[2], 16),
            parseInt(result[3], 16)
        ] : null;
    };

    const handleReset = () => {
        setPoints([]);
        setMask(null);
        setProcessedImage(null);
        if (overlayCanvasRef.current) {
            const ctx = overlayCanvasRef.current.getContext('2d');
            ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
        }
    };

    const getModelDisplayName = (modelId) => {
        const models = {
            'deliberate_v2': 'Deliberate V2 (Balanced)',
            'realistic_vision_v5': 'Realistic Vision V5 (Photorealistic)'
        };
        return models[modelId] || modelId;
    };

    return (
        <div className="min-h-screen bg-white" ref={containerRef}>
            <div className="text-center py-4">
                <h1 className="text-2xl font-semibold">Background Removal</h1>
            </div>

            <div className="flex flex-col items-center justify-center h-[calc(100vh-140px)]">
                <div className="relative">
                    {(loadingStates.maskGeneration || loadingStates.backgroundRemoval) && (
                        <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-10">
                            <div className="text-white">
                                {loadingStates.backgroundRemoval && backgroundType === 'generative' ? (
                                    <div className="flex flex-col items-center">
                                        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-white mb-2"></div>
                                        <div>Generating background with {getModelDisplayName(inpaintingModel)}...</div>
                                        <div className="text-xs mt-2">This may take a moment</div>
                                    </div>
                                ) : (
                                    'Processing...'
                                )}
                            </div>
                        </div>
                    )}
                    {currentImage && (
                        <div className="relative inline-block">
                            <img 
                                src={currentImage} 
                                alt="Original" 
                                className="max-w-full h-auto cursor-crosshair"
                                onClick={handleImageClick}
                            />
                            <canvas
                                ref={overlayCanvasRef}
                                className="absolute top-0 left-0 pointer-events-none"
                                style={{
                                    width: '100%',
                                    height: '100%'
                                }}
                            />
                            {points.map((point, index) => (
                                <div
                                    key={index}
                                    className="absolute w-3 h-3 bg-red-500 rounded-full transform -translate-x-1/2 -translate-y-1/2"
                                    style={{
                                        left: `${(point.x / imageSize.width) * 100}%`,
                                        top: `${(point.y / imageSize.height) * 100}%`
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </div>

                {/* History display for mask and processed image */}
                <div className="absolute top-4 left-4">
                    <div className="flex gap-2">
                        {mask && (
                            <div className="relative cursor-pointer group">
                                <img
                                    src={mask}
                                    alt="Mask"
                                    className="w-20 h-16 object-cover rounded border border-gray-200"
                                />
                                <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs text-center py-1">
                                    Mask
                                </div>
                            </div>
                        )}
                        {processedImage && (
                            <div className="relative cursor-pointer group">
                                <img
                                    src={processedImage}
                                    alt="Result"
                                    className="w-20 h-16 object-cover rounded border border-gray-200"
                                />
                                <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs text-center py-1">
                                    Result
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Bottom Controls */}
            <div className="fixed bottom-0 left-0 right-0 py-4 px-6 flex flex-col gap-3 bg-white border-t border-gray-100">
                {/* Background Options Row */}
                <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex items-center gap-2">
                        <label htmlFor="background-type" className="text-sm font-medium text-gray-700">
                            Background:
                        </label>
                        <select
                            id="background-type"
                            value={backgroundType}
                            onChange={(e) => setBackgroundType(e.target.value)}
                            className="px-3 py-2 border border-gray-200 rounded text-sm"
                        >
                            <option value="transparent">Transparent</option>
                            <option value="color">Solid Color</option>
                            <option value="generative">AI Generated</option>
                        </select>
                    </div>

                    {backgroundType === 'color' && (
                        <div className="flex items-center gap-2">
                            <label htmlFor="background-color" className="text-sm font-medium text-gray-700">
                                Color:
                            </label>
                            <input
                                id="background-color"
                                type="color"
                                value={backgroundColor}
                                onChange={(e) => setBackgroundColor(e.target.value)}
                                className="w-8 h-8 rounded cursor-pointer border border-gray-200"
                            />
                        </div>
                    )}

                    {backgroundType === 'generative' && (
                        <>
                            <div className="flex items-center gap-2">
                                <label htmlFor="model-select" className="text-sm font-medium text-gray-700">
                                    AI Model:
                                </label>
                                <select
                                    id="model-select"
                                    value={inpaintingModel}
                                    onChange={(e) => setInpaintingModel(e.target.value)}
                                    className="px-3 py-2 border border-gray-200 rounded text-sm"
                                >
                                    <option value="deliberate_v2">Deliberate V2 (Balanced)</option>
                                    <option value="realistic_vision_v5">Realistic Vision V5 (Photorealistic)</option>
                                </select>
                            </div>
                            <div className="flex items-center gap-2 flex-1">
                                <label htmlFor="background-prompt" className="text-sm font-medium text-gray-700">
                                    Prompt:
                                </label>
                                <input
                                    id="background-prompt"
                                    type="text"
                                    value={backgroundPrompt}
                                    onChange={(e) => setBackgroundPrompt(e.target.value)}
                                    placeholder="Describe the background you want (e.g., sunset beach, mountain landscape)"
                                    className="flex-1 px-3 py-2 border border-gray-200 rounded text-sm"
                                />
                            </div>
                        </>
                    )}
                </div>

                {/* Action Buttons Row */}
                <div className="flex items-center gap-4 flex-wrap">
                    <button
                        onClick={handleGenerateMask}
                        disabled={loadingStates.maskGeneration || loadingStates.backgroundRemoval || points.length === 0}
                        className={`flex items-center gap-2 px-4 py-2 rounded ${
                            loadingStates.maskGeneration || loadingStates.backgroundRemoval || points.length === 0
                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                : 'bg-[#abf134] text-black hover:bg-[#9ed830]'
                        }`}
                    >
                        {loadingStates.maskGeneration ? 'Generating Mask...' : 'Generate Mask'}
                    </button>

                    <button
                        onClick={handleRemoveBackground}
                        disabled={
                            loadingStates.maskGeneration || 
                            loadingStates.backgroundRemoval || 
                            !mask || 
                            (backgroundType === 'generative' && !backgroundPrompt)
                        }
                        className={`flex items-center gap-2 px-4 py-2 rounded ${
                            loadingStates.maskGeneration || 
                            loadingStates.backgroundRemoval || 
                            !mask ||
                            (backgroundType === 'generative' && !backgroundPrompt)
                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                : 'bg-[#abf134] text-black hover:bg-[#9ed830]'
                        }`}
                    >
                        {loadingStates.backgroundRemoval 
                            ? 'Processing...' 
                            : backgroundType === 'generative' 
                                ? 'Generate Background' 
                                : 'Remove Background'
                        }
                        {backgroundType === 'generative' && <Wand2 className="w-4 h-4" />}
                    </button>

                    {points.length > 0 && (
                        <button
                            onClick={handleReset}
                            className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded"
                        >
                            <RotateCcw className="w-4 h-4" />
                            Reset
                        </button>
                    )}

                    {processedImage && (
                        <button
                            onClick={() => {
                                const link = document.createElement('a');
                                link.href = processedImage;
                                link.download = `processed-${Date.now()}.png`;
                                link.click();
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830]"
                        >
                            <Download className="w-4 h-4" />
                            Download
                        </button>
                    )}
                </div>
            </div>

            {error && (
                <div className="fixed bottom-24 left-1/2 transform -translate-x-1/2 bg-red-50 text-red-500 px-4 py-2 rounded">
                    {error}
                </div>
            )}
        </div>
    );
};

export default BackgroundRemovalEditor;