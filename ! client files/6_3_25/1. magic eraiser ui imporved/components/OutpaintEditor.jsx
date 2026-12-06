import React, { useState, useRef, useEffect } from 'react';
import { Download, Settings, Eye, ArrowLeft } from 'lucide-react';

const OutpaintEditor = ({ initialImage, onReset }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [preview, setPreview] = useState(null);
    const [showSettings, setShowSettings] = useState(false);
    const [prompt, setPrompt] = useState('A serene natural landscape with beautiful details');
    const [currentImage, setCurrentImage] = useState(null);
    const [history, setHistory] = useState([]);

    // Extension settings
    const [extendWidth, setExtendWidth] = useState(128);
    const [extendHeight, setExtendHeight] = useState(128);
    
    // Advanced settings
    const [steps, setSteps] = useState(30);
    const [guidanceScale, setGuidanceScale] = useState(7.5);
    const [seed, setSeed] = useState(42);
    const [randomSeed, setRandomSeed] = useState(false);
    const [negativePrompt, setNegativePrompt] = useState('ugly, blurry, poor quality, distorted, deformed');
    const [numSamples, setNumSamples] = useState(1);

    // Aspect ratio settings
    const [selectedRatio, setSelectedRatio] = useState('Custom');
    const aspectRatioOptions = {
        'Custom': null,
        '1:1 Square': 1.0,
        '4:3 Standard': 4/3,
        '3:2 Classic': 3/2,
        '16:9 Widescreen': 16/9,
        '2:1 Panorama': 2.0,
        '21:9 Ultrawide': 21/9,
    };

    useEffect(() => {
        if (initialImage) {
            setCurrentImage(initialImage);
            setHistory([{
                id: 'original',
                image: initialImage,
                isOriginal: true
            }]);
            generatePreview(initialImage);
        }
    }, [initialImage]);

    useEffect(() => {
        if (currentImage && selectedRatio !== 'Custom') {
            calculateExtensionForAspectRatio();
        }
    }, [selectedRatio, currentImage]);

    const calculateExtensionForAspectRatio = () => {
        if (!currentImage || selectedRatio === 'Custom') return;

        const img = new Image();
        img.onload = () => {
            const currentWidth = img.width;
            const currentHeight = img.height;
            const targetRatio = aspectRatioOptions[selectedRatio];
            const currentRatio = currentWidth / currentHeight;

            if (currentRatio < targetRatio) {
                // Need to extend width
                const newWidth = Math.ceil(currentHeight * targetRatio);
                setExtendWidth(Math.ceil((newWidth - currentWidth) / 64) * 64);
                setExtendHeight(0);
            } else {
                // Need to extend height
                const newHeight = Math.ceil(currentWidth / targetRatio);
                setExtendWidth(0);
                setExtendHeight(Math.ceil((newHeight - currentHeight) / 64) * 64);
            }
            
            generatePreview(currentImage);
        };
        img.src = currentImage;
    };

    const generatePreview = async (imageData) => {
        try {
            setIsLoading(true);
            
            // Convert base64 to blob
            const response = await fetch(imageData);
            const blob = await response.blob();
            
            // Create form data
            const formData = new FormData();
            formData.append('file', blob, 'image.png');
            formData.append('extend_width', extendWidth);
            formData.append('extend_height', extendHeight);

            // Generate preview
            const previewResponse = await fetch('http://localhost:8000/api/preview', {
                method: 'POST',
                body: formData,
            });

            if (!previewResponse.ok) {
                throw new Error('Preview generation failed');
            }

            const data = await previewResponse.json();
            setPreview({
                background: `data:image/png;base64,${data.background}`,
                mask: `data:image/png;base64,${data.mask}`
            });
        } catch (error) {
            console.error('Error generating preview:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleOutpaint = async () => {
        try {
            setIsLoading(true);
            
            // Convert base64 to blob
            const response = await fetch(currentImage);
            const blob = await response.blob();
            
            // Create form data
            const formData = new FormData();
            formData.append('file', blob, 'image.png');

            // Create settings object
            const settings = {
                prompt,
                negative_prompt: negativePrompt,
                guidance_scale: guidanceScale,
                num_steps: steps,
                seed: randomSeed ? null : seed,
                extend_width: parseInt(extendWidth),
                extend_height: parseInt(extendHeight),
                num_samples: numSamples
            };

            // Append settings as JSON string
            formData.append('settings', JSON.stringify(settings));

            // Process image
            const processResponse = await fetch('http://localhost:8000/api/process-image', {
                method: 'POST',
                body: formData,
            });

            if (!processResponse.ok) {
                throw new Error('Image processing failed');
            }

            const data = await processResponse.json();
            
            // Add results to history
            const newHistoryItems = data.images.map((base64Image, index) => ({
                id: Date.now() + index,
                image: `data:image/png;base64,${base64Image}`,
                isOriginal: false
            }));

            setHistory(prev => [...prev, ...newHistoryItems]);
            setCurrentImage(`data:image/png;base64,${data.images[0]}`);
            
        } catch (error) {
            console.error('Error during outpainting:', error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-white">
            <div className="text-center py-4 border-b">
                <div className="flex items-center justify-between px-4">
                    <button 
                        onClick={onReset}
                        className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Back
                    </button>
                    <h1 className="text-2xl font-semibold">Outpainting Editor</h1>
                    <div className="w-24"></div>
                </div>
            </div>

            <div className="flex h-[calc(100vh-64px)]">
                {/* Left panel - Image and Preview */}
                <div className="flex-1 p-4 overflow-auto">
                    <div className="space-y-4">
                        {/* Main Image */}
                        <div className="border rounded-lg p-4">
                            <h2 className="text-lg font-medium mb-2">Current Image</h2>
                            {currentImage && (
                                <img 
                                    src={currentImage} 
                                    alt="Current" 
                                    className="max-w-full h-auto"
                                />
                            )}
                        </div>

                        {/* Preview Section */}
                        {preview && (
                            <div className="border rounded-lg p-4">
                                <h2 className="text-lg font-medium mb-2">Preview</h2>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <h3 className="text-sm font-medium mb-1">Background Fill</h3>
                                        <img 
                                            src={preview.background} 
                                            alt="Background Preview" 
                                            className="max-w-full h-auto"
                                        />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-medium mb-1">Mask</h3>
                                        <img 
                                            src={preview.mask} 
                                            alt="Mask Preview" 
                                            className="max-w-full h-auto"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right panel - Controls */}
                <div className="w-80 border-l p-4 overflow-y-auto">
                    <div className="space-y-6">
                        {/* History */}
                        <div>
                            <h2 className="text-lg font-medium mb-2">History</h2>
                            <div className="flex flex-wrap gap-2">
                                {history.map((item) => (
                                    <div
                                        key={item.id}
                                        className="relative cursor-pointer group"
                                        onClick={() => setCurrentImage(item.image)}
                                    >
                                        <img
                                            src={item.image}
                                            alt={item.isOriginal ? "Original" : "History"}
                                            className="w-20 h-16 object-cover rounded border border-gray-200"
                                        />
                                        {item.isOriginal && (
                                            <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs text-center py-1">
                                                Original
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Prompt */}
                        <div>
                            <h2 className="text-lg font-medium mb-2">Prompt</h2>
                            <textarea
                                value={prompt}
                                onChange={(e) => setPrompt(e.target.value)}
                                className="w-full p-2 border rounded"
                                rows={3}
                                placeholder="Describe what you want to add..."
                            />
                        </div>

                        {/* Extension Settings */}
                        <div>
                            <h2 className="text-lg font-medium mb-2">Extension Settings</h2>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium">Aspect Ratio</label>
                                    <select
                                        value={selectedRatio}
                                        onChange={(e) => setSelectedRatio(e.target.value)}
                                        className="w-full p-2 border rounded mt-1"
                                    >
                                        {Object.keys(aspectRatioOptions).map((ratio) => (
                                            <option key={ratio} value={ratio}>{ratio}</option>
                                        ))}
                                    </select>
                                </div>

                                {selectedRatio === 'Custom' && (
                                    <>
                                        <div>
                                            <label className="text-sm font-medium">Extend Width: {extendWidth}px</label>
                                            <input
                                                type="range"
                                                min="0"
                                                max="1024"
                                                step="64"
                                                value={extendWidth}
                                                onChange={(e) => {
                                                    setExtendWidth(parseInt(e.target.value));
                                                    generatePreview(currentImage);
                                                }}
                                                className="w-full"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium">Extend Height: {extendHeight}px</label>
                                            <input
                                                type="range"
                                                min="0"
                                                max="1024"
                                                step="64"
                                                value={extendHeight}
                                                onChange={(e) => {
                                                    setExtendHeight(parseInt(e.target.value));
                                                    generatePreview(currentImage);
                                                }}
                                                className="w-full"
                                            />
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Advanced Settings */}
                        <div>
                            <button
                                onClick={() => setShowSettings(!showSettings)}
                                className="flex items-center gap-2 w-full p-2 text-left text-gray-600 hover:bg-gray-100 rounded"
                            >
                                <Settings className="w-4 h-4" />
                                <span className="text-lg font-medium">Advanced Settings</span>
                            </button>
                            
                            {showSettings && (
                                <div className="mt-2 space-y-4">
                                    <div>
                                        <label className="text-sm font-medium">Steps: {steps}</label>
                                        <input
                                            type="range"
                                            min="20"
                                            max="100"
                                            value={steps}
                                            onChange={(e) => setSteps(parseInt(e.target.value))}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium">Guidance Scale: {guidanceScale}</label>
                                        <input
                                            type="range"
                                            min="1"
                                            max="20"
                                            step="0.5"
                                            value={guidanceScale}
                                            onChange={(e) => setGuidanceScale(parseFloat(e.target.value))}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium">Number of Samples</label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="4"
                                            value={numSamples}
                                            onChange={(e) => setNumSamples(parseInt(e.target.value))}
                                            className="w-full p-2 border rounded"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium">Seed</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="number"
                                                value={seed}
                                                onChange={(e) => setSeed(parseInt(e.target.value))}
                                                disabled={randomSeed}
                                                className="w-full p-2 border rounded"
                                            />
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="checkbox"
                                                    checked={randomSeed}
                                                    onChange={(e) => setRandomSeed(e.target.checked)}
                                                />
                                                Random
                                            </label>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium">Negative Prompt</label>
                                        <textarea
                                            value={negativePrompt}
                                            onChange={(e) => setNegativePrompt(e.target.value)}
                                            className="w-full p-2 border rounded"
                                            rows={3}
                                            placeholder="Enter negative prompt..."
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Action Buttons */}
                        <div className="space-y-2">
                            <button
                                onClick={handleOutpaint}
                                disabled={isLoading}
                                className="w-full px-4 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830] disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                            >
                                {isLoading ? 'Processing...' : 'Generate Outpainting'}
                            </button>
                            
                            <button
                                onClick={() => {
                                    if (!currentImage) return;
                                    const link = document.createElement('a');
                                    link.download = `outpainted-${Date.now()}.png`;
                                    link.href = currentImage;
                                    link.click();
                                }}
                                disabled={!currentImage}
                                className="w-full px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                Download Result
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OutpaintEditor;